import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  animateCharacterRig,
  buildCharacterRig,
  CHARACTER_PRESETS,
  createRandomCharacterAppearance,
  DEFAULT_CHARACTER_APPEARANCE,
  disposeCharacterRig,
  getCharacterSignature,
  normalizeCharacterAppearance,
} from '../core/CharacterModel';
import { cloneEntity, createEntity } from '../core/Entity';
import { Scene } from '../core/Scene';
import { buildHierarchyTree, groupEntitiesByTag } from '../../components/ObjectBrowser';

describe('CharacterModel & ObjectBrowser helpers', () => {
  it('normalizes character appearance, generates presets/signatures, and animates procedural rig', () => {
    expect(CHARACTER_PRESETS.length).toBeGreaterThanOrEqual(6);
    const norm = normalizeCharacterAppearance({ headScale: 99, bodyWidth: -5 });
    expect(norm.headScale).toBe(1.5);
    expect(norm.bodyWidth).toBe(0.7);

    const rand = createRandomCharacterAppearance();
    expect(rand.shirtColor).toMatch(/^#/);

    const sig1 = getCharacterSignature(DEFAULT_CHARACTER_APPEARANCE);
    const sig2 = getCharacterSignature({ ...DEFAULT_CHARACTER_APPEARANCE, hatStyle: 'crown' });
    expect(sig1).not.toBe(sig2);

    const rig = buildCharacterRig(
      { ...DEFAULT_CHARACTER_APPEARANCE, hatStyle: 'crown', accessory: 'wings' },
      1.8,
      { entityId: 'hero_1' }
    );
    expect(rig.root).toBeInstanceOf(THREE.Group);
    expect(rig.root.userData.entityId).toBe('hero_1');

    let meshCount = 0;
    rig.root.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        meshCount++;
        expect(child.userData.entityId).toBe('hero_1');
      }
    });
    expect(meshCount).toBeGreaterThan(8);

    animateCharacterRig(rig, 0.5, 0, 0, true, 'idle');
    animateCharacterRig(rig, 0.4, 5, 0, true, 'walk');
    const walkArm = rig.leftArmPivot.rotation.x;
    expect(Math.abs(walkArm)).toBeGreaterThan(0.05);

    animateCharacterRig(rig, 0.6, 12, 0, true, 'run');
    expect(rig.bodyGroup.rotation.x).toBeGreaterThan(0.08);

    animateCharacterRig(rig, 0.7, 2, 6, false, 'jump');
    expect(rig.leftArmPivot.rotation.x).toBeLessThan(-1);

    // aim pose: forward arms tracking pitch while keeping leg walk motion
    animateCharacterRig(rig, 0.4, 5, 0, true, 'walk', {
      upperBody: 'aim',
      aimPitch: 0.25,
      recoil: 0,
    });
    expect(rig.leftArmPivot.rotation.x).toBeLessThan(-1.5);
    expect(rig.rightArmPivot.rotation.x).toBeLessThan(-1.4);
    expect(Math.abs(rig.rightArmPivot.rotation.y)).toBeGreaterThan(0.3);
    expect(Math.abs(rig.leftLegPivot.rotation.x)).toBeGreaterThan(0.05);

    const aimPitchDown = rig.leftArmPivot.rotation.x;
    animateCharacterRig(rig, 0.4, 0, 0, true, 'idle', {
      upperBody: 'aim',
      aimPitch: -0.25,
      recoil: 0.8,
    });
    expect(rig.leftArmPivot.rotation.x).toBeGreaterThan(aimPitchDown);

    // glide pose: overhead arms + forward lean
    animateCharacterRig(rig, 0.5, 0, -2, false, 'auto', { upperBody: 'glide' });
    expect(rig.leftArmPivot.rotation.x).toBeLessThan(-2.2);
    expect(rig.rightArmPivot.rotation.x).toBeLessThan(-2.2);
    expect(rig.bodyGroup.rotation.x).toBeGreaterThan(0.2);

    // clean secondary axis reset on return to idle
    animateCharacterRig(rig, 0.5, 0, 0, true, 'idle');
    expect(rig.bodyGroup.rotation.y).toBe(0);
    expect(rig.bodyGroup.rotation.z).toBe(0);
    expect(rig.headPivot.rotation.y).toBe(0);
    expect(rig.leftArmPivot.rotation.y).toBe(0);
    expect(rig.leftArmPivot.rotation.z).toBe(0);
    expect(rig.rightArmPivot.rotation.y).toBe(0);
    expect(rig.rightArmPivot.rotation.z).toBe(0);
    expect(rig.leftLegPivot.rotation.z).toBe(0);
    expect(rig.rightLegPivot.rotation.z).toBe(0);

    expect(() => disposeCharacterRig(rig)).not.toThrow();
  });

  it('builds smooth rigs for all presets, hats, and accessories without errors', () => {
    for (const preset of CHARACTER_PRESETS) {
      const rig = buildCharacterRig(preset.appearance, 1.8, { entityId: `p_${preset.id}` });
      expect(rig.root).toBeInstanceOf(THREE.Group);
      let count = 0;
      rig.root.traverse((child) => {
        if (child instanceof THREE.Mesh) count++;
      });
      expect(count).toBeGreaterThan(8);
      disposeCharacterRig(rig);
    }

    const hats = ['none', 'cap', 'helmet', 'crown', 'ears', 'antenna', 'wizard'] as const;
    const accs = ['none', 'cape', 'backpack', 'sword', 'wings'] as const;
    for (const hatStyle of hats) {
      for (const accessory of accs) {
        const rig = buildCharacterRig(
          { ...DEFAULT_CHARACTER_APPEARANCE, hatStyle, accessory },
          1.8
        );
        expect(rig.root.children.length).toBeGreaterThan(0);
        disposeCharacterRig(rig);
      }
    }

    for (const animalId of ['sheep_white', 'sheep_pink', 'mountain_goat'] as const) {
      const preset = CHARACTER_PRESETS.find((p) => p.id === animalId)!;
      expect(preset.appearance.proportions).toBe('animal');
      const rig = buildCharacterRig(preset.appearance, 1.15, { entityId: `a_${animalId}` });
      expect(rig.tailPivot).toBeDefined();
      let meshCount = 0;
      rig.root.traverse((child) => {
        if (child instanceof THREE.Mesh) meshCount++;
      });
      expect(meshCount).toBeGreaterThan(12);
      animateCharacterRig(rig, 0.5, 2.2, 0, true, 'walk');
      expect(Math.abs(rig.leftArmPivot.rotation.x)).toBeGreaterThan(0.05);
      expect(rig.leftArmPivot.rotation.x).toBeCloseTo(rig.rightLegPivot.rotation.x, 4);
      disposeCharacterRig(rig);
    }

    for (const skelId of ['skeleton', 'skeleton_king'] as const) {
      const preset = CHARACTER_PRESETS.find((p) => p.id === skelId);
      expect(preset).toBeDefined();
      const normalized = normalizeCharacterAppearance(preset!.appearance);
      expect(normalized.faceStyle).toBe('skull');
      const rig = buildCharacterRig(normalized, 1.8, { entityId: `s_${skelId}` });
      let meshCount = 0;
      rig.root.traverse((child) => {
        if (child instanceof THREE.Mesh) meshCount++;
      });
      expect(meshCount).toBeGreaterThan(14);
      disposeCharacterRig(rig);
    }
  });

  it('preserves smooth primitive types and roundness across Scene JSON round-trip', () => {
    const scene = new Scene();
    const shapes = ['cylinder3d', 'cone3d', 'capsule3d', 'torus3d'] as const;
    for (const type of shapes) {
      scene.add(
        createEntity({
          name: `Shape_${type}`,
          tag: 'prop',
          renderable: { type, color: '#38bdf8' },
        })
      );
    }
    scene.add(
      createEntity({
        name: 'CustomRoundedBox',
        tag: 'prop',
        renderable: { type: 'box3d', color: '#f97316', roundness: 0.3 },
      })
    );

    const restored = new Scene();
    restored.fromJSON(scene.toJSON());
    for (const type of shapes) {
      const found = restored.getAll().find((e) => e.name === `Shape_${type}`);
      expect(found?.renderable.type).toBe(type);
    }
    const rounded = restored.getAll().find((e) => e.name === 'CustomRoundedBox');
    expect(rounded?.renderable.roundness).toBe(0.3);
  });

  it('preserves character3d renderable data across cloneEntity and Scene JSON round-trip', () => {
    const scene = new Scene();
    const hero = scene.add(
      createEntity({
        name: 'MyHero',
        tag: 'player',
        renderable: {
          type: 'character3d',
          color: '#dc2626',
          character: {
            ...DEFAULT_CHARACTER_APPEARANCE,
            shirtColor: '#dc2626',
            hatStyle: 'wizard',
            accessory: 'sword',
          },
        },
      })
    );

    const cloned = cloneEntity(hero);
    expect(cloned.renderable.character?.hatStyle).toBe('wizard');
    cloned.renderable.character!.hatStyle = 'crown';
    expect(hero.renderable.character?.hatStyle).toBe('wizard');

    const json = scene.toJSON();
    const restored = new Scene();
    restored.fromJSON(json);
    const restoredHero = restored.findOneByTag('player');
    expect(restoredHero?.renderable.type).toBe('character3d');
    expect(restoredHero?.renderable.character?.accessory).toBe('sword');
  });

  it('builds nested hierarchy trees safely and groups entities by tag priority', () => {
    const parent = createEntity({ id: 'p1', name: 'Platform', tag: 'ground' });
    const child = createEntity({ id: 'c1', name: 'CoinOnPlatform', tag: 'coin', parentId: 'p1' });
    const orphan = createEntity({ id: 'o1', name: 'Orphan', tag: 'enemy', parentId: 'missing_id' });
    const cycA = createEntity({ id: 'a', name: 'CycleA', tag: 'voxel', parentId: 'b' });
    const cycB = createEntity({ id: 'b', name: 'CycleB', tag: 'voxel', parentId: 'a' });
    const player = createEntity({ id: 'pl', name: 'Player', tag: 'player' });

    const tree = buildHierarchyTree([parent, child, orphan, cycA, cycB, player]);
    const pNode = tree.find((n) => n.entity.id === 'p1');
    expect(pNode?.children.map((c) => c.entity.id)).toEqual(['c1']);
    expect(tree.some((n) => n.entity.id === 'o1')).toBe(true);
    expect(tree.some((n) => n.entity.id === 'a')).toBe(true);

    const groups = groupEntitiesByTag([cycA, cycB, parent, player, child, orphan]);
    expect(groups[0].tag).toBe('player');
    expect(groups[1].tag).toBe('enemy');
    expect(groups[groups.length - 1].tag).toBe('voxel');
    expect(groups[groups.length - 1].entities).toHaveLength(2);
  });
});
