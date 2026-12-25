import { beforeAll, describe, expect, it } from 'vitest';
import {
  FEATURED_THUMBNAIL_PATHS,
  getSampleThumbTheme,
} from '../../components/SampleThumbnails';
import { createMiniBattleRoyaleScene } from '../../games/scenes/BattleRoyaleScene';
import { TUTORIAL_SCENES } from '../../games/TutorialScenes';
import { SoundManager } from '../audio/SoundManager';
import { BehaviorSystem } from '../core/Behaviors';
import { createEntity } from '../core/Entity';
import type { GameContext, HudState } from '../core/GameContext';
import { InputManager } from '../core/InputManager';
import { Scene } from '../core/Scene';
import { preloadPythonRuntime } from '../core/ScriptRuntime';
import { ParticleSystem } from '../fx/ParticleSystem';
import { raycastScene } from '../physics/Raycast';
import { getStaticBatchBucket } from '../renderer/StaticBatchUtils';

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

  it('collapses >= 80 static Blocka Royale entities into <= 16 InstancedMesh buckets', () => {
    const scene = new Scene();
    scene.fromJSON(createMiniBattleRoyaleScene());

    const buckets = new Set<string>();
    let batchedCount = 0;
    for (const ent of scene.getAll()) {
      const spec = getStaticBatchBucket(ent);
      if (spec) {
        batchedCount++;
        buckets.add(spec.key);
      }
    }
    expect(batchedCount).toBeGreaterThanOrEqual(80);
    expect(buckets.size).toBeLessThanOrEqual(16);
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
  it('provides a photo path or dedicated SVG motif for all 24 tutorials', () => {
    expect(TUTORIAL_SCENES).toHaveLength(24);
    for (const tut of TUTORIAL_SCENES) {
      const hasPhoto = Boolean(FEATURED_THUMBNAIL_PATHS[tut.id]);
      const theme = getSampleThumbTheme(tut.id);
      expect(hasPhoto || theme.motif !== 'default', `Missing thumbnail theme for ${tut.id}`).toBe(
        true
      );
    }
  });
});
