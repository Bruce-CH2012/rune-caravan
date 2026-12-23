const memoryStore = new Map<string, string>();

export interface SavedStats {
  wins: number;
  losses: number;
  bestTurnWin: number;
  bestScore: number;
  bestStage: number;
  tutorialCompleted: boolean;
}

const STORAGE_KEY = 'rune_caravan_stats_v2';
const LEGACY_STORAGE_KEY = 'tactical_core_battler_stats_v1';

const DEFAULT_STATS: SavedStats = {
  wins: 0,
  losses: 0,
  bestTurnWin: 0,
  bestScore: 0,
  bestStage: 0,
  tutorialCompleted: false,
};

function normalizeStats(parsed: Partial<SavedStats> | null | undefined): SavedStats {
  if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_STATS };
  return {
    wins: Number.isFinite(parsed.wins) ? Number(parsed.wins) : 0,
    losses: Number.isFinite(parsed.losses) ? Number(parsed.losses) : 0,
    bestTurnWin: Number.isFinite(parsed.bestTurnWin) ? Number(parsed.bestTurnWin) : 0,
    bestScore: Number.isFinite(parsed.bestScore) ? Number(parsed.bestScore) : 0,
    bestStage: Number.isFinite(parsed.bestStage) ? Number(parsed.bestStage) : 0,
    tutorialCompleted: Boolean(parsed.tutorialCompleted),
  };
}

export function loadStatsSync(): SavedStats {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY) ?? window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (raw) {
      return normalizeStats(JSON.parse(raw) as Partial<SavedStats>);
    }
  } catch {
    const mem = memoryStore.get(STORAGE_KEY) ?? memoryStore.get(LEGACY_STORAGE_KEY);
    if (mem) {
      try {
        return normalizeStats(JSON.parse(mem) as Partial<SavedStats>);
      } catch {
        // ignore
      }
    }
  }
  return { ...DEFAULT_STATS };
}

async function readKey(key: string): Promise<Partial<SavedStats> | null> {
  try {
    const pfStorage = window.pillowfort?.storage;
    if (pfStorage && typeof pfStorage.get === 'function') {
      const val = await Promise.race([
        pfStorage.get<Partial<SavedStats> | string>(key, undefined),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 600)),
      ]);
      if (val) {
        if (typeof val === 'string') {
          return JSON.parse(val) as Partial<SavedStats>;
        }
        if (typeof val === 'object') {
          return val as Partial<SavedStats>;
        }
      }
    }
    try {
      const raw = window.localStorage.getItem(key);
      if (raw) return JSON.parse(raw) as Partial<SavedStats>;
    } catch {
      const mem = memoryStore.get(key);
      if (mem) return JSON.parse(mem) as Partial<SavedStats>;
    }
  } catch {
    // ignore
  }
  return null;
}

export async function loadStats(): Promise<SavedStats> {
  const current = await readKey(STORAGE_KEY);
  if (current) {
    return normalizeStats(current);
  }
  const legacy = await readKey(LEGACY_STORAGE_KEY);
  if (legacy) {
    return normalizeStats(legacy);
  }
  return { ...DEFAULT_STATS };
}

export async function saveStats(stats: SavedStats): Promise<void> {
  const normalized = normalizeStats(stats);
  const raw = JSON.stringify(normalized);
  memoryStore.set(STORAGE_KEY, raw);
  try {
    try {
      window.localStorage.setItem(STORAGE_KEY, raw);
    } catch {
      // sandboxed iframe fallback already stored in memoryStore
    }
    const pfStorage = window.pillowfort?.storage;
    if (pfStorage && typeof pfStorage.set === 'function') {
      await pfStorage.set(STORAGE_KEY, normalized);
    }
  } catch {
    // ignore storage errors
  }
}

export async function resetStats(): Promise<SavedStats> {
  const fresh: SavedStats = { ...DEFAULT_STATS };
  const raw = JSON.stringify(fresh);
  memoryStore.set(STORAGE_KEY, raw);
  memoryStore.delete(LEGACY_STORAGE_KEY);
  try {
    try {
      window.localStorage.setItem(STORAGE_KEY, raw);
      window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch {
      // sandboxed iframe fallback already updated in memoryStore
    }
    const pfStorage = window.pillowfort?.storage;
    if (pfStorage) {
      if (typeof pfStorage.set === 'function') {
        await pfStorage.set(STORAGE_KEY, fresh);
      }
      if (typeof pfStorage.delete === 'function') {
        await pfStorage.delete(LEGACY_STORAGE_KEY);
      }
    }
  } catch {
    // ignore storage errors
  }
  return fresh;
}

