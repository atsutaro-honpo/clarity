import type { SkyPreset, WorldEnvironment } from '../engine';

export interface BackgroundDesignConfig {
  id: string;
  name: string;
  skyPreset: SkyPreset;
  backgroundColor: string;
  fogEnabled: boolean;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  ambientIntensity: number;
  applyGroundColor: boolean;
  groundColor: string;
}

export const BACKGROUND_STORAGE_KEY = 'clarity_custom_backgrounds_v1';

export const SKY_PRESET_OPTIONS: ReadonlyArray<{
  value: SkyPreset;
  label: string;
  emoji: string;
}> = [
  { value: 'morning', label: '朝', emoji: '🌅' },
  { value: 'day', label: '昼', emoji: '☀️' },
  { value: 'sunset', label: '夕方', emoji: '🌇' },
  { value: 'night', label: '夜', emoji: '🌙' },
  { value: 'none', label: '単色', emoji: '🎨' },
];

export const BUILTIN_BACKGROUND_DESIGNS: readonly BackgroundDesignConfig[] = [
  {
    id: 'sunny-day',
    name: '快晴ブルー',
    skyPreset: 'day',
    backgroundColor: '#60a5fa',
    fogEnabled: true,
    fogColor: '#dbeafe',
    fogNear: 90,
    fogFar: 320,
    ambientIntensity: 0.9,
    applyGroundColor: true,
    groundColor: '#4ade80',
  },
  {
    id: 'soft-morning',
    name: '朝もや',
    skyPreset: 'morning',
    backgroundColor: '#fde68a',
    fogEnabled: true,
    fogColor: '#fed7aa',
    fogNear: 65,
    fogFar: 240,
    ambientIntensity: 0.78,
    applyGroundColor: true,
    groundColor: '#84cc16',
  },
  {
    id: 'golden-sunset',
    name: 'ゴールデン夕焼け',
    skyPreset: 'sunset',
    backgroundColor: '#fb923c',
    fogEnabled: true,
    fogColor: '#fdba74',
    fogNear: 55,
    fogFar: 210,
    ambientIntensity: 0.65,
    applyGroundColor: true,
    groundColor: '#65a30d',
  },
  {
    id: 'starry-night',
    name: '星空ナイト',
    skyPreset: 'night',
    backgroundColor: '#0f172a',
    fogEnabled: true,
    fogColor: '#1e293b',
    fogNear: 45,
    fogFar: 180,
    ambientIntensity: 0.42,
    applyGroundColor: true,
    groundColor: '#1e293b',
  },
  {
    id: 'mystic-mist',
    name: '幻想ミスト',
    skyPreset: 'none',
    backgroundColor: '#312e81',
    fogEnabled: true,
    fogColor: '#6366f1',
    fogNear: 20,
    fogFar: 95,
    ambientIntensity: 0.58,
    applyGroundColor: true,
    groundColor: '#334155',
  },
  {
    id: 'cyber-grid',
    name: 'サイバー空間',
    skyPreset: 'night',
    backgroundColor: '#090d16',
    fogEnabled: true,
    fogColor: '#0e7490',
    fogNear: 28,
    fogFar: 120,
    ambientIntensity: 0.5,
    applyGroundColor: true,
    groundColor: '#0f172a',
  },
];

function clampNum(v: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(v)) return fallback;
  return Math.max(min, Math.min(max, v));
}

function isSkyPreset(v: unknown): v is SkyPreset {
  return v === 'none' || v === 'morning' || v === 'day' || v === 'sunset' || v === 'night';
}

export function normalizeBackgroundDesign(
  input: Partial<BackgroundDesignConfig>
): BackgroundDesignConfig {
  const fogNear = Math.round(clampNum(Number(input.fogNear), 5, 300, 65));
  const fogFar = Math.round(clampNum(Number(input.fogFar), fogNear + 10, 600, 240));
  return {
    id: typeof input.id === 'string' && input.id.trim() ? input.id.trim() : `bg-${Date.now()}`,
    name: typeof input.name === 'string' && input.name.trim() ? input.name.trim() : 'My Sky',
    skyPreset: isSkyPreset(input.skyPreset) ? input.skyPreset : 'day',
    backgroundColor:
      typeof input.backgroundColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(input.backgroundColor)
        ? input.backgroundColor
        : '#60a5fa',
    fogEnabled: Boolean(input.fogEnabled),
    fogColor:
      typeof input.fogColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(input.fogColor)
        ? input.fogColor
        : '#dbeafe',
    fogNear,
    fogFar,
    ambientIntensity: Number(clampNum(Number(input.ambientIntensity), 0.1, 1.8, 0.85).toFixed(2)),
    applyGroundColor: Boolean(input.applyGroundColor),
    groundColor:
      typeof input.groundColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(input.groundColor)
        ? input.groundColor
        : '#4ade80',
  };
}

export function fromWorldEnvironment(
  env: WorldEnvironment,
  groundColor = '#4ade80'
): BackgroundDesignConfig {
  return normalizeBackgroundDesign({
    id: 'current',
    name: '現在の背景',
    skyPreset: env.skyPreset ?? 'none',
    backgroundColor: env.backgroundColor,
    fogEnabled: env.fogEnabled,
    fogColor: env.fogColor,
    fogNear: env.fogNear,
    fogFar: env.fogFar,
    ambientIntensity: env.ambientIntensity,
    applyGroundColor: false,
    groundColor,
  });
}

export function toWorldEnvironmentPatch(
  design: BackgroundDesignConfig
): Partial<WorldEnvironment> {
  return {
    skyPreset: design.skyPreset,
    backgroundColor: design.backgroundColor,
    fogEnabled: design.fogEnabled,
    fogColor: design.fogColor,
    fogNear: design.fogNear,
    fogFar: design.fogFar,
    ambientIntensity: design.ambientIntensity,
  };
}

export function loadCustomBackgroundDesigns(): BackgroundDesignConfig[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(BACKGROUND_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item === 'object')
      .map((item) => normalizeBackgroundDesign(item as Partial<BackgroundDesignConfig>))
      .slice(0, 12);
  } catch {
    return [];
  }
}

export function saveCustomBackgroundDesigns(list: readonly BackgroundDesignConfig[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BACKGROUND_STORAGE_KEY, JSON.stringify(list.slice(0, 12)));
  } catch {
    // ignore storage quota errors
  }
}
