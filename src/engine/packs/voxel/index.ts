import type { BehaviorRegistry } from '../../core/behaviors/registry';
import { createVoxelBuilderPlugin } from './voxelBuilder';

export const VOXEL_PACK_ID = 'voxel' as const;

export { createVoxelBuilderPlugin };
export {
  VOXEL_CHUNK_SIZE,
  VOXEL_DEFAULT_HEIGHT,
  VOXEL_DEFAULT_MIN_Y,
  VoxelChunkWorld,
  isVoxelBlockTransparent,
  voxelIdToPreset,
  voxelPresetToId,
  type VoxelAABBCollisionResult,
  type VoxelChunkData,
  type VoxelRaycastHit,
  type VoxelTerrainGenerator,
  type VoxelWorldConfig,
} from './VoxelChunkWorld';
export {
  buildVoxelChunkMeshData,
  createVoxelChunkThreeGroup,
  type VoxelChunkMeshData,
  type VoxelSubMeshData,
} from './VoxelChunkMesher';
export {
  getOrCreateVoxelChunkWorld,
  syncVoxelWorldEditsToEntity,
  type VoxelWorldBiomePreset,
  type VoxelWorldData,
  type VoxelWorldExcludeBounds,
} from './VoxelWorldRegistry';

export function registerVoxelPack(registry: BehaviorRegistry): void {
  registry.register(createVoxelBuilderPlugin());
}
