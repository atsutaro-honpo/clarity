import { getComponent } from '../../Entity';
import type { GameContext } from '../../GameContext';
import { clampCameraAboveTerrain } from '../../Terrain';
import type { ChaseCameraBehavior } from '../types';

export class ChaseCameraRunner {
  private readonly camState = new Map<
    string,
    { px: number; py: number; pz: number; lx: number; ly: number; lz: number; fov: number }
  >();

  reset(): void {
    this.camState.clear();
  }

  update(ctx: GameContext, dt: number): void {
    const camEntities = ctx.scene.findByComponent('chaseCamera');
    if (camEntities.length === 0 || !ctx.setCameraPose) return;

    const target = camEntities[0];
    const cfg = getComponent<ChaseCameraBehavior>(target, 'chaseCamera');
    if (!cfg) return;

    const yaw = target.transform.rotationY;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const lookBack = cfg.lookBackKey ? ctx.input.isDown(cfg.lookBackKey) : false;
    const dirSign = lookBack ? -1 : 1;

    const dist = cfg.distance ?? 9.5;
    const height = cfg.height ?? 4.0;
    const lookAhead = cfg.lookAhead ?? 7.0;
    const stiffness = Math.max(1, cfg.stiffness ?? 10);

    const desiredPx = target.transform.x - fx * dist * dirSign;
    let desiredPy = target.transform.y + height;
    const desiredPz = target.transform.z - fz * dist * dirSign;

    const desiredLx = target.transform.x + fx * lookAhead * dirSign;
    const desiredLy = target.transform.y + 1.0;
    const desiredLz = target.transform.z + fz * lookAhead * dirSign;

    const terrainSampler = ctx.getTerrainHeight
      ? (x: number, z: number): number | null => ctx.getTerrainHeight?.(x, z) ?? null
      : null;

    if (terrainSampler) {
      desiredPy = clampCameraAboveTerrain(desiredPx, desiredPy, desiredPz, terrainSampler, {
        minClearance: 1.2,
        target: { x: target.transform.x, y: desiredLy, z: target.transform.z },
        crestClearance: 0.6,
        maxCrestLift: 12,
      });
    }

    const speed = Math.hypot(target.vx, target.vz);
    const baseFov = cfg.baseFov ?? 52;
    const maxFov = cfg.maxFov ?? 70;
    const desiredFov = baseFov + Math.min(1, speed / 32) * Math.max(0, maxFov - baseFov);

    let st = this.camState.get(target.id);
    if (!st) {
      st = {
        px: desiredPx,
        py: desiredPy,
        pz: desiredPz,
        lx: desiredLx,
        ly: desiredLy,
        lz: desiredLz,
        fov: desiredFov,
      };
      this.camState.set(target.id, st);
    } else {
      const a = Math.min(1, dt * stiffness);
      st.px += (desiredPx - st.px) * a;
      st.py += (desiredPy - st.py) * a;
      st.pz += (desiredPz - st.pz) * a;
      st.lx += (desiredLx - st.lx) * a;
      st.ly += (desiredLy - st.ly) * a;
      st.lz += (desiredLz - st.lz) * a;
      st.fov += (desiredFov - st.fov) * Math.min(1, dt * 8);
    }

    if (terrainSampler) {
      st.py = clampCameraAboveTerrain(st.px, st.py, st.pz, terrainSampler, {
        minClearance: 1.2,
      });
    }

    ctx.setCameraPose({
      x: st.px,
      y: st.py,
      z: st.pz,
      lookAtX: st.lx,
      lookAtY: st.ly,
      lookAtZ: st.lz,
      fov: st.fov,
    });
  }
}

