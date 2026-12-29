import type { Entity } from '../core/Entity';
import {
  getTerrainBounds,
  normalizeTerrainConfig,
  sampleTerrainHeight,
  sampleTerrainNormal,
} from '../core/Terrain';

export interface AABB {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface SphereCollider {
  x: number;
  y: number;
  z: number;
  radius: number;
}

export interface CapsuleCollider {
  x: number;
  y: number;
  z: number;
  radius: number;
  /** カプセル中心から上下の半球中心までの距離（全長 = 2 * (halfSegment + radius)） */
  halfSegment: number;
}

export interface MTV {
  nx: number;
  ny: number;
  nz: number;
  penetration: number;
}

export interface CollisionEvent {
  entityA: Entity;
  entityB: Entity;
  normalX: number;
  normalY: number;
  normalZ: number;
  penetration: number;
  isTrigger: boolean;
}

export interface StepPhysicsOptions {
  gravity?: number;
  cellSize?: number;
  maxSubsteps?: number;
  staticCache?: StaticBroadphaseCache;
}

export function getEntitySphere(entity: Entity): SphereCollider {
  const t = entity.transform;
  const rx = (t.width * Math.abs(t.scaleX)) * 0.5;
  const ry = (t.height * Math.abs(t.scaleY)) * 0.5;
  const rz = (t.depth * Math.abs(t.scaleZ)) * 0.5;
  return {
    x: t.x,
    y: t.y,
    z: t.z,
    radius: Math.max(0.001, Math.max(rx, ry, rz)),
  };
}

function buildEulerXYZMatrix(rx: number, ry: number, rz: number): [
  number, number, number,
  number, number, number,
  number, number, number,
] {
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const cz = Math.cos(rz);
  const sz = Math.sin(rz);

  // Three.js Euler('XYZ') = Rx * Ry * Rz
  return [
    cy * cz, -cy * sz, sy,
    cx * sz + cz * sx * sy, cx * cz - sx * sy * sz, -cy * sx,
    sx * sz - cx * cz * sy, cz * sx + cx * sy * sz, cx * cy,
  ];
}

export function getEntityCapsule(entity: Entity): CapsuleCollider {
  const t = entity.transform;
  const rx = (t.width * Math.abs(t.scaleX)) * 0.5;
  const ry = (t.height * Math.abs(t.scaleY)) * 0.5;
  const rz = (t.depth * Math.abs(t.scaleZ)) * 0.5;
  const radius = Math.max(0.05, Math.max(rx, rz));
  const halfSegment = Math.max(0, ry - radius);
  return {
    x: t.x,
    y: t.y,
    z: t.z,
    radius,
    halfSegment,
  };
}

export function getEntityAABB(entity: Entity): AABB {
  if (entity.renderable.type === 'terrain3d') {
    return getTerrainBounds(entity);
  }
  const t = entity.transform;
  if (entity.colliderShape === 'sphere') {
    const s = getEntitySphere(entity);
    return {
      minX: s.x - s.radius,
      maxX: s.x + s.radius,
      minY: s.y - s.radius,
      maxY: s.y + s.radius,
      minZ: s.z - s.radius,
      maxZ: s.z + s.radius,
    };
  }
  if (entity.colliderShape === 'capsule') {
    const c = getEntityCapsule(entity);
    const hy = c.halfSegment + c.radius;
    return {
      minX: c.x - c.radius,
      maxX: c.x + c.radius,
      minY: c.y - hy,
      maxY: c.y + hy,
      minZ: c.z - c.radius,
      maxZ: c.z + c.radius,
    };
  }

  const hw = Math.max(0.001, (t.width * Math.abs(t.scaleX)) * 0.5);
  const hh = Math.max(0.001, (t.height * Math.abs(t.scaleY)) * 0.5);
  const hd = Math.max(0.001, (t.depth * Math.abs(t.scaleZ)) * 0.5);

  if (Math.abs(t.rotationX) > 1e-3 || Math.abs(t.rotationY) > 1e-3 || Math.abs(t.rotationZ) > 1e-3) {
    const m = buildEulerXYZMatrix(t.rotationX, t.rotationY, t.rotationZ);
    const wx = Math.abs(m[0]) * hw + Math.abs(m[1]) * hh + Math.abs(m[2]) * hd;
    const wy = Math.abs(m[3]) * hw + Math.abs(m[4]) * hh + Math.abs(m[5]) * hd;
    const wz = Math.abs(m[6]) * hw + Math.abs(m[7]) * hh + Math.abs(m[8]) * hd;
    return {
      minX: t.x - wx,
      maxX: t.x + wx,
      minY: t.y - wy,
      maxY: t.y + wy,
      minZ: t.z - wz,
      maxZ: t.z + wz,
    };
  }

  return {
    minX: t.x - hw,
    maxX: t.x + hw,
    minY: t.y - hh,
    maxY: t.y + hh,
    minZ: t.z - hd,
    maxZ: t.z + hd,
  };
}

export function testAABB(a: AABB, b: AABB): boolean {
  return (
    a.minX < b.maxX &&
    a.maxX > b.minX &&
    a.minY < b.maxY &&
    a.maxY > b.minY &&
    a.minZ < b.maxZ &&
    a.maxZ > b.minZ
  );
}

/**
 * A を B から押し出すための最小移動ベクトル（MTV）を計算する。
 * normal は B -> A の向き。
 */
export function computeMTV(a: AABB, b: AABB): MTV | null {
  const overlapX = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
  if (overlapX <= 0) return null;

  const overlapY = Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY);
  if (overlapY <= 0) return null;

  const overlapZ = Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ);
  if (overlapZ <= 0) return null;

  const centerAx = (a.minX + a.maxX) * 0.5;
  const centerBx = (b.minX + b.maxX) * 0.5;
  const centerAy = (a.minY + a.maxY) * 0.5;
  const centerBy = (b.minY + b.maxY) * 0.5;
  const centerAz = (a.minZ + a.maxZ) * 0.5;
  const centerBz = (b.minZ + b.maxZ) * 0.5;

  if (overlapX <= overlapY && overlapX <= overlapZ) {
    return {
      nx: centerAx < centerBx ? -1 : 1,
      ny: 0,
      nz: 0,
      penetration: overlapX,
    };
  }
  if (overlapY <= overlapX && overlapY <= overlapZ) {
    return {
      nx: 0,
      ny: centerAy < centerBy ? -1 : 1,
      nz: 0,
      penetration: overlapY,
    };
  }
  return {
    nx: 0,
    ny: 0,
    nz: centerAz < centerBz ? -1 : 1,
    penetration: overlapZ,
  };
}

/**
 * Sphere vs Sphere の MTV（B -> A 向き）
 */
export function computeSphereSphereMTV(
  a: SphereCollider,
  b: SphereCollider
): MTV | null {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  const distSq = dx * dx + dy * dy + dz * dz;
  const radiusSum = a.radius + b.radius;

  if (distSq >= radiusSum * radiusSum) {
    return null;
  }

  const dist = Math.sqrt(distSq);
  if (dist < 1e-6) {
    return { nx: 0, ny: 1, nz: 0, penetration: radiusSum };
  }

  return {
    nx: dx / dist,
    ny: dy / dist,
    nz: dz / dist,
    penetration: radiusSum - dist,
  };
}

/**
 * Sphere(A) vs AABB(B) の MTV（B -> A 向き）
 */
export function computeSphereAABBMTV(
  sphere: SphereCollider,
  box: AABB
): MTV | null {
  const closestX = Math.max(box.minX, Math.min(sphere.x, box.maxX));
  const closestY = Math.max(box.minY, Math.min(sphere.y, box.maxY));
  const closestZ = Math.max(box.minZ, Math.min(sphere.z, box.maxZ));

  const dx = sphere.x - closestX;
  const dy = sphere.y - closestY;
  const dz = sphere.z - closestZ;
  const distSq = dx * dx + dy * dy + dz * dz;

  if (distSq >= sphere.radius * sphere.radius) {
    return null;
  }

  const dist = Math.sqrt(distSq);
  if (dist > 1e-6) {
    return {
      nx: dx / dist,
      ny: dy / dist,
      nz: dz / dist,
      penetration: sphere.radius - dist,
    };
  }

  // 球の中心が AABB 内部にある場合は最も浅い面へ押し出す
  const penLeft = sphere.x - box.minX + sphere.radius;
  const penRight = box.maxX - sphere.x + sphere.radius;
  const penBottom = sphere.y - box.minY + sphere.radius;
  const penTop = box.maxY - sphere.y + sphere.radius;
  const penBack = sphere.z - box.minZ + sphere.radius;
  const penFront = box.maxZ - sphere.z + sphere.radius;

  const minPen = Math.min(penLeft, penRight, penBottom, penTop, penBack, penFront);
  if (minPen === penTop) return { nx: 0, ny: 1, nz: 0, penetration: penTop };
  if (minPen === penBottom) return { nx: 0, ny: -1, nz: 0, penetration: penBottom };
  if (minPen === penRight) return { nx: 1, ny: 0, nz: 0, penetration: penRight };
  if (minPen === penLeft) return { nx: -1, ny: 0, nz: 0, penetration: penLeft };
  if (minPen === penFront) return { nx: 0, ny: 0, nz: 1, penetration: penFront };
  return { nx: 0, ny: 0, nz: -1, penetration: penBack };
}

/**
 * Capsule(A) vs Sphere(B) の MTV（B -> A 向き）
 */
export function computeCapsuleSphereMTV(
  cap: CapsuleCollider,
  sphere: SphereCollider
): MTV | null {
  const closestY = Math.max(cap.y - cap.halfSegment, Math.min(sphere.y, cap.y + cap.halfSegment));
  return computeSphereSphereMTV(
    { x: cap.x, y: closestY, z: cap.z, radius: cap.radius },
    sphere
  );
}

/**
 * Capsule(A) vs Capsule(B) の MTV（B -> A 向き）
 */
export function computeCapsuleCapsuleMTV(
  a: CapsuleCollider,
  b: CapsuleCollider
): MTV | null {
  const aMin = a.y - a.halfSegment;
  const aMax = a.y + a.halfSegment;
  const bMin = b.y - b.halfSegment;
  const bMax = b.y + b.halfSegment;

  let ay: number;
  let by: number;
  if (aMax < bMin) {
    ay = aMax;
    by = bMin;
  } else if (bMax < aMin) {
    ay = aMin;
    by = bMax;
  } else {
    const mid = (Math.max(aMin, bMin) + Math.min(aMax, bMax)) * 0.5;
    ay = mid;
    by = mid;
  }
  return computeSphereSphereMTV(
    { x: a.x, y: ay, z: a.z, radius: a.radius },
    { x: b.x, y: by, z: b.z, radius: b.radius }
  );
}

/**
 * Capsule(A) vs AABB(B) の MTV（B -> A 向き）
 */
export function computeCapsuleAABBMTV(
  cap: CapsuleCollider,
  box: AABB
): MTV | null {
  const cMin = cap.y - cap.halfSegment;
  const cMax = cap.y + cap.halfSegment;
  const boxMidY = (box.minY + box.maxY) * 0.5;
  const clampedMidY = Math.max(cMin, Math.min(boxMidY, cMax));

  const sampleYs = cap.halfSegment > 1e-4 ? [cMin, clampedMidY, cMax] : [cap.y];
  let best: MTV | null = null;
  for (let i = 0; i < sampleYs.length; i++) {
    const mtv = computeSphereAABBMTV(
      { x: cap.x, y: sampleYs[i], z: cap.z, radius: cap.radius },
      box
    );
    if (mtv && (!best || mtv.penetration > best.penetration)) {
      best = mtv;
    }
  }
  return best;
}

function isRotatedStaticSlope(entity: Entity): boolean {
  if (!entity.isStatic || entity.colliderShape !== 'box') return false;
  const t = entity.transform;
  if (Math.abs(t.rotationX) > 0.01 || Math.abs(t.rotationZ) > 0.01) {
    return true;
  }
  // 90° 単位の Y 回転は getEntityAABB が厳密一致するため、任意角度の Y 回転壁のみ OBB 近似を使う
  return Math.abs(Math.sin(t.rotationY)) > 0.01 && Math.abs(Math.cos(t.rotationY)) > 0.01;
}

function computeEntityVsRotatedBoxMTV(other: Entity, slope: Entity): MTV | null {
  const st = slope.transform;
  const m = buildEulerXYZMatrix(st.rotationX, st.rotationY, st.rotationZ);
  const hx = Math.max(0.001, (st.width * Math.abs(st.scaleX)) * 0.5);
  const hy = Math.max(0.001, (st.height * Math.abs(st.scaleY)) * 0.5);
  const hz = Math.max(0.001, (st.depth * Math.abs(st.scaleZ)) * 0.5);
  const localBox: AABB = { minX: -hx, maxX: hx, minY: -hy, maxY: hy, minZ: -hz, maxZ: hz };

  // World -> Slope Local (R^T * v)
  const toLocal = (wx: number, wy: number, wz: number): [number, number, number] => {
    const dx = wx - st.x;
    const dy = wy - st.y;
    const dz = wz - st.z;
    return [
      m[0] * dx + m[3] * dy + m[6] * dz,
      m[1] * dx + m[4] * dy + m[7] * dz,
      m[2] * dx + m[5] * dy + m[8] * dz,
    ];
  };

  let best: MTV | null = null;
  if (other.colliderShape === 'capsule') {
    const cap = getEntityCapsule(other);
    const ys = cap.halfSegment > 1e-4 ? [cap.y - cap.halfSegment, cap.y, cap.y + cap.halfSegment] : [cap.y];
    for (const wy of ys) {
      const [lx, ly, lz] = toLocal(cap.x, wy, cap.z);
      const mtv = computeSphereAABBMTV({ x: lx, y: ly, z: lz, radius: cap.radius }, localBox);
      if (mtv && (!best || mtv.penetration > best.penetration)) best = mtv;
    }
  } else if (other.colliderShape === 'sphere') {
    const sp = getEntitySphere(other);
    const [lx, ly, lz] = toLocal(sp.x, sp.y, sp.z);
    best = computeSphereAABBMTV({ x: lx, y: ly, z: lz, radius: sp.radius }, localBox);
  } else {
    const ot = other.transform;
    const rApprox = Math.max(
      0.05,
      Math.min(ot.width * Math.abs(ot.scaleX), ot.height * Math.abs(ot.scaleY), ot.depth * Math.abs(ot.scaleZ)) * 0.5
    );
    const hh = Math.max(0, (ot.height * Math.abs(ot.scaleY)) * 0.5 - rApprox);
    const ys = hh > 1e-4 ? [ot.y - hh, ot.y + hh] : [ot.y];
    for (const wy of ys) {
      const [lx, ly, lz] = toLocal(ot.x, wy, ot.z);
      const mtv = computeSphereAABBMTV({ x: lx, y: ly, z: lz, radius: rApprox }, localBox);
      if (mtv && (!best || mtv.penetration > best.penetration)) best = mtv;
    }
  }

  if (!best) return null;
  // Local Normal -> World Normal (R * n)
  return {
    nx: m[0] * best.nx + m[1] * best.ny + m[2] * best.nz,
    ny: m[3] * best.nx + m[4] * best.ny + m[5] * best.nz,
    nz: m[6] * best.nx + m[7] * best.ny + m[8] * best.nz,
    penetration: best.penetration,
  };
}

const TERRAIN_WALKABLE_NY = 0.55;

function computeEntityTerrainMTV(dynamicEntity: Entity, terrainEntity: Entity): MTV | null {
  const dynBox = getEntityAABB(dynamicEntity);
  const cx = dynamicEntity.transform.x;
  const cz = dynamicEntity.transform.z;

  const hCenter = sampleTerrainHeight(terrainEntity, cx, cz);
  const ox = Math.min(0.45, (dynBox.maxX - dynBox.minX) * 0.35);
  const oz = Math.min(0.45, (dynBox.maxZ - dynBox.minZ) * 0.35);

  let groundY = hCenter !== null ? hCenter : -Infinity;
  if (ox > 0.01 && oz > 0.01) {
    const s1 = sampleTerrainHeight(terrainEntity, cx - ox, cz - oz);
    const s2 = sampleTerrainHeight(terrainEntity, cx + ox, cz - oz);
    const s3 = sampleTerrainHeight(terrainEntity, cx - ox, cz + oz);
    const s4 = sampleTerrainHeight(terrainEntity, cx + ox, cz + oz);
    if (s1 !== null && s1 > groundY) groundY = s1;
    if (s2 !== null && s2 > groundY) groundY = s2;
    if (s3 !== null && s3 > groundY) groundY = s3;
    if (s4 !== null && s4 > groundY) groundY = s4;
  }

  if (!Number.isFinite(groundY)) return null;

  const penetration = groundY - dynBox.minY;
  if (penetration <= 0) return null;

  const cfg = normalizeTerrainConfig(terrainEntity.renderable.terrain);
  const maxCatchDepth = Math.max(10, cfg.heightScale * 1.5 + 10);
  if (penetration > maxCatchDepth && dynBox.maxY < groundY - maxCatchDepth) {
    return null;
  }

  const normal = sampleTerrainNormal(terrainEntity, cx, cz);
  if (normal.y >= TERRAIN_WALKABLE_NY) {
    // 歩行可能な斜面は真上 (+Y) に押し出して接地安定＆スムーズな登坂を実現する
    return {
      nx: 0,
      ny: 1,
      nz: 0,
      penetration,
    };
  }

  // 急崖は真の表面法線方向へ押し出して崖登りを防ぎつつ自然に滑落させる
  const projectedPen = Math.max(0.001, penetration * Math.max(0.2, normal.y));
  return {
    nx: normal.x,
    ny: normal.y,
    nz: normal.z,
    penetration: projectedPen,
  };
}

export function computeEntityMTV(a: Entity, b: Entity): MTV | null {
  const aIsTerrain = a.renderable.type === 'terrain3d';
  const bIsTerrain = b.renderable.type === 'terrain3d';
  if (aIsTerrain || bIsTerrain) {
    if (aIsTerrain && bIsTerrain) return null;
    if (bIsTerrain) {
      return computeEntityTerrainMTV(a, b);
    }
    const mtv = computeEntityTerrainMTV(b, a);
    if (!mtv) return null;
    return { nx: -mtv.nx, ny: -mtv.ny, nz: -mtv.nz, penetration: mtv.penetration };
  }

  if (!a.isStatic && isRotatedStaticSlope(b)) {
    return computeEntityVsRotatedBoxMTV(a, b);
  }
  if (isRotatedStaticSlope(a) && !b.isStatic) {
    const mtv = computeEntityVsRotatedBoxMTV(b, a);
    if (!mtv) return null;
    return { nx: -mtv.nx, ny: -mtv.ny, nz: -mtv.nz, penetration: mtv.penetration };
  }

  const aShape = a.colliderShape;
  const bShape = b.colliderShape;

  if (aShape === 'capsule' && bShape === 'capsule') {
    return computeCapsuleCapsuleMTV(getEntityCapsule(a), getEntityCapsule(b));
  }
  if (aShape === 'capsule' && bShape === 'sphere') {
    return computeCapsuleSphereMTV(getEntityCapsule(a), getEntitySphere(b));
  }
  if (aShape === 'sphere' && bShape === 'capsule') {
    const mtv = computeCapsuleSphereMTV(getEntityCapsule(b), getEntitySphere(a));
    if (!mtv) return null;
    return { nx: -mtv.nx, ny: -mtv.ny, nz: -mtv.nz, penetration: mtv.penetration };
  }
  if (aShape === 'capsule' && bShape === 'box') {
    return computeCapsuleAABBMTV(getEntityCapsule(a), getEntityAABB(b));
  }
  if (aShape === 'box' && bShape === 'capsule') {
    const mtv = computeCapsuleAABBMTV(getEntityCapsule(b), getEntityAABB(a));
    if (!mtv) return null;
    return { nx: -mtv.nx, ny: -mtv.ny, nz: -mtv.nz, penetration: mtv.penetration };
  }
  if (aShape === 'sphere' && bShape === 'sphere') {
    return computeSphereSphereMTV(getEntitySphere(a), getEntitySphere(b));
  }
  if (aShape === 'sphere' && bShape === 'box') {
    return computeSphereAABBMTV(getEntitySphere(a), getEntityAABB(b));
  }
  if (aShape === 'box' && bShape === 'sphere') {
    const mtv = computeSphereAABBMTV(getEntitySphere(b), getEntityAABB(a));
    if (!mtv) return null;
    return {
      nx: -mtv.nx,
      ny: -mtv.ny,
      nz: -mtv.nz,
      penetration: mtv.penetration,
    };
  }
  return computeMTV(getEntityAABB(a), getEntityAABB(b));
}

const CELL_COORD_BIAS = 65536;
const CELL_COORD_SPAN = 131072; // 131072^3 = 2.25e15 < Number.MAX_SAFE_INTEGER (9.007e15)

function packCellKey(cx: number, cy: number, cz: number): number | null {
  if (
    cx >= -CELL_COORD_BIAS &&
    cx < CELL_COORD_BIAS &&
    cy >= -CELL_COORD_BIAS &&
    cy < CELL_COORD_BIAS &&
    cz >= -CELL_COORD_BIAS &&
    cz < CELL_COORD_BIAS
  ) {
    return ((cx + CELL_COORD_BIAS) * CELL_COORD_SPAN + (cy + CELL_COORD_BIAS)) * CELL_COORD_SPAN + (cz + CELL_COORD_BIAS);
  }
  return null;
}

/**
 * Spatial Hash Grid による広域フェーズ（Broad-phase）空間分割。
 * 総当たり O(N^2) を回避し、数値パッキングキーで文字列生成を抑えながら近傍セル候補を返す。
 */
export class SpatialHashGrid {
  private readonly cellSize: number;
  private readonly cells = new Map<number, number[]>();
  private readonly overflowCells = new Map<string, number[]>();

  constructor(cellSize = 4) {
    this.cellSize = Math.max(0.5, cellSize);
  }

  getCellSize(): number {
    return this.cellSize;
  }

  clear(): void {
    this.cells.clear();
    if (this.overflowCells.size > 0) {
      this.overflowCells.clear();
    }
  }

  insert(index: number, aabb: AABB): void {
    const minCx = Math.floor(aabb.minX / this.cellSize);
    const maxCx = Math.floor(aabb.maxX / this.cellSize);
    const minCy = Math.floor(aabb.minY / this.cellSize);
    const maxCy = Math.floor(aabb.maxY / this.cellSize);
    const minCz = Math.floor(aabb.minZ / this.cellSize);
    const maxCz = Math.floor(aabb.maxZ / this.cellSize);

    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        for (let cz = minCz; cz <= maxCz; cz++) {
          const packed = packCellKey(cx, cy, cz);
          if (packed !== null) {
            let bucket = this.cells.get(packed);
            if (!bucket) {
              bucket = [];
              this.cells.set(packed, bucket);
            }
            bucket.push(index);
          } else {
            const key = `${cx},${cy},${cz}`;
            let bucket = this.overflowCells.get(key);
            if (!bucket) {
              bucket = [];
              this.overflowCells.set(key, bucket);
            }
            bucket.push(index);
          }
        }
      }
    }
  }

  queryPairs(): Array<[number, number]> {
    const pairs: Array<[number, number]> = [];
    const seen = new Set<number>();
    const PAIR_STRIDE = 16777216;

    const collectBucket = (bucket: number[]) => {
      const len = bucket.length;
      if (len < 2) return;
      for (let i = 0; i < len; i++) {
        const a = bucket[i];
        for (let j = i + 1; j < len; j++) {
          const b = bucket[j];
          const lo = a < b ? a : b;
          const hi = a < b ? b : a;
          const pairKey = lo * PAIR_STRIDE + hi;
          if (!seen.has(pairKey)) {
            seen.add(pairKey);
            pairs.push([lo, hi]);
          }
        }
      }
    };

    for (const bucket of this.cells.values()) {
      collectBucket(bucket);
    }
    for (const bucket of this.overflowCells.values()) {
      collectBucket(bucket);
    }

    return pairs;
  }

  /**
   * 対象セル群に含まれるインデックス候補を重複排除して返す。
   */
  queryAABB(aabb: AABB, out: Set<number>): void {
    const minCx = Math.floor(aabb.minX / this.cellSize);
    const maxCx = Math.floor(aabb.maxX / this.cellSize);
    const minCy = Math.floor(aabb.minY / this.cellSize);
    const maxCy = Math.floor(aabb.maxY / this.cellSize);
    const minCz = Math.floor(aabb.minZ / this.cellSize);
    const maxCz = Math.floor(aabb.maxZ / this.cellSize);

    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        for (let cz = minCz; cz <= maxCz; cz++) {
          const packed = packCellKey(cx, cy, cz);
          const bucket =
            packed !== null
              ? this.cells.get(packed)
              : this.overflowCells.get(`${cx},${cy},${cz}`);
          if (!bucket) continue;
          for (let i = 0; i < bucket.length; i++) {
            out.add(bucket[i]);
          }
        }
      }
    }
  }
}

export interface StaticBroadphaseStats {
  rebuildCount: number;
  hitCount: number;
  cachedStaticCount: number;
  largeStaticCount: number;
  volatileStaticCount: number;
}

const LARGE_STATIC_CELL_THRESHOLD = 64;

function isVolatileStaticEntity(entity: Entity): boolean {
  const c = entity.components;
  return Boolean(c.patrol || c.pathFollower || c.spinner);
}

function shapeCodeOf(entity: Entity): number {
  if (entity.colliderShape === 'sphere') return 1;
  if (entity.colliderShape === 'capsule') return 2;
  return 0;
}

function hashStaticEntity(sig: number, idx: number, entity: Entity): number {
  const t = entity.transform;
  let terrainHash = 0;
  if (entity.renderable.type === 'terrain3d') {
    const tc = normalizeTerrainConfig(entity.renderable.terrain);
    const biomeCode = tc.biome.charCodeAt(0) * 31 + tc.biome.length;
    terrainHash =
      ((tc.seed * 1931 +
        tc.width * 73 +
        tc.depth * 137 +
        tc.heightScale * 251 +
        tc.frequency * 99991 +
        tc.octaves * 97 +
        tc.flatCenterRadius * 59 +
        tc.seaLevel * 43 +
        biomeCode * 17) |
        0);
  }
  const h =
    ((idx * 131 +
      t.x * 73856 +
      t.y * 19349 +
      t.z * 83492 +
      t.rotationX * 1543 +
      t.rotationY * 3191 +
      t.rotationZ * 6271 +
      t.width * 1237 +
      t.height * 4561 +
      t.depth * 7919 +
      t.scaleX * 997 +
      t.scaleY * 2053 +
      t.scaleZ * 4099 +
      shapeCodeOf(entity) * 53 +
      (entity.isTrigger ? 17 : 0) +
      terrainHash) |
      0);
  return (Math.imul(sig, 31) + h) | 0;
}

/**
 * 静的 Entity 用の SpatialHashGrid キャッシュ。
 * 広大なマップで数千〜数万の静的オブジェクトが変化しないフレームではグリッド再構築と AABB 再計算を完全に省略し、
 * patrol / pathFollower / spinner 等の動く静的足場だけを軽量に毎フレーム分離更新する。
 */
export class StaticBroadphaseCache {
  private cellSize: number;
  private grid: SpatialHashGrid;
  private readonly largeStaticIndices: number[] = [];
  private readonly volatileStaticIndices: number[] = [];
  private readonly immobileRefs: Entity[] = [];
  private readonly immobileIndices: number[] = [];
  private readonly cachedBoxes = new Map<number, AABB>();
  private lastSignature = 0;
  private initialized = false;
  private rebuildCount = 0;
  private hitCount = 0;

  constructor(cellSize = 4) {
    this.cellSize = Math.max(0.5, cellSize);
    this.grid = new SpatialHashGrid(this.cellSize);
  }

  clear(): void {
    this.grid.clear();
    this.largeStaticIndices.length = 0;
    this.volatileStaticIndices.length = 0;
    this.immobileRefs.length = 0;
    this.immobileIndices.length = 0;
    this.cachedBoxes.clear();
    this.lastSignature = 0;
    this.initialized = false;
  }

  getStats(): StaticBroadphaseStats {
    return {
      rebuildCount: this.rebuildCount,
      hitCount: this.hitCount,
      cachedStaticCount: this.immobileRefs.length,
      largeStaticCount: this.largeStaticIndices.length,
      volatileStaticCount: this.volatileStaticIndices.length,
    };
  }

  sync(
    entities: Entity[],
    cellSize: number,
    aabbsOut: AABB[]
  ): {
    staticGrid: SpatialHashGrid;
    largeStaticIndices: readonly number[];
    volatileStaticIndices: readonly number[];
  } {
    const normalizedCell = Math.max(0.5, cellSize);
    this.volatileStaticIndices.length = 0;

    let mismatch = !this.initialized || normalizedCell !== this.cellSize;
    let immobileCount = 0;
    let sig = 17;

    for (let i = 0; i < entities.length; i++) {
      const entity = entities[i];
      if (!entity.isStatic || entity.renderable.type === 'empty' || entity.renderable.type === 'voxelWorld') continue;

      if (isVolatileStaticEntity(entity)) {
        this.volatileStaticIndices.push(i);
        aabbsOut[i] = getEntityAABB(entity);
        entity.physicsDirty = false;
        continue;
      }

      if (entity.physicsDirty) {
        entity.physicsDirty = false;
        mismatch = true;
      }
      if (
        !mismatch &&
        (immobileCount >= this.immobileRefs.length ||
          this.immobileRefs[immobileCount] !== entity ||
          this.immobileIndices[immobileCount] !== i)
      ) {
        mismatch = true;
      }
      sig = hashStaticEntity(sig, i, entity);
      immobileCount++;
    }

    if (!mismatch && immobileCount === this.immobileRefs.length && sig === this.lastSignature) {
      this.hitCount++;
      for (let k = 0; k < this.immobileIndices.length; k++) {
        const idx = this.immobileIndices[k];
        const box = this.cachedBoxes.get(idx);
        if (box) {
          aabbsOut[idx] = box;
        }
      }
      return {
        staticGrid: this.grid,
        largeStaticIndices: this.largeStaticIndices,
        volatileStaticIndices: this.volatileStaticIndices,
      };
    }

    if (normalizedCell !== this.cellSize) {
      this.cellSize = normalizedCell;
      this.grid = new SpatialHashGrid(normalizedCell);
    } else {
      this.grid.clear();
    }

    this.largeStaticIndices.length = 0;
    this.immobileRefs.length = 0;
    this.immobileIndices.length = 0;
    this.cachedBoxes.clear();

    for (let i = 0; i < entities.length; i++) {
      const entity = entities[i];
      if (!entity.isStatic || entity.renderable.type === 'empty' || entity.renderable.type === 'voxelWorld') continue;
      if (isVolatileStaticEntity(entity)) continue;

      const box = getEntityAABB(entity);
      aabbsOut[i] = box;
      this.cachedBoxes.set(i, box);
      this.immobileRefs.push(entity);
      this.immobileIndices.push(i);

      if (getAABBCellCount(box, this.cellSize) > LARGE_STATIC_CELL_THRESHOLD) {
        this.largeStaticIndices.push(i);
      } else {
        this.grid.insert(i, box);
      }
    }

    this.lastSignature = sig;
    this.initialized = true;
    this.rebuildCount++;

    return {
      staticGrid: this.grid,
      largeStaticIndices: this.largeStaticIndices,
      volatileStaticIndices: this.volatileStaticIndices,
    };
  }
}

function getAABBCellCount(aabb: AABB, cellSize: number): number {
  const nx = Math.floor(aabb.maxX / cellSize) - Math.floor(aabb.minX / cellSize) + 1;
  const ny = Math.floor(aabb.maxY / cellSize) - Math.floor(aabb.minY / cellSize) + 1;
  const nz = Math.floor(aabb.maxZ / cellSize) - Math.floor(aabb.minZ / cellSize) + 1;
  return nx * ny * nz;
}

function computeSubsteps(
  entities: Entity[],
  dt: number,
  maxSubsteps: number
): number {
  let maxRatio = 1;
  for (const entity of entities) {
    if (entity.isStatic) continue;
    const speed = Math.hypot(entity.vx, entity.vy, entity.vz);
    if (speed <= 0.001) continue;

    const minHalfExtent = Math.max(
      0.15,
      Math.min(
        entity.transform.width * Math.abs(entity.transform.scaleX),
        entity.transform.height * Math.abs(entity.transform.scaleY),
        entity.transform.depth * Math.abs(entity.transform.scaleZ)
      ) * 0.5
    );
    const travel = speed * dt;
    // 1 サブステップで最小半幅の 50% を超えないように分割してすり抜けを防ぐ
    const ratio = Math.ceil(travel / (minHalfExtent * 0.5));
    if (ratio > maxRatio) {
      maxRatio = ratio;
    }
  }
  return Math.min(Math.max(1, maxRatio), maxSubsteps);
}

export function stepPhysics(
  entities: Entity[],
  dt: number,
  gravityOrOptions: number | StepPhysicsOptions = -24
): CollisionEvent[] {
  const options: StepPhysicsOptions =
    typeof gravityOrOptions === 'number'
      ? { gravity: gravityOrOptions }
      : gravityOrOptions;

  const gravity = options.gravity ?? -24;
  const cellSize = options.cellSize ?? 4;
  const maxSubsteps = options.maxSubsteps ?? 8;
  const clampedDt = Math.min(Math.max(dt, 0), 0.05);
  if (clampedDt === 0 || entities.length === 0) {
    return [];
  }

  const dynamicIndices: number[] = [];
  const aabbs = new Array<AABB>(entities.length);

  for (let i = 0; i < entities.length; i++) {
    const entity = entities[i];
    if (entity.renderable.type === 'empty' || entity.renderable.type === 'voxelWorld') continue;
    if (!entity.isStatic) {
      entity.grounded = false;
      dynamicIndices.push(i);
    }
  }

  // 動的 Entity が 0 件なら即リターン（静的×静的の無駄な処理を完全に省く）
  if (dynamicIndices.length === 0) {
    return [];
  }

  let staticGrid: SpatialHashGrid;
  let largeStaticIndices: readonly number[];
  let volatileStaticIndices: readonly number[] = [];

  if (options.staticCache) {
    const synced = options.staticCache.sync(entities, cellSize, aabbs);
    staticGrid = synced.staticGrid;
    largeStaticIndices = synced.largeStaticIndices;
    volatileStaticIndices = synced.volatileStaticIndices;
  } else {
    const freshGrid = new SpatialHashGrid(cellSize);
    const freshLarge: number[] = [];
    // 静的 Entity の AABB とグリッドをサブステップ間で 1 回だけ構築
    for (let i = 0; i < entities.length; i++) {
      const entity = entities[i];
      if (entity.renderable.type === 'empty' || entity.renderable.type === 'voxelWorld') continue;
      if (!entity.isStatic) continue;
      const box = getEntityAABB(entity);
      aabbs[i] = box;
      if (getAABBCellCount(box, cellSize) > LARGE_STATIC_CELL_THRESHOLD) {
        freshLarge.push(i);
      } else {
        freshGrid.insert(i, box);
      }
    }
    staticGrid = freshGrid;
    largeStaticIndices = freshLarge;
  }

  const substeps = computeSubsteps(entities, clampedDt, maxSubsteps);
  const subDt = clampedDt / substeps;
  const dynamicGrid = new SpatialHashGrid(cellSize);
  const queryHits = new Set<number>();

  const eventMap = new Map<string, CollisionEvent>();

  for (let step = 0; step < substeps; step++) {
    dynamicGrid.clear();
    for (let d = 0; d < dynamicIndices.length; d++) {
      const idx = dynamicIndices[d];
      const entity = entities[idx];
      if (entity.gravityScale !== 0) {
        entity.vy += gravity * entity.gravityScale * subDt;
      }
      entity.transform.x += entity.vx * subDt;
      entity.transform.y += entity.vy * subDt;
      entity.transform.z += entity.vz * subDt;
      entity.physicsDirty = false;
      const box = getEntityAABB(entity);
      aabbs[idx] = box;
      dynamicGrid.insert(idx, box);
    }

    const candidatePairs: Array<[number, number]> = [];
    const seenPairs = new Set<number>();
    const nEnt = entities.length;
    const pushPair = (ia: number, ib: number): void => {
      if (ia === ib) return;
      const lo = ia < ib ? ia : ib;
      const hi = ia < ib ? ib : ia;
      const pairKeyNum = lo * nEnt + hi;
      if (seenPairs.has(pairKeyNum)) return;
      seenPairs.add(pairKeyNum);
      candidatePairs.push([lo, hi]);
    };

    for (let d = 0; d < dynamicIndices.length; d++) {
      const dynIdx = dynamicIndices[d];
      const dynBox = aabbs[dynIdx];

      queryHits.clear();
      staticGrid.queryAABB(dynBox, queryHits);
      for (const staticIdx of queryHits) {
        if (testAABB(dynBox, aabbs[staticIdx])) {
          pushPair(dynIdx, staticIdx);
        }
      }

      for (let l = 0; l < largeStaticIndices.length; l++) {
        const largeIdx = largeStaticIndices[l];
        if (testAABB(dynBox, aabbs[largeIdx])) {
          pushPair(dynIdx, largeIdx);
        }
      }

      for (let v = 0; v < volatileStaticIndices.length; v++) {
        const volIdx = volatileStaticIndices[v];
        if (testAABB(dynBox, aabbs[volIdx])) {
          pushPair(dynIdx, volIdx);
        }
      }

      queryHits.clear();
      dynamicGrid.queryAABB(dynBox, queryHits);
      for (const otherDynIdx of queryHits) {
        if (otherDynIdx > dynIdx && testAABB(dynBox, aabbs[otherDynIdx])) {
          pushPair(dynIdx, otherDynIdx);
        }
      }
    }

    // 動的ボディが隣接床ブロックの継ぎ目（シーム）に引っかからないよう、
    // キャッシュ済み AABB の垂直重なりが浅い床接触ペアを水平壁接触ペアより先に解決する
    candidatePairs.sort(([ia, ib], [ja, jb]) => {
      const boxA1 = aabbs[ia];
      const boxB1 = aabbs[ib];
      const oy1 = Math.min(boxA1.maxY, boxB1.maxY) - Math.max(boxA1.minY, boxB1.minY);

      const boxA2 = aabbs[ja];
      const boxB2 = aabbs[jb];
      const oy2 = Math.min(boxA2.maxY, boxB2.maxY) - Math.max(boxA2.minY, boxB2.minY);

      return oy1 - oy2;
    });

    for (const [idxA, idxB] of candidatePairs) {
      const a = entities[idxA];
      const b = entities[idxB];
      if (a.isStatic && b.isStatic) continue;

      let mtv = computeEntityMTV(a, b);
      if (!mtv) continue;

      const isTrigger = a.isTrigger || b.isTrigger;

      // 隣接ボクセル床の継ぎ目引っかかり防止（Step-up skin tolerance）:
      // 動的ボディの足元が静的ブロックの上面ごく近く（0.08以内）にあり水平押し出し判定になった場合、上方向へ解決する
      if (!isTrigger && mtv.ny === 0) {
        if (!a.isStatic && b.isStatic && a.vy <= 0.1) {
          const boxA = aabbs[idxA];
          const boxB = aabbs[idxB];
          const stepUp = boxB.maxY - boxA.minY;
          if (stepUp > 0 && stepUp <= 0.08) {
            mtv = { nx: 0, ny: 1, nz: 0, penetration: stepUp };
          }
        } else if (a.isStatic && !b.isStatic && b.vy <= 0.1) {
          const boxA = aabbs[idxA];
          const boxB = aabbs[idxB];
          const stepUp = boxA.maxY - boxB.minY;
          if (stepUp > 0 && stepUp <= 0.08) {
            mtv = { nx: 0, ny: -1, nz: 0, penetration: stepUp };
          }
        }
      }

      const pairKey = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
      if (!eventMap.has(pairKey)) {
        eventMap.set(pairKey, {
          entityA: a,
          entityB: b,
          normalX: mtv.nx,
          normalY: mtv.ny,
          normalZ: mtv.nz,
          penetration: mtv.penetration,
          isTrigger,
        });
      }

      if (isTrigger) continue;

      if (!a.isStatic && b.isStatic) {
        a.transform.x += mtv.nx * mtv.penetration;
        a.transform.y += mtv.ny * mtv.penetration;
        a.transform.z += mtv.nz * mtv.penetration;
        aabbs[idxA] = getEntityAABB(a);

        const vn = a.vx * mtv.nx + a.vy * mtv.ny + a.vz * mtv.nz;
        if (vn < 0) {
          a.vx -= vn * mtv.nx;
          a.vy -= vn * mtv.ny;
          a.vz -= vn * mtv.nz;
        }
        if (mtv.ny > 0.45) a.grounded = true;
      } else if (a.isStatic && !b.isStatic) {
        b.transform.x -= mtv.nx * mtv.penetration;
        b.transform.y -= mtv.ny * mtv.penetration;
        b.transform.z -= mtv.nz * mtv.penetration;
        aabbs[idxB] = getEntityAABB(b);

        const vn = b.vx * mtv.nx + b.vy * mtv.ny + b.vz * mtv.nz;
        if (vn > 0) {
          b.vx -= vn * mtv.nx;
          b.vy -= vn * mtv.ny;
          b.vz -= vn * mtv.nz;
        }
        if (mtv.ny < -0.45) b.grounded = true;
      } else {
        const half = mtv.penetration * 0.5;
        a.transform.x += mtv.nx * half;
        a.transform.y += mtv.ny * half;
        a.transform.z += mtv.nz * half;
        b.transform.x -= mtv.nx * half;
        b.transform.y -= mtv.ny * half;
        b.transform.z -= mtv.nz * half;
        aabbs[idxA] = getEntityAABB(a);
        aabbs[idxB] = getEntityAABB(b);

        if (mtv.ny > 0.45) a.grounded = true;
        if (mtv.ny < -0.45) b.grounded = true;
      }
    }
  }

  return Array.from(eventMap.values());
}
