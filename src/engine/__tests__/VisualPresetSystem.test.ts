import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  VISUAL_PRESET_CATALOG,
  VisualPresetInstancer,
  animateVisualPresetRig,
  buildVisualPresetRig,
  createEntity,
  diagnoseScene,
  disposeVisualPresetRig,
  getVisualPresetInstanceKey,
  getVisualPresetMeta,
  isVisualPresetId,
  validateSceneJSON,
  type Entity,
} from '../index';
import { createMiniBattleRoyaleScene } from '../../games/scenes/BattleRoyaleScene';
import { createNativeBlockaCraftScene } from '../../games/scenes/BlockaCraftScene';
import { createKartGrandPrixScene } from '../../games/KartSampleGame';

describe('Generalized 3D VisualPresetRegistry & VisualPresetInstancer', () => {
  it('builds, animates, and disposes every catalog visual preset cleanly', () => {
    expect(VISUAL_PRESET_CATALOG.length).toBeGreaterThanOrEqual(27);

    for (const meta of VISUAL_PRESET_CATALOG) {
      expect(isVisualPresetId(meta.id)).toBe(true);
      expect(getVisualPresetMeta(meta.id)?.id).toBe(meta.id);

      const entity = createEntity({
        id: `test_${meta.id}`,
        name: meta.label,
        tag: 'prop',
        transform: {
          x: 2,
          y: 1,
          z: -3,
          width: meta.defaultSize.width,
          height: meta.defaultSize.height,
          depth: meta.defaultSize.depth,
        },
        renderable: {
          type: 'box3d',
          color: meta.defaultColor,
          visualPreset: meta.id,
          visualAccent: meta.defaultAccent,
        },
        isStatic: true,
      });

      const rig = buildVisualPresetRig(entity);
      expect(rig).not.toBeNull();
      expect(rig!.preset).toBe(meta.id);

      let meshCount = 0;
      rig!.group.traverse((child) => {
        if (child instanceof THREE.Mesh) meshCount++;
      });
      expect(meshCount).toBeGreaterThanOrEqual(1);

      expect(() => animateVisualPresetRig(rig!, entity, 1.25, 1 / 60)).not.toThrow();
      expect(() => disposeVisualPresetRig(rig!)).not.toThrow();
    }
  });

  it('batches >= 2 eligible static visual presets into InstancedMesh with draw call savings and click-pick resolution', () => {
    const threeScene = new THREE.Scene();
    const instancer = new VisualPresetInstancer();

    const makeChest = (id: string, x: number, z: number): Entity =>
      createEntity({
        id,
        name: id,
        tag: 'prop',
        transform: { x, y: 0.5, z, width: 1.4, height: 1.0, depth: 1.0 },
        renderable: {
          type: 'box3d',
          color: '#f59e0b',
          visualPreset: 'treasure_chest',
          visualAccent: '#fef08a',
        },
        isStatic: true,
      });

    const chests = [
      makeChest('chest_1', 0, 0),
      makeChest('chest_2', 5, 0),
      makeChest('chest_3', 10, 4),
    ];
    expect(chests.every((c) => VisualPresetInstancer.isEligible(c))).toBe(true);

    const key = getVisualPresetInstanceKey(chests[0]);
    const grouped = new Map<string, Entity[]>([[key, chests]]);

    instancer.sync(threeScene, grouped);
    const stats1 = instancer.getStats();
    expect(stats1.bucketCount).toBe(1);
    expect(stats1.totalEntities).toBe(3);
    expect(stats1.instancedMeshCount).toBeGreaterThanOrEqual(3);
    expect(stats1.savedDrawCalls).toBeGreaterThan(0);
    expect(stats1.rebuildCount).toBe(1);

    // Unchanged frame skips GPU re-upload
    instancer.sync(threeScene, grouped);
    expect(instancer.getStats().rebuildCount).toBe(1);

    // Click-pick reverse lookup and bounds work
    const targets: THREE.Object3D[] = [];
    instancer.appendRaycastTargets(targets);
    expect(targets.length).toBe(stats1.instancedMeshCount);
    expect(instancer.resolveEntityId(targets[0], 0)).toBe('chest_1');
    expect(instancer.resolveEntityId(targets[0], 2)).toBe('chest_3');
    expect(instancer.getBounds('chest_2')?.x).toBe(5);

    // Distance culling hides out-of-range buckets and restores in-range buckets
    instancer.updateCulling({ x: 500, y: 0, z: 500 }, 50);
    expect(targets.every((m) => m.visible === false)).toBe(true);
    instancer.updateCulling({ x: 4, y: 2, z: 1 }, 50);
    expect(targets.every((m) => m.visible === true)).toBe(true);

    instancer.dispose(threeScene);
    expect(instancer.getStats().bucketCount).toBe(0);
    expect(threeScene.children.length).toBe(0);
  });

  it('validates renderable.visualPreset in sceneSchema', () => {
    const validScene = {
      version: 2,
      entities: [
        {
          id: 'ok_crate',
          name: 'Crate',
          tag: 'prop',
          transform: { x: 0, y: 1, z: 0, width: 1.6, height: 1.6, depth: 1.6 },
          renderable: { type: 'box3d', color: '#b45309', visualPreset: 'wooden_crate' },
        },
      ],
    };
    const okRes = validateSceneJSON(validScene);
    expect(okRes.valid).toBe(true);

    const invalidScene = {
      version: 2,
      entities: [
        {
          id: 'bad_preset',
          name: 'Bad',
          tag: 'prop',
          transform: { x: 0, y: 1, z: 0, width: 1, height: 1, depth: 1 },
          renderable: { type: 'box3d', color: '#ffffff', visualPreset: 'not_a_real_preset' },
        },
      ],
    };
    const badRes = validateSceneJSON(invalidScene);
    expect(badRes.valid).toBe(false);
    expect(badRes.errors.some((e) => e.code === 'unknown_visual_preset')).toBe(true);
  });

  it('keeps all 3 flagship samples unified with generalized visual presets and zero schema/diagnostic errors', () => {
    const samples = [
      { name: 'Blocka Kart GP', scene: createKartGrandPrixScene(), minPresets: 5 },
      { name: 'Blocka Royale', scene: createMiniBattleRoyaleScene(), minPresets: 8 },
      { name: 'BlockaCraft', scene: createNativeBlockaCraftScene(), minPresets: 5 },
    ];

    for (const s of samples) {
      const diag = diagnoseScene(s.scene);
      expect(diag.valid, `${s.name} errors: ${JSON.stringify(diag.errors)}`).toBe(true);
      expect(diag.errors).toHaveLength(0);

      const usedPresets = new Set(
        s.scene.entities
          .map((e) => e.renderable.visualPreset)
          .filter((p): p is NonNullable<typeof p> => Boolean(p))
      );
      expect(
        usedPresets.size,
        `${s.name} used presets: ${Array.from(usedPresets).join(', ')}`
      ).toBeGreaterThanOrEqual(s.minPresets);
    }
  });
});
