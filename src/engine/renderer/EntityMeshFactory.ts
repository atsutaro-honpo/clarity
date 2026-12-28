import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { applyCelShadingToObject3D } from '../core/AnimeCharacterBuilder';
import {
  buildCharacterRig,
  disposeCharacterRig,
  getCharacterSignature,
  type CharacterRig,
} from '../core/CharacterModel';
import type { Entity, SpriteSheetConfig } from '../core/Entity';
import { getTerrainSignature } from '../core/Terrain';
import { wrapAndNormalizeExternalModel } from './ModelLoaderUtils';
import {
  buildSplineRoadMesh,
  disposeSplineRoadRig,
  getSplineRoadSignature,
  type SplineRoadRig,
} from './SplineRoadMesh';
import {
  computeTileRepeat,
  detectSurfaceKind,
  type SurfaceKind,
  type SurfaceTexturePack,
} from './SurfaceTextures';
import { buildTerrainMesh, disposeTerrainRig, type TerrainRig } from './TerrainMesh';
import {
  buildVisualPresetRig,
  disposeVisualPresetRig,
  getVisualPresetSignature,
  type VisualPresetRig,
} from './VisualPresetRegistry';
import type { VoxelBlockPreset, VoxelMaterialPack } from './VoxelTextures';
import {
  buildRealisticWaterRig,
  disposeWaterRig,
  isWaterEntity,
  type WaterRig,
} from './WaterShader';

export interface CachedModel {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  isVrm0?: boolean;
}

export interface EntityMeshRecord {
  object: THREE.Object3D;
  renderType: Entity['renderable']['type'];
  modelUrl?: string;
  modelCelShading?: boolean;
  textureUrl?: string;
  blockPreset?: VoxelBlockPreset;
  roundness?: number;
  pixelated?: boolean;
  width: number;
  height: number;
  depth: number;
  // スプライトシート UV アニメーション用
  clonedTexture?: THREE.Texture;
  spriteTime: number;
  lastSpriteFrame: number;
  // glTF AnimationMixer 用
  mixer?: THREE.AnimationMixer;
  activeAction?: THREE.AnimationAction;
  activeClipName?: string;
  // character3d プロシージャルキャラ用
  characterSignature?: string;
  characterRig?: CharacterRig;
  characterAnimTime?: number;
  // splineRoad3d 連続道路用
  splineRoadSignature?: string;
  splineRoadRig?: SplineRoadRig;
  // terrain3d 広大ハイトマップ地形用
  terrainSignature?: string;
  terrainRig?: TerrainRig;
  // water シェーダー用
  waterRig?: WaterRig;
  isWaterMesh?: boolean;
  // プロシージャル高精細ビジュアルプリセット用
  visualPresetSignature?: string;
  visualPresetRig?: VisualPresetRig;
  // プロシージャル地面/自然物質感用
  surfaceKind?: SurfaceKind | null;
  // マテリアル差分更新キャッシュ（毎フレームの文字列パース回避）
  lastColor?: string;
  lastEmissive?: string;
  lastEmissiveIntensity?: number;
  lastRoughness?: number;
  lastMetalness?: number;
  lastOpacity?: number;
  lastTransparent?: boolean;
}

export interface EntityMeshFactoryContext {
  selectedEntityIds: ReadonlySet<string>;
  realisticWater: boolean;
  realisticEnvironment: boolean;
  voxelPack: VoxelMaterialPack | null;
  surfacePack: SurfaceTexturePack | null;
  modelCache: ReadonlyMap<string, CachedModel>;
  textureCache: ReadonlyMap<string, THREE.Texture>;
  getSharedGeometry: (
    type: Entity['renderable']['type'],
    width: number,
    height: number,
    depth: number,
    roundness?: number
  ) => THREE.BufferGeometry;
  applyTextureToRecord: (
    rec: EntityMeshRecord,
    baseTex: THREE.Texture,
    pixelated: boolean,
    spriteSheet?: SpriteSheetConfig
  ) => void;
  loadTextureAsync: (url: string) => void;
  loadModelAsync: (
    url: string,
    entity: Entity,
    castShadow: boolean,
    receiveShadow: boolean
  ) => void;
}

export function syncModelAnimationClip(
  rec: EntityMeshRecord,
  entity: Entity,
  modelCache: ReadonlyMap<string, CachedModel>
): void {
  if (!rec.mixer || !rec.modelUrl) return;
  const cached = modelCache.get(rec.modelUrl);
  if (!cached || cached.animations.length === 0) return;

  const requested = entity.renderable.animationClip;
  if (!requested) {
    if (rec.activeAction) {
      rec.activeAction.stop();
      rec.activeAction = undefined;
      rec.activeClipName = undefined;
    }
    return;
  }

  if (rec.activeClipName === requested) return;

  const clip =
    cached.animations.find((c) => c.name === requested) ?? cached.animations[0];
  if (!clip) return;

  rec.activeAction?.fadeOut(0.15);
  const nextAction = rec.mixer.clipAction(clip);
  nextAction.reset().fadeIn(0.15).play();
  rec.activeAction = nextAction;
  rec.activeClipName = requested;
}

export function attachClonedModelToRecord(
  rec: EntityMeshRecord,
  cached: CachedModel,
  entity: Entity,
  castShadow: boolean,
  receiveShadow: boolean,
  modelCache: ReadonlyMap<string, CachedModel>
): void {
  const cloned = SkeletonUtils.clone(cached.scene);
  const normalized = wrapAndNormalizeExternalModel(cloned, entity.transform.height || 1.8, {
    isVrm0: cached.isVrm0,
  });
  normalized.userData.entityId = entity.id;
  normalized.userData.isClonedModel = true;
  normalized.traverse((child) => {
    child.userData.entityId = entity.id;
    child.userData.isClonedModel = true;
    if (child instanceof THREE.Mesh) {
      child.castShadow = castShadow;
      child.receiveShadow = receiveShadow;
    }
  });
  const wantCel = Boolean(entity.renderable.celShading);
  if (wantCel) {
    applyCelShadingToObject3D(normalized, {
      disposeOldMaterials: false,
      markOwnedCelAssets: true,
      entityId: entity.id,
    });
  }
  rec.modelCelShading = wantCel;
  rec.object.add(normalized);

  if (cached.animations.length > 0) {
    rec.mixer = new THREE.AnimationMixer(cloned);
    syncModelAnimationClip(rec, entity, modelCache);
  }
}

export function createEntityMeshRecord(
  entity: Entity,
  ctx: EntityMeshFactoryContext
): EntityMeshRecord {
  const { width, height, depth } = entity.transform;
  const {
    type,
    color,
    emissive,
    emissiveIntensity,
    opacity,
    modelUrl,
    textureUrl,
    pixelated,
    spriteSheet,
  } = entity.renderable;
  const castShadow = entity.renderable.castShadow ?? true;
  const receiveShadow = entity.renderable.receiveShadow ?? true;

  if (type === 'empty') {
    const group = new THREE.Group();
    group.userData.entityId = entity.id;
    const axes = new THREE.AxesHelper(0.9);
    axes.userData.isEmptyHelper = true;
    axes.userData.entityId = entity.id;
    axes.visible = ctx.selectedEntityIds.has(entity.id);
    group.add(axes);
    return {
      object: group,
      renderType: type,
      width,
      height,
      depth,
      spriteTime: 0,
      lastSpriteFrame: -1,
    };
  }

  if (type === 'pointLight') {
    const group = new THREE.Group();
    group.userData.entityId = entity.id;

    const light = new THREE.PointLight(
      color,
      entity.renderable.lightIntensity ?? 14,
      entity.renderable.lightDistance ?? 18,
      1.5
    );
    group.add(light);

    const bulbGeo = ctx.getSharedGeometry('sphere3d', 0.45, 0.45, 0.45);
    const bulbMat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 2.2,
    });
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.userData.entityId = entity.id;
    bulb.userData.usesSharedGeometry = true;
    group.add(bulb);

    return {
      object: group,
      renderType: type,
      width,
      height,
      depth,
      spriteTime: 0,
      lastSpriteFrame: -1,
    };
  }

  if (type === 'character3d') {
    const rig = buildCharacterRig(entity.renderable.character, height, {
      entityId: entity.id,
      castShadow,
      receiveShadow,
    });
    return {
      object: rig.root,
      renderType: type,
      characterSignature: getCharacterSignature(entity.renderable.character),
      characterRig: rig,
      characterAnimTime: 0,
      width,
      height,
      depth,
      spriteTime: 0,
      lastSpriteFrame: -1,
    };
  }

  if (entity.renderable.visualPreset) {
    const vpRig = buildVisualPresetRig(entity, { castShadow, receiveShadow });
    if (vpRig) {
      return {
        object: vpRig.group,
        renderType: type,
        visualPresetSignature: getVisualPresetSignature(entity),
        visualPresetRig: vpRig,
        width,
        height,
        depth,
        spriteTime: 0,
        lastSpriteFrame: -1,
      };
    }
  }

  if (ctx.realisticWater && isWaterEntity(entity)) {
    const waterRig = buildRealisticWaterRig(entity);
    return {
      object: waterRig.mesh,
      renderType: type,
      width,
      height,
      depth,
      spriteTime: 0,
      lastSpriteFrame: -1,
      waterRig,
      isWaterMesh: true,
    };
  }

  if (type === 'splineRoad3d' && entity.renderable.splineRoad) {
    const roadRig = buildSplineRoadMesh(entity.renderable.splineRoad, {
      entityId: entity.id,
      receiveShadow,
    });
    return {
      object: roadRig.group,
      renderType: type,
      splineRoadSignature: getSplineRoadSignature(entity.renderable.splineRoad),
      splineRoadRig: roadRig,
      width,
      height,
      depth,
      spriteTime: 0,
      lastSpriteFrame: -1,
    };
  }

  if (type === 'terrain3d') {
    const terrainRig = buildTerrainMesh(entity.renderable.terrain, {
      entityId: entity.id,
      color,
      roughness: entity.renderable.roughness,
      metalness: entity.renderable.metalness,
      castShadow: entity.renderable.castShadow ?? false,
      receiveShadow,
    });
    return {
      object: terrainRig.group,
      renderType: type,
      terrainSignature: `${getTerrainSignature(entity.renderable.terrain)}|${color}|${entity.renderable.roughness ?? ''}|${entity.renderable.metalness ?? ''}`,
      terrainRig,
      width,
      height,
      depth,
      spriteTime: 0,
      lastSpriteFrame: -1,
    };
  }

  if (type === 'model3d' && modelUrl) {
    const container = new THREE.Group();
    container.userData.entityId = entity.id;

    const rec: EntityMeshRecord = {
      object: container,
      renderType: type,
      modelUrl,
      modelCelShading: Boolean(entity.renderable.celShading),
      width,
      height,
      depth,
      spriteTime: 0,
      lastSpriteFrame: -1,
    };

    const cached = ctx.modelCache.get(modelUrl);
    if (cached) {
      attachClonedModelToRecord(rec, cached, entity, castShadow, receiveShadow, ctx.modelCache);
    } else {
      const placeholderGeo = ctx.getSharedGeometry('box3d', width, height, depth, 0);
      const placeholderMat = new THREE.MeshStandardMaterial({
        color,
        wireframe: true,
      });
      const placeholder = new THREE.Mesh(placeholderGeo, placeholderMat);
      placeholder.userData.entityId = entity.id;
      placeholder.userData.isPlaceholder = true;
      placeholder.userData.usesSharedGeometry = true;
      container.add(placeholder);
      ctx.loadModelAsync(modelUrl, entity, castShadow, receiveShadow);
    }

    return rec;
  }

  const blockPreset = entity.renderable.blockPreset;
  const useVoxelPreset = Boolean(blockPreset && ctx.voxelPack && type === 'box3d');
  const surfaceKind =
    !useVoxelPreset && ctx.realisticEnvironment && ctx.surfacePack
      ? detectSurfaceKind(entity)
      : null;
  const surfacePair =
    surfaceKind && ctx.surfacePack
      ? (() => {
          const rep = computeTileRepeat(surfaceKind, width, depth);
          return ctx.surfacePack!.getPair(surfaceKind, rep.rx, rep.ry);
        })()
      : null;
  const geometry = ctx.getSharedGeometry(
    type,
    width,
    height,
    depth,
    useVoxelPreset ? 0 : entity.renderable.roundness
  );
  const material: THREE.Material | THREE.Material[] = useVoxelPreset
    ? ctx.voxelPack!.materials[blockPreset!]
    : new THREE.MeshStandardMaterial({
        color,
        emissive: emissive ?? '#000000',
        emissiveIntensity: emissiveIntensity ?? 0,
        roughness: Math.max(
          0.12,
          Math.min(
            1,
            (entity.renderable.roughness ?? 0.52) + (surfacePair?.roughnessBoost ?? 0)
          )
        ),
        metalness: entity.renderable.metalness ?? 0.15,
        transparent: (opacity ?? 1) < 1 || Boolean(textureUrl),
        opacity: opacity ?? 1,
        side: type === 'plane2d' ? THREE.DoubleSide : THREE.FrontSide,
        ...(surfacePair
          ? {
              map: surfacePair.map,
              normalMap: surfacePair.normalMap,
              normalScale: surfacePair.normalScale,
              roughnessMap: surfacePair.roughnessMap,
            }
          : {}),
      });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = type !== 'plane2d' && castShadow;
  mesh.receiveShadow = receiveShadow;
  mesh.userData.entityId = entity.id;
  mesh.userData.usesSharedGeometry = true;
  mesh.userData.usesSharedMaterial = useVoxelPreset;

  const rec: EntityMeshRecord = {
    object: mesh,
    renderType: type,
    textureUrl,
    blockPreset: useVoxelPreset ? blockPreset : undefined,
    roundness: entity.renderable.roundness,
    pixelated,
    surfaceKind,
    width,
    height,
    depth,
    spriteTime: 0,
    lastSpriteFrame: -1,
  };

  if (textureUrl) {
    const cachedTex = ctx.textureCache.get(textureUrl);
    if (cachedTex) {
      ctx.applyTextureToRecord(rec, cachedTex, Boolean(pixelated), spriteSheet);
    } else {
      ctx.loadTextureAsync(textureUrl);
    }
  }

  return rec;
}

/**
 * 共有キャッシュ（modelCache の clone(true) や geometryCache）の原本リソースを
 * 誤って破棄しないように保護して Object3D を解放する。
 */
export function disposeThreeObject(
  object: THREE.Object3D,
  forceDisposeShared = false
): void {
  const disposedMaterials = new Set<THREE.Material>();
  object.traverse((child) => {
    if (!forceDisposeShared && child.userData?.isOwnedCelAsset) {
      if (child instanceof THREE.Mesh) {
        child.geometry?.dispose();
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (const m of mats) {
          if (m && m.userData?.isOwnedCelAsset && !disposedMaterials.has(m)) {
            disposedMaterials.add(m);
            m.dispose();
          }
        }
      }
      return;
    }
    if (!forceDisposeShared && child.userData?.isClonedModel) {
      if (child instanceof THREE.Mesh) {
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (const m of mats) {
          if (m && m.userData?.isOwnedCelAsset && !disposedMaterials.has(m)) {
            disposedMaterials.add(m);
            m.dispose();
          }
        }
      }
      return;
    }
    if (
      child instanceof THREE.Mesh ||
      child instanceof THREE.Line ||
      child instanceof THREE.LineSegments
    ) {
      if (forceDisposeShared || !child.userData?.usesSharedGeometry) {
        child.geometry?.dispose();
      }
      if (forceDisposeShared || !child.userData?.usesSharedMaterial) {
        if (Array.isArray(child.material)) {
          child.material.forEach((m) => {
            if (!disposedMaterials.has(m)) {
              disposedMaterials.add(m);
              m.dispose();
            }
          });
        } else if (child.material && !disposedMaterials.has(child.material)) {
          disposedMaterials.add(child.material);
          child.material.dispose();
        }
      }
    }
  });
}

export function disposeEntityMeshResources(
  rec: EntityMeshRecord,
  threeScene: THREE.Scene
): void {
  if (rec.mixer) {
    rec.mixer.stopAllAction();
    rec.mixer.uncacheRoot(rec.object);
    rec.mixer = undefined;
  }

  if (rec.characterRig) {
    disposeCharacterRig(rec.characterRig);
    rec.characterRig = undefined;
  }

  if (rec.splineRoadRig) {
    disposeSplineRoadRig(rec.splineRoadRig);
    rec.splineRoadRig = undefined;
  }

  if (rec.terrainRig) {
    disposeTerrainRig(rec.terrainRig);
    rec.terrainRig = undefined;
  }

  if (rec.waterRig) {
    disposeWaterRig(rec.waterRig);
    rec.waterRig = undefined;
  }

  if (rec.visualPresetRig) {
    disposeVisualPresetRig(rec.visualPresetRig);
    rec.visualPresetRig = undefined;
  }

  if (rec.clonedTexture) {
    rec.clonedTexture.dispose();
    rec.clonedTexture = undefined;
  }

  threeScene.remove(rec.object);
  disposeThreeObject(rec.object);
}
