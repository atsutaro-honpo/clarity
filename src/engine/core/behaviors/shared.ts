import type { Entity, Transform } from '../Entity';
import type { GameContext } from '../GameContext';

export type TransformSnapshot = Pick<
  Transform,
  'x' | 'y' | 'z' | 'rotationX' | 'rotationY' | 'rotationZ' | 'scaleX' | 'scaleY' | 'scaleZ'
>;

export function snapshotTransform(t: Transform): TransformSnapshot {
  return {
    x: t.x,
    y: t.y,
    z: t.z,
    rotationX: t.rotationX,
    rotationY: t.rotationY,
    rotationZ: t.rotationZ,
    scaleX: t.scaleX,
    scaleY: t.scaleY,
    scaleZ: t.scaleZ,
  };
}

export function hasTransformChanged(prev: TransformSnapshot, next: Transform): boolean {
  return (
    Math.abs(next.x - prev.x) > 1e-5 ||
    Math.abs(next.y - prev.y) > 1e-5 ||
    Math.abs(next.z - prev.z) > 1e-5 ||
    Math.abs(next.rotationX - prev.rotationX) > 1e-5 ||
    Math.abs(next.rotationY - prev.rotationY) > 1e-5 ||
    Math.abs(next.rotationZ - prev.rotationZ) > 1e-5 ||
    Math.abs(next.scaleX - prev.scaleX) > 1e-5 ||
    Math.abs(next.scaleY - prev.scaleY) > 1e-5 ||
    Math.abs(next.scaleZ - prev.scaleZ) > 1e-5
  );
}

/**
 * 動的親エンティティの直前 Transform を追跡し、
 * spinner / pathFollower 等の途中伝播による二重回転を防ぎつつ親子追従させる。
 */
export class TransformTracker {
  private readonly lastTransforms = new Map<string, TransformSnapshot>();

  reset(): void {
    this.lastTransforms.clear();
  }

  record(entity: Entity): void {
    this.lastTransforms.set(entity.id, snapshotTransform(entity.transform));
  }

  propagateDynamicParents(ctx: GameContext): void {
    for (const ent of ctx.scene.getAll()) {
      if (ent.isStatic) continue;
      const prev = this.lastTransforms.get(ent.id);
      if (prev && hasTransformChanged(prev, ent.transform)) {
        ctx.scene.propagateParentTransformDelta(ent.id, prev, ent.transform);
      }
      this.lastTransforms.set(ent.id, snapshotTransform(ent.transform));
    }
  }
}

export function carryPassengersOnPlatform(
  ctx: GameContext,
  platform: Entity,
  dx: number,
  dy: number,
  dz: number
): void {
  if (dx === 0 && dy === 0 && dz === 0) return;
  if (platform.isTrigger) return;

  const pt = platform.transform;
  const platHalfW = pt.width * Math.abs(pt.scaleX) * 0.5;
  const platHalfH = pt.height * Math.abs(pt.scaleY) * 0.5;
  const platHalfD = pt.depth * Math.abs(pt.scaleZ) * 0.5;
  const platTop = pt.y + platHalfH;

  const descendants = new Set(ctx.scene.getDescendants(platform.id).map((d) => d.id));

  for (const ent of ctx.scene.getAll()) {
    if (ent.isStatic || ent.isTrigger || ent.id === platform.id || descendants.has(ent.id)) {
      continue;
    }
    const et = ent.transform;
    const entHalfW = et.width * Math.abs(et.scaleX) * 0.5;
    const entHalfH = et.height * Math.abs(et.scaleY) * 0.5;
    const entHalfD = et.depth * Math.abs(et.scaleZ) * 0.5;
    const entBottom = et.y - entHalfH;

    const onTop = entBottom >= platTop - 0.12 && entBottom <= platTop + 0.16 && ent.vy <= 0.5;
    if (!onTop) continue;

    const withinX = Math.abs(et.x - pt.x) <= platHalfW + entHalfW * 0.5;
    const withinZ = Math.abs(et.z - pt.z) <= platHalfD + entHalfD * 0.5;
    if (withinX && withinZ) {
      et.x += dx;
      et.y += dy;
      et.z += dz;
      ent.physicsDirty = true;
    }
  }
}

export class WaterSplashRunner {
  private timer = 0;

  reset(): void {
    this.timer = 0;
  }

  update(ctx: GameContext, dt: number, primaryPlayer: Entity | null): void {
    if (!primaryPlayer) return;
    const pSpeed = Math.hypot(primaryPlayer.vx, primaryPlayer.vz);
    if (pSpeed <= 0.7) return;
    this.timer = Math.max(0, this.timer - dt);
    if (this.timer > 0) return;

    const pt = primaryPlayer.transform;
    const pBottom = pt.y - pt.height * Math.abs(pt.scaleY) * 0.5;
    for (const ent of ctx.scene.getAll()) {
      if (ent.tag.trim().toLowerCase() !== 'water') continue;
      const wt = ent.transform;
      const ww = wt.width * Math.abs(wt.scaleX);
      const wh = wt.height * Math.abs(wt.scaleY);
      const wd = wt.depth * Math.abs(wt.scaleZ);
      if (wh > wd * 2.5 && wh >= 2.5) continue;
      const halfW = ww * 0.5;
      const halfH = wh * 0.5;
      const halfD = wd * 0.5;
      const waterTop = wt.y + halfH;
      const waterBottom = wt.y - halfH - 0.8;
      if (pBottom > waterTop + 0.35 || pt.y < waterBottom) continue;

      const dx = pt.x - wt.x;
      const dz = pt.z - wt.z;
      const inside =
        ent.renderable.type === 'cylinder3d' || ent.renderable.type === 'sphere3d'
          ? (dx * dx) / Math.max(0.01, halfW * halfW) +
              (dz * dz) / Math.max(0.01, halfD * halfD) <=
            1
          : Math.abs(dx) <= halfW && Math.abs(dz) <= halfD;
      if (!inside) continue;

      this.timer = 0.11;
      ctx.particles.emit({
        x: pt.x,
        y: waterTop + 0.08,
        z: pt.z,
        count: pSpeed > 5 ? 3 : 2,
        color: '#e0f2fe',
        speedMin: 1.0,
        speedMax: Math.min(4.0, 1.8 + pSpeed * 0.2),
        size: 0.14,
        life: 0.42,
        spreadZ: 2.2,
      });
      break;
    }
  }
}
