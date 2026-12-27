import type { StorageLike } from './autosave';

export const USER_SETTINGS_STORAGE_KEY = 'clarity_user_settings_v1';

export interface UserSettings {
  /** マウス／タッチ視点感度倍率（0.25 .. 2.5、既定 1.0） */
  mouseSensitivity: number;
  /** FPS 視点の Y 軸反転（既定 false） */
  invertY: boolean;
  /** FPS 視野角 FOV（55 .. 100 度、既定 75） */
  fpsFov: number;
  /** マスター音量（0.0 .. 1.0、既定 0.8） */
  masterVolume: number;
  /** BGM 音量倍率（0.0 .. 1.0、既定 0.35） */
  bgmVolume: number;
  /** 効果音 (SE) 音量倍率（0.0 .. 1.0、既定 1.0） */
  sfxVolume: number;
}

export const DEFAULT_USER_SETTINGS: Readonly<UserSettings> = {
  mouseSensitivity: 1.0,
  invertY: false,
  fpsFov: 75,
  masterVolume: 0.8,
  bgmVolume: 0.35,
  sfxVolume: 1.0,
};

function clampFinite(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function clampUserSettings(partial: Partial<UserSettings>): UserSettings {
  return {
    mouseSensitivity: clampFinite(
      partial.mouseSensitivity,
      0.25,
      2.5,
      DEFAULT_USER_SETTINGS.mouseSensitivity
    ),
    invertY: typeof partial.invertY === 'boolean' ? partial.invertY : DEFAULT_USER_SETTINGS.invertY,
    fpsFov: Math.round(clampFinite(partial.fpsFov, 55, 100, DEFAULT_USER_SETTINGS.fpsFov)),
    masterVolume: clampFinite(partial.masterVolume, 0, 1, DEFAULT_USER_SETTINGS.masterVolume),
    bgmVolume: clampFinite(partial.bgmVolume, 0, 1, DEFAULT_USER_SETTINGS.bgmVolume),
    sfxVolume: clampFinite(partial.sfxVolume, 0, 1, DEFAULT_USER_SETTINGS.sfxVolume),
  };
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function loadUserSettings(
  storage: StorageLike | null = getDefaultStorage()
): UserSettings {
  if (!storage) return { ...DEFAULT_USER_SETTINGS };
  try {
    const raw = storage.getItem(USER_SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_USER_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<UserSettings> | null;
    if (!parsed || typeof parsed !== 'object') {
      return { ...DEFAULT_USER_SETTINGS };
    }
    return clampUserSettings(parsed);
  } catch {
    return { ...DEFAULT_USER_SETTINGS };
  }
}

export function saveUserSettings(
  settings: UserSettings,
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(USER_SETTINGS_STORAGE_KEY, JSON.stringify(clampUserSettings(settings)));
    return true;
  } catch {
    return false;
  }
}
