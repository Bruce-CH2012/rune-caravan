export const RANKING_ENDPOINT_URL =
  'https://script.google.com/macros/s/AKfycbwfwO-D9BDo2bUmT_Zth3odPshbzIEk-FeSAD67x05T3ucc_vsMeGJtLroRuWuDcKFu/exec';

const NICKNAME_STORAGE_KEY = 'rune_caravan_nickname_v1';
const REQUEST_TIMEOUT_MS = 10000;

let memoryNickname = '';

export type RankingMode = 'quick' | 'draft';

export interface RankingEntry {
  rank: number;
  nickname: string;
  score: number;
  stage: number;
  vehicle: string;
  mode: RankingMode | string;
  runId?: string;
  createdAt?: string;
}

export interface RankingSubmitPayload {
  nickname: string;
  score: number;
  stage: number;
  vehicle: string;
  mode: RankingMode;
  runId: string;
}

export interface RankingFetchResult {
  ok: boolean;
  entries: RankingEntry[];
  errorMessage?: string;
}

export interface RankingSubmitResult {
  ok: boolean;
  errorMessage?: string;
}

export function sanitizeNickname(raw: string): string {
  const trimmed = raw.replace(/[\r\n\t]+/g, ' ').trim();
  if (!trimmed) return 'AAA';
  return Array.from(trimmed).slice(0, 20).join('');
}

export function loadSavedNickname(): string {
  try {
    const val = window.localStorage.getItem(NICKNAME_STORAGE_KEY);
    if (typeof val === 'string') {
      return Array.from(val.trim()).slice(0, 20).join('');
    }
  } catch {
    // sandboxed iframe fallback
  }
  return memoryNickname;
}

export function saveNickname(raw: string): void {
  const cleaned = Array.from(raw.replace(/[\r\n\t]+/g, ' ').trim()).slice(0, 20).join('');
  memoryNickname = cleaned;
  try {
    if (cleaned) {
      window.localStorage.setItem(NICKNAME_STORAGE_KEY, cleaned);
    } else {
      window.localStorage.removeItem(NICKNAME_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors in restricted environments
  }
}

export function generateRunId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `rc_${crypto.randomUUID()}`;
    }
  } catch {
    // fallback below
  }
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 10);
  const rand2 = Math.random().toString(36).slice(2, 6);
  return `rc_${ts}_${rand}${rand2}`;
}

export function formatModeLabel(mode: string): string {
  const normalized = mode.trim().toLowerCase();
  if (normalized === 'draft') return 'ドラフト';
  if (normalized === 'quick') return 'クイック';
  return mode || '-';
}

function classifyFetchError(err: unknown): string {
  if (err instanceof DOMException && err.name === 'AbortError') {
    return '通信がタイムアウトしました。';
  }
  if (err instanceof Error) {
    const msg = err.message.toLowerCase();
    if (
      msg.includes('failed to fetch') ||
      msg.includes('networkerror') ||
      msg.includes('load failed') ||
      msg.includes('csp') ||
      msg.includes('content security policy') ||
      msg.includes('refused to connect') ||
      msg.includes('blocked')
    ) {
      return '通信エラーまたはサンドボックス制限により外部接続できません。';
    }
    if (msg.startsWith('http ')) {
      return `サーバー応答エラー（${err.message}）`;
    }
  }
  return '通信エラーによりオンラインランキングに接続できませんでした。';
}

function extractRawList(data: unknown): unknown[] {
  if (Array.isArray(data)) return data;
  if (data && typeof data === 'object') {
    const obj = data as Record<string, unknown>;
    const candidateKeys = ['rankings', 'ranking', 'data', 'items', 'rows', 'records', 'entries', 'leaderboard', 'list'];
    for (const key of candidateKeys) {
      if (Array.isArray(obj[key])) {
        return obj[key] as unknown[];
      }
    }
  }
  return [];
}

function normalizeEntry(raw: unknown, index: number): RankingEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;

  const nicknameRaw = r.nickname ?? r.name ?? r.player ?? 'AAA';
  const nickname = sanitizeNickname(String(nicknameRaw));
  const score = Number(r.score ?? 0);
  const stage = Number(r.stage ?? r.stageReached ?? 1);
  const vehicle = String(r.vehicle ?? r.vehicleName ?? '汎用ビークル').trim() || '汎用ビークル';
  const modeRaw = String(r.mode ?? 'quick').trim().toLowerCase();
  const mode = modeRaw === 'draft' ? 'draft' : modeRaw === 'quick' ? 'quick' : String(r.mode ?? 'quick');
  const runId = typeof r.runId === 'string' ? r.runId : typeof r.run_id === 'string' ? r.run_id : undefined;
  const createdAt =
    typeof r.createdAt === 'string'
      ? r.createdAt
      : typeof r.timestamp === 'string'
      ? r.timestamp
      : undefined;

  return {
    rank: Number.isFinite(Number(r.rank)) && Number(r.rank) > 0 ? Number(r.rank) : index + 1,
    nickname,
    score: Number.isFinite(score) ? Math.max(0, Math.floor(score)) : 0,
    stage: Number.isFinite(stage) ? Math.max(1, Math.floor(stage)) : 1,
    vehicle,
    mode,
    runId,
    createdAt,
  };
}

export async function fetchOnlineRankings(): Promise<RankingFetchResult> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(RANKING_ENDPOINT_URL, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const text = await res.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return {
        ok: false,
        entries: [],
        errorMessage: 'ランキング応答の形式を解析できませんでした。',
      };
    }

    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const obj = parsed as Record<string, unknown>;
      if (obj.ok === false || obj.error) {
        return {
          ok: false,
          entries: [],
          errorMessage: typeof obj.error === 'string' ? obj.error : 'ランキング取得に失敗しました。',
        };
      }
    }

    const rawList = extractRawList(parsed);
    const entries = rawList
      .map((item, idx) => normalizeEntry(item, idx))
      .filter((item): item is RankingEntry => item !== null)
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return b.stage - a.stage;
      })
      .map((entry, idx) => ({ ...entry, rank: idx + 1 }));

    return { ok: true, entries };
  } catch (err) {
    return {
      ok: false,
      entries: [],
      errorMessage: classifyFetchError(err),
    };
  } finally {
    window.clearTimeout(timer);
  }
}

export async function submitOnlineScore(payload: RankingSubmitPayload): Promise<RankingSubmitResult> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(RANKING_ENDPOINT_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const text = await res.text();
    if (text.trim()) {
      try {
        const parsed = JSON.parse(text) as Record<string, unknown>;
        if (parsed && typeof parsed === 'object' && (parsed.ok === false || parsed.error)) {
          return {
            ok: false,
            errorMessage: typeof parsed.error === 'string' ? parsed.error : 'スコア登録に失敗しました。',
          };
        }
      } catch {
        // Non-JSON 200 OK text from GAS is still treated as success
      }
    }

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      errorMessage: classifyFetchError(err),
    };
  } finally {
    window.clearTimeout(timer);
  }
}

export function buildShareScoreText(opts: {
  hasCurrentRun: boolean;
  nickname: string;
  score: number;
  stage: number;
  vehicle: string;
  mode: RankingMode;
  bestScore: number;
  bestStage: number;
  wins: number;
}): string {
  if (opts.hasCurrentRun) {
    const nick = sanitizeNickname(opts.nickname);
    return `【Rune Caravan】ニックネーム: ${nick} / SCORE: ${opts.score.toLocaleString()} pt / 到達: STAGE ${opts.stage} / ビークル: ${opts.vehicle} / モード: ${formatModeLabel(opts.mode)}`;
  }
  const bestStage = Math.max(1, opts.bestStage);
  return `【Rune Caravan】自己ベスト: ${opts.bestScore.toLocaleString()} pt / 最高到達: STAGE ${bestStage} / 通算クリア: ${opts.wins}`;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback below
  }

  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    ta.style.top = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
