import { VOXEL_HOTBAR_PRESETS } from '../../renderer/VoxelTextures';
import { getComponent, setComponent } from '../../core/Entity';
import type { BehaviorPlugin, VoxelBuilderBehavior } from '../../core/behaviors/types';

export function createVoxelBuilderPlugin(): BehaviorPlugin {
  return {
    key: 'voxelBuilder',
    phase: 'input_ai',
    update(ctx): void {
      for (const builder of ctx.scene.findByComponent('voxelBuilder')) {
        const vb = getComponent<VoxelBuilderBehavior>(builder, 'voxelBuilder');
        if (!vb) continue;
        for (let i = 0; i < VOXEL_HOTBAR_PRESETS.length; i++) {
          if (ctx.input.wasPressed(`Digit${i + 1}`)) {
            setComponent<VoxelBuilderBehavior>(builder, 'voxelBuilder', {
              ...vb,
              activeBlock: VOXEL_HOTBAR_PRESETS[i],
            });
          }
        }
      }
    },
  };
}
