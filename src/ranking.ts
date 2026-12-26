export const RANKING_ENDPOINT_URL =
  'https://script.google.com/macros/s/AKfycbwfwO-D9BDo2bUmT_Zth3odPshbzIEk-FeSAD67x05T3ucc_vsMeGJtLroRuWuDcKFu/exec';

const NICKNAME_STORAGE_KEY = 'rune_caravan_nickname_v1';
const RUN_TITLE_MAP_STORAGE_KEY = 'rune_caravan_run_titles_v1';
const REQUEST_TIMEOUT_MS = 10000;

let memoryNickname = '';
const memoryRunTitles = new Map<string, string>();

export type RankingMode = 'quick' | 'draft';

export interface RankingEntry {
  rank: number;
  nickname: string;
  title?: string;
  score: number;
  stage: number;
  vehicle: string;
  mode: RankingMode | string;
  runId?: string;
  createdAt?: string;
}

export interface RankingSubmitPayload {
  nickname: string;
  title?: string;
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

export function sanitizeTitle(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.replace(/[\r\n\t]+/g, ' ').trim();
  if (!trimmed) return undefined;
  return Array.from(trimmed).slice(0, 24).join('');
}

export function rememberSubmittedRunTitle(runId: string, title?: string): void {
  const cleanTitle = sanitizeTitle(title);
  if (!runId || !cleanTitle) return;
  memoryRunTitles.set(runId, cleanTitle);
  try {
    const raw = window.localStorage.getItem(RUN_TITLE_MAP_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    const next: Record<string, string> = parsed && typeof parsed === 'object' ? { ...parsed } : {};
    next[runId] = cleanTitle;
    const keys = Object.keys(next);
    if (keys.length > 40) {
      for (const oldKey of keys.slice(0, keys.length - 40)) {
        delete next[oldKey];
      }
    }
    window.localStorage.setItem(RUN_TITLE_MAP_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export function getRememberedRunTitle(runId?: string): string | undefined {
  if (!runId) return undefined;
  const mem = memoryRunTitles.get(runId);
  if (mem) return mem;
  try {
    const raw = window.localStorage.getItem(RUN_TITLE_MAP_STORAGE_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (parsed && typeof parsed === 'object') {
      return sanitizeTitle(parsed[runId]);
    }
  } catch {
    // ignore
  }
  return undefined;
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

export function formatModeLabel(mode: unknown): string {
  const str = String(mode ?? '').trim();
  const normalized = str.toLowerCase();
  if (normalized === 'draft') return 'ドラフト';
  if (normalized === 'quick') return 'クイック';
  return str || '-';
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

function extractRawList(json: unknown): unknown[] {
  const obj = json && typeof json === 'object' && !Array.isArray(json)
    ? (json as Record<string, unknown>)
    : null;
  const direct = Array.isArray(json) ? json : (obj?.scores ?? obj?.data ?? []);
  if (Array.isArray(direct) && direct.length > 0) {
    return direct;
  }
  if (obj) {
    const candidateKeys = ['rankings', 'ranking', 'items', 'rows', 'records', 'entries', 'leaderboard', 'list'];
    for (const key of candidateKeys) {
      if (Array.isArray(obj[key])) {
        return obj[key] as unknown[];
      }
    }
  }
  return Array.isArray(direct) ? direct : [];
}

function normalizeEntry(raw: unknown, index: number): RankingEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;

  const nicknameCandidate =
    (typeof r.nickname === 'string' && r.nickname.trim()) ||
    (typeof r.name === 'string' && r.name.trim()) ||
    (typeof r.player === 'string' && r.player.trim()) ||
    (r.nickname != null && String(r.nickname).trim()) ||
    (r.name != null && String(r.name).trim()) ||
    'AAA';
  const nickname = sanitizeNickname(String(nicknameCandidate));

  const scoreRaw = typeof r.score === 'string' ? r.score.replace(/,/g, '') : r.score;
  const scoreNum = Number(scoreRaw) || 0;
  const score = Number.isFinite(scoreNum) ? Math.max(0, Math.floor(scoreNum)) : 0;

  const stageSource = r.stage !== undefined && r.stage !== '' ? r.stage : r.stageReached;
  const stageNum = Number(stageSource) || 1;
  const stage = Number.isFinite(stageNum) ? Math.max(1, Math.floor(stageNum)) : 1;

  const vehicle = String(r.vehicle ?? r.vehicleName ?? '').trim() || '汎用ビークル';
  const modeStr = String(r.mode ?? '').trim();
  const modeNorm = modeStr.toLowerCase();
  const mode = modeNorm === 'draft' ? 'draft' : modeNorm === 'quick' ? 'quick' : modeStr || 'quick';

  const runId = typeof r.runId === 'string' ? r.runId : typeof r.run_id === 'string' ? r.run_id : undefined;
  const title =
    sanitizeTitle(r.title ?? r.playerTitle ?? r.badge ?? r.shogo) ??
    getRememberedRunTitle(runId);
  const createdAt =
    typeof r.createdAt === 'string'
      ? r.createdAt
      : typeof r.timestamp === 'string'
      ? r.timestamp
      : undefined;

  return {
    rank: Number.isFinite(Number(r.rank)) && Number(r.rank) > 0 ? Number(r.rank) : index + 1,
    nickname,
    title,
    score,
    stage,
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
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      return {
        ok: false,
        entries: [],
        errorMessage: 'ランキング応答の形式を解析できませんでした。',
      };
    }

    if (json && typeof json === 'object' && !Array.isArray(json)) {
      const obj = json as Record<string, unknown>;
      if (obj.ok === false || obj.error) {
        return {
          ok: false,
          entries: [],
          errorMessage: typeof obj.error === 'string' ? obj.error : 'ランキング取得に失敗しました。',
        };
      }
    }

    const rawList = extractRawList(json);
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

async function postOnlineScoreOnce(
  bodyObj: Record<string, unknown>
): Promise<{ ok: boolean; serverRejected?: boolean; errorMessage?: string }> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(RANKING_ENDPOINT_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(bodyObj),
      signal: controller.signal,
    });

    if (!res.ok) {
      return {
        ok: false,
        serverRejected: res.status >= 400 && res.status < 600,
        errorMessage: `サーバー応答エラー（HTTP ${res.status}）`,
      };
    }

    const text = await res.text();
    if (text.trim()) {
      try {
        const parsed = JSON.parse(text) as Record<string, unknown>;
        if (parsed && typeof parsed === 'object' && (parsed.ok === false || parsed.error)) {
          return {
            ok: false,
            serverRejected: true,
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
      serverRejected: false,
      errorMessage: classifyFetchError(err),
    };
  } finally {
    window.clearTimeout(timer);
  }
}

export async function submitOnlineScore(payload: RankingSubmitPayload): Promise<RankingSubmitResult> {
  const cleanTitle = sanitizeTitle(payload.title);
  const baseBody: Record<string, unknown> = {
    nickname: payload.nickname,
    score: payload.score,
    stage: payload.stage,
    vehicle: payload.vehicle,
    mode: payload.mode,
    runId: payload.runId,
  };

  const withTitleBody: Record<string, unknown> = cleanTitle
    ? { ...baseBody, title: cleanTitle }
    : baseBody;

  const first = await postOnlineScoreOnce(withTitleBody);
  if (first.ok) {
    if (cleanTitle) {
      rememberSubmittedRunTitle(payload.runId, cleanTitle);
    }
    return { ok: true };
  }

  // If the GAS endpoint rejected the payload when `title` was included, retry safely without `title`
  if (cleanTitle && first.serverRejected) {
    const fallback = await postOnlineScoreOnce(baseBody);
    if (fallback.ok) {
      rememberSubmittedRunTitle(payload.runId, cleanTitle);
      return { ok: true };
    }
    return { ok: false, errorMessage: fallback.errorMessage ?? first.errorMessage };
  }

  return { ok: false, errorMessage: first.errorMessage };
}

export function buildShareScoreText(opts: {
  hasCurrentRun: boolean;
  nickname: string;
  title?: string;
  score: number;
  stage: number;
  vehicle: string;
  mode: RankingMode;
  bestScore: number;
  bestStage: number;
  wins: number;
}): string {
  const cleanTitle = sanitizeTitle(opts.title);
  const titlePrefix = cleanTitle ? `【${cleanTitle}】` : '';
  if (opts.hasCurrentRun) {
    const nick = sanitizeNickname(opts.nickname);
    return `【Rune Caravan】${titlePrefix}${nick} / SCORE: ${opts.score.toLocaleString()} pt / 到達: STAGE ${opts.stage} / ビークル: ${opts.vehicle} / モード: ${formatModeLabel(opts.mode)}`;
  }
  const bestStage = Math.max(1, opts.bestStage);
  return `【Rune Caravan】${titlePrefix}自己ベスト: ${opts.bestScore.toLocaleString()} pt / 最高到達: STAGE ${bestStage} / 通算クリア: ${opts.wins}`;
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
