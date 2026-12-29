import type { CollisionEvent } from '../physics/Collision';
import { ChunkStreamer } from './ChunkStreamer';
import { getComponent } from './Entity';
import type { GameContext, HudState } from './GameContext';
import {
  ALL_BEHAVIOR_PACKS,
  BEHAVIOR_CATALOG,
  BEHAVIOR_PACK_META,
  CORE_BEHAVIOR_CATALOG,
  GENRE_BEHAVIOR_CATALOG,
  createDefaultBehavior,
  getBehaviorCatalogByPack,
  getBehaviorCatalogForPacks,
  getBehaviorPack,
} from './behaviors/catalog';
import {
  BOT_SKILL_PRESETS,
  BUILD_MATERIAL_SPECS,
  computeBuildSnap,
  createBotAIPlugin,
  createBuildGridPlugin,
  createSafeZonePlugin,
  registerRoyalePack,
  spawnBuildPiece,
} from '../packs/royale';
import { registerVoxelPack } from '../packs/voxel';
import { applyDamage, computeHurtDirection, createHealthPlugin } from './behaviors/health';
import { createBlueprintPlugin } from './behaviors/plugins/blueprint';
import { createChasePlugin } from './behaviors/plugins/chase';
import { ChaseCameraRunner } from './behaviors/plugins/chaseCamera';
import { createCollectiblePlugin } from './behaviors/plugins/collectible';
import { createGoalPlugin } from './behaviors/plugins/goal';
import { createHazardPlugin } from './behaviors/plugins/hazard';
import { createJumpPadPlugin } from './behaviors/plugins/jumpPad';
import { createLookAtPlugin } from './behaviors/plugins/lookAt';
import { createParticleEmitterPlugin } from './behaviors/plugins/particleEmitter';
import { createPathFollowerPlugin } from './behaviors/plugins/pathFollower';
import { createPatrolPlugin } from './behaviors/plugins/patrol';
import { createPlayerControlPlugin } from './behaviors/plugins/playerControl';
import {
  createProjectileCollisionPlugin,
  createProjectileLifetimePlugin,
} from './behaviors/plugins/projectile';
import { createScriptPlugin } from './behaviors/plugins/script';
import { createSoundSourcePlugin } from './behaviors/plugins/soundSource';
import { createSpawnerPlugin } from './behaviors/plugins/spawner';
import { createSpinnerPlugin } from './behaviors/plugins/spinner';
import { createTriggerActionPlugin } from './behaviors/plugins/triggerAction';
import { BehaviorRegistry } from './behaviors/registry';
import { TransformTracker, WaterSplashRunner } from './behaviors/shared';
import {
  BEHAVIOR_PHASE_ORDER,
  type ApplyDamageOptions,
  type ApplyDamageResult,
  type BehaviorCatalogItem,
  type BehaviorKey,
  type BehaviorPackId,
  type BehaviorPackMeta,
  type BehaviorPhase,
  type BehaviorPlugin,
  type BehaviorStepSharedState,
  type BehaviorUIMode,
  type CoreBehaviorKey,
  type GenreBehaviorKey,
  type RoyalePackBehaviorKey,
  type VoxelPackBehaviorKey,
  type BlueprintAction,
  type BlueprintActionType,
  type BlueprintBehavior,
  type BlueprintCondition,
  type BlueprintEvent,
  type BlueprintOperator,
  type BlueprintRule,
  type BotAIBehavior,
  type BotAIConfig,
  type BotAIState,
  type BotSkillPreset,
  type BuildGridBehavior,
  type BuildGridConfig,
  type BuildMaterialSpec,
  type BuildMaterialTag,
  type BuildPieceMeta,
  type BuildPieceMode,
  type BuildPreviewReason,
  type BuildSnapPlacement,
  type ChaseBehavior,
  type ChaseCameraBehavior,
  type CollectibleBehavior,
  type GoalBehavior,
  type HazardBehavior,
  type HealthBehavior,
  type HealthConfig,
  type HealthTeam,
  type HurtDirection,
  type JumpPadBehavior,
  type LookAtBehavior,
  type ParticleEmitterBehavior,
  type PathFollowerBehavior,
  type PathPoint,
  type PatrolBehavior,
  type PlayerControlBehavior,
  type ProjectileBehavior,
  type SafeZoneBehavior,
  type SafeZoneConfig,
  type SafeZonePhase,
  type SoundSourceBehavior,
  type SpawnerBehavior,
  type SpinnerBehavior,
  type TriggerActionBehavior,
  type VoxelBuilderBehavior,
} from './behaviors/types';

export {
  ALL_BEHAVIOR_PACKS,
  BEHAVIOR_CATALOG,
  BEHAVIOR_PACK_META,
  BEHAVIOR_PHASE_ORDER,
  BOT_SKILL_PRESETS,
  BehaviorRegistry,
  BUILD_MATERIAL_SPECS,
  CORE_BEHAVIOR_CATALOG,
  GENRE_BEHAVIOR_CATALOG,
  applyDamage,
  computeBuildSnap,
  computeHurtDirection,
  createBotAIPlugin,
  createBuildGridPlugin,
  createDefaultBehavior,
  createHealthPlugin,
  createSafeZonePlugin,
  getBehaviorCatalogByPack,
  getBehaviorCatalogForPacks,
  getBehaviorPack,
  spawnBuildPiece,
  type ApplyDamageOptions,
  type ApplyDamageResult,
  type BehaviorCatalogItem,
  type BehaviorKey,
  type BehaviorPackId,
  type BehaviorPackMeta,
  type BehaviorPhase,
  type BehaviorPlugin,
  type BehaviorStepSharedState,
  type BehaviorUIMode,
  type CoreBehaviorKey,
  type GenreBehaviorKey,
  type RoyalePackBehaviorKey,
  type VoxelPackBehaviorKey,
  type BlueprintAction,
  type BlueprintActionType,
  type BlueprintBehavior,
  type BlueprintCondition,
  type BlueprintEvent,
  type BlueprintOperator,
  type BlueprintRule,
  type BotAIBehavior,
  type BotAIConfig,
  type BotAIState,
  type BotSkillPreset,
  type BuildGridBehavior,
  type BuildGridConfig,
  type BuildMaterialSpec,
  type BuildMaterialTag,
  type BuildPieceMeta,
  type BuildPieceMode,
  type BuildPreviewReason,
  type BuildSnapPlacement,
  type ChaseBehavior,
  type ChaseCameraBehavior,
  type CollectibleBehavior,
  type GoalBehavior,
  type HazardBehavior,
  type HealthBehavior,
  type HealthConfig,
  type HealthTeam,
  type HurtDirection,
  type JumpPadBehavior,
  type LookAtBehavior,
  type ParticleEmitterBehavior,
  type PathFollowerBehavior,
  type PathPoint,
  type PatrolBehavior,
  type PlayerControlBehavior,
  type ProjectileBehavior,
  type SafeZoneBehavior,
  type SafeZoneConfig,
  type SafeZonePhase,
  type SoundSourceBehavior,
  type SpawnerBehavior,
  type SpinnerBehavior,
  type TriggerActionBehavior,
  type VoxelBuilderBehavior,
};

export interface BehaviorSystemOptions {
  /** 有効化する Behavior パック。省略時は後方互換のため全パック（core / voxel / royale）を有効化する。 */
  enabledPacks?: readonly BehaviorPackId[];
}

/**
 * 固定 4 フェーズ（1. Input/AI → 2. Movement/Physics → 3. Combat/Build → 4. Damage/Cleanup）
 * で全 Behavior およびプラグインを実行するオーケストレーター。
 * 汎用プリミティブ（core）とジャンル固有パック（voxel / royale）を分けて登録できる。
 */
export class BehaviorSystem {
  private score = 0;
  private lastPushedScore = 0;
  private elapsed = 0;

  private readonly transformTracker = new TransformTracker();
  private readonly waterSplash = new WaterSplashRunner();
  private readonly chaseCamera = new ChaseCameraRunner();
  private readonly chunkStreamer = new ChunkStreamer({
    chunkSize: 32,
    activeRadius: 3,
    throttledRadius: 5,
  });
  private frameIndex = 0;
  private readonly registry = new BehaviorRegistry();
  private readonly enabledPacks = new Set<BehaviorPackId>();

  constructor(options: BehaviorSystemOptions = {}) {
    const packs = options.enabledPacks ?? ALL_BEHAVIOR_PACKS;
    for (const pack of packs) {
      this.registerPack(pack);
    }
  }

  /**
   * 汎用プリミティブ（core パック）19 種を 4 フェーズへ登録する。
   */
  private registerCorePlugins(): void {
    // Phase 1: Input / AI
    this.registry.register(createHealthPlugin());
    this.registry.register(createPlayerControlPlugin());
    this.registry.register(createChasePlugin());
    this.registry.register(createLookAtPlugin());

    // Phase 2: Movement / Physics
    this.registry.register(createPatrolPlugin());
    this.registry.register(createParticleEmitterPlugin());
    this.registry.register(createSoundSourcePlugin());
    this.registry.register(createSpinnerPlugin(this.transformTracker));
    this.registry.register(createPathFollowerPlugin(this.transformTracker));

    // Phase 3: Combat / Build
    this.registry.register(createSpawnerPlugin());
    this.registry.register(createProjectileLifetimePlugin());
    this.registry.register(createBlueprintPlugin());
    this.registry.register(createScriptPlugin());

    // Phase 4: Damage / Death Cleanup
    this.registry.register(createProjectileCollisionPlugin());
    this.registry.register(createJumpPadPlugin());
    this.registry.register(createCollectiblePlugin());
    this.registry.register(createTriggerActionPlugin());
    this.registry.register(createHazardPlugin());
    this.registry.register(createGoalPlugin());
  }

  private registerVoxelPack(): void {
    registerVoxelPack(this.registry);
  }

  private registerRoyalePack(): void {
    registerRoyalePack(this.registry);
  }

  registerPack(pack: BehaviorPackId): void {
    if (this.enabledPacks.has(pack)) return;
    this.enabledPacks.add(pack);
    if (pack === 'core') {
      this.registerCorePlugins();
    } else if (pack === 'voxel') {
      this.registerVoxelPack();
    } else if (pack === 'royale') {
      this.registerRoyalePack();
    }
  }

  getEnabledPacks(): readonly BehaviorPackId[] {
    return Array.from(this.enabledPacks);
  }

  registerPlugin(plugin: BehaviorPlugin): void {
    this.registry.register(plugin);
  }

  unregisterPlugin(key: string): boolean {
    return this.registry.unregister(key);
  }

  getRegistry(): BehaviorRegistry {
    return this.registry;
  }

  reset(): void {
    this.score = 0;
    this.lastPushedScore = 0;
    this.elapsed = 0;
    this.transformTracker.reset();
    this.waterSplash.reset();
    this.chaseCamera.reset();
    this.chunkStreamer.reset();
    this.frameIndex = 0;
    this.registry.resetAll();
  }

  getChunkStreamer(): ChunkStreamer {
    return this.chunkStreamer;
  }

  getScore(): number {
    return this.score;
  }

  private runPhasePlugins(
    phase: BehaviorPhase,
    ctx: GameContext,
    dt: number,
    collisions: CollisionEvent[],
    shared: BehaviorStepSharedState
  ): void {
    const plugins = this.registry.getByPhase(phase);
    for (let i = 0; i < plugins.length; i++) {
      plugins[i].update(ctx, dt, collisions, shared);
      if (shared.shouldAbortFrame) return;
    }
  }

  update(ctx: GameContext, dt: number, collisions: CollisionEvent[]): void {
    this.elapsed += dt;
    this.frameIndex++;

    const shared: BehaviorStepSharedState = {
      primaryPlayer: null,
      score: this.score,
      elapsed: this.elapsed,
      shouldAbortFrame: false,
      chunkStreamer: this.chunkStreamer,
      frameIndex: this.frameIndex,
    };

    // Phase 1: Input / AI
    this.runPhasePlugins('input_ai', ctx, dt, collisions, shared);
    if (shared.shouldAbortFrame) {
      this.score = shared.score;
      return;
    }

    // Phase 2: Movement / Physics
    this.runPhasePlugins('movement_physics', ctx, dt, collisions, shared);
    this.waterSplash.update(ctx, dt, shared.primaryPlayer);
    if (shared.shouldAbortFrame) {
      this.score = shared.score;
      return;
    }

    // Phase 3: Combat / Build
    this.runPhasePlugins('combat_build', ctx, dt, collisions, shared);
    if (shared.shouldAbortFrame) {
      this.score = shared.score;
      return;
    }

    // Phase 4: Damage / Death Cleanup
    this.runPhasePlugins('damage_cleanup', ctx, dt, collisions, shared);
    if (shared.shouldAbortFrame) {
      this.score = shared.score;
      return;
    }

    this.score = shared.score;

    // カメラ追従と動的親エンティティ差分伝播（最終姿勢反映後）
    const primaryPlayer = shared.primaryPlayer;
    if (primaryPlayer) {
      this.chunkStreamer.updateFocus({
        x: primaryPlayer.transform.x,
        z: primaryPlayer.transform.z,
        dirX: primaryPlayer.vx,
        dirZ: primaryPlayer.vz,
      });
      const pCtrl = getComponent<PlayerControlBehavior>(primaryPlayer, 'playerControl');
      if (pCtrl?.mode === 'fps') {
        ctx.setCameraTarget(
          primaryPlayer.transform.x,
          primaryPlayer.transform.y + primaryPlayer.transform.height * 0.35,
          primaryPlayer.transform.z
        );
      } else {
        ctx.setCameraTarget(
          primaryPlayer.transform.x,
          primaryPlayer.transform.y * 0.4 + 0.5,
          primaryPlayer.transform.z
        );
      }
    }
    this.chaseCamera.update(ctx, dt);
    this.transformTracker.propagateDynamicParents(ctx);

    const hudPatch: Partial<HudState> = {
      timeLeft: Math.round(this.elapsed * 10) / 10,
    };
    if (this.score !== this.lastPushedScore) {
      const delta = this.score - this.lastPushedScore;
      this.lastPushedScore = this.score;
      hudPatch.score = ctx.getHud().score + delta;
    }
    ctx.setHud(hudPatch);
  }
}
