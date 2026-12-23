export const AUTOSAVE_STORAGE_KEY = 'blocka_autosave_v1';
const MAX_AUTOSAVE_BYTES = 4 * 1024 * 1024;

export interface AutosaveRecord {
  savedAt: number;
  projectJson: string;
  activeTutorialId: string | null;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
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

export function saveAutosave(
  record: AutosaveRecord,
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  if (!storage) return false;
  try {
    const serialized = JSON.stringify(record);
    if (serialized.length > MAX_AUTOSAVE_BYTES) {
      return false;
    }
    storage.setItem(AUTOSAVE_STORAGE_KEY, serialized);
    return true;
  } catch {
    return false;
  }
}

export function loadAutosave(
  storage: StorageLike | null = getDefaultStorage()
): AutosaveRecord | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(AUTOSAVE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AutosaveRecord>;
    if (
      typeof parsed.savedAt !== 'number' ||
      !Number.isFinite(parsed.savedAt) ||
      typeof parsed.projectJson !== 'string' ||
      parsed.projectJson.length === 0
    ) {
      return null;
    }
    return {
      savedAt: parsed.savedAt,
      projectJson: parsed.projectJson,
      activeTutorialId:
        typeof parsed.activeTutorialId === 'string' ? parsed.activeTutorialId : null,
    };
  } catch {
    return null;
  }
}

export function clearAutosave(
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    storage.removeItem(AUTOSAVE_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function formatAutosaveTime(savedAt: number): string {
  const d = new Date(savedAt);
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
