import { type Entity, getComponent } from '../../Entity';
import { type ScriptBehavior, ScriptRuntime } from '../../ScriptRuntime';
import {
  isPythonWorkerPlayModeEnabled,
  resetPythonWorkerScripts,
  stepScriptsInWorkerAsync,
} from '../../script/PythonWorkerClient';
import {
  applyWorkerScriptResult,
  buildWorkerWorldSnapshot,
  checkWorkerScriptCompatibility,
  type WorkerScriptStepResult,
} from '../../script/pyodideWorkerProtocol';
import { hasTransformChanged, snapshotTransform } from '../shared';
import type { BehaviorPlugin } from '../types';

export function createScriptPlugin(): BehaviorPlugin {
  const scriptRuntime = new ScriptRuntime();
  let workerInFlight = false;
  let workerGeneration = 0;
  let pendingWorkerResult: WorkerScriptStepResult | null = null;
  let pendingWorkerError: string | null = null;
  let lastReportedWorkerError: string | null = null;

  return {
    key: 'script',
    phase: 'combat_build',
    reset(): void {
      scriptRuntime.reset();
      workerGeneration++;
      workerInFlight = false;
      pendingWorkerResult = null;
      pendingWorkerError = null;
      lastReportedWorkerError = null;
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

      if (isPythonWorkerPlayModeEnabled()) {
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

        // 1. Worker 非対応 API（SplinePath / get_terrain_height 等）を使うスクリプトは自動でメインスレッド実行
        if (mainThreadTargets.length > 0) {
          stepMainThread(mainThreadTargets);
        }

        if (workerTargets.length === 0) return;

        // 2. 前フレームの非同期 Worker 実行結果が到着していれば反映（メインスレッドをブロックしない）
        if (pendingWorkerResult) {
          const result = pendingWorkerResult;
          pendingWorkerResult = null;
          lastReportedWorkerError = null;
          applyWorkerScriptResult(ctx, result, scriptMap);
        } else if (pendingWorkerError) {
          const errMsg = pendingWorkerError;
          pendingWorkerError = null;
          if (lastReportedWorkerError !== errMsg) {
            lastReportedWorkerError = errMsg;
            ctx.log?.(errMsg, 'error', 'PythonWorker', workerTargets[0].entity.id);
          }
          for (const { script } of workerTargets) {
            script.lastError = errMsg;
          }
        }

        // 3. 実行中でなければ最新スナップショットを Worker へ非同期送信（ウォッチドッグ付き）
        if (!workerInFlight) {
          workerInFlight = true;
          const gen = workerGeneration;
          const snapshot = buildWorkerWorldSnapshot(ctx, dt, collisions, workerTargets);
          void stepScriptsInWorkerAsync(snapshot, { timeoutMs: 500 })
            .then((res) => {
              if (gen !== workerGeneration) return;
              pendingWorkerResult = res;
            })
            .catch((err) => {
              if (gen !== workerGeneration) return;
              pendingWorkerError = err instanceof Error ? err.message : String(err);
            })
            .finally(() => {
              if (gen === workerGeneration) {
                workerInFlight = false;
              }
            });
        }
        return;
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
