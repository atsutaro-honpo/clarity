import type { ChunkStreamer } from '../ChunkStreamer';
import type { CollisionEvent } from '../../physics/Collision';
import type { VoxelBlockPreset } from '../../renderer/VoxelTextures';
import type { Entity, EntityComponentData } from '../Entity';
import type { GameContext } from '../GameContext';
import type { VariableValue } from '../Scene';
import type {
  BotAIBehavior,
  BotAIConfig,
  BotAIState,
  BotSkillPreset,
} from '../../packs/royale/botAI';
import type {
  BuildGridBehavior,
  BuildGridConfig,
  BuildMaterialSpec,
  BuildMaterialTag,
  BuildPieceMeta,
  BuildPieceMode,
  BuildPreviewReason,
  BuildSnapPlacement,
} from '../../packs/royale/buildGrid';
import type {
  ApplyDamageOptions,
  ApplyDamageResult,
  HealthBehavior,
  HealthConfig,
  HealthTeam,
  HurtDirection,
} from './health';
import type {
  SafeZoneBehavior,
  SafeZoneConfig,
  SafeZonePhase,
} from '../../packs/royale/safeZone';

export type {
  ApplyDamageOptions,
  ApplyDamageResult,
  BotAIBehavior,
  BotAIConfig,
  BotAIState,
  BotSkillPreset,
  BuildGridBehavior,
  BuildGridConfig,
  BuildMaterialSpec,
  BuildMaterialTag,
  BuildPieceMeta,
  BuildPieceMode,
  BuildPreviewReason,
  BuildSnapPlacement,
  HealthBehavior,
  HealthConfig,
  HealthTeam,
  HurtDirection,
  SafeZoneBehavior,
  SafeZoneConfig,
  SafeZonePhase,
};

export type BehaviorPhase =
  | 'input_ai'
  | 'movement_physics'
  | 'combat_build'
  | 'damage_cleanup';

export const BEHAVIOR_PHASE_ORDER: readonly BehaviorPhase[] = [
  'input_ai',
  'movement_physics',
  'combat_build',
  'damage_cleanup',
];

export interface BehaviorStepSharedState {
  primaryPlayer: Entity | null;
  score: number;
  elapsed: number;
  shouldAbortFrame: boolean;
  chunkStreamer?: ChunkStreamer;
  frameIndex?: number;
}

export interface BehaviorPlugin {
  key: string;
  phase: BehaviorPhase;
  update: (
    ctx: GameContext,
    dt: number,
    collisions: CollisionEvent[],
    shared: BehaviorStepSharedState
  ) => void;
  reset?: () => void;
}

export type BehaviorPackId = 'core' | 'voxel' | 'royale';

export type VoxelPackBehaviorKey = 'voxelBuilder';
export type RoyalePackBehaviorKey = 'buildGrid' | 'safeZone' | 'botAI';
export type GenreBehaviorKey = VoxelPackBehaviorKey | RoyalePackBehaviorKey;
export type CoreBehaviorKey = Exclude<BehaviorKey, GenreBehaviorKey>;

export interface BehaviorPackMeta {
  id: BehaviorPackId;
  label: string;
  description: string;
  isCore: boolean;
}

export type BehaviorKey =
  | 'playerControl'
  | 'voxelBuilder'
  | 'patrol'
  | 'chase'
  | 'lookAt'
  | 'spinner'
  | 'particleEmitter'
  | 'soundSource'
  | 'jumpPad'
  | 'collectible'
  | 'hazard'
  | 'goal'
  | 'triggerAction'
  | 'spawner'
  | 'projectile'
  | 'blueprint'
  | 'script'
  | 'chaseCamera'
  | 'pathFollower'
  | 'health'
  | 'buildGrid'
  | 'safeZone'
  | 'botAI';

export interface PlayerControlBehavior extends EntityComponentData {
  mode: 'platformer' | 'topdown' | '3d' | 'fps';
  moveSpeed: number;
  jumpForce: number;
  flyMode?: boolean;
}

export interface VoxelBuilderBehavior extends EntityComponentData {
  activeBlock: VoxelBlockPreset;
  allowBreak: boolean;
  allowPlace: boolean;
}

export interface PatrolBehavior extends EntityComponentData {
  axis: 'x' | 'y' | 'z';
  range: number;
  speed: number;
  origin?: number;
  dir?: number;
}

export interface SpinnerBehavior extends EntityComponentData {
  speedX: number;
  speedY: number;
  speedZ: number;
}

export interface JumpPadBehavior extends EntityComponentData {
  bounceForce: number;
}

export interface CollectibleBehavior extends EntityComponentData {
  score: number;
  destroyOnCollect: boolean;
}

export interface HazardBehavior extends EntityComponentData {
  stompToDefeat: boolean;
  stompBounce: number;
  score: number;
}

export interface GoalBehavior extends EntityComponentData {
  requireAllCollectibles: boolean;
  bonusScore: number;
  /** 指定するとクリア時に次のステージへ自動遷移する */
  nextLevel?: string;
}

export interface TriggerActionBehavior extends EntityComponentData {
  targetName: string;
  action: 'destroy' | 'moveUp' | 'moveDown' | 'toggleVisible' | 'shake';
  amount: number;
  once: boolean;
  triggered?: boolean;
}

export interface SpawnerBehavior extends EntityComponentData {
  key: string;
  prefabName: string;
  /** 'facing' にするとキャラクター/FPSカメラの向いている方向へ発射する */
  aimMode?: 'fixed' | 'facing';
  speedX: number;
  speedY: number;
  speedZ: number;
  cooldown: number;
  lifetime: number;
  destroyTargetTag: string;
  cooldownTimer?: number;
}

export interface ProjectileBehavior extends EntityComponentData {
  lifetime: number;
  destroyOnHit: boolean;
  destroyTargetTag: string;
  score: number;
  damage?: number;
  attackerTeam?: string;
}

export interface ChaseBehavior extends EntityComponentData {
  targetTag: string;
  detectRange: number;
  stopDistance: number;
  speed: number;
  chase3D: boolean;
}

export interface LookAtBehavior extends EntityComponentData {
  targetTag: string;
  speed: number;
  lockPitch: boolean;
}

export interface ParticleEmitterBehavior extends EntityComponentData {
  color: string;
  rate: number;
  speed: number;
  size: number;
  life: number;
  spreadZ: number;
  active: boolean;
}

export interface SoundSourceBehavior extends EntityComponentData {
  frequency: number;
  interval: number;
  maxDistance: number;
  active: boolean;
}

export type BlueprintEvent = 'onTouchPlayer' | 'onStart' | 'onKeyPress' | 'onVariableChange';
export type BlueprintOperator = '==' | '!=' | '>' | '>=' | '<' | '<=';

export interface BlueprintCondition {
  variable: string;
  operator: BlueprintOperator;
  value: VariableValue;
}

export type BlueprintActionType =
  | 'setVar'
  | 'addVar'
  | 'moveTarget'
  | 'destroyTarget'
  | 'destroySelf'
  | 'spawnPrefab'
  | 'playSound'
  | 'shakeCamera'
  | 'showMessage'
  | 'loadLevel'
  | 'winGame'
  | 'loseGame';

export interface BlueprintAction {
  type: BlueprintActionType;
  targetName?: string;
  variable?: string;
  value?: VariableValue;
  amount?: number;
  sound?: 'coin' | 'jump' | 'hit' | 'clear' | 'gameover';
  delay?: number;
}

export interface BlueprintRule {
  id: string;
  event: BlueprintEvent;
  key?: string;
  once: boolean;
  cooldown?: number;
  condition?: BlueprintCondition;
  actions: BlueprintAction[];
}

export interface BlueprintBehavior extends EntityComponentData {
  rules: BlueprintRule[];
}

export interface ChaseCameraBehavior extends EntityComponentData {
  distance: number;
  height: number;
  lookAhead: number;
  baseFov: number;
  maxFov: number;
  stiffness: number;
  lookBackKey?: string;
}

export interface PathPoint {
  x: number;
  y: number;
  z: number;
}

export interface PathFollowerBehavior extends EntityComponentData {
  points: PathPoint[];
  speed: number;
  loop: boolean;
  orientToPath: boolean;
}

export type BehaviorUIMode = 'beginner' | 'standard' | 'engineer';

export interface BehaviorCatalogItem {
  key: BehaviorKey;
  pack: BehaviorPackId;
  label: string;
  description: string;
  minUIMode?: BehaviorUIMode;
  createDefault: () => EntityComponentData;
}
