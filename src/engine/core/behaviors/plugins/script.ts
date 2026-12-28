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

      if (isPythonWorkerPlayModeEnabled()) {
        const activeTargets: Array<{ entity: Entity; script: ScriptBehavior }> = [];
        const scriptMap = new Map<string, ScriptBehavior>();
        for (const ent of scriptEntities) {
          const script = getComponent<ScriptBehavior>(ent, 'script');
          if (!script || !script.enabled || !script.code.trim()) continue;
          activeTargets.push({ entity: ent, script });
          scriptMap.set(ent.id, script);
        }
        if (activeTargets.length === 0) return;

        // 1. 前フレームの非同期 Worker 実行結果が到着していれば反映（メインスレッドをブロックしない）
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
            ctx.log?.(errMsg, 'error', 'PythonWorker', activeTargets[0].entity.id);
          }
          for (const { script } of activeTargets) {
            script.lastError = errMsg;
          }
        }

        // 2. 実行中でなければ最新スナップショットを Worker へ非同期送信（ウォッチドッグ付き）
        if (!workerInFlight) {
          workerInFlight = true;
          const gen = workerGeneration;
          const snapshot = buildWorkerWorldSnapshot(ctx, dt, collisions, activeTargets);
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

      const collisionMap = new Map<string, Entity[]>();
      for (const ev of collisions) {
        const listA = collisionMap.get(ev.entityA.id);
        if (listA) listA.push(ev.entityB);
        else collisionMap.set(ev.entityA.id, [ev.entityB]);

        const listB = collisionMap.get(ev.entityB.id);
        if (listB) listB.push(ev.entityA);
        else collisionMap.set(ev.entityB.id, [ev.entityA]);
      }

      for (const ent of scriptEntities) {
        const script = getComponent<ScriptBehavior>(ent, 'script');
        if (!script) continue;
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
    },
  };
}
