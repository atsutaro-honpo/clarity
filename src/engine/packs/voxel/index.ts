import type { BehaviorRegistry } from '../../core/behaviors/registry';
import { createVoxelBuilderPlugin } from './voxelBuilder';

export const VOXEL_PACK_ID = 'voxel' as const;

export { createVoxelBuilderPlugin };

export function registerVoxelPack(registry: BehaviorRegistry): void {
  registry.register(createVoxelBuilderPlugin());
}
