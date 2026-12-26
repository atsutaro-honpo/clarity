import { describe, expect, it } from 'vitest';
import { Scene } from '../core/Scene';
import {
  TIME_OF_DAY_PRESETS,
  WORLD_BIOME_PRESETS,
  createWorldPresetScene,
} from '../../games/WorldPresets';

describe('WorldPresets (9 biomes × 4 times of day)', () => {
  it('generates valid, round-trippable scenes for every biome and time-of-day combination', () => {
    expect(WORLD_BIOME_PRESETS).toHaveLength(9);
    expect(TIME_OF_DAY_PRESETS).toHaveLength(4);

    for (const biome of WORLD_BIOME_PRESETS) {
      for (const tod of TIME_OF_DAY_PRESETS) {
        const json = createWorldPresetScene(biome.key, tod.key);
        expect(json.version).toBe(2);
        expect(json.environment?.skyPreset).toBe(tod.key);
        expect(json.entities.length).toBeGreaterThan(5);

        const scene = new Scene();
        scene.fromJSON(json);
        const player = scene.findOneByTag('player');
        expect(player).toBeDefined();
        expect(player?.renderable.type).toBe('character3d');
        expect(scene.findByTag('terrain').length).toBeGreaterThan(0);

        if (
          biome.key === 'mountains_lake' ||
          biome.key === 'ocean_islands' ||
          biome.key === 'river_valley' ||
          biome.key === 'desert_oasis' ||
          biome.key === 'open_world_alpine' ||
          biome.key === 'open_world_archipelago'
        ) {
          expect(scene.findByTag('water').length).toBeGreaterThan(0);
        }
        if (biome.key === 'cityscape') {
          expect(scene.findByTag('building').length).toBeGreaterThan(10);
          expect(scene.findByTag('light').length).toBeGreaterThanOrEqual(8);
          expect(scene.findByTag('road').length).toBeGreaterThan(0);
        }
        if (biome.key.startsWith('open_world_')) {
          const terrain3d = scene
            .findByTag('terrain')
            .find((e) => e.renderable.type === 'terrain3d');
          expect(terrain3d).toBeDefined();
          expect(terrain3d?.renderable.terrain?.width).toBeGreaterThanOrEqual(360);
          expect(scene.findByTag('nature').length).toBeGreaterThan(40);
        }
      }
    }
  });
});
