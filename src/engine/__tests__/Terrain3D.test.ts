import { describe, expect, it } from 'vitest';
import {
  GameEngine,
  TERRAIN_BIOMES,
  Scene,
  SimpleAABBPhysics,
  RapierPhysics,
  buildTerrainMesh,
  clampCameraAboveTerrain,
  computeMinimapPlot,
  computeOpenWorldCameraFar,
  createDefaultTerrainConfig,
  createEntity,
  createUIWidget,
  diagnoseScene,
  disposeTerrainRig,
  executeAIBridgeTool,
  generateAISpecMarkdown,
  generateTerrainScatterPoints,
  getSceneSummary,
  getTerrainBounds,
  raycastScene,
  sampleSceneTerrainHeight,
  sampleTerrainHeight,
  sampleTerrainLocalHeight,
  sampleTerrainNormal,
  validateSceneJSON,
  type CameraPose,
  type GameContext,
  type IRenderer,
} from '../index';
import { ChaseCameraRunner } from '../core/behaviors/plugins/chaseCamera';
import { getAssetById } from '../../games/AssetCatalog';
import { SandboxGame } from '../../games/SandboxGame';
import { createOpenWorldHighlandsQuestScene } from '../../games/scenes/OpenWorldQuestScene';

function createNullRenderer(): IRenderer {
  return {
    init: () => {},
    render: () => {},
    resize: () => {},
    setCameraMode: () => {},
    getCameraMode: () => '3d',
    setCameraTarget: () => {},
    setCameraPose: () => {},
    getCameraYaw: () => 0,
    setFpsActive: () => {},
    focusOnEntity: () => {},
    shakeCamera: () => {},
    setBloomEnabled: () => {},
    isBloomEnabled: () => false,
    setDebugCollidersVisible: () => {},
    isDebugCollidersVisible: () => false,
    getRenderStats: () => ({ fps: 60, drawCalls: 0, triangles: 0, geometries: 0 }),
    setGizmoMode: () => {},
    getGizmoMode: () => 'translate',
    setSnap: () => {},
    getSnap: () => null,
    attachGizmo: () => {},
    setSelectedEntityId: () => {},
    setSelectedEntityIds: () => {},
    dispose: () => {},
  };
}

function createTestTerrain(overrides?: Parameters<typeof createDefaultTerrainConfig>[0]) {
  const terrain = createDefaultTerrainConfig({
    seed: 123,
    width: 240,
    depth: 240,
    heightScale: 20,
    frequency: 0.015,
    octaves: 4,
    segments: 64,
    biome: 'grassland',
    flatCenterRadius: 16,
    ...overrides,
  });
  return createEntity({
    id: 'terrain_main',
    name: 'OpenWorld Terrain',
    tag: 'ground',
    transform: { x: 10, y: 2, z: -20, width: terrain.width, height: 1, depth: terrain.depth },
    renderable: { type: 'terrain3d', color: '#5b8a42', terrain },
    isStatic: true,
  });
}

describe('terrain3d heightmap math, physics, raycast, Rapier, mesh, and AI schema', () => {
  it('samples deterministic heights, flat center plateau, normals, bounds, and all biomes', () => {
    const terrain = createTestTerrain();

    // Inside flatCenterRadius around entity center (10, -20) => flat at entity.transform.y = 2
    expect(sampleTerrainHeight(terrain, 10, -20)).toBeCloseTo(2, 5);
    expect(sampleTerrainHeight(terrain, 18, -14)).toBeCloseTo(2, 5);

    // Deterministic outside plateau with actual relief
    const h1 = sampleTerrainHeight(terrain, 75, 40);
    const h2 = sampleTerrainHeight(terrain, 75, 40);
    expect(h1).not.toBeNull();
    expect(h1).toBe(h2);

    // Out of bounds returns null
    expect(sampleTerrainHeight(terrain, 500, 0)).toBeNull();
    expect(sampleTerrainHeight(terrain, 10, -200)).toBeNull();

    // Normal is unit length and points upward
    const n = sampleTerrainNormal(terrain, 75, 40);
    expect(Math.hypot(n.x, n.y, n.z)).toBeCloseTo(1, 5);
    expect(n.y).toBeGreaterThan(0.2);

    // Bounds cover full footprint
    const bounds = getTerrainBounds(terrain);
    expect(bounds.minX).toBe(10 - 120);
    expect(bounds.maxX).toBe(10 + 120);
    expect(bounds.minZ).toBe(-20 - 120);
    expect(bounds.maxZ).toBe(-20 + 120);
    expect(bounds.maxY).toBeGreaterThan(2 + 20);
    expect(bounds.minY).toBeLessThan(2 - 20);

    // All 6 biomes generate finite varied heights
    for (const biome of TERRAIN_BIOMES) {
      const cfg = createDefaultTerrainConfig({ biome, flatCenterRadius: 0, heightScale: 24 });
      let minH = Infinity;
      let maxH = -Infinity;
      for (let x = -100; x <= 100; x += 25) {
        for (let z = -100; z <= 100; z += 25) {
          const y = sampleTerrainLocalHeight(cfg, x, z);
          expect(Number.isFinite(y)).toBe(true);
          if (y < minH) minH = y;
          if (y > maxH) maxH = y;
        }
      }
      expect(maxH - minH).toBeGreaterThan(2);
    }
  });

  it('lands and walks a dynamic character smoothly on undulating terrain with StaticBroadphaseCache', () => {
    const scene = new Scene();
    const terrain = createTestTerrain({ heightScale: 16, flatCenterRadius: 12 });
    scene.add(terrain);

    const targetX = 68;
    const targetZ = 22;
    const expectedGroundY = sampleTerrainHeight(terrain, targetX, targetZ)!;
    expect(expectedGroundY).not.toBeNull();

    const player = createEntity({
      id: 'player_1',
      name: 'Player',
      tag: 'player',
      transform: { x: targetX, y: expectedGroundY + 5, z: targetZ, width: 0.8, height: 1.8, depth: 0.8 },
      colliderShape: 'capsule',
      gravityScale: 1,
      isStatic: false,
    });
    scene.add(player);

    const physics = new SimpleAABBPhysics();
    for (let i = 0; i < 90; i++) {
      physics.step(scene, 1 / 60);
    }

    expect(player.grounded).toBe(true);
    // Capsule half-height is 0.9; feet should rest right on the hill surface
    const footY = player.transform.y - 0.9;
    expect(Math.abs(footY - expectedGroundY)).toBeLessThan(0.35);

    // Walk across the hills and verify terrain elevation tracking + static cache hit
    player.vx = 7;
    player.vz = -4;
    for (let i = 0; i < 60; i++) {
      physics.step(scene, 1 / 60);
    }
    const walkedGroundY = sampleTerrainHeight(terrain, player.transform.x, player.transform.z)!;
    expect(Math.abs(player.transform.y - 0.9 - walkedGroundY)).toBeLessThan(0.5);

    const statsBefore = physics.getStaticCacheStats();
    expect(statsBefore.rebuildCount).toBe(1);
    expect(statsBefore.hitCount).toBeGreaterThan(100);
    expect(statsBefore.largeStaticCount).toBe(1);

    // Changing terrain seed invalidates the static broadphase cache automatically
    terrain.renderable.terrain!.seed = 999;
    physics.step(scene, 1 / 60);
    const statsAfter = physics.getStaticCacheStats();
    expect(statsAfter.rebuildCount).toBe(2);
  });

  it('raycasts accurately onto undulating terrain3d surface and normal', () => {
    const scene = new Scene();
    const terrain = createTestTerrain({ heightScale: 22, flatCenterRadius: 10 });
    scene.add(terrain);

    const rx = 58;
    const rz = 34;
    const surfaceY = sampleTerrainHeight(terrain, rx, rz)!;
    const expectedNormal = sampleTerrainNormal(terrain, rx, rz);

    const hit = raycastScene(
      scene,
      { x: rx, y: surfaceY + 40, z: rz },
      { x: 0, y: -1, z: 0 },
      { maxDistance: 120 }
    );

    expect(hit).not.toBeNull();
    expect(hit!.entity.id).toBe('terrain_main');
    expect(hit!.point.y).toBeCloseTo(surfaceY, 2);
    expect(hit!.normal.y).toBeCloseTo(expectedNormal.y, 2);

    // Ray outside footprint misses
    const miss = raycastScene(
      scene,
      { x: 400, y: 100, z: 400 },
      { x: 0, y: -1, z: 0 },
      { maxDistance: 200 }
    );
    expect(miss).toBeNull();
  });

  it('aligns Rapier heightfield collider with sampleTerrainHeight on asymmetric terrain points', async () => {
    const scene = new Scene();
    const terrain = createTestTerrain({
      seed: 77,
      width: 120,
      depth: 120,
      heightScale: 18,
      frequency: 0.025,
      segments: 48,
      flatCenterRadius: 0,
    });
    terrain.transform.x = 0;
    terrain.transform.y = 0;
    terrain.transform.z = 0;
    scene.add(terrain);

    // Pick a point where h(x, z) and h(z, x) differ clearly so row/col orientation is strictly verified
    let testX = 28;
    let testZ = -18;
    for (let x = -40; x <= 40; x += 8) {
      for (let z = -40; z <= 40; z += 8) {
        const h1 = sampleTerrainHeight(terrain, x, z)!;
        const h2 = sampleTerrainHeight(terrain, z, x)!;
        if (Math.abs(h1 - h2) > 4) {
          testX = x;
          testZ = z;
          break;
        }
      }
    }
    const expectedY = sampleTerrainHeight(terrain, testX, testZ)!;
    const transposedY = sampleTerrainHeight(terrain, testZ, testX)!;
    expect(Math.abs(expectedY - transposedY)).toBeGreaterThan(2);

    terrain.friction = 1.5;

    const crate = createEntity({
      id: 'crate_1',
      name: 'Crate',
      tag: 'default',
      transform: { x: testX, y: expectedY + 4, z: testZ, width: 1, height: 1, depth: 1 },
      gravityScale: 1,
      isStatic: false,
      friction: 1.5,
      lockRotations: true,
    });
    scene.add(crate);

    const rapier = new RapierPhysics();
    await rapier.init();
    for (let i = 0; i < 120; i++) {
      rapier.step(scene, 1 / 60);
    }

    // Crate half-height is 0.5; check resting height matches terrain surface at crate's resting (x, z)
    const restingFootY = crate.transform.y - 0.5;
    const actualSurfaceY = sampleTerrainHeight(terrain, crate.transform.x, crate.transform.z)!;
    expect(Math.abs(restingFootY - actualSurfaceY)).toBeLessThan(0.5);
    expect(Math.hypot(crate.transform.x - testX, crate.transform.z - testZ)).toBeLessThan(6);
    expect(Math.abs(restingFootY - expectedY)).toBeLessThan(Math.abs(restingFootY - transposedY));
    rapier.dispose();
  });

  it('builds indexed BufferGeometry matching sampleTerrainLocalHeight and disposes cleanly', () => {
    const cfg = createDefaultTerrainConfig({
      seed: 314,
      width: 160,
      depth: 160,
      heightScale: 24,
      segments: 32,
      biome: 'alpine',
      flatCenterRadius: 10,
    });
    const rig = buildTerrainMesh(cfg, { entityId: 'terrain_mesh_test' });

    expect(rig.mesh.userData.entityId).toBe('terrain_mesh_test');
    const pos = rig.geometry.getAttribute('position');
    const norm = rig.geometry.getAttribute('normal');
    const col = rig.geometry.getAttribute('color');
    expect(pos.count).toBeGreaterThan(33 * 33);
    expect(norm.count).toBe(pos.count);
    expect(col.count).toBe(pos.count);
    expect(rig.geometry.boundingSphere).not.toBeNull();

    // Verify top grid vertices match sampleTerrainLocalHeight exactly
    for (let i = 0; i < 33 * 33; i += 17) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      expect(vy).toBeCloseTo(sampleTerrainLocalHeight(cfg, vx, vz), 4);
    }

    expect(() => disposeTerrainRig(rig)).not.toThrow();
  });

  it('supports Scene JSON round-trip, validation, summary, AI spec, and AssetCatalog preset', () => {
    const scene = new Scene();
    const asset = getAssetById('open_world_terrain');
    expect(asset).toBeDefined();
    const built = asset!.buildEntities(0, 0, 0);
    const terrainEnt = scene.add(createEntity(built[0]));
    scene.add(
      createEntity({
        id: 'coin_hill',
        name: 'Hill Coin',
        tag: 'coin',
        transform: { x: 40, y: 8, z: 30, width: 1, height: 1, depth: 1 },
        isStatic: true,
        isTrigger: true,
        components: { collectible: { points: 10 } },
      })
    );

    const json = scene.toJSON();
    const restored = new Scene();
    restored.fromJSON(json);
    const restoredTerrain = restored.get(terrainEnt.id)!;
    expect(restoredTerrain.renderable.type).toBe('terrain3d');
    expect(restoredTerrain.renderable.terrain?.width).toBe(240);
    expect(restoredTerrain.renderable.terrain?.biome).toBe('grassland');

    // Valid scene passes validation & avoids false floating_collectible warning
    const validRes = validateSceneJSON(json);
    expect(validRes.valid).toBe(true);
    const diag = diagnoseScene(json);
    expect(diag.diagnostics.some((d) => d.code === 'floating_collectible')).toBe(false);

    // Invalid biome / width fails schema validation
    const invalidJson = structuredClone(json);
    invalidJson.entities[0].renderable.terrain = {
      seed: 1,
      width: -10,
      depth: 100,
      heightScale: 10,
      biome: 'mars' as unknown as 'grassland',
    };
    const invalidRes = validateSceneJSON(invalidJson);
    expect(invalidRes.valid).toBe(false);
    expect(invalidRes.errors.some((e) => e.code === 'invalid_terrain')).toBe(true);

    // Summary & AI spec include terrain3d metadata
    const summary = getSceneSummary(json);
    expect(summary.entities[0].terrainSummary?.biome).toBe('grassland');
    expect(summary.entities[0].terrainSummary?.width).toBe(240);

    const spec = generateAISpecMarkdown();
    expect(spec).toContain('terrain3d');
    expect(spec).toContain('flatCenterRadius');
    expect(spec).toContain('scatter_on_terrain');
    expect(spec).toContain('get_terrain_height');
  });

  it('scatters non-overlapping slope/elevation-filtered points snapped to terrain3d and supports AI Bridge tools', async () => {
    const terrain = createTestTerrain({
      seed: 55,
      width: 300,
      depth: 300,
      heightScale: 20,
      flatCenterRadius: 18,
    });
    terrain.transform.x = 0;
    terrain.transform.y = 0;
    terrain.transform.z = 0;

    const pts = generateTerrainScatterPoints(terrain, {
      count: 35,
      seed: 1234,
      minRadiusFromCenter: 22,
      maxRadius: 130,
      minSpacing: 10,
      maxSlopeDeg: 28,
      minLocalHeight: -5,
      maxLocalHeight: 15,
    });

    expect(pts.length).toBeGreaterThanOrEqual(20);
    const minCos = Math.cos((28 * Math.PI) / 180) - 0.01;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const dist = Math.hypot(p.x, p.z);
      expect(dist).toBeGreaterThanOrEqual(21.9);
      expect(dist).toBeLessThanOrEqual(130.1);
      expect(p.normalY).toBeGreaterThanOrEqual(minCos);
      expect(p.y).toBeGreaterThanOrEqual(-5.05);
      expect(p.y).toBeLessThanOrEqual(15.05);
      const exactH = sampleTerrainHeight(terrain, p.x, p.z)!;
      expect(Math.abs(p.y - exactH)).toBeLessThan(0.05);

      for (let j = i + 1; j < pts.length; j++) {
        expect(Math.hypot(p.x - pts[j].x, p.z - pts[j].z)).toBeGreaterThanOrEqual(9.9);
      }
    }

    // Verify AI Bridge sample_terrain_height + scatter_on_terrain + apply_batch + Undo
    const engine = new GameEngine({
      container: {} as HTMLElement,
      renderer: createNullRenderer(),
      physics: new SimpleAABBPhysics(),
      game: new SandboxGame(),
    });
    engine.scene.clear();
    engine.scene.add(terrain);

    const directSample = sampleSceneTerrainHeight(engine.scene.getAll(), 50, -30);
    expect(directSample).not.toBeNull();

    const sampleRes = await executeAIBridgeTool(engine, 'sample_terrain_height', {
      x: 50,
      z: -30,
    });
    expect(sampleRes.ok).toBe(true);
    expect((sampleRes.data as { y: number }).y).toBeCloseTo(directSample!.y, 4);

    const scatterRes = await executeAIBridgeTool(
      engine,
      'scatter_on_terrain',
      {
        assetId: 'boulder',
        count: 15,
        seed: 777,
        minSpacing: 12,
      },
      {
        resolveAsset: (assetId, x, y, z) => getAssetById(assetId)?.buildEntities(x, y, z) ?? null,
      }
    );
    expect(scatterRes.ok).toBe(true);
    const scatterData = scatterRes.data as { placedPoints: number; spawnedCount: number };
    expect(scatterData.placedPoints).toBe(15);
    expect(scatterData.spawnedCount).toBe(15);
    expect(engine.scene.findByTag('nature').length).toBe(15);

    // Undo removes the entire scattered batch cleanly in 1 step
    expect(engine.undo()).toBe(true);
    expect(engine.scene.findByTag('nature').length).toBe(0);

    // Works inside apply_batch with entityTemplate too
    const batchRes = await executeAIBridgeTool(engine, 'apply_batch', {
      ops: [
        {
          op: 'scatter_on_terrain',
          count: 8,
          seed: 888,
          minSpacing: 12,
          entityTemplate: {
            name: 'Crystal',
            tag: 'coin',
            transform: { width: 1, height: 1.5, depth: 1 },
            renderable: { type: 'cone3d', color: '#38bdf8' },
            isTrigger: true,
          },
        },
      ],
    });
    expect(batchRes.ok).toBe(true);
    expect(engine.scene.findByTag('coin').length).toBe(8);
  });

  it('prevents camera clipping into terrain3d slopes and computes open-world far plane dynamically', () => {
    // 1. Direct floor clamping & null-outside-terrain passthrough
    expect(clampCameraAboveTerrain(0, 10, 0, () => 4, { minClearance: 1.2 })).toBe(10);
    expect(clampCameraAboveTerrain(0, 3, 0, () => 6, { minClearance: 1.2 })).toBeCloseTo(7.2, 5);
    expect(clampCameraAboveTerrain(500, -5, 500, () => null, { minClearance: 1.2 })).toBe(-5);

    // 2. Intermediate hill crest between target (z=0, y=1) and camera (z=10, y=3)
    const crestSampler = (_x: number, z: number): number => (z >= 4 && z <= 8 ? 5 : 0);
    const liftedY = clampCameraAboveTerrain(0, 3, 10, crestSampler, {
      minClearance: 1.2,
      target: { x: 0, y: 1, z: 0 },
      crestClearance: 0.5,
      maxCrestLift: 12,
    });
    expect(liftedY).toBeGreaterThan(8);
    expect(liftedY).toBeLessThanOrEqual(15);

    // 3. computeOpenWorldCameraFar preserves small FPS far and expands for 360m-420m terrains
    const boxOnly = [
      createEntity({
        id: 'floor',
        transform: { x: 0, y: 0, z: 0, width: 40, height: 1, depth: 40 },
        isStatic: true,
      }),
    ];
    expect(computeOpenWorldCameraFar(boxOnly, 220, false, 0)).toBe(220);
    expect(computeOpenWorldCameraFar(boxOnly, 220, true, 240)).toBeGreaterThanOrEqual(380);

    const alpineTerrain = createTestTerrain({ width: 420, depth: 420, heightScale: 34 });
    const fpsFar = computeOpenWorldCameraFar([alpineTerrain], 220, true, 240);
    expect(fpsFar).toBeGreaterThanOrEqual(750);
    expect(fpsFar).toBeLessThanOrEqual(2400);

    // 4. ChaseCameraRunner stays above steep rising hills behind the player
    const scene = new Scene();
    const hillTerrain = createTestTerrain({
      seed: 99,
      width: 240,
      depth: 240,
      heightScale: 28,
      flatCenterRadius: 0,
    });
    scene.add(hillTerrain);

    // Find a spot where z + 10 (behind a player facing -Z with rotationY = 0) rises steeply above player ground
    let testX = 0;
    let testZ = 0;
    let bestSlopeRise = -Infinity;
    for (let x = -80; x <= 80; x += 8) {
      for (let z = -80; z <= 60; z += 8) {
        const hPlayer = sampleTerrainHeight(hillTerrain, x, z)!;
        const hBehind = sampleTerrainHeight(hillTerrain, x, z + 10)!;
        if (hBehind - hPlayer > bestSlopeRise) {
          bestSlopeRise = hBehind - hPlayer;
          testX = x;
          testZ = z;
        }
      }
    }
    expect(bestSlopeRise).toBeGreaterThan(5);

    const hAtPlayer = sampleTerrainHeight(hillTerrain, testX, testZ)!;
    const player = scene.add(
      createEntity({
        id: 'player_chase',
        tag: 'player',
        transform: { x: testX, y: hAtPlayer + 1, z: testZ, width: 1, height: 2, depth: 1, rotationY: 0 },
        components: {
          chaseCamera: { distance: 10, height: 3, lookAhead: 6, stiffness: 10 },
        },
      }),
    );

    const runner = new ChaseCameraRunner();
    let lastPose: CameraPose | null = null;
    const mockCtx = {
      scene,
      input: { isDown: () => false },
      getTerrainHeight: (x: number, z: number) => sampleSceneTerrainHeight(scene.getAll(), x, z)?.y ?? null,
      setCameraPose: (pose: CameraPose | null) => {
        lastPose = pose;
      },
    } as unknown as GameContext;

    // Step several frames while player moves downhill
    for (let step = 0; step < 12; step++) {
      player.transform.z -= 1.2;
      player.transform.y = sampleTerrainHeight(hillTerrain, player.transform.x, player.transform.z)! + 1;
      runner.update(mockCtx, 1 / 60);
      expect(lastPose).not.toBeNull();
      const groundAtCam = sampleTerrainHeight(hillTerrain, lastPose!.x, lastPose!.z)!;
      expect(lastPose!.y).toBeGreaterThanOrEqual(groundAtCam + 1.19);
    }
  });

  it('computes open-world radar & overview minimap plots with terrain elevation grid, heading, and rim-clamped landmarks', () => {
    const questJson = createOpenWorldHighlandsQuestScene();
    const scene = new Scene();
    scene.fromJSON(questJson);

    const radarWidget = scene.getUIWidgets().find((w) => w.type === 'minimap');
    expect(radarWidget).toBeDefined();

    // Auto/Radar mode centers on player, builds elevation grid, and clamps distant goal to rim
    const plot = computeMinimapPlot(scene, radarWidget!);
    expect(plot.mode).toBe('radar');
    expect(plot.hasTerrain).toBe(true);
    expect(plot.terrainCells.length).toBe(144);
    expect(plot.playerCoords).toEqual({ x: 0, y: 1, z: 6 });

    const playerMarker = plot.markers.find((m) => m.isPlayer);
    expect(playerMarker).toBeDefined();
    expect(playerMarker!.x).toBeCloseTo(50, 1);
    expect(playerMarker!.y).toBeCloseTo(50, 1);
    // rotationY = Math.PI faces North (-Z) => headingDeg = 0
    expect(Math.abs(playerMarker!.headingDeg ?? 999)).toBeLessThan(1);

    // Summit Sanctuary Goal is at (0, -118), distance 124m > radarRange 110m => clamped to north rim
    const goalMarker = plot.markers.find((m) => m.id === 'ow_sanctuary_goal');
    expect(goalMarker).toBeDefined();
    expect(goalMarker!.kind).toBe('landmark');
    expect(goalMarker!.clamped).toBe(true);
    expect(goalMarker!.y).toBeCloseTo(7, 1);

    // Nearby enemies and coins are plotted inside the radar
    expect(plot.markers.some((m) => m.kind === 'marker')).toBe(true);
    expect(plot.markers.some((m) => m.kind === 'collectible')).toBe(true);

    // Explicit overview mode frames the full terrain3d bounds
    const overviewWidget = createUIWidget({
      type: 'minimap',
      minimapMode: 'overview',
      playerTag: 'player',
      markerTag: 'enemy',
    });
    const overviewPlot = computeMinimapPlot(scene, overviewWidget);
    expect(overviewPlot.mode).toBe('overview');
    expect(overviewPlot.terrainBoundsRect).toBeDefined();
    expect(overviewPlot.terrainCells.length).toBeGreaterThan(100);
  });
});

