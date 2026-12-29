export type DialogueMode = 'modal' | 'comms';

export type DialogueMood =
  | 'neutral'
  | 'happy'
  | 'angry'
  | 'surprised'
  | 'sad'
  | 'determined';

export interface DialogueLine {
  speaker: string;
  text: string;
  portrait?: string;
  accentColor?: string;
  side?: 'left' | 'right';
  mood?: DialogueMood;
  /** 秒数。0 または未指定なら手動送り（comms モードは自動で 4.0 秒） */
  duration?: number;
}

export interface DialogueState {
  id: string;
  mode: DialogueMode;
  lines: DialogueLine[];
  startedAt: number;
}

export type GameRank = 'S' | 'A' | 'B' | 'C';

export interface GameAchievementDef {
  id: string;
  title: string;
  description: string;
  icon: string;
}

export interface GameResultStat {
  label: string;
  value: string | number;
}

export interface GameRankThresholds {
  s: number;
  a: number;
  b: number;
}

export interface GameResultPayload {
  gameId: string;
  title?: string;
  subtitle?: string;
  outcome: 'clear' | 'gameover';
  rank?: GameRank;
  score?: number;
  timeSeconds?: number;
  lowerTimeIsBetter?: boolean;
  stats?: GameResultStat[];
  achievements?: GameAchievementDef[];
  unlockedReward?: string;
  rankThresholds?: GameRankThresholds;
}

export interface AchievementToastPayload extends GameAchievementDef {
  gameId?: string;
  timestamp: number;
}

export const DIALOGUE_VAR_KEY = 'clarity_dialogue';
export const DIALOGUE_LAST_ID_VAR_KEY = 'clarity_dialogue_last_id';
export const GAME_ID_VAR_KEY = 'clarity_game_id';
export const RESULT_VAR_KEY = 'clarity_result';
export const ACHIEVEMENT_TOAST_VAR_KEY = 'clarity_achievement_toast';

export const RANK_ORDER: Record<GameRank, number> = {
  C: 1,
  B: 2,
  A: 3,
  S: 4,
};

const VALID_RANKS = new Set<GameRank>(['S', 'A', 'B', 'C']);
const VALID_MOODS = new Set<DialogueMood>([
  'neutral',
  'happy',
  'angry',
  'surprised',
  'sad',
  'determined',
]);

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function asNonEmptyString(val: unknown, fallback = ''): string {
  return typeof val === 'string' && val.trim().length > 0 ? val : fallback;
}

function asFiniteNumber(val: unknown): number | undefined {
  return typeof val === 'number' && Number.isFinite(val) ? val : undefined;
}

export function isGameRank(value: unknown): value is GameRank {
  return typeof value === 'string' && VALID_RANKS.has(value as GameRank);
}

export function compareGameRank(a: GameRank | null | undefined, b: GameRank | null | undefined): number {
  const va = a ? RANK_ORDER[a] : 0;
  const vb = b ? RANK_ORDER[b] : 0;
  return va - vb;
}

export function computeGameRank(
  score: number,
  thresholds: GameRankThresholds = { s: 1000, a: 700, b: 400 }
): GameRank {
  const s = Number.isFinite(score) ? score : 0;
  if (s >= thresholds.s) return 'S';
  if (s >= thresholds.a) return 'A';
  if (s >= thresholds.b) return 'B';
  return 'C';
}

export function formatProgressTime(seconds: number | null | undefined): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) {
    return '--:--.--';
  }
  const totalCentis = Math.round(seconds * 100);
  const mins = Math.floor(totalCentis / 6000);
  const secs = Math.floor((totalCentis % 6000) / 100);
  const centis = totalCentis % 100;
  return `${mins}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}

export function buildDialoguePayload(
  lines: readonly DialogueLine[],
  options: { id?: string; mode?: DialogueMode } = {}
): string {
  const cleanLines: DialogueLine[] = lines
    .filter((l) => l && typeof l.text === 'string' && l.text.trim().length > 0)
    .map((l) => ({
      speaker: asNonEmptyString(l.speaker, '???'),
      text: l.text,
      portrait: typeof l.portrait === 'string' ? l.portrait : undefined,
      accentColor: typeof l.accentColor === 'string' ? l.accentColor : '#38bdf8',
      side: l.side === 'right' ? 'right' : 'left',
      mood: l.mood && VALID_MOODS.has(l.mood) ? l.mood : 'neutral',
      duration:
        typeof l.duration === 'number' && Number.isFinite(l.duration) && l.duration >= 0
          ? l.duration
          : undefined,
    }));

  if (cleanLines.length === 0) return '';
  const state: DialogueState = {
    id: asNonEmptyString(options.id, `dlg_${Date.now()}`),
    mode: options.mode === 'comms' ? 'comms' : 'modal',
    lines: cleanLines,
    startedAt: Date.now(),
  };
  return JSON.stringify(state);
}

export function parseDialogueState(raw: unknown): DialogueState | null {
  if (typeof raw !== 'string' || raw.trim().length === 0) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!isPlainObject(parsed)) return null;
    const rawLines = parsed.lines;
    if (!Array.isArray(rawLines) || rawLines.length === 0) return null;

    const lines: DialogueLine[] = [];
    for (const item of rawLines) {
      if (!isPlainObject(item)) continue;
      const text = typeof item.text === 'string' ? item.text : '';
      if (!text.trim()) continue;
      const moodRaw = item.mood;
      lines.push({
        speaker: asNonEmptyString(item.speaker, '???'),
        text,
        portrait: typeof item.portrait === 'string' ? item.portrait : undefined,
        accentColor: typeof item.accentColor === 'string' ? item.accentColor : '#38bdf8',
        side: item.side === 'right' ? 'right' : 'left',
        mood:
          typeof moodRaw === 'string' && VALID_MOODS.has(moodRaw as DialogueMood)
            ? (moodRaw as DialogueMood)
            : 'neutral',
        duration: asFiniteNumber(item.duration),
      });
    }
    if (lines.length === 0) return null;

    return {
      id: asNonEmptyString(parsed.id, 'dlg'),
      mode: parsed.mode === 'comms' ? 'comms' : 'modal',
      lines,
      startedAt: asFiniteNumber(parsed.startedAt) ?? 0,
    };
  } catch {
    return null;
  }
}

export function buildResultPayload(payload: GameResultPayload): string {
  const safe: GameResultPayload = {
    gameId: asNonEmptyString(payload.gameId, 'default'),
    title: typeof payload.title === 'string' ? payload.title : undefined,
    subtitle: typeof payload.subtitle === 'string' ? payload.subtitle : undefined,
    outcome: payload.outcome === 'gameover' ? 'gameover' : 'clear',
    rank: isGameRank(payload.rank)
      ? payload.rank
      : payload.outcome === 'clear' && typeof payload.score === 'number'
        ? computeGameRank(payload.score, payload.rankThresholds)
        : undefined,
    score: asFiniteNumber(payload.score),
    timeSeconds: asFiniteNumber(payload.timeSeconds),
    lowerTimeIsBetter: payload.lowerTimeIsBetter !== false,
    stats: Array.isArray(payload.stats)
      ? payload.stats
          .filter((s) => s && typeof s.label === 'string')
          .map((s) => ({
            label: s.label,
            value: typeof s.value === 'number' || typeof s.value === 'string' ? s.value : String(s.value ?? ''),
          }))
      : undefined,
    achievements: Array.isArray(payload.achievements)
      ? payload.achievements
          .filter((a) => a && typeof a.id === 'string' && a.id.trim().length > 0)
          .map((a) => ({
            id: a.id.trim(),
            title: asNonEmptyString(a.title, a.id),
            description: typeof a.description === 'string' ? a.description : '',
            icon: asNonEmptyString(a.icon, '🏆'),
          }))
      : undefined,
    unlockedReward:
      typeof payload.unlockedReward === 'string' && payload.unlockedReward.trim().length > 0
        ? payload.unlockedReward.trim()
        : undefined,
    rankThresholds: payload.rankThresholds,
  };
  return JSON.stringify(safe);
}

export function parseResultPayload(raw: unknown): GameResultPayload | null {
  if (typeof raw !== 'string' || raw.trim().length === 0) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!isPlainObject(parsed)) return null;
    const gameId = asNonEmptyString(parsed.gameId, '');
    if (!gameId) return null;

    const outcome: 'clear' | 'gameover' = parsed.outcome === 'gameover' ? 'gameover' : 'clear';
    const score = asFiniteNumber(parsed.score);
    const timeSeconds = asFiniteNumber(parsed.timeSeconds);
    let rankThresholds: GameRankThresholds | undefined;
    if (isPlainObject(parsed.rankThresholds)) {
      const s = asFiniteNumber(parsed.rankThresholds.s);
      const a = asFiniteNumber(parsed.rankThresholds.a);
      const b = asFiniteNumber(parsed.rankThresholds.b);
      if (s !== undefined && a !== undefined && b !== undefined) {
        rankThresholds = { s, a, b };
      }
    }

    const stats: GameResultStat[] = [];
    if (Array.isArray(parsed.stats)) {
      for (const item of parsed.stats) {
        if (!isPlainObject(item) || typeof item.label !== 'string') continue;
        const val = item.value;
        if (typeof val === 'string' || (typeof val === 'number' && Number.isFinite(val))) {
          stats.push({ label: item.label, value: val });
        }
      }
    }

    const achievements: GameAchievementDef[] = [];
    if (Array.isArray(parsed.achievements)) {
      for (const item of parsed.achievements) {
        if (!isPlainObject(item)) continue;
        const id = asNonEmptyString(item.id, '');
        if (!id) continue;
        achievements.push({
          id,
          title: asNonEmptyString(item.title, id),
          description: typeof item.description === 'string' ? item.description : '',
          icon: asNonEmptyString(item.icon, '🏆'),
        });
      }
    }

    const rank = isGameRank(parsed.rank)
      ? parsed.rank
      : outcome === 'clear' && score !== undefined
        ? computeGameRank(score, rankThresholds)
        : undefined;

    return {
      gameId,
      title: typeof parsed.title === 'string' ? parsed.title : undefined,
      subtitle: typeof parsed.subtitle === 'string' ? parsed.subtitle : undefined,
      outcome,
      rank,
      score,
      timeSeconds,
      lowerTimeIsBetter: parsed.lowerTimeIsBetter !== false,
      stats: stats.length > 0 ? stats : undefined,
      achievements: achievements.length > 0 ? achievements : undefined,
      unlockedReward:
        typeof parsed.unlockedReward === 'string' && parsed.unlockedReward.trim().length > 0
          ? parsed.unlockedReward.trim()
          : undefined,
      rankThresholds,
    };
  } catch {
    return null;
  }
}

export function buildAchievementToastPayload(
  achievement: GameAchievementDef,
  gameId?: string
): string {
  const payload: AchievementToastPayload = {
    id: asNonEmptyString(achievement.id, 'ach'),
    title: asNonEmptyString(achievement.title, achievement.id),
    description: typeof achievement.description === 'string' ? achievement.description : '',
    icon: asNonEmptyString(achievement.icon, '🏆'),
    gameId: gameId && gameId.trim().length > 0 ? gameId.trim() : undefined,
    timestamp: Date.now(),
  };
  return JSON.stringify(payload);
}

export function parseAchievementToast(raw: unknown): AchievementToastPayload | null {
  if (typeof raw !== 'string' || raw.trim().length === 0) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!isPlainObject(parsed)) return null;
    const id = asNonEmptyString(parsed.id, '');
    if (!id) return null;
    return {
      id,
      title: asNonEmptyString(parsed.title, id),
      description: typeof parsed.description === 'string' ? parsed.description : '',
      icon: asNonEmptyString(parsed.icon, '🏆'),
      gameId: typeof parsed.gameId === 'string' ? parsed.gameId : undefined,
      timestamp: asFiniteNumber(parsed.timestamp) ?? 0,
    };
  } catch {
    return null;
  }
}
