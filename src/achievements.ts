import { VehicleId } from './types';

export const DEFAULT_TITLE = '見習い司令官';
const ACHIEVEMENTS_STORAGE_KEY = 'rune_caravan_achievements_v1';

const memoryStore = new Map<string, string>();

export type AchievementCategory = 'battle' | 'slay' | 'tactics' | 'vehicle' | 'score';

export type AchievementId =
  | 'first_clear'
  | 'kills_10'
  | 'kills_50'
  | 'kills_100'
  | 'full_hp_clear'
  | 'low_cost_clear'
  | 'streak_heavy_3'
  | 'streak_support_3'
  | 'streak_armed_3'
  | 'streak_command_3'
  | 'streak_carrier_3'
  | 'score_5000'
  | 'score_20000';

export interface AchievementProgress {
  current: number;
  target: number;
  unit?: string;
}

export interface AchievementDef {
  id: AchievementId;
  name: string;
  title: string;
  desc: string;
  icon: string;
  category: AchievementCategory;
  check: (data: AchievementSaveData) => boolean;
  getProgress: (data: AchievementSaveData) => AchievementProgress;
}

export interface AchievementFlags {
  fullHpClear: boolean;
  lowCostClear: boolean;
}

export interface AchievementSaveData {
  cumulativeScore: number;
  totalKills: number;
  totalClears: number;
  unlocked: Partial<Record<AchievementId, boolean>>;
  selectedTitle: string;
  currentVehicleStreakId: VehicleId | null;
  currentVehicleStreakCount: number;
  bestVehicleStreaks: Partial<Record<VehicleId, number>>;
  flags: AchievementFlags;
}

export interface TitleOption {
  id: string;
  title: string;
  unlocked: boolean;
  sourceName: string;
  hint: string;
  icon: string;
}

export const ACHIEVEMENT_DEFS: AchievementDef[] = [
  {
    id: 'first_clear',
    name: '初陣',
    title: '新鋭の魔導司令官',
    desc: '初めてステージをクリアする',
    icon: '⚔',
    category: 'battle',
    check: (d) => d.totalClears >= 1,
    getProgress: (d) => ({ current: Math.min(1, d.totalClears), target: 1, unit: '回' }),
  },
  {
    id: 'kills_10',
    name: '初撃破の証',
    title: '魔導戦線の先鋒',
    desc: '敵ユニットを累計10体撃破する',
    icon: '🗡',
    category: 'slay',
    check: (d) => d.totalKills >= 10,
    getProgress: (d) => ({ current: Math.min(10, d.totalKills), target: 10, unit: '体' }),
  },
  {
    id: 'kills_50',
    name: '百戦錬磨の指揮',
    title: '歴戦の戦術家',
    desc: '敵ユニットを累計50体撃破する',
    icon: '🔥',
    category: 'slay',
    check: (d) => d.totalKills >= 50,
    getProgress: (d) => ({ current: Math.min(50, d.totalKills), target: 50, unit: '体' }),
  },
  {
    id: 'kills_100',
    name: '殲滅の覇者',
    title: '百鬼殲滅の魔導帥',
    desc: '敵ユニットを累計100体撃破する',
    icon: '💀',
    category: 'slay',
    check: (d) => d.totalKills >= 100,
    getProgress: (d) => ({ current: Math.min(100, d.totalKills), target: 100, unit: '体' }),
  },
  {
    id: 'full_hp_clear',
    name: '鉄壁の完勝',
    title: '無傷の守護者',
    desc: '自軍ビークルHP満タンの状態でステージをクリアする',
    icon: '🛡',
    category: 'tactics',
    check: (d) => Boolean(d.flags.fullHpClear),
    getProgress: (d) => ({ current: d.flags.fullHpClear ? 1 : 0, target: 1, unit: '回' }),
  },
  {
    id: 'low_cost_clear',
    name: '精鋭部隊の奇跡',
    title: '低コスト戦術の達人',
    desc: 'コスト4以上のユニットを交戦に出さずステージをクリアする',
    icon: '🪶',
    category: 'tactics',
    check: (d) => Boolean(d.flags.lowCostClear),
    getProgress: (d) => ({ current: d.flags.lowCostClear ? 1 : 0, target: 1, unit: '回' }),
  },
  {
    id: 'streak_heavy_3',
    name: '要塞の守護者',
    title: '難攻不落の要塞長',
    desc: '重装甲要塞で3連勝を達成する',
    icon: '🏰',
    category: 'vehicle',
    check: (d) => (d.bestVehicleStreaks.heavy ?? 0) >= 3,
    getProgress: (d) => ({ current: Math.min(3, d.bestVehicleStreaks.heavy ?? 0), target: 3, unit: '連勝' }),
  },
  {
    id: 'streak_support_3',
    name: '聖域の祈り',
    title: '聖域の守護司祭',
    desc: '聖域の祭壇で3連勝を達成する',
    icon: '✦',
    category: 'vehicle',
    check: (d) => (d.bestVehicleStreaks.support ?? 0) >= 3,
    getProgress: (d) => ({ current: Math.min(3, d.bestVehicleStreaks.support ?? 0), target: 3, unit: '連勝' }),
  },
  {
    id: 'streak_armed_3',
    name: '紅蓮の疾風',
    title: '紅蓮の突撃隊長',
    desc: '紅蓮の突撃戦車で3連勝を達成する',
    icon: '⚡',
    category: 'vehicle',
    check: (d) => (d.bestVehicleStreaks.armed ?? 0) >= 3,
    getProgress: (d) => ({ current: Math.min(3, d.bestVehicleStreaks.armed ?? 0), target: 3, unit: '連勝' }),
  },
  {
    id: 'streak_command_3',
    name: '魔導艦隊の指揮官',
    title: '魔導艦隊の総督',
    desc: '魔導司令艦で3連勝を達成する',
    icon: '🧭',
    category: 'vehicle',
    check: (d) => (d.bestVehicleStreaks.command ?? 0) >= 3,
    getProgress: (d) => ({ current: Math.min(3, d.bestVehicleStreaks.command ?? 0), target: 3, unit: '連勝' }),
  },
  {
    id: 'streak_carrier_3',
    name: '制空権の支配者',
    title: '蒼穹の空戦提督',
    desc: '天空母艦で3連勝を達成する',
    icon: '🦅',
    category: 'vehicle',
    check: (d) => (d.bestVehicleStreaks.carrier ?? 0) >= 3,
    getProgress: (d) => ({ current: Math.min(3, d.bestVehicleStreaks.carrier ?? 0), target: 3, unit: '連勝' }),
  },
  {
    id: 'score_5000',
    name: '歴戦の勲章',
    title: '銀星の大司令官',
    desc: '累計スコア 5,000 pt に到達する',
    icon: '⭐',
    category: 'score',
    check: (d) => d.cumulativeScore >= 5000,
    getProgress: (d) => ({ current: Math.min(5000, d.cumulativeScore), target: 5000, unit: 'pt' }),
  },
  {
    id: 'score_20000',
    name: '伝説の軌跡',
    title: '伝説のルーン元帥',
    desc: '累計スコア 20,000 pt に到達する',
    icon: '👑',
    category: 'score',
    check: (d) => d.cumulativeScore >= 20000,
    getProgress: (d) => ({ current: Math.min(20000, d.cumulativeScore), target: 20000, unit: 'pt' }),
  },
];

const VALID_VEHICLE_IDS: VehicleId[] = ['standard', 'heavy', 'support', 'armed', 'command', 'carrier'];

export function createDefaultAchievementData(): AchievementSaveData {
  return {
    cumulativeScore: 0,
    totalKills: 0,
    totalClears: 0,
    unlocked: {},
    selectedTitle: DEFAULT_TITLE,
    currentVehicleStreakId: null,
    currentVehicleStreakCount: 0,
    bestVehicleStreaks: {},
    flags: {
      fullHpClear: false,
      lowCostClear: false,
    },
  };
}

export function getAvailableTitles(data: AchievementSaveData): TitleOption[] {
  const list: TitleOption[] = [
    {
      id: 'starter',
      title: DEFAULT_TITLE,
      unlocked: true,
      sourceName: '初期称号',
      hint: '最初から装備可能',
      icon: '🎖',
    },
  ];
  for (const def of ACHIEVEMENT_DEFS) {
    list.push({
      id: def.id,
      title: def.title,
      unlocked: Boolean(data.unlocked[def.id]),
      sourceName: def.name,
      hint: def.desc,
      icon: def.icon,
    });
  }
  return list;
}

export function isTitleUnlocked(data: AchievementSaveData, title: string): boolean {
  if (title === DEFAULT_TITLE) return true;
  const match = ACHIEVEMENT_DEFS.find((d) => d.title === title);
  return Boolean(match && data.unlocked[match.id]);
}

export function normalizeAchievementData(
  raw: Partial<AchievementSaveData> | null | undefined
): AchievementSaveData {
  const base = createDefaultAchievementData();
  if (!raw || typeof raw !== 'object') return base;

  base.cumulativeScore =
    Number.isFinite(raw.cumulativeScore) && Number(raw.cumulativeScore) > 0
      ? Math.floor(Number(raw.cumulativeScore))
      : 0;
  base.totalKills =
    Number.isFinite(raw.totalKills) && Number(raw.totalKills) > 0
      ? Math.floor(Number(raw.totalKills))
      : 0;
  base.totalClears =
    Number.isFinite(raw.totalClears) && Number(raw.totalClears) > 0
      ? Math.floor(Number(raw.totalClears))
      : 0;

  if (raw.unlocked && typeof raw.unlocked === 'object') {
    for (const def of ACHIEVEMENT_DEFS) {
      if (raw.unlocked[def.id]) {
        base.unlocked[def.id] = true;
      }
    }
  }

  if (raw.flags && typeof raw.flags === 'object') {
    base.flags.fullHpClear = Boolean(raw.flags.fullHpClear);
    base.flags.lowCostClear = Boolean(raw.flags.lowCostClear);
  }

  if (raw.currentVehicleStreakId && VALID_VEHICLE_IDS.includes(raw.currentVehicleStreakId)) {
    base.currentVehicleStreakId = raw.currentVehicleStreakId;
    base.currentVehicleStreakCount =
      Number.isFinite(raw.currentVehicleStreakCount) && Number(raw.currentVehicleStreakCount) > 0
        ? Math.floor(Number(raw.currentVehicleStreakCount))
        : 0;
  }

  if (raw.bestVehicleStreaks && typeof raw.bestVehicleStreaks === 'object') {
    for (const vid of VALID_VEHICLE_IDS) {
      const val = raw.bestVehicleStreaks[vid];
      if (Number.isFinite(val) && Number(val) > 0) {
        base.bestVehicleStreaks[vid] = Math.floor(Number(val));
      }
    }
  }

  // Re-evaluate unlocked flags from counters/flags so saved counters stay consistent
  for (const def of ACHIEVEMENT_DEFS) {
    if (def.check(base)) {
      base.unlocked[def.id] = true;
    }
  }

  const candidateTitle = typeof raw.selectedTitle === 'string' ? raw.selectedTitle.trim() : '';
  base.selectedTitle =
    candidateTitle && isTitleUnlocked(base, candidateTitle) ? candidateTitle : DEFAULT_TITLE;

  return base;
}

export function mergeAchievementData(
  a: AchievementSaveData,
  b: AchievementSaveData
): AchievementSaveData {
  const merged = createDefaultAchievementData();
  merged.cumulativeScore = Math.max(a.cumulativeScore, b.cumulativeScore);
  merged.totalKills = Math.max(a.totalKills, b.totalKills);
  merged.totalClears = Math.max(a.totalClears, b.totalClears);
  merged.flags.fullHpClear = a.flags.fullHpClear || b.flags.fullHpClear;
  merged.flags.lowCostClear = a.flags.lowCostClear || b.flags.lowCostClear;

  for (const vid of VALID_VEHICLE_IDS) {
    const best = Math.max(a.bestVehicleStreaks[vid] ?? 0, b.bestVehicleStreaks[vid] ?? 0);
    if (best > 0) merged.bestVehicleStreaks[vid] = best;
  }

  if (a.currentVehicleStreakCount >= b.currentVehicleStreakCount) {
    merged.currentVehicleStreakId = a.currentVehicleStreakId;
    merged.currentVehicleStreakCount = a.currentVehicleStreakCount;
  } else {
    merged.currentVehicleStreakId = b.currentVehicleStreakId;
    merged.currentVehicleStreakCount = b.currentVehicleStreakCount;
  }

  for (const def of ACHIEVEMENT_DEFS) {
    if (a.unlocked[def.id] || b.unlocked[def.id] || def.check(merged)) {
      merged.unlocked[def.id] = true;
    }
  }

  if (a.selectedTitle !== DEFAULT_TITLE && isTitleUnlocked(merged, a.selectedTitle)) {
    merged.selectedTitle = a.selectedTitle;
  } else if (isTitleUnlocked(merged, b.selectedTitle)) {
    merged.selectedTitle = b.selectedTitle;
  } else {
    merged.selectedTitle = DEFAULT_TITLE;
  }

  return merged;
}

export function evaluateNewAchievements(data: AchievementSaveData): AchievementDef[] {
  const newlyUnlocked: AchievementDef[] = [];
  for (const def of ACHIEVEMENT_DEFS) {
    if (!data.unlocked[def.id] && def.check(data)) {
      data.unlocked[def.id] = true;
      newlyUnlocked.push(def);
    }
  }
  return newlyUnlocked;
}

export function getUnlockedCount(data: AchievementSaveData): number {
  let count = 0;
  for (const def of ACHIEVEMENT_DEFS) {
    if (data.unlocked[def.id]) count += 1;
  }
  return count;
}

export function loadAchievementsSync(): AchievementSaveData {
  try {
    const raw = window.localStorage.getItem(ACHIEVEMENTS_STORAGE_KEY);
    if (raw) {
      return normalizeAchievementData(JSON.parse(raw) as Partial<AchievementSaveData>);
    }
  } catch {
    const mem = memoryStore.get(ACHIEVEMENTS_STORAGE_KEY);
    if (mem) {
      try {
        return normalizeAchievementData(JSON.parse(mem) as Partial<AchievementSaveData>);
      } catch {
        // ignore
      }
    }
  }
  return createDefaultAchievementData();
}

export async function loadAchievements(): Promise<AchievementSaveData> {
  try {
    const pfStorage = window.pillowfort?.storage;
    if (pfStorage && typeof pfStorage.get === 'function') {
      const val = await Promise.race([
        pfStorage.get<Partial<AchievementSaveData> | string>(ACHIEVEMENTS_STORAGE_KEY, undefined),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 600)),
      ]);
      if (val) {
        if (typeof val === 'string') {
          return normalizeAchievementData(JSON.parse(val) as Partial<AchievementSaveData>);
        }
        if (typeof val === 'object') {
          return normalizeAchievementData(val as Partial<AchievementSaveData>);
        }
      }
    }
  } catch {
    // fallback to localStorage
  }
  return loadAchievementsSync();
}

export async function saveAchievements(data: AchievementSaveData): Promise<void> {
  const normalized = normalizeAchievementData(data);
  const raw = JSON.stringify(normalized);
  memoryStore.set(ACHIEVEMENTS_STORAGE_KEY, raw);
  try {
    try {
      window.localStorage.setItem(ACHIEVEMENTS_STORAGE_KEY, raw);
    } catch {
      // sandboxed iframe fallback
    }
    const pfStorage = window.pillowfort?.storage;
    if (pfStorage && typeof pfStorage.set === 'function') {
      await pfStorage.set(ACHIEVEMENTS_STORAGE_KEY, normalized);
    }
  } catch {
    // ignore storage errors
  }
}

export async function resetAchievements(): Promise<AchievementSaveData> {
  const fresh = createDefaultAchievementData();
  const raw = JSON.stringify(fresh);
  memoryStore.set(ACHIEVEMENTS_STORAGE_KEY, raw);
  try {
    try {
      window.localStorage.setItem(ACHIEVEMENTS_STORAGE_KEY, raw);
    } catch {
      // sandboxed iframe fallback
    }
    const pfStorage = window.pillowfort?.storage;
    if (pfStorage && typeof pfStorage.set === 'function') {
      await pfStorage.set(ACHIEVEMENTS_STORAGE_KEY, fresh);
    }
  } catch {
    // ignore storage errors
  }
  return fresh;
}
