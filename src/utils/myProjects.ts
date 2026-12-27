import type { StorageLike } from './autosave';

export const MY_PROJECTS_STORAGE_KEY = 'clarity_my_projects_v1';
const MY_PROJECTS_DB_NAME = 'clarity_my_projects_db_v1';
const MY_PROJECTS_STORE_NAME = 'projects';
const MY_PROJECTS_DB_VERSION = 1;

export interface SavedProjectMeta {
  id: string;
  name: string;
  savedAt: number;
  updatedAt: number;
  entityCount: number;
  sourceTutorialId: string | null;
  thumbnailDataUrl: string | null;
}

export interface SavedProjectRecord extends SavedProjectMeta {
  projectJson: string;
}

export interface SaveMyProjectInput {
  id?: string;
  name: string;
  projectJson: string;
  entityCount: number;
  sourceTutorialId: string | null;
  thumbnailDataUrl: string | null;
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

function canUseIndexedDB(storageOverride?: StorageLike | null): boolean {
  if (storageOverride !== undefined) return false;
  try {
    return typeof indexedDB !== 'undefined' && indexedDB !== null;
  } catch {
    return false;
  }
}

function openProjectsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(MY_PROJECTS_DB_NAME, MY_PROJECTS_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(MY_PROJECTS_STORE_NAME)) {
        db.createObjectStore(MY_PROJECTS_STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

function sortByUpdatedDesc(records: SavedProjectRecord[]): SavedProjectRecord[] {
  return [...records].sort((a, b) => b.updatedAt - a.updatedAt);
}

function normalizeRecord(raw: unknown): SavedProjectRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<SavedProjectRecord>;
  if (
    typeof r.id !== 'string' ||
    !r.id ||
    typeof r.name !== 'string' ||
    typeof r.projectJson !== 'string' ||
    typeof r.savedAt !== 'number' ||
    !Number.isFinite(r.savedAt) ||
    typeof r.updatedAt !== 'number' ||
    !Number.isFinite(r.updatedAt)
  ) {
    return null;
  }
  return {
    id: r.id,
    name: r.name,
    savedAt: r.savedAt,
    updatedAt: r.updatedAt,
    entityCount:
      typeof r.entityCount === 'number' && Number.isFinite(r.entityCount)
        ? Math.max(0, Math.round(r.entityCount))
        : 0,
    sourceTutorialId: typeof r.sourceTutorialId === 'string' ? r.sourceTutorialId : null,
    thumbnailDataUrl: typeof r.thumbnailDataUrl === 'string' ? r.thumbnailDataUrl : null,
    projectJson: r.projectJson,
  };
}

function readFromStorage(storage: StorageLike | null): SavedProjectRecord[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(MY_PROJECTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const records: SavedProjectRecord[] = [];
    for (const item of parsed) {
      const normalized = normalizeRecord(item);
      if (normalized) records.push(normalized);
    }
    return sortByUpdatedDesc(records);
  } catch {
    return [];
  }
}

function writeToStorage(storage: StorageLike | null, records: SavedProjectRecord[]): void {
  if (!storage) return;
  try {
    storage.setItem(MY_PROJECTS_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export async function createCompactThumbnail(
  rawDataUrl: string | null,
  maxWidth = 320,
  maxHeight = 180
): Promise<string | null> {
  if (!rawDataUrl) return null;
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return rawDataUrl;
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = maxWidth;
        canvas.height = maxHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        const srcW = img.naturalWidth || img.width || maxWidth;
        const srcH = img.naturalHeight || img.height || maxHeight;
        const srcAspect = srcW / srcH;
        const dstAspect = maxWidth / maxHeight;
        let sx = 0;
        let sy = 0;
        let sw = srcW;
        let sh = srcH;
        if (srcAspect > dstAspect) {
          sw = srcH * dstAspect;
          sx = (srcW - sw) * 0.5;
        } else if (srcAspect < dstAspect) {
          sh = srcW / dstAspect;
          sy = (srcH - sh) * 0.5;
        }
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, maxWidth, maxHeight);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      } catch {
        resolve(rawDataUrl);
      }
    };
    img.onerror = () => resolve(null);
    img.src = rawDataUrl;
  });
}

export async function listMyProjects(
  storage?: StorageLike | null
): Promise<SavedProjectRecord[]> {
  if (canUseIndexedDB(storage)) {
    try {
      const db = await openProjectsDb();
      const records = await new Promise<SavedProjectRecord[]>((resolve, reject) => {
        const tx = db.transaction(MY_PROJECTS_STORE_NAME, 'readonly');
        const store = tx.objectStore(MY_PROJECTS_STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => {
          const out: SavedProjectRecord[] = [];
          for (const item of Array.isArray(req.result) ? req.result : []) {
            const normalized = normalizeRecord(item);
            if (normalized) out.push(normalized);
          }
          resolve(sortByUpdatedDesc(out));
        };
        req.onerror = () => reject(req.error ?? new Error('Failed to list projects'));
        tx.oncomplete = () => db.close();
      });
      return records;
    } catch {
      // Fallback to localStorage below
    }
  }
  const target = storage === undefined ? getDefaultStorage() : storage;
  return readFromStorage(target);
}

async function putRecord(
  record: SavedProjectRecord,
  storage?: StorageLike | null
): Promise<SavedProjectRecord> {
  if (canUseIndexedDB(storage)) {
    try {
      const db = await openProjectsDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(MY_PROJECTS_STORE_NAME, 'readwrite');
        const store = tx.objectStore(MY_PROJECTS_STORE_NAME);
        const req = store.put(record);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error ?? new Error('Failed to save project'));
        tx.oncomplete = () => db.close();
      });
      return record;
    } catch {
      // Fallback to localStorage below
    }
  }
  const target = storage === undefined ? getDefaultStorage() : storage;
  const current = readFromStorage(target);
  const idx = current.findIndex((r) => r.id === record.id);
  const next = idx >= 0 ? current.map((r) => (r.id === record.id ? record : r)) : [record, ...current];
  writeToStorage(target, sortByUpdatedDesc(next));
  return record;
}

async function getRecord(
  id: string,
  storage?: StorageLike | null
): Promise<SavedProjectRecord | null> {
  const all = await listMyProjects(storage);
  return all.find((r) => r.id === id) ?? null;
}

export async function saveMyProject(
  input: SaveMyProjectInput,
  storage?: StorageLike | null
): Promise<SavedProjectRecord> {
  const now = Date.now();
  const cleanName = input.name.trim() || 'マイワールド';
  const existing = input.id ? await getRecord(input.id, storage) : null;
  const id =
    existing?.id ??
    `proj_${now}_${Math.random().toString(36).slice(2, 7)}`;
  const record: SavedProjectRecord = {
    id,
    name: cleanName,
    savedAt: existing?.savedAt ?? now,
    updatedAt: Math.max(now, (existing?.updatedAt ?? 0) + 1),
    entityCount: Math.max(0, Math.round(input.entityCount)),
    sourceTutorialId: input.sourceTutorialId,
    thumbnailDataUrl: input.thumbnailDataUrl ?? existing?.thumbnailDataUrl ?? null,
    projectJson: input.projectJson,
  };
  return putRecord(record, storage);
}

export async function renameMyProject(
  id: string,
  nextName: string,
  storage?: StorageLike | null
): Promise<SavedProjectRecord | null> {
  const existing = await getRecord(id, storage);
  if (!existing) return null;
  const cleanName = nextName.trim() || existing.name;
  const updated: SavedProjectRecord = {
    ...existing,
    name: cleanName,
    updatedAt: Math.max(Date.now(), existing.updatedAt + 1),
  };
  return putRecord(updated, storage);
}

export async function duplicateMyProject(
  id: string,
  storage?: StorageLike | null
): Promise<SavedProjectRecord | null> {
  const existing = await getRecord(id, storage);
  if (!existing) return null;
  const now = Date.now();
  const copy: SavedProjectRecord = {
    ...existing,
    id: `proj_${now}_${Math.random().toString(36).slice(2, 7)}`,
    name: `${existing.name} (コピー)`,
    savedAt: now,
    updatedAt: Math.max(now, existing.updatedAt + 1),
  };
  return putRecord(copy, storage);
}

export async function deleteMyProject(
  id: string,
  storage?: StorageLike | null
): Promise<boolean> {
  if (canUseIndexedDB(storage)) {
    try {
      const db = await openProjectsDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(MY_PROJECTS_STORE_NAME, 'readwrite');
        const store = tx.objectStore(MY_PROJECTS_STORE_NAME);
        const req = store.delete(id);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error ?? new Error('Failed to delete project'));
        tx.oncomplete = () => db.close();
      });
      return true;
    } catch {
      // Fallback to localStorage below
    }
  }
  const target = storage === undefined ? getDefaultStorage() : storage;
  const current = readFromStorage(target);
  const next = current.filter((r) => r.id !== id);
  if (next.length === current.length) return false;
  writeToStorage(target, next);
  return true;
}
