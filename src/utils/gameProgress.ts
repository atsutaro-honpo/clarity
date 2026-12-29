import {
  compareGameRank,
  isGameRank,
  type GameAchievementDef,
  type GameRank,
  type GameResultPayload,
} from '../engine/core/gameFoundation';

const GAME_PROGRESS_STORAGE_KEY = 'clarity_game_progress_v1';

export interface SavedAchievementRecord extends GameAchievementDef {
  unlockedAt: number;
}

export interface SavedGameRecord {
  gameId: string;
  playCount: number;
  clearCount: number;
  bestScore: number;
  bestRank: GameRank | null;
  bestTimeSeconds: number | null;
  achievements: Record<string, SavedAchievementRecord>;
  unlocks: string[];
  lastPlayedAt: number;
}

export interface RecordGameResultSummary {
  record: SavedGameRecord;
  isNewBestScore: boolean;
  isNewBestTime: boolean;
  isNewBestRank: boolean;
  newlyUnlockedAchievements: GameAchievementDef[];
  newlyUnlockedReward: string | null;
}

function getStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

function sanitizeRecord(gameId: string, raw: unknown): SavedGameRecord {
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};

  const achievements: Record<string, SavedAchievementRecord> = {};
  if (obj.achievements && typeof obj.achievements === 'object' && !Array.isArray(obj.achievements)) {
    for (const [key, val] of Object.entries(obj.achievements as Record<string, unknown>)) {
      if (!val || typeof val !== 'object' || Array.isArray(val)) continue;
      const entry = val as Record<string, unknown>;
      achievements[key] = {
        id: typeof entry.id === 'string' && entry.id.trim() ? entry.id : key,
        title: typeof entry.title === 'string' && entry.title.trim() ? entry.title : key,
        description: typeof entry.description === 'string' ? entry.description : '',
        icon: typeof entry.icon === 'string' && entry.icon.trim() ? entry.icon : '🏆',
        unlockedAt:
          typeof entry.unlockedAt === 'number' && Number.isFinite(entry.unlockedAt)
            ? entry.unlockedAt
            : 0,
      };
    }
  }

  const unlocks: string[] = [];
  if (Array.isArray(obj.unlocks)) {
    for (const item of obj.unlocks) {
      if (typeof item === 'string' && item.trim() && !unlocks.includes(item.trim())) {
        unlocks.push(item.trim());
      }
    }
  }

  return {
    gameId,
    playCount:
      typeof obj.playCount === 'number' && Number.isFinite(obj.playCount) && obj.playCount >= 0
        ? Math.floor(obj.playCount)
        : 0,
    clearCount:
      typeof obj.clearCount === 'number' && Number.isFinite(obj.clearCount) && obj.clearCount >= 0
        ? Math.floor(obj.clearCount)
        : 0,
    bestScore:
      typeof obj.bestScore === 'number' && Number.isFinite(obj.bestScore) && obj.bestScore >= 0
        ? obj.bestScore
        : 0,
    bestRank: isGameRank(obj.bestRank) ? obj.bestRank : null,
    bestTimeSeconds:
      typeof obj.bestTimeSeconds === 'number' &&
      Number.isFinite(obj.bestTimeSeconds) &&
      obj.bestTimeSeconds > 0
        ? obj.bestTimeSeconds
        : null,
    achievements,
    unlocks,
    lastPlayedAt:
      typeof obj.lastPlayedAt === 'number' && Number.isFinite(obj.lastPlayedAt)
        ? obj.lastPlayedAt
        : 0,
  };
}

function createEmptyRecord(gameId: string): SavedGameRecord {
  return {
    gameId,
    playCount: 0,
    clearCount: 0,
    bestScore: 0,
    bestRank: null,
    bestTimeSeconds: null,
    achievements: {},
    unlocks: [],
    lastPlayedAt: 0,
  };
}

export function loadAllGameProgress(): Record<string, SavedGameRecord> {
  const storage = getStorage();
  if (!storage) return {};
  try {
    const raw = storage.getItem(GAME_PROGRESS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, SavedGameRecord> = {};
    for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
      if (!key.trim()) continue;
      out[key] = sanitizeRecord(key, val);
    }
    return out;
  } catch {
    return {};
  }
}

function saveAllGameProgress(all: Record<string, SavedGameRecord>): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(GAME_PROGRESS_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage quota / private-mode errors
  }
}

export function getGameProgress(gameId: string): SavedGameRecord | null {
  if (!gameId || !gameId.trim()) return null;
  const all = loadAllGameProgress();
  return all[gameId.trim()] ?? null;
}

export function recordGameResult(payload: GameResultPayload): RecordGameResultSummary {
  const gameId = payload.gameId?.trim() || 'default';
  const all = loadAllGameProgress();
  const prev = all[gameId] ?? createEmptyRecord(gameId);
  const now = Date.now();

  const next: SavedGameRecord = {
    ...prev,
    achievements: { ...prev.achievements },
    unlocks: [...prev.unlocks],
    playCount: prev.playCount + 1,
    clearCount: prev.clearCount + (payload.outcome === 'clear' ? 1 : 0),
    lastPlayedAt: now,
  };

  let isNewBestScore = false;
  if (typeof payload.score === 'number' && Number.isFinite(payload.score) && payload.score >= 0) {
    if (payload.score > prev.bestScore) {
      next.bestScore = payload.score;
      isNewBestScore = prev.playCount > 0 || payload.score > 0;
    }
  }

  let isNewBestRank = false;
  if (payload.outcome === 'clear' && isGameRank(payload.rank)) {
    if (compareGameRank(payload.rank, prev.bestRank) > 0) {
      next.bestRank = payload.rank;
      isNewBestRank = prev.bestRank !== null;
    }
  }

  let isNewBestTime = false;
  if (
    payload.outcome === 'clear' &&
    typeof payload.timeSeconds === 'number' &&
    Number.isFinite(payload.timeSeconds) &&
    payload.timeSeconds > 0
  ) {
    const lowerIsBetter = payload.lowerTimeIsBetter !== false;
    const better =
      prev.bestTimeSeconds === null
        ? true
        : lowerIsBetter
          ? payload.timeSeconds < prev.bestTimeSeconds
          : payload.timeSeconds > prev.bestTimeSeconds;
    if (better) {
      next.bestTimeSeconds = payload.timeSeconds;
      isNewBestTime = prev.bestTimeSeconds !== null;
    }
  }

  const newlyUnlockedAchievements: GameAchievementDef[] = [];
  if (Array.isArray(payload.achievements)) {
    for (const ach of payload.achievements) {
      if (!ach?.id?.trim()) continue;
      const id = ach.id.trim();
      if (!next.achievements[id]) {
        next.achievements[id] = {
          id,
          title: ach.title || id,
          description: ach.description || '',
          icon: ach.icon || '🏆',
          unlockedAt: now,
        };
        newlyUnlockedAchievements.push(ach);
      }
    }
  }

  let newlyUnlockedReward: string | null = null;
  if (payload.unlockedReward && payload.unlockedReward.trim().length > 0) {
    const reward = payload.unlockedReward.trim();
    if (!next.unlocks.includes(reward)) {
      next.unlocks.push(reward);
      newlyUnlockedReward = reward;
    }
  }

  all[gameId] = next;
  saveAllGameProgress(all);

  return {
    record: next,
    isNewBestScore,
    isNewBestTime,
    isNewBestRank,
    newlyUnlockedAchievements,
    newlyUnlockedReward,
  };
}

export function unlockGameAchievement(
  gameId: string,
  achievement: GameAchievementDef
): { unlocked: boolean; record: SavedGameRecord } {
  const safeGameId = gameId?.trim() || 'default';
  const achId = achievement.id?.trim();
  const all = loadAllGameProgress();
  const record = all[safeGameId] ?? createEmptyRecord(safeGameId);
  if (!achId || record.achievements[achId]) {
    return { unlocked: false, record };
  }
  record.achievements[achId] = {
    id: achId,
    title: achievement.title || achId,
    description: achievement.description || '',
    icon: achievement.icon || '🏆',
    unlockedAt: Date.now(),
  };
  record.lastPlayedAt = Date.now();
  all[safeGameId] = record;
  saveAllGameProgress(all);
  return { unlocked: true, record };
}

export function resetGameProgress(gameId?: string): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    if (!gameId) {
      storage.removeItem(GAME_PROGRESS_STORAGE_KEY);
      return;
    }
    const all = loadAllGameProgress();
    delete all[gameId];
    saveAllGameProgress(all);
  } catch {
    // Ignore storage errors
  }
}
