import type { SoundManager } from '../../audio/SoundManager';
import type { ParticleSystem } from '../../fx/ParticleSystem';
import type { CollisionEvent } from '../../physics/Collision';
import { applyDamage, type ApplyDamageOptions } from '../behaviors/health';
import {
  createEntity,
  type CreateEntityOptions,
  type Entity,
  type Transform,
} from '../Entity';
import type { ConsoleLogLevel, GameContext, HudState } from '../GameContext';
import type { VariableValue, WorldEnvironment } from '../Scene';
import type {
  PythonApiDiagnosticResult,
  PythonSafetyResult,
  PythonSyntaxCheckResult,
  ScriptBehavior,
} from '../ScriptRuntime';
import { normalizeTerrainConfig, type NormalizedTerrainConfig } from '../Terrain';

export interface WorkerScriptAnalysisItem {
  key: string;
  code: string;
}

export interface WorkerScriptAnalysisEntry {
  key: string;
  syntax: PythonSyntaxCheckResult;
  safety: PythonSafetyResult;
  apiDiag: PythonApiDiagnosticResult;
}

export interface WorkerRenderableSnapshot {
  type: string;
  color: string;
  visible: boolean;
  emissive?: string;
  emissiveIntensity?: number;
  opacity?: number;
  metalness?: number;
  roughness?: number;
  visualPreset?: string;
  blockPreset?: string;
  castShadow?: boolean;
  receiveShadow?: boolean;
  modelUrl?: string;
  textureUrl?: string;
}

export interface WorkerEntitySnapshot {
  id: string;
  name: string;
  tag: string;
  parentId?: string | null;
  colliderShape?: string;
  renderType?: string;
  terrain?: NormalizedTerrainConfig | null;
  isStatic: boolean;
  isTrigger: boolean;
  vx: number;
  vy: number;
  vz: number;
  grounded: boolean;
  gravityScale: number;
  transform: Transform;
  color: string;
  visible: boolean;
  renderable?: WorkerRenderableSnapshot;
  components: Record<string, unknown>;
}

export interface WorkerInputSnapshot {
  downKeys: string[];
  pressedKeys: string[];
  releasedKeys: string[];
  axes: Record<string, number>;
}

export interface WorkerCollisionSnapshot {
  aId: string;
  bId: string;
  normalX: number;
  normalY: number;
  normalZ: number;
  penetration: number;
  isTrigger: boolean;
}

export interface WorkerScriptTarget {
  entityId: string;
  code: string;
}

export interface WorkerWorldSnapshot {
  dt: number;
  resetBeforeStep?: boolean;
  incremental?: boolean;
  removedEntityIds?: string[];
  entities: WorkerEntitySnapshot[];
  hud: HudState;
  variables: Record<string, VariableValue>;
  environment: WorldEnvironment;
  cameraYaw: number;
  cameraAimRay?: {
    origin: { x: number; y: number; z: number };
    direction: { x: number; y: number; z: number };
  } | null;
  input: WorkerInputSnapshot;
  collisions: WorkerCollisionSnapshot[];
  targets: WorkerScriptTarget[];
}

export interface WorkerEntityMutation {
  name?: string;
  tag?: string;
  isStatic?: boolean;
  isTrigger?: boolean;
  physicsDirty?: boolean;
  vx?: number;
  vy?: number;
  vz?: number;
  gravityScale?: number;
  transform?: Partial<Transform>;
  color?: string;
  visible?: boolean;
  renderable?: Record<string, unknown>;
  components?: Record<string, unknown>;
}

export interface WorkerDamageCall {
  targetId: string;
  amount: number;
  attackerTeam: string;
  opts?: ApplyDamageOptions;
}

export interface WorkerSoundCall {
  method:
    | 'play_jump'
    | 'play_coin'
    | 'play_hit'
    | 'play_clear'
    | 'play_gameover'
    | 'play_bounce'
    | 'play_tone'
    | 'play_spatial_tone'
    | 'play_bgm'
    | 'stop_bgm'
    | 'set_bgm_tempo'
    | 'set_master_volume';
  args: unknown[];
}

export interface WorkerCameraCall {
  method: 'shake' | 'target' | 'pose' | 'mode';
  args: unknown[];
}

export interface WorkerScriptStepResult {
  entityUpdates: Record<string, WorkerEntityMutation>;
  spawnedEntities: CreateEntityOptions[];
  removedEntityIds: string[];
  damageCalls?: WorkerDamageCall[];
  loadLevelCall?: { target: string; carryVariables: boolean } | null;
  recordHistoryCount?: number;
  hudPatch: Partial<HudState> | null;
  variableUpdates: Record<string, VariableValue>;
  environmentPatch: Partial<WorldEnvironment> | null;
  soundCalls: WorkerSoundCall[];
  particleEmits: Array<Record<string, unknown>>;
  cameraCalls: WorkerCameraCall[];
  logs: Array<{ level: ConsoleLogLevel; message: string; source: string; entityId: string }>;
  scriptErrors: Record<string, string | null>;
  durationMs: number;
}

export type PythonWorkerRequest =
  | { id: number; type: 'init'; indexURL: string | null }
  | { id: number; type: 'validate_syntax'; code: string }
  | { id: number; type: 'validate_safety'; code: string }
  | { id: number; type: 'diagnose_api'; code: string }
  | { id: number; type: 'analyze_batch'; items: WorkerScriptAnalysisItem[] }
  | { id: number; type: 'reset_scripts' }
  | { id: number; type: 'step_scripts'; snapshot: WorkerWorldSnapshot };

export type PythonWorkerRequestPayload =
  PythonWorkerRequest extends infer R
    ? R extends { id: number }
      ? Omit<R, 'id'>
      : never
    : never;

export type PythonWorkerResponse =
  | { id: number; ok: true; data: unknown }
  | { id: number; ok: false; error: string };

function safeCloneComponents(components: Record<string, unknown>): Record<string, unknown> {
  const keys = Object.keys(components);
  if (keys.length === 0) return {};
  if (keys.length === 1 && keys[0] === 'script') return {};
  const out: Record<string, unknown> = {};
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (k === 'script') continue;
    try {
      out[k] = JSON.parse(JSON.stringify(components[k]));
    } catch {
      // skip non-serializable fields
    }
  }
  return out;
}

function buildRenderableSnapshot(e: Entity): WorkerRenderableSnapshot {
  const r = e.renderable;
  const out: WorkerRenderableSnapshot = {
    type: r.type,
    color: r.color,
    visible: r.visible !== false,
  };
  if (r.emissive !== undefined) out.emissive = r.emissive;
  if (r.emissiveIntensity !== undefined) out.emissiveIntensity = r.emissiveIntensity;
  if (r.opacity !== undefined) out.opacity = r.opacity;
  if (r.metalness !== undefined) out.metalness = r.metalness;
  if (r.roughness !== undefined) out.roughness = r.roughness;
  if (r.visualPreset !== undefined) out.visualPreset = r.visualPreset;
  if (r.blockPreset !== undefined) out.blockPreset = r.blockPreset;
  if (r.castShadow !== undefined) out.castShadow = r.castShadow;
  if (r.receiveShadow !== undefined) out.receiveShadow = r.receiveShadow;
  if (r.modelUrl !== undefined) out.modelUrl = r.modelUrl;
  if (r.textureUrl !== undefined) out.textureUrl = r.textureUrl;
  return out;
}

function buildEntitySnapshot(e: Entity): WorkerEntitySnapshot {
  const renderable = buildRenderableSnapshot(e);
  return {
    id: e.id,
    name: e.name,
    tag: e.tag,
    parentId: e.parentId ?? null,
    colliderShape: e.colliderShape ?? 'box',
    renderType: rTypeOf(renderable),
    terrain: e.renderable.type === 'terrain3d' ? normalizeTerrainConfig(e.renderable.terrain) : null,
    isStatic: Boolean(e.isStatic),
    isTrigger: Boolean(e.isTrigger),
    vx: Number.isFinite(e.vx) ? e.vx : 0,
    vy: Number.isFinite(e.vy) ? e.vy : 0,
    vz: Number.isFinite(e.vz) ? e.vz : 0,
    grounded: Boolean(e.grounded),
    gravityScale: Number.isFinite(e.gravityScale) ? e.gravityScale : 1,
    transform: { ...e.transform },
    color: renderable.color,
    visible: renderable.visible,
    renderable,
    components: safeCloneComponents(e.components as Record<string, unknown>),
  };
}

function rTypeOf(r: WorkerRenderableSnapshot): string {
  return r.type;
}

function hasNonScriptComponents(e: Entity): boolean {
  const comp = e.components as Record<string, unknown>;
  for (const k in comp) {
    if (k !== 'script' && comp[k] !== undefined) return true;
  }
  return false;
}

function computeStaticEntitySignature(e: Entity): string {
  const t = e.transform;
  const r = e.renderable;
  return [
    e.name,
    e.tag,
    e.parentId ?? '',
    e.colliderShape ?? 'box',
    e.isStatic ? 1 : 0,
    e.isTrigger ? 1 : 0,
    t.x,
    t.y,
    t.z,
    t.rotationX,
    t.rotationY,
    t.rotationZ,
    t.scaleX,
    t.scaleY,
    t.scaleZ,
    t.width,
    t.height,
    t.depth,
    r.type,
    r.color,
    r.visible !== false ? 1 : 0,
    r.emissive ?? '',
    r.emissiveIntensity ?? '',
    r.opacity ?? '',
    r.visualPreset ?? '',
    r.blockPreset ?? '',
  ].join('|');
}

/**
 * 静的エンティティ（例: BlockaCraft の 7,000 個超ボクセル）の毎フレーム再シリアライズを省く
 * 差分トラッカー。初回は全エンティティを送信し、2フレーム目以降は変更・追加・削除分のみ送信する。
 */
export class WorkerSnapshotTracker {
  private initialized = false;
  private readonly knownIds = new Set<string>();
  private readonly staticSignatures = new Map<string, string>();

  reset(): void {
    this.initialized = false;
    this.knownIds.clear();
    this.staticSignatures.clear();
  }

  isInitialized(): boolean {
    return this.initialized;
  }

  collect(allEntities: readonly Entity[]): {
    incremental: boolean;
    entities: WorkerEntitySnapshot[];
    removedEntityIds: string[];
  } {
    if (!this.initialized) {
      this.initialized = true;
      this.knownIds.clear();
      this.staticSignatures.clear();
      const entities: WorkerEntitySnapshot[] = new Array(allEntities.length);
      for (let i = 0; i < allEntities.length; i++) {
        const e = allEntities[i];
        entities[i] = buildEntitySnapshot(e);
        this.knownIds.add(e.id);
        if (e.isStatic && !hasNonScriptComponents(e) && e.renderable.type !== 'terrain3d') {
          this.staticSignatures.set(e.id, computeStaticEntitySignature(e));
        }
      }
      return { incremental: false, entities, removedEntityIds: [] };
    }

    const currentIds = new Set<string>();
    const changed: WorkerEntitySnapshot[] = [];
    for (let i = 0; i < allEntities.length; i++) {
      const e = allEntities[i];
      currentIds.add(e.id);
      const isSimpleStatic =
        e.isStatic && !hasNonScriptComponents(e) && e.renderable.type !== 'terrain3d';
      if (isSimpleStatic) {
        const sig = computeStaticEntitySignature(e);
        if (this.knownIds.has(e.id) && this.staticSignatures.get(e.id) === sig) {
          continue;
        }
        this.staticSignatures.set(e.id, sig);
        this.knownIds.add(e.id);
        changed.push(buildEntitySnapshot(e));
      } else {
        this.staticSignatures.delete(e.id);
        this.knownIds.add(e.id);
        changed.push(buildEntitySnapshot(e));
      }
    }

    const removedEntityIds: string[] = [];
    for (const prevId of this.knownIds) {
      if (!currentIds.has(prevId)) {
        removedEntityIds.push(prevId);
        this.knownIds.delete(prevId);
        this.staticSignatures.delete(prevId);
      }
    }

    return { incremental: true, entities: changed, removedEntityIds };
  }
}

export interface BuildWorkerWorldSnapshotOptions {
  tracker?: WorkerSnapshotTracker;
  resetBeforeStep?: boolean;
  extraPressedKeys?: ReadonlySet<string>;
  extraReleasedKeys?: ReadonlySet<string>;
  extraCollisions?: readonly WorkerCollisionSnapshot[];
}

/**
 * メインスレッドの GameContext / Scene / Input / Collisions から、
 * Pyodide WebWorker へ postMessage で安全に渡せる軽量スナップショットを生成する。
 */
export function buildWorkerWorldSnapshot(
  ctx: GameContext,
  dt: number,
  collisions: readonly CollisionEvent[],
  targets: ReadonlyArray<{ entity: Entity; script: ScriptBehavior }>,
  options?: BuildWorkerWorldSnapshotOptions
): WorkerWorldSnapshot {
  const allEntities = ctx.scene.getAll();
  let incremental = false;
  let entities: WorkerEntitySnapshot[];
  let removedEntityIds: string[] | undefined;

  if (options?.tracker) {
    const collected = options.tracker.collect(allEntities);
    incremental = collected.incremental;
    entities = collected.entities;
    if (collected.removedEntityIds.length > 0) {
      removedEntityIds = collected.removedEntityIds;
    }
  } else {
    entities = allEntities.map(buildEntitySnapshot);
  }

  const baseInput: WorkerInputSnapshot =
    typeof ctx.input.getSnapshot === 'function'
      ? ctx.input.getSnapshot()
      : { downKeys: [], pressedKeys: [], releasedKeys: [], axes: {} };

  let pressedKeys = baseInput.pressedKeys;
  if (options?.extraPressedKeys && options.extraPressedKeys.size > 0) {
    const merged = new Set<string>(baseInput.pressedKeys);
    for (const k of options.extraPressedKeys) merged.add(k);
    pressedKeys = Array.from(merged);
  }
  let releasedKeys = baseInput.releasedKeys;
  if (options?.extraReleasedKeys && options.extraReleasedKeys.size > 0) {
    const merged = new Set<string>(baseInput.releasedKeys);
    for (const k of options.extraReleasedKeys) merged.add(k);
    releasedKeys = Array.from(merged);
  }
  const inputSnap: WorkerInputSnapshot = {
    downKeys: baseInput.downKeys,
    pressedKeys,
    releasedKeys,
    axes: baseInput.axes,
  };

  const collisionSnaps: WorkerCollisionSnapshot[] = collisions.map((c) => ({
    aId: c.entityA.id,
    bId: c.entityB.id,
    normalX: Number.isFinite(c.normalX) ? c.normalX : 0,
    normalY: Number.isFinite(c.normalY) ? c.normalY : 0,
    normalZ: Number.isFinite(c.normalZ) ? c.normalZ : 0,
    penetration: Number.isFinite(c.penetration) ? c.penetration : 0,
    isTrigger: Boolean(c.isTrigger),
  }));
  if (options?.extraCollisions && options.extraCollisions.length > 0) {
    const seen = new Set<string>(collisionSnaps.map((c) => `${c.aId}|${c.bId}`));
    for (const c of options.extraCollisions) {
      const key = `${c.aId}|${c.bId}`;
      if (!seen.has(key)) {
        seen.add(key);
        collisionSnaps.push(c);
      }
    }
  }

  return {
    dt: Number.isFinite(dt) ? dt : 1 / 60,
    ...(options?.resetBeforeStep ? { resetBeforeStep: true } : {}),
    ...(incremental ? { incremental: true } : {}),
    ...(removedEntityIds ? { removedEntityIds } : {}),
    entities,
    hud: { ...ctx.getHud() },
    variables: ctx.scene.getVariables(),
    environment: { ...ctx.scene.getEnvironment() },
    cameraYaw: Number.isFinite(ctx.getCameraYaw()) ? ctx.getCameraYaw() : 0,
    cameraAimRay: ctx.getCameraAimRay?.() ?? null,
    input: inputSnap,
    collisions: collisionSnaps,
    targets: targets.map(({ entity, script }) => ({
      entityId: entity.id,
      code: script.code,
    })),
  };
}

/**
 * Pyodide WebWorker から返された差分ミューテーションをメインスレッドの Scene / GameContext へ安全に反映する。
 */
export function applyWorkerScriptResult(
  ctx: GameContext,
  result: WorkerScriptStepResult,
  scriptMap?: ReadonlyMap<string, ScriptBehavior>
): void {
  // 1. Entity 差分反映
  for (const [id, mut] of Object.entries(result.entityUpdates)) {
    const ent = ctx.scene.get(id);
    if (!ent) continue;
    const prevTransform = ent.isStatic ? { ...ent.transform } : null;
    if (mut.name !== undefined) ent.name = mut.name;
    if (mut.tag !== undefined) ent.tag = mut.tag;
    if (mut.isStatic !== undefined) ent.isStatic = mut.isStatic;
    if (mut.isTrigger !== undefined) ent.isTrigger = mut.isTrigger;
    if (mut.physicsDirty !== undefined) ent.physicsDirty = Boolean(mut.physicsDirty);
    if (mut.vx !== undefined && Number.isFinite(mut.vx)) ent.vx = mut.vx;
    if (mut.vy !== undefined && Number.isFinite(mut.vy)) ent.vy = mut.vy;
    if (mut.vz !== undefined && Number.isFinite(mut.vz)) ent.vz = mut.vz;
    if (mut.gravityScale !== undefined && Number.isFinite(mut.gravityScale)) {
      ent.gravityScale = mut.gravityScale;
    }
    if (mut.color !== undefined) ent.renderable.color = mut.color;
    if (mut.visible !== undefined) ent.renderable.visible = mut.visible;
    if (mut.renderable) {
      const targetRenderable = ent.renderable as unknown as Record<string, unknown>;
      for (const [rk, rv] of Object.entries(mut.renderable)) {
        if (rk === 'terrain') continue;
        targetRenderable[rk] = rv;
      }
    }
    if (mut.components) {
      const targetComponents = ent.components as Record<string, unknown>;
      for (const [ck, cv] of Object.entries(mut.components)) {
        if (ck === 'script') continue;
        const existing = targetComponents[ck];
        if (
          existing &&
          typeof existing === 'object' &&
          !Array.isArray(existing) &&
          cv &&
          typeof cv === 'object' &&
          !Array.isArray(cv)
        ) {
          Object.assign(existing as Record<string, unknown>, cv as Record<string, unknown>);
        } else {
          targetComponents[ck] = cv;
        }
      }
    }
    if (mut.transform) {
      let transformChanged = false;
      for (const [tk, tv] of Object.entries(mut.transform)) {
        if (typeof tv === 'number' && Number.isFinite(tv)) {
          (ent.transform as unknown as Record<string, number>)[tk] = tv;
          transformChanged = true;
        }
      }
      if (transformChanged && prevTransform) {
        ctx.scene.propagateParentTransformDelta(ent.id, prevTransform, ent.transform);
        ent.physicsDirty = true;
      }
    }
  }

  // 2. 新規スポーン
  for (const opts of result.spawnedEntities) {
    try {
      ctx.scene.add(createEntity(opts));
    } catch {
      // ignore invalid spawn
    }
  }

  // 2.5. ダメージ反映（削除前・health.onZeroEvent 発火を含む）
  for (const dmg of result.damageCalls ?? []) {
    const target = ctx.scene.get(dmg.targetId);
    if (!target) continue;
    try {
      applyDamage(target, dmg.amount, dmg.attackerTeam, ctx, dmg.opts);
    } catch {
      // ignore damage replay errors
    }
  }

  // 3. 削除
  for (const removeId of result.removedEntityIds) {
    ctx.scene.remove(removeId);
  }

  // 4. HUD / 変数 / 環境
  if (result.hudPatch && Object.keys(result.hudPatch).length > 0) {
    ctx.setHud(result.hudPatch);
  }
  for (const [k, v] of Object.entries(result.variableUpdates)) {
    ctx.setVariable(k, v);
  }
  if (result.environmentPatch && Object.keys(result.environmentPatch).length > 0) {
    ctx.scene.setEnvironment(result.environmentPatch);
  }

  // 5. パーティクル
  for (const emitOpts of result.particleEmits) {
    try {
      ctx.particles.emit(emitOpts as unknown as Parameters<ParticleSystem['emit']>[0]);
    } catch {
      // ignore malformed particle emit
    }
  }

  // 6. サウンド
  const sound = ctx.sound;
  for (const call of result.soundCalls) {
    try {
      switch (call.method) {
        case 'play_jump':
          sound.playJump();
          break;
        case 'play_coin':
          sound.playCoin();
          break;
        case 'play_hit':
          sound.playHit();
          break;
        case 'play_clear':
          sound.playClear();
          break;
        case 'play_gameover':
          sound.playGameOver();
          break;
        case 'play_bounce':
          sound.playTone(320, 620, 0.14, 'sine', 0.18);
          break;
        case 'play_tone':
          sound.playTone(...(call.args as Parameters<SoundManager['playTone']>));
          break;
        case 'play_spatial_tone': {
          const [src, listener, opts] = call.args as [
            Parameters<SoundManager['playSpatialTone']>[0],
            Parameters<SoundManager['playSpatialTone']>[1],
            Parameters<SoundManager['playSpatialTone']>[2] | null | undefined,
          ];
          sound.playSpatialTone(src, listener, opts ?? undefined);
          break;
        }
        case 'play_bgm':
          sound.startBgm(...(call.args as Parameters<SoundManager['startBgm']>));
          break;
        case 'stop_bgm':
          sound.stopBgm();
          break;
        case 'set_bgm_tempo':
          sound.setBgmTempo(...(call.args as Parameters<SoundManager['setBgmTempo']>));
          break;
        case 'set_master_volume':
          sound.setMasterVolume(Number(call.args[0]));
          break;
      }
    } catch {
      // ignore audio call failures in headless/muted environments
    }
  }

  // 7. カメラ
  for (const cam of result.cameraCalls) {
    try {
      if (cam.method === 'shake') {
        ctx.shakeCamera(Number(cam.args[0] ?? 0.2), Number(cam.args[1] ?? 0.15));
      } else if (cam.method === 'target') {
        ctx.setCameraTarget(
          Number(cam.args[0] ?? 0),
          Number(cam.args[1] ?? 0),
          Number(cam.args[2] ?? 0)
        );
      } else if (cam.method === 'pose' && cam.args[0] && typeof cam.args[0] === 'object') {
        ctx.setCameraPose?.(
          cam.args[0] as Parameters<NonNullable<GameContext['setCameraPose']>>[0]
        );
      } else if (cam.method === 'mode' && typeof cam.args[0] === 'string') {
        ctx.setCameraMode?.(cam.args[0] as '2d' | '3d');
      }
    } catch {
      // ignore camera call errors
    }
  }

  // 8. コンソールログ & エラー
  for (const entry of result.logs) {
    ctx.log?.(entry.message, entry.level, entry.source, entry.entityId);
  }
  if (scriptMap) {
    for (const [entId, errMsg] of Object.entries(result.scriptErrors)) {
      const s = scriptMap.get(entId);
      if (!s) continue;
      if (errMsg) {
        if (s.lastError !== errMsg) {
          const ent = ctx.scene.get(entId);
          ctx.log?.(errMsg, 'error', ent?.name ?? entId, entId);
        }
        s.lastError = errMsg;
      } else {
        s.lastError = undefined;
      }
    }
  }

  // 8.5. 履歴記録要求
  if (typeof result.recordHistoryCount === 'number' && result.recordHistoryCount > 0) {
    try {
      ctx.recordHistory?.();
    } catch {
      // ignore history record errors
    }
  }

  // 9. レベル切替要求（最後に反映）
  if (result.loadLevelCall?.target) {
    try {
      ctx.loadLevel(result.loadLevelCall.target);
    } catch {
      // ignore level transition errors
    }
  }
}

/**
 * Python スクリプトが Pyodide WebWorker スナップショット実行で対応しているか判定する。
 * SplinePath / get_terrain_height / record_history を含む全 Clarity API が
 * Worker 側でネイティブ対応済みのため、通常はすべて Worker 実行可能。
 */
export function checkWorkerScriptCompatibility(code: string): {
  compatible: boolean;
  unsupportedApis: string[];
} {
  void code;
  return {
    compatible: true,
    unsupportedApis: [],
  };
}
