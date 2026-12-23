import { describe, expect, it } from 'vitest';
import { createEntity } from '../core/Entity';
import {
  SpatialHashGrid,
  computeCapsuleAABBMTV,
  computeCapsuleCapsuleMTV,
  computeCapsuleSphereMTV,
  computeEntityMTV,
  getEntityAABB,
  getEntityCapsule,
  stepPhysics,
} from '../physics/Collision';

describe('Collision & SimpleAABBPhysics', () => {
  it('resolves AABB overlap and marks dynamic entity as grounded when landing on static floor', () => {
    const floor = createEntity({
      name: 'Floor',
      transform: { x: 0, y: 0, z: 0, width: 10, height: 1, depth: 2 },
      isStatic: true,
    });
    const player = createEntity({
      name: 'Player',
      transform: { x: 0, y: 0.9, z: 0, width: 1, height: 1, depth: 1 },
      vy: -5,
      gravityScale: 1,
      isStatic: false,
    });

    const events = stepPhysics([floor, player], 1 / 60, -24);

    expect(events.length).toBe(1);
    expect(events[0].isTrigger).toBe(false);
    expect(player.grounded).toBe(true);
    expect(player.vy).toBe(0);
    // Floor top is 0.5, player half-height is 0.5 -> player center y >= 1.0
    expect(player.transform.y).toBeCloseTo(1.0, 3);
  });

  it('prevents high-speed tunneling through a thin floor via adaptive substeps', () => {
    const thinFloor = createEntity({
      name: 'ThinFloor',
      transform: { x: 0, y: 0, z: 0, width: 10, height: 0.3, depth: 2 },
      isStatic: true,
    });
    const bullet = createEntity({
      name: 'FastBox',
      transform: { x: 0, y: 1.0, z: 0, width: 0.5, height: 0.5, depth: 0.5 },
      vy: -90, // 1.5 units per 1/60s frame (> floor thickness 0.3)
      gravityScale: 0,
      isStatic: false,
    });

    stepPhysics([thinFloor, bullet], 1 / 60, -24);

    // Must stop on top of the floor rather than tunneling below y = 0
    expect(bullet.transform.y).toBeGreaterThanOrEqual(0.39);
    expect(bullet.grounded).toBe(true);
  });

  it('emits trigger collision events without pushing entities apart', () => {
    const player = createEntity({
      name: 'Player',
      transform: { x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1 },
      isStatic: false,
    });
    const coin = createEntity({
      name: 'Coin',
      transform: { x: 0.3, y: 0, z: 0, width: 0.8, height: 0.8, depth: 0.8 },
      renderable: { type: 'sphere3d', color: '#facc15' },
      isStatic: true,
      isTrigger: true,
    });

    const startX = player.transform.x;
    const events = stepPhysics([player, coin], 1 / 60, 0);

    expect(events.length).toBe(1);
    expect(events[0].isTrigger).toBe(true);
    expect(player.transform.x).toBe(startX);
  });

  it('computes Sphere vs Sphere and Sphere vs AABB MTV accurately', () => {
    const sphereA = createEntity({
      transform: { x: 0, y: 0, z: 0, width: 2, height: 2, depth: 2 },
      renderable: { type: 'sphere3d' },
    });
    const sphereB = createEntity({
      transform: { x: 1.5, y: 0, z: 0, width: 2, height: 2, depth: 2 },
      renderable: { type: 'sphere3d' },
    });

    const mtvSS = computeEntityMTV(sphereA, sphereB);
    expect(mtvSS).not.toBeNull();
    expect(mtvSS!.nx).toBeCloseTo(-1, 4);
    expect(mtvSS!.penetration).toBeCloseTo(0.5, 4);

    const box = createEntity({
      transform: { x: 1.5, y: 0, z: 0, width: 2, height: 2, depth: 2 },
      renderable: { type: 'box3d' },
    });
    const mtvSB = computeEntityMTV(sphereA, box);
    expect(mtvSB).not.toBeNull();
    expect(mtvSB!.nx).toBeCloseTo(-1, 4);
    expect(mtvSB!.penetration).toBeCloseTo(0.5, 4);
  });

  it('SpatialHashGrid returns unique nearby candidate pairs and ignores distant objects', () => {
    const grid = new SpatialHashGrid(4);
    const a = createEntity({ transform: { x: 0, y: 0, z: 0 } });
    const b = createEntity({ transform: { x: 1, y: 0, z: 0 } });
    const far = createEntity({ transform: { x: 100, y: 100, z: 0 } });

    grid.insert(0, getEntityAABB(a));
    grid.insert(1, getEntityAABB(b));
    grid.insert(2, getEntityAABB(far));

    const pairs = grid.queryPairs();
    expect(pairs).toEqual([[0, 1]]);
  });

  it('slides smoothly across seams of adjacent 1x1x1 voxel floor blocks without horizontal snagging', () => {
    const tiles = [-1, 0, 1, 2, 3].map((x) =>
      createEntity({
        name: `Tile_${x}`,
        transform: { x, y: 0, z: 0, width: 1, height: 1, depth: 1 },
        isStatic: true,
      })
    );
    const walker = createEntity({
      name: 'Walker',
      transform: { x: -0.6, y: 1.0, z: 0, width: 0.7, height: 1.0, depth: 0.7 },
      vx: 6.0,
      vy: 0,
      gravityScale: 1,
      isStatic: false,
    });

    const all = [...tiles, walker];
    for (let frame = 0; frame < 30; frame++) {
      walker.vx = 6.0;
      stepPhysics(all, 1 / 60, -24);
    }

    // 30 frames (0.5s) at vx=6 -> x should advance smoothly from -0.6 to ~2.4 without snagging at x=-0.5, 0.5, 1.5
    expect(walker.transform.x).toBeGreaterThan(2.2);
    expect(walker.grounded).toBe(true);
  });

  it('fast-returns for static-only scenes and resolves dynamic bodies on huge 420x420 static terrain', () => {
    const meadow = createEntity({
      name: 'Meadow',
      transform: { x: 0, y: -1.6, z: 0, width: 420, height: 2, depth: 420 },
      isStatic: true,
    });
    const pillar = createEntity({
      name: 'Pillar',
      transform: { x: 10, y: 5, z: 10, width: 3, height: 10, depth: 3 },
      isStatic: true,
    });

    // 静的 Entity のみなら即 [] を返す
    expect(stepPhysics([meadow, pillar], 1 / 60, -24)).toEqual([]);

    const runner = createEntity({
      name: 'Runner',
      transform: { x: 0, y: 2.0, z: 0, width: 1, height: 1, depth: 1 },
      gravityScale: 1,
      isStatic: false,
    });

    for (let i = 0; i < 60; i++) {
      stepPhysics([meadow, pillar, runner], 1 / 60, -24);
    }

    // 巨大草原（上面 y = -0.6）に正確に着地（中心 y = -0.1）
    expect(runner.grounded).toBe(true);
    expect(runner.transform.y).toBeCloseTo(-0.1, 2);
  });

  it('computes capsule MTVs accurately against box, sphere, and capsule', () => {
    const capA = createEntity({
      transform: { x: 0, y: 1.0, z: 0, width: 1.0, height: 2.0, depth: 1.0 },
      renderable: { type: 'capsule3d' },
    });
    expect(capA.colliderShape).toBe('capsule');
    const cA = getEntityCapsule(capA);
    expect(cA.radius).toBeCloseTo(0.5, 4);
    expect(cA.halfSegment).toBeCloseTo(0.5, 4);

    const mtvCS = computeCapsuleSphereMTV(cA, { x: 0.8, y: 1.4, z: 0, radius: 0.5 });
    expect(mtvCS).not.toBeNull();
    expect(mtvCS!.nx).toBeCloseTo(-1, 3);
    expect(mtvCS!.penetration).toBeCloseTo(0.2, 3);

    const mtvCC = computeCapsuleCapsuleMTV(cA, { x: 0.7, y: 1.2, z: 0, radius: 0.5, halfSegment: 0.5 });
    expect(mtvCC).not.toBeNull();
    expect(mtvCC!.penetration).toBeCloseTo(0.3, 3);

    const mtvCB = computeCapsuleAABBMTV(cA, { minX: -5, maxX: 5, minY: -1, maxY: 0.2, minZ: -5, maxZ: 5 });
    expect(mtvCB).not.toBeNull();
    expect(mtvCB!.ny).toBeGreaterThan(0.9);
    expect(mtvCB!.penetration).toBeCloseTo(0.2, 3);
  });

  it('supports walking on a rotated static slope and skips empty group entities', () => {
    const slope = createEntity({
      name: 'Slope',
      transform: { x: 0, y: 0, z: 0, width: 12, height: 0.6, depth: 6, rotationZ: 0.35 },
      isStatic: true,
    });
    const emptyGroup = createEntity({
      name: 'EmptyGroup',
      transform: { x: 0, y: 1.0, z: 0, width: 4, height: 4, depth: 4 },
      renderable: { type: 'empty' },
      isStatic: true,
    });
    const walker = createEntity({
      name: 'Hero',
      transform: { x: 0, y: 1.8, z: 0, width: 0.8, height: 1.6, depth: 0.8 },
      renderable: { type: 'character3d' },
      gravityScale: 1,
      isStatic: false,
    });
    expect(walker.colliderShape).toBe('capsule');

    const startY = walker.transform.y;
    let sawEmptyCollision = false;
    for (let i = 0; i < 60; i++) {
      walker.vx = 3.5;
      const cols = stepPhysics([slope, emptyGroup, walker], 1 / 60, -24);
      if (cols.some((c) => c.entityA.id === emptyGroup.id || c.entityB.id === emptyGroup.id)) {
        sawEmptyCollision = true;
      }
    }
    expect(sawEmptyCollision).toBe(false);
    expect(walker.grounded).toBe(true);
    expect(walker.transform.y).toBeGreaterThan(startY - 0.3);
  });

  it('uses OBB collision for arbitrary Y-rotated static walls (matches Raycast OBB)', () => {
    const diagWall = createEntity({
      name: 'DiagonalWall',
      transform: { x: 0, y: 1.5, z: 0, width: 8, height: 3, depth: 0.4, rotationY: Math.PI / 4 },
      isStatic: true,
    });
    // 対角 AABB の角付近（幅 8, 厚み 0.4 の 45° 壁の実際の表面からは大きく外れている場所）
    const cornerVisitor = createEntity({
      name: 'CornerVisitor',
      transform: { x: -2.4, y: 1.0, z: -2.4, width: 0.8, height: 1.6, depth: 0.8 },
      renderable: { type: 'capsule3d' },
      gravityScale: 0,
      isStatic: false,
    });
    const missCols = stepPhysics([diagWall, cornerVisitor], 1 / 60, 0);
    expect(missCols).toHaveLength(0);

    // 壁の中央面にめり込む位置では斜め法線で押し返される
    const hittingVisitor = createEntity({
      name: 'HittingVisitor',
      transform: { x: 0.25, y: 1.0, z: 0.25, width: 0.8, height: 1.6, depth: 0.8 },
      renderable: { type: 'capsule3d' },
      gravityScale: 0,
      isStatic: false,
    });
    const hitCols = stepPhysics([diagWall, hittingVisitor], 1 / 60, 0);
    expect(hitCols).toHaveLength(1);
    expect(Math.abs(hitCols[0].normalX)).toBeCloseTo(Math.SQRT1_2, 2);
    expect(Math.abs(hitCols[0].normalZ)).toBeCloseTo(Math.SQRT1_2, 2);
  });
});
