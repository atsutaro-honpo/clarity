import type { BehaviorRegistry } from '../../core/behaviors/registry';
import {
  BOT_SKILL_PRESETS,
  type BotAIBehavior,
  type BotAIConfig,
  type BotAIState,
  type BotSkillPreset,
  createBotAIPlugin,
} from './botAI';
import {
  BUILD_MATERIAL_SPECS,
  type BuildGridBehavior,
  type BuildGridConfig,
  type BuildMaterialSpec,
  type BuildMaterialTag,
  type BuildPieceMeta,
  type BuildPieceMode,
  type BuildPreviewReason,
  type BuildSnapPlacement,
  computeBuildSnap,
  createBuildGridPlugin,
  spawnBuildPiece,
} from './buildGrid';
import { CombatRoyaleOverlays } from './CombatRoyaleOverlays';
import {
  type SafeZoneBehavior,
  type SafeZoneConfig,
  type SafeZonePhase,
  createSafeZonePlugin,
} from './safeZone';

export const ROYALE_PACK_ID = 'royale' as const;

export {
  BOT_SKILL_PRESETS,
  BUILD_MATERIAL_SPECS,
  CombatRoyaleOverlays,
  computeBuildSnap,
  createBotAIPlugin,
  createBuildGridPlugin,
  createSafeZonePlugin,
  spawnBuildPiece,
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
  type SafeZoneBehavior,
  type SafeZoneConfig,
  type SafeZonePhase,
};

export function registerRoyalePack(registry: BehaviorRegistry): void {
  registry.register(createBotAIPlugin());
  registry.register(createBuildGridPlugin());
  registry.register(createSafeZonePlugin());
}
