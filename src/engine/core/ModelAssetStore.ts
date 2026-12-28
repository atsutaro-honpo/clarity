export const MODEL_ASSET_URI_PREFIX = 'idb://model/';
const MODEL_LIBRARY_DB_NAME = 'clarity-imported-models-v1';
const MODEL_LIBRARY_DB_VERSION = 1;
const MODEL_LIBRARY_STORE = 'models';

export type ImportedModelFormat = 'vrm' | 'glb' | 'gltf';

export interface StoredModelAssetMeta {
  id: string;
  uri: string;
  name: string;
  fileName: string;
  format: ImportedModelFormat;
  sizeBytes: number;
  celShading: boolean;
  defaultScale: number;
  createdAt: number;
  thumbnailDataUrl?: string;
}

interface StoredModelAssetRecord extends StoredModelAssetMeta {
  buffer: ArrayBuffer;
}

const memoryFallbackStore = new Map<string, StoredModelAssetRecord>();
const changeListeners = new Set<() => void>();

function notifyModelLibraryChanged(): void {
  for (const listener of changeListeners) {
    try {
      listener();
    } catch {
      // ignore listener errors
    }
  }
}

export function onModelLibraryChange(listener: () => void): () => void {
  changeListeners.add(listener);
  return () => {
    changeListeners.delete(listener);
  };
}

export function isStoredModelAssetUri(url?: string | null): boolean {
  return typeof url === 'string' && url.startsWith(MODEL_ASSET_URI_PREFIX);
}

export function extractModelAssetId(uri: string): string | null {
  if (!isStoredModelAssetUri(uri)) return null;
  const id = uri.slice(MODEL_ASSET_URI_PREFIX.length).trim();
  return id.length > 0 ? id : null;
}

export function detectImportedModelFormat(fileName: string): ImportedModelFormat {
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith('.vrm')) return 'vrm';
  if (lower.endsWith('.gltf')) return 'gltf';
  return 'glb';
}

function generateModelId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `mdl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function stripBuffer(record: StoredModelAssetRecord): StoredModelAssetMeta {
  const { buffer: _buf, ...meta } = record;
  void _buf;
  return { ...meta };
}

function hasIndexedDb(): boolean {
  try {
    return typeof indexedDB !== 'undefined' && indexedDB !== null;
  } catch {
    return false;
  }
}

function openModelLibraryDb(): Promise<IDBDatabase | null> {
  if (!hasIndexedDb()) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(MODEL_LIBRARY_DB_NAME, MODEL_LIBRARY_DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(MODEL_LIBRARY_STORE)) {
          db.createObjectStore(MODEL_LIBRARY_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function cloneArrayBuffer(src: ArrayBuffer): ArrayBuffer {
  return src.slice(0);
}

/**
 * data: URL（base64 またはテキスト形式）を確実に ArrayBuffer へ変換する。
 * .vrm 等で MIME が空（data:;base64,...）になるブラウザでも破綻しない。
 */
export function parseModelDataUrlToBuffer(dataUrl: string): ArrayBuffer | null {
  if (!dataUrl.startsWith('data:')) return null;
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) return null;
  const header = dataUrl.slice(5, commaIdx);
  const payload = dataUrl.slice(commaIdx + 1);
  try {
    if (header.includes(';base64')) {
      const binary = atob(payload);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      return bytes.buffer;
    }
    const decoded = decodeURIComponent(payload);
    const bytes = new TextEncoder().encode(decoded);
    return bytes.buffer;
  } catch {
    return null;
  }
}

export async function saveModelAssetToLibrary(input: {
  name: string;
  fileName: string;
  buffer: ArrayBuffer;
  celShading?: boolean;
  defaultScale?: number;
  thumbnailDataUrl?: string;
}): Promise<StoredModelAssetMeta> {
  const id = generateModelId();
  const cleanName =
    input.name.trim() ||
    input.fileName.replace(/\.(vrm|glb|gltf)$/i, '').trim() ||
    'Imported Model';
  const record: StoredModelAssetRecord = {
    id,
    uri: `${MODEL_ASSET_URI_PREFIX}${id}`,
    name: cleanName,
    fileName: input.fileName || `${cleanName}.glb`,
    format: detectImportedModelFormat(input.fileName || cleanName),
    sizeBytes: input.buffer.byteLength,
    celShading: input.celShading ?? true,
    defaultScale: input.defaultScale ?? 1.0,
    createdAt: Date.now(),
    thumbnailDataUrl: input.thumbnailDataUrl,
    buffer: cloneArrayBuffer(input.buffer),
  };

  memoryFallbackStore.set(id, record);

  const db = await openModelLibraryDb();
  if (db) {
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(MODEL_LIBRARY_STORE, 'readwrite');
        tx.objectStore(MODEL_LIBRARY_STORE).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });
    } catch {
      // IndexedDB 書き込み失敗時もメモリキャッシュで当セッション内は利用可能
    } finally {
      db.close();
    }
  }

  notifyModelLibraryChanged();
  return stripBuffer(record);
}

export async function listModelAssetsInLibrary(): Promise<StoredModelAssetMeta[]> {
  const merged = new Map<string, StoredModelAssetMeta>();

  const db = await openModelLibraryDb();
  if (db) {
    try {
      const records = await new Promise<StoredModelAssetRecord[]>((resolve, reject) => {
        const tx = db.transaction(MODEL_LIBRARY_STORE, 'readonly');
        const req = tx.objectStore(MODEL_LIBRARY_STORE).getAll();
        req.onsuccess = () => resolve((req.result as StoredModelAssetRecord[]) ?? []);
        req.onerror = () => reject(req.error);
      });
      for (const rec of records) {
        if (rec && typeof rec.id === 'string') {
          merged.set(rec.id, stripBuffer(rec));
        }
      }
    } catch {
      // ignore IndexedDB read failure and use memory fallback
    } finally {
      db.close();
    }
  }

  for (const [id, rec] of memoryFallbackStore.entries()) {
    if (!merged.has(id)) {
      merged.set(id, stripBuffer(rec));
    }
  }

  return Array.from(merged.values()).sort((a, b) => b.createdAt - a.createdAt);
}

export async function loadModelAssetBuffer(uriOrId: string): Promise<ArrayBuffer | null> {
  const id = isStoredModelAssetUri(uriOrId) ? extractModelAssetId(uriOrId) : uriOrId;
  if (!id) return null;

  const mem = memoryFallbackStore.get(id);
  if (mem) {
    return cloneArrayBuffer(mem.buffer);
  }

  const db = await openModelLibraryDb();
  if (!db) return null;
  try {
    const rec = await new Promise<StoredModelAssetRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(MODEL_LIBRARY_STORE, 'readonly');
      const req = tx.objectStore(MODEL_LIBRARY_STORE).get(id);
      req.onsuccess = () => resolve(req.result as StoredModelAssetRecord | undefined);
      req.onerror = () => reject(req.error);
    });
    if (rec && rec.buffer instanceof ArrayBuffer) {
      memoryFallbackStore.set(id, rec);
      return cloneArrayBuffer(rec.buffer);
    }
    return null;
  } catch {
    return null;
  } finally {
    db.close();
  }
}

export async function updateModelAssetMeta(
  id: string,
  patch: Partial<Pick<StoredModelAssetMeta, 'name' | 'celShading' | 'defaultScale' | 'thumbnailDataUrl'>>
): Promise<StoredModelAssetMeta | null> {
  let existing = memoryFallbackStore.get(id);
  const db = await openModelLibraryDb();

  if (!existing && db) {
    try {
      existing = await new Promise<StoredModelAssetRecord | undefined>((resolve, reject) => {
        const tx = db.transaction(MODEL_LIBRARY_STORE, 'readonly');
        const req = tx.objectStore(MODEL_LIBRARY_STORE).get(id);
        req.onsuccess = () => resolve(req.result as StoredModelAssetRecord | undefined);
        req.onerror = () => reject(req.error);
      });
    } catch {
      // ignore
    }
  }

  if (!existing) {
    db?.close();
    return null;
  }

  const updated: StoredModelAssetRecord = {
    ...existing,
    ...(patch.name !== undefined ? { name: patch.name } : {}),
    ...(patch.celShading !== undefined ? { celShading: patch.celShading } : {}),
    ...(patch.defaultScale !== undefined ? { defaultScale: patch.defaultScale } : {}),
    ...(patch.thumbnailDataUrl !== undefined ? { thumbnailDataUrl: patch.thumbnailDataUrl } : {}),
  };

  memoryFallbackStore.set(id, updated);

  if (db) {
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(MODEL_LIBRARY_STORE, 'readwrite');
        tx.objectStore(MODEL_LIBRARY_STORE).put(updated);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });
    } catch {
      // ignore
    } finally {
      db.close();
    }
  }

  notifyModelLibraryChanged();
  return stripBuffer(updated);
}

export async function deleteModelAssetFromLibrary(id: string): Promise<void> {
  memoryFallbackStore.delete(id);

  const db = await openModelLibraryDb();
  if (db) {
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(MODEL_LIBRARY_STORE, 'readwrite');
        tx.objectStore(MODEL_LIBRARY_STORE).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });
    } catch {
      // ignore
    } finally {
      db.close();
    }
  }

  notifyModelLibraryChanged();
}

export function clearMemoryModelAssetCache(): void {
  memoryFallbackStore.clear();
}
