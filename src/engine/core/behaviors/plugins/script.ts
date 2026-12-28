import { type Entity, getComponent } from '../../Entity';
import {
  type ScriptBehavior,
  ScriptRuntime,
  isPythonRuntimeReady,
  preloadPythonRuntime,
} from '../../ScriptRuntime';
import {
  PythonWorkerTimeoutError,
  getPythonWorkerSnapshot,
  isPythonWorkerPlayModeEnabled,
  resetPythonWorkerScripts,
  stepScriptsInWorkerAsync,
} from '../../script/PythonWorkerClient';
import {
  WorkerSnapshotTracker,
  applyWorkerScriptResult,
  buildWorkerWorldSnapshot,
  checkWorkerScriptCompatibility,
  type WorkerCollisionSnapshot,
  type WorkerScriptStepResult,
} from '../../script/pyodideWorkerProtocol';
import { hasTransformChanged, snapshotTransform } from '../shared';
import type { BehaviorPlugin } from '../types';

const FIRST_WORKER_STEP_TIMEOUT_MS = 4_000;
const STEADY_WORKER_STEP_TIMEOUT_MS = 1_200;
const MAX_ACCUMULATED_WORKER_DT = 0.1;

export function createScriptPlugin(): BehaviorPlugin {
  const scriptRuntime = new ScriptRuntime();
  const snapshotTracker = new WorkerSnapshotTracker();
  let workerInFlight = false;
  let workerGeneration = 0;
  let pendingWorkerResult: WorkerScriptStepResult | null = null;
  let pendingWorkerError: { message: string; isTimeout: boolean } | null = null;
  let lastReportedWorkerError: string | null = null;
  let needsWorkerReset = true;
  let hasCompletedFirstWorkerTick = false;
  let accumulatedDt = 0;
  let consecutiveInfraFailures = 0;
  let fallbackToMainThread = false;
  const latchedPressedKeys = new Set<string>();
  const latchedReleasedKeys = new Set<string>();
  const latchedCollisions = new Map<string, WorkerCollisionSnapshot>();

  const clearLatches = (): void => {
    latchedPressedKeys.clear();
    latchedReleasedKeys.clear();
    latchedCollisions.clear();
    accumulatedDt = 0;
  };

  return {
    key: 'script',
    phase: 'combat_build',
    reset(): void {
      scriptRuntime.reset();
      snapshotTracker.reset();
      workerGeneration++;
      workerInFlight = false;
      pendingWorkerResult = null;
      pendingWorkerError = null;
      lastReportedWorkerError = null;
      needsWorkerReset = true;
      hasCompletedFirstWorkerTick = false;
      consecutiveInfraFailures = 0;
      fallbackToMainThread = false;
      clearLatches();
      void resetPythonWorkerScripts();
    },
    update(ctx, dt, collisions): void {
      const scriptEntities = ctx.scene.findByComponent('script');
      if (scriptEntities.length === 0) return;

      const buildCollisionMap = (): Map<string, Entity[]> => {
        const collisionMap = new Map<string, Entity[]>();
        for (const ev of collisions) {
          const listA = collisionMap.get(ev.entityA.id);
          if (listA) listA.push(ev.entityB);
          else collisionMap.set(ev.entityA.id, [ev.entityB]);

          const listB = collisionMap.get(ev.entityB.id);
          if (listB) listB.push(ev.entityA);
          else collisionMap.set(ev.entityB.id, [ev.entityA]);
        }
        return collisionMap;
      };

      const stepMainThread = (
        targets: ReadonlyArray<{ entity: Entity; script: ScriptBehavior }>
      ): void => {
        if (targets.length === 0) return;
        const collisionMap = buildCollisionMap();
        for (const { entity: ent, script } of targets) {
          // isStatic 親 Entity を Script で直接動かした場合も子パーツ（例: Driver Helmet）を追従させる
          const prevTransform = ent.isStatic ? snapshotTransform(ent.transform) : null;
          scriptRuntime.stepEntity(
            ent,
            script,
            ctx,
            dt,
            collisions,
            collisionMap.get(ent.id) ?? []
          );
          if (prevTransform && hasTransformChanged(prevTransform, ent.transform)) {
            ctx.scene.propagateParentTransformDelta(ent.id, prevTransform, ent.transform);
            ent.physicsDirty = true;
          }
        }
      };

      const workerSnap = getPythonWorkerSnapshot();
      const canUseWorker =
        isPythonWorkerPlayModeEnabled() &&
        !fallbackToMainThread &&
        workerSnap.status !== 'error';

      if (canUseWorker) {
        const workerTargets: Array<{ entity: Entity; script: ScriptBehavior }> = [];
        const mainThreadTargets: Array<{ entity: Entity; script: ScriptBehavior }> = [];
        const scriptMap = new Map<string, ScriptBehavior>();
        for (const ent of scriptEntities) {
          const script = getComponent<ScriptBehavior>(ent, 'script');
          if (!script || !script.enabled || !script.code.trim()) continue;
          scriptMap.set(ent.id, script);
          const compat = checkWorkerScriptCompatibility(script.code);
          if (compat.compatible) {
            workerTargets.push({ entity: ent, script });
          } else {
            mainThreadTargets.push({ entity: ent, script });
          }
        }

        // 1. Worker 非対応 API を使うスクリプトは自動でメインスレッド実行
        if (mainThreadTargets.length > 0) {
          stepMainThread(mainThreadTargets);
        }

        if (workerTargets.length === 0) return;

        // 2. 非同期実行中に押された単発入力（was_pressed / was_released）と衝突イベントを取りこぼさないようラッチ
        const inputSnap =
          typeof ctx.input.getSnapshot === 'function' ? ctx.input.getSnapshot() : null;
        if (inputSnap) {
          for (const k of inputSnap.pressedKeys) latchedPressedKeys.add(k);
          for (const k of inputSnap.releasedKeys) latchedReleasedKeys.add(k);
        }
        for (const ev of collisions) {
          const key = `${ev.entityA.id}|${ev.entityB.id}`;
          latchedCollisions.set(key, {
            aId: ev.entityA.id,
            bId: ev.entityB.id,
            normalX: Number.isFinite(ev.normalX) ? ev.normalX : 0,
            normalY: Number.isFinite(ev.normalY) ? ev.normalY : 0,
            normalZ: Number.isFinite(ev.normalZ) ? ev.normalZ : 0,
            penetration: Number.isFinite(ev.penetration) ? ev.penetration : 0,
            isTrigger: Boolean(ev.isTrigger),
          });
        }
        if (hasCompletedFirstWorkerTick) {
          accumulatedDt = Math.min(MAX_ACCUMULATED_WORKER_DT, accumulatedDt + dt);
        } else {
          accumulatedDt = dt;
        }

        // 3. 前フレームの非同期 Worker 実行結果が到着していれば反映（メインスレッドをブロックしない）
        if (pendingWorkerResult) {
          const result = pendingWorkerResult;
          pendingWorkerResult = null;
          lastReportedWorkerError = null;
          consecutiveInfraFailures = 0;
          hasCompletedFirstWorkerTick = true;
          applyWorkerScriptResult(ctx, result, scriptMap);
        } else if (pendingWorkerError) {
          const errInfo = pendingWorkerError;
          pendingWorkerError = null;
          // Worker が再起動・中断された場合は次回フルスナップショットからやり直す
          snapshotTracker.reset();
          needsWorkerReset = true;
          hasCompletedFirstWorkerTick = false;

          if (lastReportedWorkerError !== errInfo.message) {
            lastReportedWorkerError = errInfo.message;
            ctx.log?.(errInfo.message, 'error', 'PythonWorker', workerTargets[0].entity.id);
          }

          if (!errInfo.isTimeout) {
            consecutiveInfraFailures++;
            if (
              consecutiveInfraFailures >= 2 ||
              getPythonWorkerSnapshot().status === 'error'
            ) {
              fallbackToMainThread = true;
              clearLatches();
              if (!isPythonRuntimeReady()) {
                void preloadPythonRuntime().catch(() => {});
              }
              stepMainThread(workerTargets);
              return;
            }
          }

          for (const { script } of workerTargets) {
            script.lastError = errInfo.message;
          }
        }

        // 4. 実行中でなければ最新スナップショットを Worker へ非同期送信（ウォッチドッグ付き）
        if (!workerInFlight) {
          workerInFlight = true;
          const gen = workerGeneration;
          const stepDt = accumulatedDt > 0 ? accumulatedDt : dt;
          const resetBeforeStep = needsWorkerReset;
          const timeoutMs = hasCompletedFirstWorkerTick
            ? STEADY_WORKER_STEP_TIMEOUT_MS
            : FIRST_WORKER_STEP_TIMEOUT_MS;
          const snapshot = buildWorkerWorldSnapshot(ctx, stepDt, collisions, workerTargets, {
            tracker: snapshotTracker,
            resetBeforeStep,
            extraPressedKeys: latchedPressedKeys,
            extraReleasedKeys: latchedReleasedKeys,
            extraCollisions: Array.from(latchedCollisions.values()),
          });
          clearLatches();
          needsWorkerReset = false;

          void stepScriptsInWorkerAsync(snapshot, { timeoutMs })
            .then((res) => {
              if (gen !== workerGeneration) return;
              pendingWorkerResult = res;
            })
            .catch((err) => {
              if (gen !== workerGeneration) return;
              pendingWorkerError = {
                message: err instanceof Error ? err.message : String(err),
                isTimeout: err instanceof PythonWorkerTimeoutError,
              };
            })
            .finally(() => {
              if (gen === workerGeneration) {
                workerInFlight = false;
              }
            });
        }
        return;
      }

      if (workerSnap.status === 'error' && !isPythonRuntimeReady()) {
        void preloadPythonRuntime().catch(() => {});
      }

      const allTargets: Array<{ entity: Entity; script: ScriptBehavior }> = [];
      for (const ent of scriptEntities) {
        const script = getComponent<ScriptBehavior>(ent, 'script');
        if (!script) continue;
        allTargets.push({ entity: ent, script });
      }
      stepMainThread(allTargets);
    },
  };
}

