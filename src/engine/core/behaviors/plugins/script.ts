import { type Entity, getComponent } from '../../Entity';
import { type ScriptBehavior, ScriptRuntime } from '../../ScriptRuntime';
import { hasTransformChanged, snapshotTransform } from '../shared';
import type { BehaviorPlugin } from '../types';

export function createScriptPlugin(): BehaviorPlugin {
  const scriptRuntime = new ScriptRuntime();

  return {
    key: 'script',
    phase: 'combat_build',
    reset(): void {
      scriptRuntime.reset();
    },
    update(ctx, dt, collisions): void {
      const scriptEntities = ctx.scene.findByComponent('script');
      if (scriptEntities.length === 0) return;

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
