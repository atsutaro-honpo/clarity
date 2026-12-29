import { diffScenes, type SceneDiffReport } from './aiEducation';
import type { GameEngine } from './Engine';
import type { SceneJSON } from './Scene';
import { diagnoseScene } from './sceneSchema';

export interface SceneCheckpointMeta {
  name: string;
  note?: string;
  savedAt: number;
  entityCount: number;
  uiWidgetCount: number;
  variableCount: number;
  errorCount: number;
  warningCount: number;
}

interface StoredSceneCheckpoint extends SceneCheckpointMeta {
  scene: SceneJSON;
}

export interface CheckpointCompareResult {
  from: SceneCheckpointMeta;
  to: SceneCheckpointMeta;
  diff: SceneDiffReport;
  entityCountDelta: number;
  errorCountDelta: number;
  warningCountDelta: number;
  variableDiff: {
    added: string[];
    removed: string[];
    changed: Array<{ key: string; before: unknown; after: unknown }>;
  };
}

const MAX_CHECKPOINTS = 12;
const checkpointStores = new WeakMap<GameEngine, Map<string, StoredSceneCheckpoint>>();

function getStore(engine: GameEngine): Map<string, StoredSceneCheckpoint> {
  let store = checkpointStores.get(engine);
  if (!store) {
    store = new Map();
    checkpointStores.set(engine, store);
  }
  return store;
}

function toMeta(cp: StoredSceneCheckpoint): SceneCheckpointMeta {
  return {
    name: cp.name,
    ...(cp.note ? { note: cp.note } : {}),
    savedAt: cp.savedAt,
    entityCount: cp.entityCount,
    uiWidgetCount: cp.uiWidgetCount,
    variableCount: cp.variableCount,
    errorCount: cp.errorCount,
    warningCount: cp.warningCount,
  };
}

function snapshotMeta(name: string, scene: SceneJSON, note?: string): SceneCheckpointMeta {
  const diag = diagnoseScene(scene, { checkPythonSafety: true });
  return {
    name,
    ...(note ? { note } : {}),
    savedAt: Date.now(),
    entityCount: scene.entities.length,
    uiWidgetCount: scene.uiWidgets?.length ?? 0,
    variableCount: Object.keys(scene.variables ?? {}).length,
    errorCount: diag.errors.length,
    warningCount: diag.warnings.length + diag.diagnostics.length,
  };
}

export function saveSceneCheckpoint(
  engine: GameEngine,
  name: string,
  note?: string
): { ok: true; checkpoint: SceneCheckpointMeta; totalCheckpoints: number } | { ok: false; error: string } {
  const key = name.trim();
  if (!key) {
    return { ok: false, error: 'チェックポイント名（name）は空でない文字列で指定してください。' };
  }
  if (key.length > 64) {
    return { ok: false, error: 'チェックポイント名は 64 文字以内にしてください。' };
  }
  const store = getStore(engine);
  if (!store.has(key) && store.size >= MAX_CHECKPOINTS) {
    const oldestKey = store.keys().next().value;
    if (oldestKey !== undefined) store.delete(oldestKey);
  }
  const sceneJson = structuredClone(engine.scene.toJSON());
  const meta = snapshotMeta(key, sceneJson, note?.trim() || undefined);
  const stored: StoredSceneCheckpoint = { ...meta, scene: sceneJson };
  store.set(key, stored);
  return {
    ok: true,
    checkpoint: meta,
    totalCheckpoints: store.size,
  };
}

export function listSceneCheckpoints(engine: GameEngine): SceneCheckpointMeta[] {
  return Array.from(getStore(engine).values()).map(toMeta);
}

export async function restoreSceneCheckpoint(
  engine: GameEngine,
  name: string
): Promise<{ ok: true; checkpoint: SceneCheckpointMeta } | { ok: false; error: string }> {
  const key = name.trim();
  const stored = getStore(engine).get(key);
  if (!stored) {
    return { ok: false, error: `チェックポイントが見つかりません: "${key}"` };
  }
  await engine.runAtomicBatch(() => {
    engine.scene.fromJSON(structuredClone(stored.scene));
  });
  return { ok: true, checkpoint: toMeta(stored) };
}

export function deleteSceneCheckpoint(
  engine: GameEngine,
  name: string
): { ok: true; deleted: string; remaining: number } | { ok: false; error: string } {
  const key = name.trim();
  const store = getStore(engine);
  if (!store.delete(key)) {
    return { ok: false, error: `チェックポイントが見つかりません: "${key}"` };
  }
  return { ok: true, deleted: key, remaining: store.size };
}

export function compareSceneCheckpoints(
  engine: GameEngine,
  fromName: string,
  toName?: string
): { ok: true; comparison: CheckpointCompareResult } | { ok: false; error: string } {
  const store = getStore(engine);
  const fromStored = store.get(fromName.trim());
  if (!fromStored) {
    return { ok: false, error: `比較元チェックポイントが見つかりません: "${fromName}"` };
  }

  let toJson: SceneJSON;
  let targetMeta: SceneCheckpointMeta;
  if (toName && toName.trim()) {
    const toStored = store.get(toName.trim());
    if (!toStored) {
      return { ok: false, error: `比較先チェックポイントが見つかりません: "${toName}"` };
    }
    toJson = toStored.scene;
    targetMeta = toMeta(toStored);
  } else {
    toJson = engine.scene.toJSON();
    targetMeta = snapshotMeta('(current)', toJson);
  }

  const diff = diffScenes(fromStored.scene, toJson);
  const beforeVars = fromStored.scene.variables ?? {};
  const afterVars = toJson.variables ?? {};
  const allVarKeys = Array.from(new Set([...Object.keys(beforeVars), ...Object.keys(afterVars)]));
  const added: string[] = [];
  const removed: string[] = [];
  const changed: Array<{ key: string; before: unknown; after: unknown }> = [];
  for (const k of allVarKeys) {
    const inBefore = k in beforeVars;
    const inAfter = k in afterVars;
    if (!inBefore && inAfter) added.push(k);
    else if (inBefore && !inAfter) removed.push(k);
    else if (beforeVars[k] !== afterVars[k]) {
      changed.push({ key: k, before: beforeVars[k], after: afterVars[k] });
    }
  }

  return {
    ok: true,
    comparison: {
      from: toMeta(fromStored),
      to: targetMeta,
      diff,
      entityCountDelta: targetMeta.entityCount - fromStored.entityCount,
      errorCountDelta: targetMeta.errorCount - fromStored.errorCount,
      warningCountDelta: targetMeta.warningCount - fromStored.warningCount,
      variableDiff: { added, removed, changed },
    },
  };
}
