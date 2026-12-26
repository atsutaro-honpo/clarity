import type RAPIER from '@dimforge/rapier3d-compat';
import type { ColliderShape, Entity } from '../core/Entity';
import type { Scene } from '../core/Scene';
import {
  getTerrainSignature,
  normalizeTerrainConfig,
  sampleTerrainLocalHeight,
} from '../core/Terrain';
import { type CollisionEvent, computeEntityMTV } from './Collision';
import type { IPhysicsEngine } from './IPhysicsEngine';

type RapierModule = typeof import('@dimforge/rapier3d-compat')['default'];

interface BodyRecord {
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  isStatic: boolean;
  isTrigger: boolean;
  colliderShape: ColliderShape;
  hx: number;
  hy: number;
  hz: number;
  // 直近の物理ステップで同期済みの状態（外部変更のみ検知して上書きを防ぐ）
  lastX: number;
  lastY: number;
  lastZ: number;
  lastRx: number;
  lastRy: number;
  lastRz: number;
  lastVx: number;
  lastVy: number;
  lastVz: number;
  lastGravityScale: number;
  lastFriction: number;
  lastRestitution: number;
  lastLockRotations: boolean;
  terrainSignature: string;
}

export interface RapierPhysicsOptions {
  gravity?: number;
  lockRotations?: boolean;
}

const EPS = 1e-4;

function eulerXYZToQuat(
  rx: number,
  ry: number,
  rz: number
): { x: number; y: number; z: number; w: number } {
  const c1 = Math.cos(rx * 0.5);
  const c2 = Math.cos(ry * 0.5);
  const c3 = Math.cos(rz * 0.5);
  const s1 = Math.sin(rx * 0.5);
  const s2 = Math.sin(ry * 0.5);
  const s3 = Math.sin(rz * 0.5);

  return {
    x: s1 * c2 * c3 + c1 * s2 * s3,
    y: c1 * s2 * c3 - s1 * c2 * s3,
    z: c1 * c2 * s3 + s1 * s2 * c3,
    w: c1 * c2 * c3 - s1 * s2 * s3,
  };
}

function quatToEulerXYZ(q: {
  x: number;
  y: number;
  z: number;
  w: number;
}): { rx: number; ry: number; rz: number } {
  const sinrCosp = 2 * (q.w * q.x + q.y * q.z);
  const cosrCosp = 1 - 2 * (q.x * q.x + q.y * q.y);
  const rx = Math.atan2(sinrCosp, cosrCosp);

  const sinp = 2 * (q.w * q.y - q.z * q.x);
  const ry = Math.abs(sinp) >= 1 ? Math.sign(sinp) * (Math.PI / 2) : Math.asin(sinp);

  const sinyCosp = 2 * (q.w * q.z + q.x * q.y);
  const cosyCosp = 1 - 2 * (q.y * q.y + q.z * q.z);
  const rz = Math.atan2(sinyCosp, cosyCosp);

  return { rx, ry, rz };
}

export class RapierPhysics implements IPhysicsEngine {
  readonly name = 'RapierPhysics';
  private readonly gravity: number;
  private readonly lockRotations: boolean;
  private initialized = false;
  private rapier: RapierModule | null = null;
  private world: RAPIER.World | null = null;
  private eventQueue: RAPIER.EventQueue | null = null;
  private readonly records = new Map<string, BodyRecord>();
  private readonly colliderToEntityId = new Map<number, string>();

  constructor(options: RapierPhysicsOptions = {}) {
    this.gravity = options.gravity ?? -24;
    this.lockRotations = options.lockRotations ?? true;
  }

  async init(): Promise<void> {
    if (!this.rapier) {
      const mod = await import('@dimforge/rapier3d-compat');
      this.rapier = (mod.default ?? mod) as RapierModule;
    }
    const rapier = this.rapier;
    if (!this.initialized) {
      await rapier.init();
      this.initialized = true;
    }
    if (!this.world) {
      this.world = new rapier.World({ x: 0, y: this.gravity, z: 0 });
      this.eventQueue = new rapier.EventQueue(true);
    }
  }

  private getHalfExtents(entity: Entity): { hx: number; hy: number; hz: number } {
    const t = entity.transform;
    return {
      hx: Math.max(0.05, (t.width * Math.abs(t.scaleX)) * 0.5),
      hy: Math.max(0.05, (t.height * Math.abs(t.scaleY)) * 0.5),
      hz: Math.max(0.05, (t.depth * Math.abs(t.scaleZ)) * 0.5),
    };
  }

  private createBodyForEntity(entity: Entity): BodyRecord {
    const rapier = this.rapier;
    if (!this.world || !rapier) {
      throw new Error('RapierPhysics is not initialized. Call init() first.');
    }

    const t = entity.transform;
    const { hx, hy, hz } = this.getHalfExtents(entity);
    const quat = eulerXYZToQuat(t.rotationX, t.rotationY, t.rotationZ);

    const bodyDesc = entity.isStatic
      ? rapier.RigidBodyDesc.fixed()
      : rapier.RigidBodyDesc.dynamic();

    const effectiveLockRotations = entity.lockRotations ?? this.lockRotations;
    const effectiveFriction = Math.max(0, entity.friction ?? 0.0);
    const effectiveRestitution = Math.max(0, Math.min(1, entity.restitution ?? 0.0));

    bodyDesc.setTranslation(t.x, t.y, t.z);
    bodyDesc.setRotation(quat);
    if (!entity.isStatic) {
      bodyDesc.setGravityScale(entity.gravityScale);
      bodyDesc.setLinvel(entity.vx, entity.vy, entity.vz);
      bodyDesc.setCcdEnabled(true);
      if (effectiveLockRotations) {
        bodyDesc.lockRotations();
      }
    }

    const body = this.world.createRigidBody(bodyDesc);
    const terrainSig =
      entity.renderable.type === 'terrain3d'
        ? getTerrainSignature(entity.renderable.terrain)
        : '';

    let baseCollider: RAPIER.ColliderDesc;
    if (entity.renderable.type === 'terrain3d') {
      const cfg = normalizeTerrainConfig(entity.renderable.terrain);
      // Rapier heightfield: (nrows + 1) x (ncols + 1) column-major Float32Array
      // col j -> X in [-width/2, +width/2], row i -> Z in [-depth/2, +depth/2]
      const segs = Math.min(cfg.segments, 96);
      const nrows = segs;
      const ncols = segs;
      const heights = new Float32Array((nrows + 1) * (ncols + 1));
      const halfW = cfg.width * 0.5;
      const halfD = cfg.depth * 0.5;
      for (let col = 0; col <= ncols; col++) {
        const localX = -halfW + (col / ncols) * cfg.width;
        for (let row = 0; row <= nrows; row++) {
          const localZ = -halfD + (row / nrows) * cfg.depth;
          heights[col * (nrows + 1) + row] = sampleTerrainLocalHeight(cfg, localX, localZ);
        }
      }
      baseCollider = rapier.ColliderDesc.heightfield(nrows, ncols, heights, {
        x: cfg.width,
        y: 1.0,
        z: cfg.depth,
      });
    } else if (entity.colliderShape === 'sphere') {
      baseCollider = rapier.ColliderDesc.ball(Math.max(hx, hy, hz));
    } else if (entity.colliderShape === 'capsule') {
      baseCollider = rapier.ColliderDesc.capsule(
        Math.max(0.01, hy - Math.max(0.05, Math.max(hx, hz))),
        Math.max(0.05, Math.max(hx, hz))
      );
    } else {
      baseCollider = rapier.ColliderDesc.cuboid(hx, hy, hz);
    }

    const colliderDesc = baseCollider
      .setSensor(entity.isTrigger)
      .setActiveEvents(rapier.ActiveEvents.COLLISION_EVENTS)
      .setFriction(effectiveFriction)
      .setRestitution(effectiveRestitution);

    const collider = this.world.createCollider(colliderDesc, body);
    this.colliderToEntityId.set(collider.handle, entity.id);
    entity.physicsDirty = false;

    const record: BodyRecord = {
      body,
      collider,
      isStatic: entity.isStatic,
      isTrigger: entity.isTrigger,
      colliderShape: entity.colliderShape,
      hx,
      hy,
      hz,
      lastX: t.x,
      lastY: t.y,
      lastZ: t.z,
      lastRx: t.rotationX,
      lastRy: t.rotationY,
      lastRz: t.rotationZ,
      lastVx: entity.vx,
      lastVy: entity.vy,
      lastVz: entity.vz,
      lastGravityScale: entity.gravityScale,
      lastFriction: effectiveFriction,
      lastRestitution: effectiveRestitution,
      lastLockRotations: effectiveLockRotations,
      terrainSignature: terrainSig,
    };
    this.records.set(entity.id, record);
    return record;
  }

  private removeBody(entityId: string): void {
    const record = this.records.get(entityId);
    if (!record || !this.world) {
      return;
    }
    this.colliderToEntityId.delete(record.collider.handle);
    this.world.removeRigidBody(record.body);
    this.records.delete(entityId);
  }

  /**
   * 差分同期: エンティティの生成/破棄/形状変更、または外部（ギズモ・ゲームロジック）から
   * 明示的に変更された値だけを Rapier ボディへ反映し、物理演算側の自然な積分を阻害しない。
   */
  syncBodies(scene: Scene): void {
    if (!this.world) {
      return;
    }

    const entities = scene.getAll();
    const activeIds = new Set<string>();

    for (const entity of entities) {
      if (entity.renderable.type === 'empty') continue;
      activeIds.add(entity.id);
      const t = entity.transform;
      const { hx, hy, hz } = this.getHalfExtents(entity);

      const existing = this.records.get(entity.id);
      const effectiveLockRotations = entity.lockRotations ?? this.lockRotations;
      const effectiveFriction = Math.max(0, entity.friction ?? 0.0);
      const effectiveRestitution = Math.max(0, Math.min(1, entity.restitution ?? 0.0));
      const nextTerrainSig =
        entity.renderable.type === 'terrain3d'
          ? getTerrainSignature(entity.renderable.terrain)
          : '';
      const needsRebuild =
        !existing ||
        existing.isStatic !== entity.isStatic ||
        existing.isTrigger !== entity.isTrigger ||
        existing.colliderShape !== entity.colliderShape ||
        existing.lastLockRotations !== effectiveLockRotations ||
        existing.terrainSignature !== nextTerrainSig ||
        Math.abs(existing.hx - hx) > 0.001 ||
        Math.abs(existing.hy - hy) > 0.001 ||
        Math.abs(existing.hz - hz) > 0.001;

      if (needsRebuild) {
        if (existing) {
          this.removeBody(entity.id);
        }
        this.createBodyForEntity(entity);
        continue;
      }

      if (Math.abs(effectiveFriction - existing.lastFriction) > EPS) {
        existing.collider.setFriction(effectiveFriction);
        existing.lastFriction = effectiveFriction;
      }
      if (Math.abs(effectiveRestitution - existing.lastRestitution) > EPS) {
        existing.collider.setRestitution(effectiveRestitution);
        existing.lastRestitution = effectiveRestitution;
      }

      const posChanged =
        Boolean(entity.physicsDirty) ||
        Math.abs(t.x - existing.lastX) > EPS ||
        Math.abs(t.y - existing.lastY) > EPS ||
        Math.abs(t.z - existing.lastZ) > EPS;

      if (posChanged) {
        existing.body.setTranslation({ x: t.x, y: t.y, z: t.z }, true);
        existing.lastX = t.x;
        existing.lastY = t.y;
        existing.lastZ = t.z;
      }

      const rotChanged =
        Boolean(entity.physicsDirty) ||
        Math.abs(t.rotationX - existing.lastRx) > EPS ||
        Math.abs(t.rotationY - existing.lastRy) > EPS ||
        Math.abs(t.rotationZ - existing.lastRz) > EPS;

      if (rotChanged) {
        existing.body.setRotation(
          eulerXYZToQuat(t.rotationX, t.rotationY, t.rotationZ),
          true
        );
        existing.lastRx = t.rotationX;
        existing.lastRy = t.rotationY;
        existing.lastRz = t.rotationZ;
      }

      if (!entity.isStatic) {
        if (Math.abs(entity.gravityScale - existing.lastGravityScale) > EPS) {
          existing.body.setGravityScale(entity.gravityScale, true);
          existing.lastGravityScale = entity.gravityScale;
        }

        const velChanged =
          Boolean(entity.physicsDirty) ||
          Math.abs(entity.vx - existing.lastVx) > EPS ||
          Math.abs(entity.vy - existing.lastVy) > EPS ||
          Math.abs(entity.vz - existing.lastVz) > EPS;

        if (velChanged) {
          existing.body.setLinvel({ x: entity.vx, y: entity.vy, z: entity.vz }, true);
          existing.lastVx = entity.vx;
          existing.lastVy = entity.vy;
          existing.lastVz = entity.vz;
        }
      }

      entity.physicsDirty = false;
    }

    for (const entityId of Array.from(this.records.keys())) {
      if (!activeIds.has(entityId)) {
        this.removeBody(entityId);
      }
    }
  }

  /**
   * 下向きレイキャストによる接地判定（センサー・自分自身を除外）。
   * ジャンプ頂点での誤接地を防ぎ、足場や積み上げブロック上でも正確に判定する。
   */
  private checkGroundedByRaycast(entity: Entity, record: BodyRecord): boolean {
    if (!this.world || entity.isStatic || entity.isTrigger) {
      return false;
    }
    // 上昇中は接地扱いしない
    if (entity.vy > 0.5) {
      return false;
    }

    const halfHeight =
      record.colliderShape === 'sphere'
        ? Math.max(record.hx, record.hy, record.hz)
        : record.hy;

    const rayOriginY = entity.transform.y - halfHeight + 0.05;
    const maxToi = 0.14;
    const offsetsX =
      record.colliderShape === 'sphere' ? [0] : [-record.hx * 0.75, 0, record.hx * 0.75];

    const rapier = this.rapier;
    if (!rapier) return false;
    for (const ox of offsetsX) {
      const ray = new rapier.Ray(
        { x: entity.transform.x + ox, y: rayOriginY, z: entity.transform.z },
        { x: 0, y: -1, z: 0 }
      );
      const hit = this.world.castRay(
        ray,
        maxToi,
        true,
        rapier.QueryFilterFlags.EXCLUDE_SENSORS,
        undefined,
        record.collider,
        record.body
      );
      if (hit !== null) {
        return true;
      }
    }

    return false;
  }

  step(scene: Scene, dt: number): CollisionEvent[] {
    if (!this.world || !this.eventQueue) {
      return [];
    }

    const clampedDt = Math.min(Math.max(dt, 1 / 240), 0.05);
    this.syncBodies(scene);

    this.world.timestep = clampedDt;
    this.world.step(this.eventQueue);

    const entities = scene.getAll();
    for (const entity of entities) {
      if (entity.isStatic) {
        continue;
      }
      const record = this.records.get(entity.id);
      if (!record) {
        continue;
      }

      const pos = record.body.translation();
      const vel = record.body.linvel();
      entity.transform.x = pos.x;
      entity.transform.y = pos.y;
      entity.transform.z = pos.z;
      entity.vx = vel.x;
      entity.vy = vel.y;
      entity.vz = vel.z;

      record.lastX = pos.x;
      record.lastY = pos.y;
      record.lastZ = pos.z;
      record.lastVx = vel.x;
      record.lastVy = vel.y;
      record.lastVz = vel.z;

      if (!record.lastLockRotations) {
        const rot = record.body.rotation();
        const euler = quatToEulerXYZ(rot);
        entity.transform.rotationX = euler.rx;
        entity.transform.rotationY = euler.ry;
        entity.transform.rotationZ = euler.rz;
        record.lastRx = euler.rx;
        record.lastRy = euler.ry;
        record.lastRz = euler.rz;
      }

      entity.grounded = this.checkGroundedByRaycast(entity, record);
    }

    const events: CollisionEvent[] = [];
    const seenPairs = new Set<string>();

    const recordPair = (idA: string, idB: string): void => {
      const key = idA < idB ? `${idA}|${idB}` : `${idB}|${idA}`;
      if (seenPairs.has(key)) return;
      seenPairs.add(key);

      const entityA = scene.get(idA);
      const entityB = scene.get(idB);
      if (!entityA || !entityB) return;

      const mtv = computeEntityMTV(entityA, entityB);
      const normalX = mtv?.nx ?? 0;
      const normalY = mtv?.ny ?? (entityA.transform.y >= entityB.transform.y ? 1 : -1);
      const normalZ = mtv?.nz ?? 0;
      const penetration = mtv?.penetration ?? 0;
      const isTrigger = entityA.isTrigger || entityB.isTrigger;

      events.push({
        entityA,
        entityB,
        normalX,
        normalY,
        normalZ,
        penetration,
        isTrigger,
      });
    };

    this.eventQueue.drainCollisionEvents((handle1, handle2, started) => {
      if (!started) return;
      const idA = this.colliderToEntityId.get(handle1);
      const idB = this.colliderToEntityId.get(handle2);
      if (idA && idB) {
        recordPair(idA, idB);
      }
    });

    for (const [idA, recA] of this.records.entries()) {
      const entityA = scene.get(idA);
      if (!entityA || entityA.isStatic) continue;

      this.world.contactPairsWith(recA.collider, (otherCollider) => {
        const idB = this.colliderToEntityId.get(otherCollider.handle);
        if (idB && idB !== idA) {
          recordPair(idA, idB);
        }
      });

      this.world.intersectionPairsWith(recA.collider, (otherCollider) => {
        const idB = this.colliderToEntityId.get(otherCollider.handle);
        if (idB && idB !== idA) {
          recordPair(idA, idB);
        }
      });
    }

    return events;
  }

  reset(): void {
    if (this.world) {
      for (const entityId of Array.from(this.records.keys())) {
        this.removeBody(entityId);
      }
    }
    this.records.clear();
    this.colliderToEntityId.clear();
  }

  dispose(): void {
    this.reset();
    if (this.eventQueue) {
      this.eventQueue.free();
      this.eventQueue = null;
    }
    if (this.world) {
      this.world.free();
      this.world = null;
    }
  }
}
