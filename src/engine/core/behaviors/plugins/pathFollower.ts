import { getComponent } from '../../Entity';
import { basisToEulerXYZ, SplinePath } from '../../Path';
import {
  carryPassengersOnPlatform,
  snapshotTransform,
  type TransformTracker,
} from '../shared';
import type { BehaviorPlugin, PathFollowerBehavior } from '../types';

export function createPathFollowerPlugin(tracker: TransformTracker): BehaviorPlugin {
  const pathCache = new Map<string, { key: string; path: SplinePath }>();
  const pathProgress = new Map<string, number>();

  return {
    key: 'pathFollower',
    phase: 'movement_physics',
    reset(): void {
      pathCache.clear();
      pathProgress.clear();
    },
    update(ctx, dt): void {
      for (const ent of ctx.scene.findByComponent('pathFollower')) {
        const cfg = getComponent<PathFollowerBehavior>(ent, 'pathFollower');
        if (!cfg || !Array.isArray(cfg.points) || cfg.points.length < 2) continue;

        const cacheKey = `${Boolean(cfg.loop)}:${cfg.points.map((p) => `${p.x},${p.y},${p.z}`).join('|')}`;
        let cached = pathCache.get(ent.id);
        if (!cached || cached.key !== cacheKey) {
          cached = {
            key: cacheKey,
            path: new SplinePath(cfg.points, { closed: Boolean(cfg.loop), segments: 80 }),
          };
          pathCache.set(ent.id, cached);
          if (!pathProgress.has(ent.id)) {
            pathProgress.set(ent.id, 0);
          }
        }

        const path = cached.path;
        let s = (pathProgress.get(ent.id) ?? 0) + (cfg.speed ?? 5) * dt;
        if (cfg.loop) {
          s = path.normalizeS(s);
        } else {
          s = Math.max(0, Math.min(path.totalLength, s));
        }
        pathProgress.set(ent.id, s);

        const smp = path.sampleAt(s);
        const prev = snapshotTransform(ent.transform);

        ent.transform.x = smp.x;
        ent.transform.y = smp.y;
        ent.transform.z = smp.z;
        ent.physicsDirty = true;

        if (cfg.orientToPath) {
          const euler = basisToEulerXYZ(
            smp.rx,
            smp.ry,
            smp.rz,
            smp.ux,
            smp.uy,
            smp.uz,
            smp.tx,
            smp.ty,
            smp.tz
          );
          ent.transform.rotationX = euler.rotationX;
          ent.transform.rotationY = euler.rotationY;
          ent.transform.rotationZ = euler.rotationZ;
        }

        const dx = smp.x - prev.x;
        const dy = smp.y - prev.y;
        const dz = smp.z - prev.z;
        ctx.scene.propagateParentTransformDelta(ent.id, prev, ent.transform);
        if (!ent.isStatic) {
          tracker.record(ent);
        }
        carryPassengersOnPlatform(ctx, ent, dx, dy, dz);
      }
    },
  };
}
