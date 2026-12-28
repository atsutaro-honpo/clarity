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
import {
  attachClonedModelToRecord,
  disposeThreeObject,
  type CachedModel,
  type EntityMeshRecord,
} from '../renderer/EntityMeshFactory';
import {
  clearMemoryModelAssetCache,
  deleteModelAssetFromLibrary,
  isStoredModelAssetUri,
  listModelAssetsInLibrary,
  loadModelAssetBuffer,
  onModelLibraryChange,
  parseModelDataUrlToBuffer,
  saveModelAssetToLibrary,
  updateModelAssetMeta,
} from '../core/ModelAssetStore';
import { wrapAndNormalizeExternalModel } from '../renderer/ModelLoaderUtils';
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
      expect(preset.appearance.celShading).toBe(true);
      const rig = buildCharacterRig(preset.appearance, 1.8, { entityId: `p_${preset.id}` });
      expect(rig.root).toBeInstanceOf(THREE.Group);
      let count = 0;
      let toonCount = 0;
      rig.root.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          count++;
          if (child.material instanceof THREE.MeshToonMaterial) toonCount++;
        }
      });
      expect(count).toBeGreaterThan(8);
      expect(toonCount).toBeGreaterThan(3);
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

  it('builds cel-shaded anime rigs with toon materials, ink outlines, and celShading toggle', () => {
    for (const animeId of ['anime_guide', 'anime_pout_fairy', 'anime_knight'] as const) {
      const preset = CHARACTER_PRESETS.find((p) => p.id === animeId);
      expect(preset).toBeDefined();
      const normalized = normalizeCharacterAppearance(preset!.appearance);
      expect(normalized.proportions).toBe('anime');
      expect(normalized.celShading).toBe(true);

      const rig = buildCharacterRig(normalized, 1.8, { entityId: `an_${animeId}` });
      let toonCount = 0;
      let outlineCount = 0;
      rig.root.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          expect(child.userData.entityId).toBe(`an_${animeId}`);
          if (child.material instanceof THREE.MeshToonMaterial) toonCount++;
          if (child.userData.isToonOutline) outlineCount++;
        }
      });
      expect(toonCount).toBeGreaterThan(8);
      expect(outlineCount).toBeGreaterThan(4);

      animateCharacterRig(rig, 0.5, 0, 0, true, 'idle');
      animateCharacterRig(rig, 0.4, 5, 0, true, 'walk');
      animateCharacterRig(rig, 0.6, 12, 0, true, 'run');
      animateCharacterRig(rig, 0.7, 2, 5, false, 'jump');
      expect(() => disposeCharacterRig(rig)).not.toThrow();
    }

    // celShading toggle converts blocky rig materials to MeshToonMaterial + adds ink outlines
    const sigPbr = getCharacterSignature({ ...DEFAULT_CHARACTER_APPEARANCE, celShading: false });
    const sigToon = getCharacterSignature({ ...DEFAULT_CHARACTER_APPEARANCE, celShading: true });
    expect(sigPbr).not.toBe(sigToon);

    const celBlocky = buildCharacterRig(
      { ...DEFAULT_CHARACTER_APPEARANCE, proportions: 'blocky', celShading: true, hatStyle: 'halo' },
      1.8,
      { entityId: 'cel_hero' }
    );
    let blockyToonCount = 0;
    let blockyOutlineCount = 0;
    celBlocky.root.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        expect(child.userData.entityId).toBe('cel_hero');
        if (child.material instanceof THREE.MeshToonMaterial) blockyToonCount++;
        if (child.userData.isToonOutline) blockyOutlineCount++;
      }
    });
    expect(blockyToonCount).toBeGreaterThan(5);
    expect(blockyOutlineCount).toBeGreaterThan(3);
    expect(() => disposeCharacterRig(celBlocky)).not.toThrow();
  });

  it('applies cel-shading and rigged SkinnedMesh ink outlines to external VRM/GLB models without mutating cache', () => {
    const cachedScene = new THREE.Group();
    const rootBone = new THREE.Bone();
    const childBone = new THREE.Bone();
    childBone.position.y = 1;
    rootBone.add(childBone);
    cachedScene.add(rootBone);

    const bodyGeo = new THREE.BoxGeometry(0.6, 1.2, 0.4);
    const vertCount = bodyGeo.attributes.position.count;
    bodyGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(vertCount * 4), 4));
    const weights = new Float32Array(vertCount * 4);
    for (let i = 0; i < vertCount; i++) weights[i * 4] = 1;
    bodyGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
    const originalBodyMat = new THREE.MeshStandardMaterial({ color: '#f8fafc' });
    const skinnedBody = new THREE.SkinnedMesh(bodyGeo, originalBodyMat);
    skinnedBody.name = 'AvatarBody';
    const skeleton = new THREE.Skeleton([rootBone, childBone]);
    skinnedBody.bind(skeleton);
    cachedScene.add(skinnedBody);

    const eyeMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 8, 8),
      new THREE.MeshStandardMaterial({ color: '#3b82f6' })
    );
    eyeMesh.name = 'Eye_Iris_L';
    cachedScene.add(eyeMesh);

    const cached: CachedModel = { scene: cachedScene, animations: [] };
    const modelCache = new Map<string, CachedModel>([['data:model/vrm;base64,abc', cached]]);
    const entity = createEntity({
      id: 'vrm_hero',
      name: 'VRM Hero',
      tag: 'player',
      renderable: {
        type: 'model3d',
        color: '#ffffff',
        modelUrl: 'data:model/vrm;base64,abc',
        celShading: true,
      },
    });
    const container = new THREE.Group();
    const rec: EntityMeshRecord = {
      object: container,
      renderType: 'model3d',
      modelUrl: entity.renderable.modelUrl,
      width: 1,
      height: 1.8,
      depth: 1,
      spriteTime: 0,
      lastSpriteFrame: -1,
    };

    attachClonedModelToRecord(rec, cached, entity, true, true, modelCache);
    expect(rec.modelCelShading).toBe(true);

    let toonMeshes = 0;
    let skinnedOutlines = 0;
    let eyeOutlines = 0;
    container.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        if (child.material instanceof THREE.MeshToonMaterial) toonMeshes++;
        if (child instanceof THREE.SkinnedMesh && child.userData.isToonOutline) {
          skinnedOutlines++;
          expect(child.skeleton).toBeDefined();
        }
        if (child.userData.isToonOutline && child.name.includes('Eye_Iris_L')) {
          eyeOutlines++;
        }
      }
    });
    expect(toonMeshes).toBe(2);
    expect(skinnedOutlines).toBe(1);
    expect(eyeOutlines).toBe(0);
    // Original cached model stays unmutated (still MeshStandardMaterial)
    expect(skinnedBody.material).toBe(originalBodyMat);

    // Scene JSON round-trip preserves model3d celShading flag
    const scene = new Scene();
    scene.add(entity);
    const restored = new Scene();
    restored.fromJSON(scene.toJSON());
    expect(restored.get('vrm_hero')?.renderable.celShading).toBe(true);

    expect(() => disposeThreeObject(container)).not.toThrow();
    disposeThreeObject(cachedScene, true);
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

  it('stores, lists, updates, loads, and deletes imported 3D models and decodes empty-MIME DataURLs', async () => {
    clearMemoryModelAssetCache();
    let changeEvents = 0;
    const unsubscribe = onModelLibraryChange(() => {
      changeEvents++;
    });

    const bytes = new Uint8Array([0x67, 0x6c, 0x54, 0x46, 0x02, 0x00, 0x00, 0x00]); // 'glTF' v2 header
    const saved = await saveModelAssetToLibrary({
      name: 'MyVrmAvatar',
      fileName: 'avatar.vrm',
      buffer: bytes.buffer,
      celShading: true,
    });
    expect(isStoredModelAssetUri(saved.uri)).toBe(true);
    expect(saved.format).toBe('vrm');
    expect(saved.sizeBytes).toBe(bytes.byteLength);
    expect(changeEvents).toBeGreaterThanOrEqual(1);

    const listed = await listModelAssetsInLibrary();
    expect(listed.some((item) => item.id === saved.id && item.name === 'MyVrmAvatar')).toBe(true);

    const loadedBuf = await loadModelAssetBuffer(saved.uri);
    expect(loadedBuf).not.toBeNull();
    expect(Array.from(new Uint8Array(loadedBuf!))).toEqual(Array.from(bytes));

    await updateModelAssetMeta(saved.id, {
      thumbnailDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      celShading: false,
    });
    const updatedList = await listModelAssetsInLibrary();
    const updated = updatedList.find((item) => item.id === saved.id);
    expect(updated?.thumbnailDataUrl).toBe('data:image/png;base64,iVBORw0KGgo=');
    expect(updated?.celShading).toBe(false);

    // Empty-MIME base64 DataURL (common when browser reads .vrm via FileReader)
    const emptyMimeDataUrl = 'data:;base64,Z2xURgIAAAA=';
    const decoded = parseModelDataUrlToBuffer(emptyMimeDataUrl);
    expect(decoded).not.toBeNull();
    expect(Array.from(new Uint8Array(decoded!))).toEqual(Array.from(bytes));

    await deleteModelAssetFromLibrary(saved.id);
    expect(await loadModelAssetBuffer(saved.uri)).toBeNull();
    unsubscribe();
  });

  it('normalizes cm-scale and VRM 0.x external models to target height, centered X/Z, and grounded feet', () => {
    // Simulate a 180cm-tall VRM 0.x avatar offset away from origin
    const rawModel = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(60, 180, 40),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0' })
    );
    body.position.set(25, 110, -15); // bottom at y=20, top at y=200
    rawModel.add(body);

    const normalized = wrapAndNormalizeExternalModel(rawModel, 2.0, { isVrm0: true });
    normalized.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(normalized);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    expect(size.y).toBeCloseTo(2.0, 2);
    expect(box.min.y).toBeCloseTo(-1.0, 2);
    expect(box.max.y).toBeCloseTo(1.0, 2);
    expect(center.x).toBeCloseTo(0, 2);
    expect(center.z).toBeCloseTo(0, 2);
    expect(normalized.children[0].rotation.y).toBeCloseTo(Math.PI, 4);

    disposeThreeObject(normalized, true);
  });
});

