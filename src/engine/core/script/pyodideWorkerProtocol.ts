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

export interface WorkerEntitySnapshot {
  id: string;
  name: string;
  tag: string;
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
  isTrigger: boolean;
}

export interface WorkerScriptTarget {
  entityId: string;
  code: string;
}

export interface WorkerWorldSnapshot {
  dt: number;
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
  vx?: number;
  vy?: number;
  vz?: number;
  gravityScale?: number;
  transform?: Partial<Transform>;
  color?: string;
  visible?: boolean;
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
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(components)) {
    if (k === 'script') continue;
    try {
      out[k] = JSON.parse(JSON.stringify(v));
    } catch {
      // skip non-serializable fields
    }
  }
  return out;
}

/**
 * メインスレッドの GameContext / Scene / Input / Collisions から、
 * Pyodide WebWorker へ postMessage で安全に渡せる軽量スナップショットを生成する。
 */
export function buildWorkerWorldSnapshot(
  ctx: GameContext,
  dt: number,
  collisions: readonly CollisionEvent[],
  targets: ReadonlyArray<{ entity: Entity; script: ScriptBehavior }>
): WorkerWorldSnapshot {
  const entities: WorkerEntitySnapshot[] = ctx.scene.getAll().map((e) => ({
    id: e.id,
    name: e.name,
    tag: e.tag,
    isStatic: Boolean(e.isStatic),
    isTrigger: Boolean(e.isTrigger),
    vx: Number.isFinite(e.vx) ? e.vx : 0,
    vy: Number.isFinite(e.vy) ? e.vy : 0,
    vz: Number.isFinite(e.vz) ? e.vz : 0,
    grounded: Boolean(e.grounded),
    gravityScale: Number.isFinite(e.gravityScale) ? e.gravityScale : 1,
    transform: { ...e.transform },
    color: e.renderable.color,
    visible: e.renderable.visible !== false,
    components: safeCloneComponents(e.components as Record<string, unknown>),
  }));

  const inputSnap: WorkerInputSnapshot =
    typeof ctx.input.getSnapshot === 'function'
      ? ctx.input.getSnapshot()
      : { downKeys: [], pressedKeys: [], releasedKeys: [], axes: {} };

  const collisionSnaps: WorkerCollisionSnapshot[] = collisions.map((c) => ({
    aId: c.entityA.id,
    bId: c.entityB.id,
    isTrigger: Boolean(c.isTrigger),
  }));

  return {
    dt: Number.isFinite(dt) ? dt : 1 / 60,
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
    if (mut.vx !== undefined && Number.isFinite(mut.vx)) ent.vx = mut.vx;
    if (mut.vy !== undefined && Number.isFinite(mut.vy)) ent.vy = mut.vy;
    if (mut.vz !== undefined && Number.isFinite(mut.vz)) ent.vz = mut.vz;
    if (mut.gravityScale !== undefined && Number.isFinite(mut.gravityScale)) {
      ent.gravityScale = mut.gravityScale;
    }
    if (mut.color !== undefined) ent.renderable.color = mut.color;
    if (mut.visible !== undefined) ent.renderable.visible = mut.visible;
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

  // 9. レベル切替要求（最後に反映）
  if (result.loadLevelCall?.target) {
    try {
      ctx.loadLevel(result.loadLevelCall.target);
    } catch {
      // ignore level transition errors
    }
  }
}

const WORKER_UNSUPPORTED_API_RE = /\b(SplinePath|get_terrain_height|record_history)\b/g;

/**
 * Python スクリプトが Pyodide WebWorker スナップショット実行で完全対応しているか判定し、
 * 非対応 API（SplinePath / get_terrain_height / record_history）を使う場合は
 * メインスレッドへ自動ルーティングするための診断情報を返す。
 */
export function checkWorkerScriptCompatibility(code: string): {
  compatible: boolean;
  unsupportedApis: string[];
} {
  const stripped = code.replace(/#[^\n]*/g, '');
  const found: string[] = [];
  const seen = new Set<string>();
  let m: RegExpExecArray | null;
  WORKER_UNSUPPORTED_API_RE.lastIndex = 0;
  while ((m = WORKER_UNSUPPORTED_API_RE.exec(stripped)) !== null) {
    const api = m[1];
    if (!seen.has(api)) {
      seen.add(api);
      found.push(api);
    }
  }
  return {
    compatible: found.length === 0,
    unsupportedApis: found,
  };
}
