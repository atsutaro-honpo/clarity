import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  BehaviorSystem,
  ChunkStreamer,
  Scene,
  SimpleAABBPhysics,
  VISUAL_PRESET_CHUNK_SIZE,
  VisualPresetInstancer,
  VoxelChunkWorld,
  buildVoxelChunkMeshData,
  createEntity,
  diagnoseScene,
  getOrCreateVoxelChunkWorld,
  getVisualPresetInstanceKey,
  raycastScene,
  type Entity,
} from '../index';
import { createNativeBlockaCraftScene } from '../../games/scenes/BlockaCraftScene';

describe('Universal 2-Layer Chunk System (Phase 1 + Phase 2 + Phase 3)', () => {
  describe('Phase 1: VisualPresetInstancer spatial chunking & small-prop culling', () => {
    it('splits distant static visual presets into spatial chunks and culls far chunks and small props independently', () => {
      const threeScene = new THREE.Scene();
      const instancer = new VisualPresetInstancer(48);

      const makeTree = (id: string, x: number, z: number): Entity =>
        createEntity({
          id,
          name: id,
          tag: 'prop',
          transform: { x, y: 2, z, width: 2.5, height: 5, depth: 2.5 },
          renderable: { type: 'box3d', color: '#166534', visualPreset: 'stylized_pine' },
          isStatic: true,
        });

      const makeGrass = (id: string, x: number, z: number): Entity =>
        createEntity({
          id,
          name: id,
          tag: 'prop',
          transform: { x, y: 0.4, z, width: 1.2, height: 0.8, depth: 1.2 },
          renderable: { type: 'box3d', color: '#22c55e', visualPreset: 'grass_tuft' },
          isStatic: true,
        });

      const trees = [
        makeTree('tree_near_1', 4, 4),
        makeTree('tree_near_2', 12, 8),
        makeTree('tree_far_1', 120, 4),
        makeTree('tree_far_2', 126, 10),
      ];
      const grass = [
        makeGrass('grass_mid_1', 60, 4),
        makeGrass('grass_mid_2', 64, 6),
      ];

      const grouped = new Map<string, Entity[]>([
        [getVisualPresetInstanceKey(trees[0]), trees],
        [getVisualPresetInstanceKey(grass[0]), grass],
      ]);

      instancer.sync(threeScene, grouped);
      const stats = instancer.getStats();
      expect(stats.chunkSize).toBe(VISUAL_PRESET_CHUNK_SIZE);
      // trees: chunk (0,0) and (2,0) = 2 buckets; grass: chunk (1,0) = 1 bucket => 3 buckets
      expect(stats.bucketCount).toBe(3);
      expect(stats.totalEntities).toBe(6);

      // カメラ原点付近：maxDrawDistance=100, smallPropMaxDistance=35
      // -> near trees (dist~10) は可視、far trees (dist~123) は非表示、mid grass (dist~62) も小道具距離で非表示
      instancer.updateCulling({ x: 0, y: 2, z: 0 }, 100, 35);
      expect(instancer.getStats().visibleChunkCount).toBe(1);

      const targets: THREE.Object3D[] = [];
      instancer.appendRaycastTargets(targets);
      expect(targets.length).toBeGreaterThan(0);
      expect(instancer.resolveEntityId(targets[0], 0)).toBe('tree_near_1');

      // カメラを far trees 側へ移動すると far trees だけ可視になる
      instancer.updateCulling({ x: 122, y: 2, z: 6 }, 50, 20);
      expect(instancer.getStats().visibleChunkCount).toBe(1);

      instancer.dispose(threeScene);
    });
  });

  describe('Phase 2: Generic ChunkStreamer (Odyssey / Royale / Kart / Warriors / Voxel)', () => {
    it('tracks entered/exited chunk diffs, supports lookAhead, and classifies active/throttled/sleeping entities', () => {
      const streamer = new ChunkStreamer({
        chunkSize: 32,
        activeRadius: 1,
        throttledRadius: 2,
        lookAheadDistance: 32,
      });

      const diff1 = streamer.updateFocus({ x: 0, z: 0, dirX: 1, dirZ: 0 });
      // lookAhead=32m along +X shifts focus center to chunk (1, 0)
      expect(diff1.center).toEqual({ cx: 1, cz: 0 });
      expect(diff1.activeCount).toBe(9); // (2*1+1)^2
      expect(diff1.loadedCount).toBe(25); // (2*2+1)^2
      expect(diff1.entered).toHaveLength(25);
      expect(diff1.exited).toHaveLength(0);

      // 移動してチャンク中心が (2, 0) へシフト
      const diff2 = streamer.updateFocus({ x: 32, z: 0, dirX: 1, dirZ: 0 });
      expect(diff2.center).toEqual({ cx: 2, cz: 0 });
      expect(diff2.entered).toHaveLength(5);
      expect(diff2.exited).toHaveLength(5);

      // active / throttled / sleeping 判定
      expect(streamer.getEntityActivity(64, 0, 0).state).toBe('active');
      expect(streamer.getEntityActivity(128, 0, 0).state).toBe('throttled');
      expect(streamer.getEntityActivity(300, 0, 0).state).toBe('sleeping');

      // filterActiveEntities: player タグは距離に関係なく常に残る、sleeping enemy は除外される
      const player = createEntity({ id: 'p', tag: 'player', transform: { x: 400, y: 0, z: 0 } });
      const nearEnemy = createEntity({ id: 'e_near', tag: 'enemy', transform: { x: 65, y: 0, z: 0 } });
      const farEnemy = createEntity({ id: 'e_far', tag: 'enemy', transform: { x: 400, y: 0, z: 0 } });

      const activeList = streamer.filterActiveEntities([player, nearEnemy, farEnemy], {
        frameIndex: 0,
      });
      expect(activeList.map((e) => e.id)).toEqual(['p', 'e_near']);
    });
  });

  describe('Phase 3: VoxelChunkWorld & VoxelChunkMesher (128x128 chunks, face culling, DDA, AABB)', () => {
    it('generates 128x128 (8x8) fixed chunks, marks neighbor chunk dirty on border edits, and round-trips delta edits', () => {
      const world = new VoxelChunkWorld({
        seed: 42,
        minChunkX: -4,
        maxChunkX: 3,
        minChunkZ: -4,
        maxChunkZ: 3,
      });

      const created = world.generateAllBoundsChunks();
      expect(created).toBe(64); // 8 x 8 chunks = 128 x 128 blocks
      expect(world.getChunkCount()).toBe(64);

      for (const c of world.getLoadedChunks()) {
        world.clearDirty(c.cx, c.cz);
      }
      expect(world.getDirtyChunks()).toHaveLength(0);

      // チャンク (0,0) の東端 x=15 を編集すると、チャンク (0,0) と隣接 (1,0) の両方が dirty になる
      const changed = world.setBlock(15, 20, 4, 'diamond_ore');
      expect(changed).toBe(true);
      const dirtyKeys = world
        .getDirtyChunks()
        .map((c) => `${c.cx},${c.cz}`)
        .sort();
      expect(dirtyKeys).toEqual(['0,0', '1,0']);

      // 差分だけエクスポートして新ワールドへ復元できる
      const edits = world.exportEdits();
      expect(edits['15,20,4']).toBe('diamond_ore');

      const restored = new VoxelChunkWorld({
        seed: 42,
        minChunkX: -4,
        maxChunkX: 3,
        minChunkZ: -4,
        maxChunkZ: 3,
        edits,
      });
      restored.ensureChunk(0, 0);
      expect(restored.getBlock(15, 20, 4)).toBe('diamond_ore');
    });

    it('culls all hidden interior faces and generates exact exposed face counts', () => {
      const emptyWorld = new VoxelChunkWorld({
        seed: 1,
        minChunkX: 0,
        maxChunkX: 0,
        minChunkZ: 0,
        maxChunkZ: 0,
        generator: () => null,
      });
      emptyWorld.ensureChunk(0, 0);

      // 単体ブロック 1 個 → 6 面すべて露出
      emptyWorld.setBlock(4, 4, 4, 'stone');
      const m1 = buildVoxelChunkMeshData(emptyWorld, 0, 0);
      expect(m1.totalFaces).toBe(6);

      // 3x3x3 の立方体（27 ブロック）→ 中央の 1 ブロックは 6 面完全カリング、外周 26 ブロックの露出面 = 9 * 6 = 54 面
      for (let x = 3; x <= 5; x++) {
        for (let y = 3; y <= 5; y++) {
          for (let z = 3; z <= 5; z++) {
            emptyWorld.setBlock(x, y, z, 'stone');
          }
        }
      }
      const mCube = buildVoxelChunkMeshData(emptyWorld, 0, 0);
      expect(mCube.totalFaces).toBe(54);
    });

    it('performs fast 3D DDA voxel raycast and O(1) AABB landing & wall collision', () => {
      const world = new VoxelChunkWorld({
        seed: 1,
        minChunkX: 0,
        maxChunkX: 0,
        minChunkZ: 0,
        maxChunkZ: 0,
        generator: () => null,
      });
      world.ensureChunk(0, 0);

      // 床 (y=0) と壁 (x=5, y=1..2, z=2)
      for (let x = 0; x < 10; x++) {
        for (let z = 0; z < 10; z++) {
          world.setBlock(x, 0, z, 'grass');
        }
      }
      world.setBlock(5, 1, 2, 'cobblestone');
      world.setBlock(5, 2, 2, 'cobblestone');

      // DDA レイキャスト: (2.5, 1.5, 2.5) から +X へ撃つと (5, 1, 2) の -X 面にヒットし、設置先は (4, 1, 2)
      const hit = world.raycastVoxel({ x: 2.5, y: 1.5, z: 2.5 }, { x: 1, y: 0, z: 0 }, 8);
      expect(hit).not.toBeNull();
      expect(hit!.x).toBe(5);
      expect(hit!.y).toBe(1);
      expect(hit!.z).toBe(2);
      expect(hit!.normalX).toBe(-1);
      expect(hit!.nx).toBe(4);
      expect(hit!.preset).toBe('cobblestone');

      // AABB 着地判定: 床 y=0 の上面は y=1.0。半高さ 0.9 のプレイヤーは y=1.9 で接地
      const land = world.resolveAABBCollision(
        { x: 2.5, y: 2.0, z: 2.5 },
        { x: 0.35, y: 0.9, z: 0.35 },
        { x: 0, y: -12, z: 0 },
        1 / 60
      );
      expect(land.grounded).toBe(true);
      expect(land.hitY).toBe(true);
      expect(land.y).toBeCloseTo(1.9, 3);
      expect(land.vy).toBe(0);

      // AABB 壁衝突: x=4.55 から +X へ移動すると壁 x=5 の手前 (5 - 0.35 = 4.65) で止まる
      const wall = world.resolveAABBCollision(
        { x: 4.55, y: 1.9, z: 2.5 },
        { x: 0.35, y: 0.9, z: 0.35 },
        { x: 12, y: 0, z: 0 },
        1 / 60
      );
      expect(wall.hitX).toBe(true);
      expect(wall.vx).toBe(0);
      expect(wall.x).toBeCloseTo(4.65, 3);
    });

    it('integrates 128x128 voxelWorld chunks into BlockaCraft with raycastScene, SimpleAABBPhysics, and BehaviorSystem ChunkStreamer', () => {
      const bcJson = createNativeBlockaCraftScene();
      const diag = diagnoseScene(bcJson, { checkPythonSafety: false });
      expect(diag.valid, JSON.stringify(diag.errors)).toBe(true);

      const scene = new Scene();
      scene.fromJSON(bcJson);
      const outer = scene.get('mc_outer_voxel_world');
      expect(outer).toBeDefined();
      expect(outer?.renderable.type).toBe('voxelWorld');

      const world = getOrCreateVoxelChunkWorld(outer!);
      expect(world).not.toBeNull();
      expect(world!.getChunkCount()).toBe(64); // 8x8 = 128x128

      // 中央 52x52 除外領域は空（既存 BlockaCraft ブロックと重複しない）
      expect(world!.getBlock(0, 0, 0)).toBeNull();
      // 外周（例: 東の砂漠 x=40, z=0）には地形ブロックが存在する
      let foundDesertSurfaceY: number | null = null;
      for (let y = 12; y >= -3; y--) {
        if (world!.getBlock(40, y, 0) !== null) {
          foundDesertSurfaceY = y;
          break;
        }
      }
      expect(foundDesertSurfaceY).not.toBeNull();

      // raycastScene が voxelWorld に対して DDA ヒットを返す
      const hit = raycastScene(
        scene,
        { x: 40.5, y: foundDesertSurfaceY! + 5, z: 0.5 },
        { x: 0, y: -1, z: 0 },
        { maxDistance: 12 }
      );
      expect(hit).not.toBeNull();
      expect(hit!.entity.id).toBe('mc_outer_voxel_world');
      expect(hit!.normal.y).toBe(1);

      // SimpleAABBPhysics が外周 voxelWorld 地形上で動的 Entity を接地させる
      const explorer = createEntity({
        id: 'frontier_explorer',
        tag: 'player',
        isStatic: false,
        gravityScale: 1,
        transform: {
          x: 40.5,
          y: foundDesertSurfaceY! + 1.95,
          z: 0.5,
          width: 0.7,
          height: 1.8,
          depth: 0.7,
        },
      });
      scene.add(explorer);
      const physics = new SimpleAABBPhysics();
      for (let f = 0; f < 15; f++) {
        physics.step(scene, 1 / 60);
      }
      expect(explorer.grounded).toBe(true);
      expect(explorer.transform.y).toBeCloseTo(foundDesertSurfaceY! + 1 + 0.9, 1);

      // BehaviorSystem の ChunkStreamer が公開されている
      const behaviors = new BehaviorSystem();
      expect(behaviors.getChunkStreamer()).toBeInstanceOf(ChunkStreamer);
    });
  });
});
