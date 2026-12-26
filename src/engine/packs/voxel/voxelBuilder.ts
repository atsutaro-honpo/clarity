import {
  VOXEL_HOTBAR_KEY_CODES,
  VOXEL_HOTBAR_PRESETS,
} from '../../renderer/VoxelTextures';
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
        let nextBlock = vb.activeBlock;
        for (let i = 0; i < VOXEL_HOTBAR_PRESETS.length; i++) {
          const code = VOXEL_HOTBAR_KEY_CODES[i] ?? `Digit${i + 1}`;
          if (ctx.input.wasPressed(code)) {
            nextBlock = VOXEL_HOTBAR_PRESETS[i];
          }
        }
        if (ctx.input.wasPressed('BracketLeft')) {
          const curIdx = Math.max(0, VOXEL_HOTBAR_PRESETS.indexOf(nextBlock));
          nextBlock =
            VOXEL_HOTBAR_PRESETS[
              (curIdx - 1 + VOXEL_HOTBAR_PRESETS.length) % VOXEL_HOTBAR_PRESETS.length
            ];
        } else if (ctx.input.wasPressed('BracketRight')) {
          const curIdx = Math.max(0, VOXEL_HOTBAR_PRESETS.indexOf(nextBlock));
          nextBlock = VOXEL_HOTBAR_PRESETS[(curIdx + 1) % VOXEL_HOTBAR_PRESETS.length];
        }
        if (nextBlock !== vb.activeBlock) {
          setComponent<VoxelBuilderBehavior>(builder, 'voxelBuilder', {
            ...vb,
            activeBlock: nextBlock,
          });
        }
      }
    },
  };
}
