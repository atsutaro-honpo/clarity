import type { VoxelWorldData } from '../packs/voxel/VoxelWorldRegistry';
import type { VoxelBlockPreset } from '../renderer/VoxelTextures';
import type { CharacterAppearance } from './CharacterModel';
import type { SplineControlPoint } from './Path';
import type { TerrainConfig } from './Terrain';

export interface SplineRoadConfig {
  controlPoints: SplineControlPoint[];
  closed?: boolean;
  segments?: number;
  roadWidth?: number;
  curbWidth?: number;
  shoulderWidth?: number;
  thickness?: number;
  asphaltColor?: string;
  curbColorA?: string;
  curbColorB?: string;
  shoulderColor?: string;
  railHeight?: number;
  railColor?: string;
  /** 通常区間のガードレール様式（'none' または 'wood' の木製海岸フェンス） */
  guardrailStyle?: 'none' | 'wood';
}

/**
 * 配置してすぐ走れるデフォルトの連続道路サーキット（半径約36m・緩やかな起伏＆バンク付き）。
 */
export function createDefaultSplineRoadConfig(cx = 0, cy = 0, cz = 0): SplineRoadConfig {
  return {
    controlPoints: [
      { x: cx + 0, y: cy + 0, z: cz + 36, bankDeg: 0 },
      { x: cx + 28, y: cy + 0.5, z: cz + 26, bankDeg: 4 },
      { x: cx + 38, y: cy + 2.5, z: cz + 0, bankDeg: 8 },
      { x: cx + 28, y: cy + 4.5, z: cz - 26, bankDeg: 10 },
      { x: cx + 0, y: cy + 3.0, z: cz - 36, bankDeg: 4 },
      { x: cx - 28, y: cy + 1.0, z: cz - 26, bankDeg: 6 },
      { x: cx - 38, y: cy + 0.2, z: cz + 0, bankDeg: 4 },
      { x: cx - 28, y: cy + 0.0, z: cz + 26, bankDeg: 2 },
    ],
    closed: true,
    segments: 160,
    roadWidth: 16,
    curbWidth: 1.1,
    shoulderWidth: 2.2,
    thickness: 0.85,
    asphaltColor: '#334155',
    curbColorA: '#ef4444',
    curbColorB: '#f8fafc',
    shoulderColor: '#4ade80',
    railHeight: 0.9,
    railColor: '#38bdf8',
  };
}

export type RenderableType =
  | 'box3d'
  | 'plane2d'
  | 'sphere3d'
  | 'cylinder3d'
  | 'cone3d'
  | 'capsule3d'
  | 'torus3d'
  | 'splineRoad3d'
  | 'terrain3d'
  | 'voxelWorld'
  | 'model3d'
  | 'pointLight'
  | 'character3d'
  | 'empty';
export type ColliderShape = 'box' | 'sphere' | 'capsule';

export type VisualPresetId =
  | 'racing_kart'
  | 'rainbow_itembox'
  | 'checkered_arch'
  | 'checkered_line'
  | 'boost_chevron'
  | 'jump_ramp'
  | 'palm_tree'
  | 'sailboat'
  | 'coastal_villa'
  | 'coastal_cliff'
  | 'spectator'
  | 'gold_coin'
  | 'banana_peel'
  | 'green_shell'
  | 'red_shell'
  | 'blue_shell'
  | 'lakitu_cloud'
  | 'battle_bus'
  | 'loot_llama'
  | 'treasure_chest'
  | 'supply_drop'
  | 'slurp_barrel'
  | 'clock_tower'
  | 'wooden_crate'
  | 'stylized_pine'
  | 'crystal_cluster'
  | 'relic_pedestal'
  | 'odyssey_airship'
  | 'power_moon'
  | 'cappy_hat'
  | 'warp_pipe'
  | 'question_block'
  | 'bouncy_frog'
  | 'purple_coin'
  | 'master_sword_pedestal'
  | 'temple_of_time'
  | 'ocarina_chest'
  | 'navi_fairy'
  | 'hyrule_rupee'
  | 'ceramic_pot'
  | 'heart_container'
  | 'sacred_torch'
  | 'gohma_boss'
  | 'great_deku_tree'
  | 'kokiri_house'
  | 'hyrule_castle_gate'
  | 'gossip_stone'
  | 'grass_tuft'
  | 'kokiri_signpost'
  | 'forest_lantern_arch'
  | 'z_target_reticle'
  | 'slash_arc'
  | 'shockwave_ring'
  | 'story_beacon'
  | 'aura_pillar';

export interface Transform {
  x: number;
  y: number;
  z: number;
  rotationX: number;
  rotationY: number;
  rotationZ: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  width: number;
  height: number;
  depth: number;
}

export interface SpriteSheetConfig {
  cols: number;
  rows: number;
  frame: number;
  fps?: number;
  loop?: boolean;
  playing?: boolean;
}

export interface Renderable {
  type: RenderableType;
  color: string;
  emissive?: string;
  emissiveIntensity?: number;
  roughness?: number;
  metalness?: number;
  opacity?: number;
  modelUrl?: string;
  /** 外部 VRM / GLB / GLTF モデル（model3d）にアニメ調セルシェーディング＋輪郭線を適用するか */
  celShading?: boolean;
  textureUrl?: string;
  /** box3d の角丸率（0 = シャープな角、未指定 = 自動で自然な角丸、0.01〜0.5 = カスタム） */
  roundness?: number;
  /** マイクラ風プロシージャル 16x16 ピクセルアートブロックプリセット */
  blockPreset?: VoxelBlockPreset;
  /** 高精細プロシージャル3Dビジュアルプリセット（レーシングカート・虹色アイテムボックス・ヤシの木等） */
  visualPreset?: VisualPresetId;
  /** visualPreset 用のサブカラー（ヘルメット色・屋根色・帆ライン色など） */
  visualAccent?: string;
  /** カスタムキャラクター外観（character3d 用） */
  character?: CharacterAppearance;
  /** 連続スプライン道路設定（splineRoad3d 用） */
  splineRoad?: SplineRoadConfig;
  /** 起伏のある広大ハイトマップ地形設定（terrain3d 用） */
  terrain?: TerrainConfig;
  /** 16×16 チャンク分割ボクセルワールド設定（voxelWorld 用） */
  voxelWorld?: VoxelWorldData;
  pixelated?: boolean;
  spriteSheet?: SpriteSheetConfig;
  animationClip?: string;
  animationSpeed?: number;
  /** pointLight 用の強さ・到達距離 */
  lightIntensity?: number;
  lightDistance?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
  visible?: boolean;
}

/**
 * JSON シリアライズ可能なコンポーネントデータの基底型。
 * ゲーム固有の状態（Patrol, Health, AI 等）を型安全に保持する。
 */
export type EntityComponentData = Record<string, unknown>;
export type EntityComponentMap = Record<string, EntityComponentData>;

export interface Entity {
  id: string;
  name: string;
  tag: string;
  /** 親 Entity の ID（親子階層） */
  parentId?: string | null;
  transform: Transform;
  renderable: Renderable;
  // 簡易物理プロパティ
  vx: number;
  vy: number;
  vz: number;
  gravityScale: number;
  isStatic: boolean;
  isTrigger: boolean;
  colliderShape: ColliderShape;
  /** 摩擦係数（RapierPhysics 等で使用、未指定 = 0） */
  friction?: number;
  /** 反発係数 / 弾み具合（0〜1、RapierPhysics 等で使用、未指定 = 0） */
  restitution?: number;
  /** 剛体の回転ロック個別指定（未指定時は物理エンジン側デフォルトを使用） */
  lockRotations?: boolean;
  grounded?: boolean;
  /** 外部（エディタギズモやテレポート等）から Transform を強制変更した際の同期フラグ */
  physicsDirty?: boolean;
  /** 型付きコンポーネントマップ（meta の代替・拡張） */
  components: EntityComponentMap;
  /** 後方互換用の任意メタデータ */
  meta?: Record<string, unknown>;
}

export interface CreateEntityOptions {
  id?: string;
  name?: string;
  tag?: string;
  parentId?: string | null;
  transform?: Partial<Transform>;
  renderable?: Partial<Renderable>;
  vx?: number;
  vy?: number;
  vz?: number;
  gravityScale?: number;
  isStatic?: boolean;
  isTrigger?: boolean;
  colliderShape?: ColliderShape;
  friction?: number;
  restitution?: number;
  lockRotations?: boolean;
  components?: EntityComponentMap;
  meta?: Record<string, unknown>;
}

/**
 * JSON読込後の追加でもID重複を防ぐため crypto.randomUUID() を使用する。
 */
export function generateEntityId(prefix = 'ent'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function createEntity(options: CreateEntityOptions = {}): Entity {
  const id = options.id ?? generateEntityId();
  const transform: Transform = {
    x: 0,
    y: 0,
    z: 0,
    rotationX: 0,
    rotationY: 0,
    rotationZ: 0,
    scaleX: 1,
    scaleY: 1,
    scaleZ: 1,
    width: 1,
    height: 1,
    depth: 1,
    ...options.transform,
  };

  const renderable: Renderable = {
    type: 'box3d',
    color: '#4fc3f7',
    emissive: '#000000',
    emissiveIntensity: 0,
    opacity: 1,
    castShadow: true,
    receiveShadow: true,
    visible: true,
    ...options.renderable,
    ...(options.renderable?.character
      ? { character: { ...options.renderable.character } }
      : {}),
    ...(options.renderable?.splineRoad
      ? { splineRoad: structuredClone(options.renderable.splineRoad) }
      : {}),
    ...(options.renderable?.terrain
      ? { terrain: { ...options.renderable.terrain } }
      : {}),
  };

  const colliderShape: ColliderShape =
    options.colliderShape ??
    (renderable.type === 'sphere3d'
      ? 'sphere'
      : renderable.type === 'capsule3d' || renderable.type === 'character3d'
        ? 'capsule'
        : 'box');

  return {
    id,
    name: options.name ?? id,
    tag: options.tag ?? 'default',
    parentId: options.parentId ?? null,
    transform,
    renderable,
    vx: options.vx ?? 0,
    vy: options.vy ?? 0,
    vz: options.vz ?? 0,
    gravityScale: options.gravityScale ?? 0,
    isStatic: options.isStatic ?? false,
    isTrigger: options.isTrigger ?? false,
    colliderShape,
    ...(options.friction !== undefined ? { friction: options.friction } : {}),
    ...(options.restitution !== undefined ? { restitution: options.restitution } : {}),
    ...(options.lockRotations !== undefined ? { lockRotations: options.lockRotations } : {}),
    grounded: false,
    physicsDirty: true,
    components: options.components ? structuredClone(options.components) : {},
    meta: options.meta ? { ...options.meta } : undefined,
  };
}

export function cloneEntity(entity: Entity): Entity {
  return {
    ...entity,
    transform: { ...entity.transform },
    renderable: {
      ...entity.renderable,
      ...(entity.renderable.spriteSheet
        ? { spriteSheet: { ...entity.renderable.spriteSheet } }
        : {}),
      ...(entity.renderable.character
        ? { character: { ...entity.renderable.character } }
        : {}),
      ...(entity.renderable.splineRoad
        ? { splineRoad: structuredClone(entity.renderable.splineRoad) }
        : {}),
      ...(entity.renderable.terrain
        ? { terrain: { ...entity.renderable.terrain } }
        : {}),
    },
    components: structuredClone(entity.components),
    meta: entity.meta ? structuredClone(entity.meta) : undefined,
  };
}

// 型安全なコンポーネント操作ヘルパー
export function getComponent<T extends EntityComponentData>(
  entity: Entity,
  key: string
): T | undefined {
  return entity.components[key] as T | undefined;
}

export function setComponent<T extends EntityComponentData>(
  entity: Entity,
  key: string,
  data: T
): void {
  entity.components[key] = data;
}

export function hasComponent(entity: Entity, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(entity.components, key);
}

export function removeComponent(entity: Entity, key: string): boolean {
  if (!hasComponent(entity, key)) {
    return false;
  }
  delete entity.components[key];
  return true;
}
