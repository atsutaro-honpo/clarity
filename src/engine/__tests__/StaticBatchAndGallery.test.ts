import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  FEATURED_THUMBNAIL_PATHS,
  getSampleThumbTheme,
} from '../../components/SampleThumbnails';
import { createMiniBattleRoyaleScene } from '../../games/scenes/BattleRoyaleScene';
import { TUTORIAL_SCENES } from '../../games/TutorialScenes';
import { SoundManager } from '../audio/SoundManager';
import { BehaviorSystem } from '../core/Behaviors';
import { createEntity, type Entity } from '../core/Entity';
import type { GameContext, HudState } from '../core/GameContext';
import { InputManager } from '../core/InputManager';
import { Scene } from '../core/Scene';
import { preloadPythonRuntime } from '../core/ScriptRuntime';
import { ParticleSystem } from '../fx/ParticleSystem';
import { raycastScene } from '../physics/Raycast';
import { StaticBatcher } from '../renderer/StaticBatcher';
import { getStaticBatchBucket, type StaticBatchBucketSpec } from '../renderer/StaticBatchUtils';
import { VisualPresetInstancer } from '../renderer/VisualPresetInstancer';

describe('StaticBatchUtils', () => {
  it('batches eligible static primitives and excludes dynamic, voxel, emissive, transparent, textured, and rounded meshes', () => {
    const okBox = createEntity({
      id: 'ok_box',
      transform: { x: 0, y: 0, z: 0 },
      renderable: { type: 'box3d', color: '#4ea832', metalness: 0.1, roughness: 0.85 },
      isStatic: true,
    });
    const okCyl = createEntity({
      id: 'ok_cyl',
      transform: { x: 0, y: 0, z: 0 },
      renderable: { type: 'cylinder3d', color: '#78350f' },
      isStatic: true,
    });
    expect(getStaticBatchBucket(okBox)?.type).toBe('box3d');
    expect(getStaticBatchBucket(okCyl)?.type).toBe('cylinder3d');

    const dynamicBox = createEntity({
      renderable: { type: 'box3d', color: '#fff' },
      isStatic: false,
    });
    const voxelBox = createEntity({
      renderable: { type: 'box3d', color: '#fff', blockPreset: 'grass' },
      isStatic: true,
    });
    const emissiveBox = createEntity({
      renderable: { type: 'box3d', color: '#fff', emissive: '#facc15', emissiveIntensity: 1.2 },
      isStatic: true,
    });
    const transparentBox = createEntity({
      renderable: { type: 'box3d', color: '#06b6d4', opacity: 0.8 },
      isStatic: true,
    });
    const texturedBox = createEntity({
      renderable: { type: 'box3d', color: '#fff', textureUrl: 'https://example.com/tex.png' },
      isStatic: true,
    });
    const roundedBox = createEntity({
      renderable: { type: 'box3d', color: '#fff', roundness: 0.25 },
      isStatic: true,
    });

    expect(getStaticBatchBucket(dynamicBox)).toBeNull();
    expect(getStaticBatchBucket(voxelBox)).toBeNull();
    expect(getStaticBatchBucket(emissiveBox)).toBeNull();
    expect(getStaticBatchBucket(transparentBox)).toBeNull();
    expect(getStaticBatchBucket(texturedBox)).toBeNull();
    expect(getStaticBatchBucket(roundedBox)).toBeNull();
  });

  it('collapses static Blocka Royale primitives into <= 16 StaticBatch buckets plus GPU-instanced visual presets', () => {
    const scene = new Scene();
    scene.fromJSON(createMiniBattleRoyaleScene());

    const buckets = new Set<string>();
    let batchedCount = 0;
    let instancedVisualCount = 0;
    for (const ent of scene.getAll()) {
      const spec = getStaticBatchBucket(ent);
      if (spec) {
        batchedCount++;
        buckets.add(spec.key);
      } else if (VisualPresetInstancer.isEligible(ent)) {
        instancedVisualCount++;
      }
    }
    expect(batchedCount).toBeGreaterThanOrEqual(60);
    expect(instancedVisualCount).toBeGreaterThanOrEqual(12);
    expect(buckets.size).toBeLessThanOrEqual(16);
  });

  it('partitions static primitives into spatial chunks with frustumCulled=true, local-only rebuilds, distance culling, and range raycast filtering', () => {
    const threeScene = new THREE.Scene();
    const batcher = new StaticBatcher(32);
    const sharedGeo = new THREE.BoxGeometry(1, 1, 1);

    const nearA = createEntity({
      id: 'near_a',
      transform: { x: 4, y: 1, z: 4, width: 2, height: 2, depth: 2 },
      renderable: { type: 'box3d', color: '#4ade80' },
      isStatic: true,
    });
    const nearB = createEntity({
      id: 'near_b',
      transform: { x: 10, y: 1, z: 6, width: 2, height: 2, depth: 2 },
      renderable: { type: 'box3d', color: '#4ade80' },
      isStatic: true,
    });
    const farA = createEntity({
      id: 'far_a',
      transform: { x: 140, y: 1, z: 12, width: 2, height: 2, depth: 2 },
      renderable: { type: 'box3d', color: '#60a5fa' },
      isStatic: true,
    });

    const spec = getStaticBatchBucket(nearA)!;
    const grouped = new Map<string, { spec: StaticBatchBucketSpec; list: Entity[] }>([
      [spec.key, { spec, list: [nearA, nearB, farA] }],
    ]);

    batcher.clearBounds();
    batcher.syncStaticPrimitiveBatches(threeScene, grouped, () => sharedGeo);

    const stats1 = batcher.getStats();
    expect(stats1.staticChunkCount).toBe(2); // chunk (0,0) and chunk (4,0)
    expect(stats1.totalInstances).toBe(3);
    expect(stats1.rebuildCount).toBe(2);

    // Every chunk mesh must enable frustum culling and have a valid bounding sphere
    const chunkMeshes = threeScene.children.filter(
      (obj): obj is THREE.InstancedMesh => obj instanceof THREE.InstancedMesh
    );
    expect(chunkMeshes).toHaveLength(2);
    for (const mesh of chunkMeshes) {
      expect(mesh.frustumCulled).toBe(true);
      expect(mesh.boundingSphere).not.toBeNull();
      expect(mesh.boundingSphere!.radius).toBeGreaterThan(0);
    }

    // Re-sync without changes triggers 0 rebuilds
    batcher.clearBounds();
    batcher.syncStaticPrimitiveBatches(threeScene, grouped, () => sharedGeo);
    expect(batcher.getStats().rebuildCount).toBe(2);

    // Mutate only nearA in chunk (0,0) -> only 1 chunk rebuilds, far chunk stays untouched
    nearA.transform.y = 3;
    batcher.clearBounds();
    batcher.syncStaticPrimitiveBatches(threeScene, grouped, () => sharedGeo);
    expect(batcher.getStats().rebuildCount).toBe(3);

    // Fog-distance culling hides the far chunk at x=140 when maxDrawDistance=80 from origin
    batcher.updateCulling({ x: 0, y: 2, z: 0 }, 80);
    expect(batcher.getStats().visibleChunkCount).toBe(1);

    // Uncapped culling shows both chunks again
    batcher.updateCulling({ x: 0, y: 2, z: 0 }, undefined);
    expect(batcher.getStats().visibleChunkCount).toBe(2);

    // Range-filtered raycast target collection only returns the nearby chunk within 25m
    const nearTargets: THREE.Object3D[] = [];
    batcher.appendRaycastTargets(nearTargets, { x: 5, y: 1, z: 5 }, 25);
    expect(nearTargets).toHaveLength(1);
    expect(batcher.resolveEntityId(nearTargets[0], 0)).toBe('near_a');
    expect(batcher.resolveEntityId(nearTargets[0], 1)).toBe('near_b');

    // Removing farA deletes the empty chunk cleanly from the Three.js scene
    grouped.set(spec.key, { spec, list: [nearA, nearB] });
    batcher.clearBounds();
    batcher.syncStaticPrimitiveBatches(threeScene, grouped, () => sharedGeo);
    expect(batcher.getStats().staticChunkCount).toBe(1);
    expect(threeScene.children).toHaveLength(1);

    batcher.dispose(threeScene);
    sharedGeo.dispose();
    expect(threeScene.children).toHaveLength(0);
  });
});

describe('Blocka Royale bus drop-in, weapons, and loot pickups', () => {
  beforeAll(async () => {
    await preloadPythonRuntime();
  });

  it('runs bus ride -> Space glider drop -> weapon switch -> loot pickup flow', () => {
    const scene = new Scene();
    scene.fromJSON(createMiniBattleRoyaleScene());
    const input = new InputManager();
    const sound = new SoundManager();
    sound.setMuted(true);
    let hud: HudState = { phase: 'playing', score: 0, timeLeft: 0, message: '' };

    const ctx: GameContext = {
      scene,
      input,
      particles: new ParticleSystem(),
      sound,
      setHud: (p) => {
        hud = { ...hud, ...p };
      },
      getHud: () => ({ ...hud }),
      shakeCamera: () => {},
      setCameraTarget: () => {},
      setCameraMode: () => {},
      getCameraYaw: () => 0,
      getVariable: (n) => scene.getVariable(n),
      setVariable: (n, v) => scene.setVariable(n, v),
      loadLevel: () => false,
      recordHistory: () => {},
      raycast: (o, d, opts) => raycastScene(scene, o, d, opts),
    };

    const behaviors = new BehaviorSystem();
    const bus = scene.get('br_battle_bus')!;
    const startBusX = bus.transform.x;

    // Initial tick: riding bus, shoulder view preferred, slot 1 AR
    behaviors.update(ctx, 1 / 60, []);
    expect(scene.getVariable('prefer_shoulder_view')).toBe(true);
    expect(scene.getVariable('bus_phase')).toBe('riding');
    expect(scene.getVariable('weapon_slot')).toBe(1);
    expect(bus.transform.x).toBeGreaterThan(startBusX);

    // Press Space to jump off bus and deploy glider
    input.setVirtualKey('Space', true);
    behaviors.update(ctx, 1 / 60, []);
    input.endFrame();
    input.setVirtualKey('Space', false);
    expect(scene.getVariable('bus_phase')).toBe('gliding');

    // Switch weapons 2 -> 3 -> 1
    input.setVirtualKey('Digit2', true);
    behaviors.update(ctx, 1 / 60, []);
    input.endFrame();
    input.setVirtualKey('Digit2', false);
    expect(scene.getVariable('weapon_slot')).toBe(2);
    expect(String(scene.getVariable('weapon_hud'))).toContain('【2: SG');

    input.setVirtualKey('Digit3', true);
    behaviors.update(ctx, 1 / 60, []);
    input.endFrame();
    input.setVirtualKey('Digit3', false);
    expect(scene.getVariable('weapon_slot')).toBe(3);

    // Land player right next to Gold SCAR pickup & confirm auto-pickup upgrades slot 1 tier to 3
    const player = scene.findOneByTag('player')!;
    player.grounded = true;
    player.transform.y = 1.0;
    behaviors.update(ctx, 1 / 60, []);
    expect(scene.getVariable('bus_phase')).toBe('landed');

    const goldScar = scene.get('br_loot_gold_scar')!;
    expect(goldScar).toBeDefined();
    player.transform.x = goldScar.transform.x;
    player.transform.y = goldScar.transform.y;
    player.transform.z = goldScar.transform.z;
    behaviors.update(ctx, 1 / 60, []);

    expect(scene.get('br_loot_gold_scar')).toBeUndefined();
    expect(scene.getVariable('weapon_slot')).toBe(1);
    expect(scene.getVariable('weapon_tier')).toBe(3);
  });
});

describe('SampleThumbnails coverage', () => {
  it('provides a photo path or dedicated SVG motif for all 10 curated tutorials', () => {
    expect(TUTORIAL_SCENES).toHaveLength(10);
    for (const tut of TUTORIAL_SCENES) {
      const hasPhoto = Boolean(FEATURED_THUMBNAIL_PATHS[tut.id]);
      const theme = getSampleThumbTheme(tut.id);
      expect(hasPhoto || theme.motif !== 'default', `Missing thumbnail theme for ${tut.id}`).toBe(
        true
      );
    }
  });
});
