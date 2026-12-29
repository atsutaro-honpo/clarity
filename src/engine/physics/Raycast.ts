import type { Entity } from '../core/Entity';
import type { Scene } from '../core/Scene';
import {
  getTerrainBounds,
  normalizeTerrainConfig,
  sampleTerrainHeight,
  sampleTerrainNormal,
} from '../core/Terrain';
import { getOrCreateVoxelChunkWorld } from '../packs/voxel/VoxelWorldRegistry';
import { getEntityAABB, getEntitySphere } from './Collision';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface RaycastOptions {
  maxDistance?: number;
  excludeIds?: readonly string[];
  includeTags?: readonly string[];
  excludeTriggers?: boolean;
}

export interface RaycastHit {
  entity: Entity;
  distance: number;
  point: Vec3;
  normal: Vec3;
}

function intersectRayAABB(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  minZ: number,
  maxZ: number,
  maxDistance: number
): { distance: number; normal: Vec3 } | null {
  let tmin = 0;
  let tmax = maxDistance;
  let nx = 0;
  let ny = 0;
  let nz = 0;

  const checkAxis = (
    o: number,
    d: number,
    minV: number,
    maxV: number,
    ax: number,
    ay: number,
    az: number
  ): boolean => {
    if (Math.abs(d) < 1e-8) {
      return o >= minV && o <= maxV;
    }
    const invD = 1 / d;
    let t1 = (minV - o) * invD;
    let t2 = (maxV - o) * invD;
    let sign = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      sign = 1;
    }
    if (t1 > tmin) {
      tmin = t1;
      nx = ax * sign;
      ny = ay * sign;
      nz = az * sign;
    }
    if (t2 < tmax) {
      tmax = t2;
    }
    return tmin <= tmax;
  };

  if (!checkAxis(ox, dx, minX, maxX, 1, 0, 0)) return null;
  if (!checkAxis(oy, dy, minY, maxY, 0, 1, 0)) return null;
  if (!checkAxis(oz, dz, minZ, maxZ, 0, 0, 1)) return null;

  if (tmin < 0 || tmin > maxDistance) {
    return null;
  }

  return {
    distance: tmin,
    normal: { x: nx, y: ny, z: nz },
  };
}

function intersectRaySphere(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  cx: number,
  cy: number,
  cz: number,
  radius: number,
  maxDistance: number
): { distance: number; normal: Vec3 } | null {
  const mx = ox - cx;
  const my = oy - cy;
  const mz = oz - cz;
  const b = mx * dx + my * dy + mz * dz;
  const c = mx * mx + my * my + mz * mz - radius * radius;

  if (c > 0 && b > 0) return null;
  const discr = b * b - c;
  if (discr < 0) return null;

  let t = -b - Math.sqrt(discr);
  if (t < 0) t = 0;
  if (t > maxDistance) return null;

  const hx = ox + dx * t;
  const hy = oy + dy * t;
  const hz = oz + dz * t;
  const len = Math.hypot(hx - cx, hy - cy, hz - cz) || 1;

  return {
    distance: t,
    normal: {
      x: (hx - cx) / len,
      y: (hy - cy) / len,
      z: (hz - cz) / len,
    },
  };
}

function intersectRayOBB(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  entity: Entity,
  maxDistance: number
): { distance: number; normal: Vec3 } | null {
  const t = entity.transform;
  const cx = Math.cos(t.rotationX);
  const sx = Math.sin(t.rotationX);
  const cy = Math.cos(t.rotationY);
  const sy = Math.sin(t.rotationY);
  const cz = Math.cos(t.rotationZ);
  const sz = Math.sin(t.rotationZ);

  // Three.js Euler('XYZ') = Rx * Ry * Rz
  const r00 = cy * cz;
  const r01 = -cy * sz;
  const r02 = sy;
  const r10 = cx * sz + cz * sx * sy;
  const r11 = cx * cz - sx * sy * sz;
  const r12 = -cy * sx;
  const r20 = sx * sz - cx * cz * sy;
  const r21 = cz * sx + cx * sy * sz;
  const r22 = cx * cy;

  // レイ始点・方向を R^T でローカル空間へ変換
  const rx = ox - t.x;
  const ry = oy - t.y;
  const rz = oz - t.z;

  const lox = r00 * rx + r10 * ry + r20 * rz;
  const loy = r01 * rx + r11 * ry + r21 * rz;
  const loz = r02 * rx + r12 * ry + r22 * rz;

  const ldx = r00 * dx + r10 * dy + r20 * dz;
  const ldy = r01 * dx + r11 * dy + r21 * dz;
  const ldz = r02 * dx + r12 * dy + r22 * dz;

  const hx = Math.max(0.001, t.width * Math.abs(t.scaleX) * 0.5);
  const hy = Math.max(0.001, t.height * Math.abs(t.scaleY) * 0.5);
  const hz = Math.max(0.001, t.depth * Math.abs(t.scaleZ) * 0.5);

  const localHit = intersectRayAABB(
    lox,
    loy,
    loz,
    ldx,
    ldy,
    ldz,
    -hx,
    hx,
    -hy,
    hy,
    -hz,
    hz,
    maxDistance
  );
  if (!localHit) return null;

  // 法線を R でワールド空間へ戻す
  const ln = localHit.normal;
  return {
    distance: localHit.distance,
    normal: {
      x: r00 * ln.x + r01 * ln.y + r02 * ln.z,
      y: r10 * ln.x + r11 * ln.y + r12 * ln.z,
      z: r20 * ln.x + r21 * ln.y + r22 * ln.z,
    },
  };
}

function intersectRayTerrain(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  entity: Entity,
  maxDistance: number
): { distance: number; normal: Vec3 } | null {
  const bounds = getTerrainBounds(entity);
  let tmin = 0;
  let tmax = maxDistance;

  const clipAxis = (o: number, d: number, minV: number, maxV: number): boolean => {
    if (Math.abs(d) < 1e-8) {
      return o >= minV && o <= maxV;
    }
    const inv = 1 / d;
    let t1 = (minV - o) * inv;
    let t2 = (maxV - o) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    return tmin <= tmax;
  };

  if (!clipAxis(ox, dx, bounds.minX, bounds.maxX)) return null;
  if (!clipAxis(oy, dy, bounds.minY, bounds.maxY)) return null;
  if (!clipAxis(oz, dz, bounds.minZ, bounds.maxZ)) return null;

  const cfg = normalizeTerrainConfig(entity.renderable.terrain);
  const step = Math.max(0.5, Math.min(2.0, Math.min(cfg.width, cfg.depth) / Math.max(32, cfg.segments)));

  let prevT = tmin;
  let prevDiff: number | null = null;

  for (let t = tmin; t <= tmax + step * 0.5; t += step) {
    const clampedT = t > tmax ? tmax : t;
    const px = ox + dx * clampedT;
    const py = oy + dy * clampedT;
    const pz = oz + dz * clampedT;
    const h = sampleTerrainHeight(entity, px, pz);

    if (h !== null) {
      const diff = py - h;
      if (diff <= 0) {
        let hitT = clampedT;
        if (prevDiff !== null && prevDiff > 0) {
          let lo = prevT;
          let hi = clampedT;
          for (let iter = 0; iter < 10; iter++) {
            const mid = (lo + hi) * 0.5;
            const mx = ox + dx * mid;
            const my = oy + dy * mid;
            const mz = oz + dz * mid;
            const mh = sampleTerrainHeight(entity, mx, mz);
            if (mh !== null && my <= mh) {
              hi = mid;
            } else {
              lo = mid;
            }
          }
          hitT = hi;
        }
        if (hitT < 0 || hitT > maxDistance) return null;
        const hx = ox + dx * hitT;
        const hz = oz + dz * hitT;
        return {
          distance: hitT,
          normal: sampleTerrainNormal(entity, hx, hz),
        };
      }
      prevDiff = diff;
    } else {
      prevDiff = null;
    }
    prevT = clampedT;
    if (clampedT >= tmax) break;
  }

  return null;
}

export function raycastScene(
  scene: Scene,
  origin: Vec3,
  direction: Vec3,
  options: RaycastOptions = {}
): RaycastHit | null {
  const dirLen = Math.hypot(direction.x, direction.y, direction.z);
  if (dirLen < 1e-8) return null;

  const dx = direction.x / dirLen;
  const dy = direction.y / dirLen;
  const dz = direction.z / dirLen;
  const maxDistance = options.maxDistance ?? 200;
  const excludeSet = options.excludeIds ? new Set(options.excludeIds) : null;
  const tagSet = options.includeTags ? new Set(options.includeTags) : null;
  const excludeTriggers = options.excludeTriggers ?? false;

  let bestHit: RaycastHit | null = null;
  let bestDist = maxDistance;

  for (const entity of scene.getAll()) {
    if (entity.renderable.type === 'pointLight' || entity.renderable.type === 'empty') continue;
    if (excludeSet?.has(entity.id)) continue;
    if (excludeTriggers && entity.isTrigger) continue;
    if (tagSet && !tagSet.has(entity.tag)) continue;

    let hit: { distance: number; normal: Vec3 } | null;
    if (entity.renderable.type === 'terrain3d') {
      hit = intersectRayTerrain(origin.x, origin.y, origin.z, dx, dy, dz, entity, bestDist);
    } else if (entity.renderable.type === 'voxelWorld') {
      const vw = getOrCreateVoxelChunkWorld(entity);
      const vHit = vw ? vw.raycastVoxel(origin, { x: dx, y: dy, z: dz }, bestDist) : null;
      hit = vHit
        ? {
            distance: vHit.distance,
            normal: { x: vHit.normalX, y: vHit.normalY, z: vHit.normalZ },
          }
        : null;
    } else if (entity.colliderShape === 'sphere') {
      const s = getEntitySphere(entity);
      hit = intersectRaySphere(
        origin.x,
        origin.y,
        origin.z,
        dx,
        dy,
        dz,
        s.x,
        s.y,
        s.z,
        s.radius,
        bestDist
      );
    } else {
      const t = entity.transform;
      const isRotated =
        Math.abs(t.rotationX) > 1e-4 ||
        Math.abs(t.rotationY) > 1e-4 ||
        Math.abs(t.rotationZ) > 1e-4;
      if (isRotated) {
        hit = intersectRayOBB(origin.x, origin.y, origin.z, dx, dy, dz, entity, bestDist);
      } else {
        const aabb = getEntityAABB(entity);
        hit = intersectRayAABB(
          origin.x,
          origin.y,
          origin.z,
          dx,
          dy,
          dz,
          aabb.minX,
          aabb.maxX,
          aabb.minY,
          aabb.maxY,
          aabb.minZ,
          aabb.maxZ,
          bestDist
        );
      }
    }

    if (hit && hit.distance <= bestDist) {
      bestDist = hit.distance;
      bestHit = {
        entity,
        distance: hit.distance,
        point: {
          x: origin.x + dx * hit.distance,
          y: origin.y + dy * hit.distance,
          z: origin.z + dz * hit.distance,
        },
        normal: hit.normal,
      };
    }
  }

  return bestHit;
}
