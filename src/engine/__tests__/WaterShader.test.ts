import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createPresetOptions } from '../../components/editor/partPresets';
import { GameEngine } from '../core/Engine';
import { createEntity } from '../core/Entity';
import { SimpleAABBPhysics } from '../physics/SimpleAABBPhysics';
import type { IRenderer } from '../renderer/IRenderer';
import {
  buildRealisticWaterRig,
  disposeWaterRig,
  getWaterSkyColors,
  isWaterEntity,
  updateWaterUniforms,
  type WaterEnvironmentState,
} from '../renderer/WaterShader';

function makeWaterEnv(overrides: Partial<WaterEnvironmentState> = {}): WaterEnvironmentState {
  return {
    skyPreset: 'day',
    backgroundColor: '#60a5fa',
    fogEnabled: true,
    fogColor: '#bae6fd',
    fogNear: 50,
    fogFar: 220,
    sunDir: new THREE.Vector3(12, 22, 14).normalize(),
    sunColor: '#ffffff',
    sunIntensity: 1.6,
    playerPos: new THREE.Vector3(1, 0, 2),
    playerSpeed: 4.5,
    hasPlayer: true,
    ...overrides,
  };
}

describe('WaterShader & realistic water toggle', () => {
  it('identifies water entities accurately and excludes voxels/textures/non-water', () => {
    expect(
      isWaterEntity(
        createEntity({ name: 'Lake', tag: 'water', renderable: { type: 'box3d', color: '#0ea5e9' } })
      )
    ).toBe(true);
    expect(
      isWaterEntity(
        createEntity({ name: 'Oasis', tag: ' Water ', renderable: { type: 'cylinder3d', color: '#06b6d4' } })
      )
    ).toBe(true);
    expect(
      isWaterEntity(
        createEntity({
          name: 'WaterBlock',
          tag: 'water',
          renderable: { type: 'box3d', color: '#0ea5e9', blockPreset: 'glass' },
        })
      )
    ).toBe(false);
    expect(
      isWaterEntity(
        createEntity({
          name: 'TexturedWater',
          tag: 'water',
          renderable: { type: 'box3d', color: '#0ea5e9', textureUrl: 'https://example.com/w.png' },
        })
      )
    ).toBe(false);
    expect(
      isWaterEntity(
        createEntity({ name: 'Ground', tag: 'terrain', renderable: { type: 'box3d', color: '#22c55e' } })
      )
    ).toBe(false);
  });

  it('returns sky reflection colors for all sky presets', () => {
    expect(getWaterSkyColors('morning', '#000').skyHorizon).toBe('#fde68a');
    expect(getWaterSkyColors('day', '#000').skyZenith).toBe('#1d4ed8');
    expect(getWaterSkyColors('sunset', '#000').sunColor).toBe('#fdba74');
    expect(getWaterSkyColors('night', '#000').skyZenith).toBe('#020617');
    expect(getWaterSkyColors('none', '#123456').skyZenith).toBe('#123456');
  });

  it('builds horizontal lake, river, oval pool, and waterfall rigs and updates uniforms cleanly', () => {
    const lake = createEntity({
      id: 'lake_1',
      name: 'Lake',
      tag: 'water',
      transform: { x: 0, y: -0.5, z: 0, width: 60, height: 0.6, depth: 50 },
      renderable: { type: 'box3d', color: '#0ea5e9', opacity: 0.78 },
    });
    const lakeRig = buildRealisticWaterRig(lake);
    expect(lakeRig.isWaterfall).toBe(false);
    expect(lakeRig.mesh.userData.entityId).toBe('lake_1');
    expect(lakeRig.material.uniforms.uIsRound.value).toBe(0.0);

    updateWaterUniforms(lakeRig, 2.5, makeWaterEnv({ skyPreset: 'sunset' }), '#0284c7', 0.84);
    expect(lakeRig.material.uniforms.uTime.value).toBe(2.5);
    expect(lakeRig.material.uniforms.uBaseOpacity.value).toBe(0.84);
    expect(lakeRig.material.uniforms.uFogEnabled.value).toBe(1.0);
    expect(lakeRig.material.uniforms.uHasPlayer.value).toBe(1.0);
    disposeWaterRig(lakeRig);

    const river = createEntity({
      name: 'River',
      tag: 'water',
      transform: { x: 0, y: 0, z: 0, width: 12, height: 0.5, depth: 120 },
      renderable: { type: 'box3d', color: '#0ea5e9' },
    });
    const riverRig = buildRealisticWaterRig(river);
    expect(riverRig.isWaterfall).toBe(false);
    expect((riverRig.material.uniforms.uFlowDir.value as THREE.Vector2).y).toBeGreaterThan(1.0);
    disposeWaterRig(riverRig);

    const oasis = createEntity({
      name: 'Oasis',
      tag: 'water',
      transform: { x: 0, y: 0, z: 0, width: 18, height: 0.2, depth: 14 },
      renderable: { type: 'cylinder3d', color: '#06b6d4' },
    });
    const oasisRig = buildRealisticWaterRig(oasis);
    expect(oasisRig.isWaterfall).toBe(false);
    expect(oasisRig.material.uniforms.uIsRound.value).toBe(1.0);
    disposeWaterRig(oasisRig);

    const waterfall = createEntity({
      name: 'Waterfall',
      tag: 'water',
      transform: { x: 0, y: 8, z: -40, width: 14, height: 18, depth: 0.8 },
      renderable: { type: 'box3d', color: '#7dd3fc' },
    });
    const waterfallRig = buildRealisticWaterRig(waterfall);
    expect(waterfallRig.isWaterfall).toBe(true);
    expect(waterfallRig.material.uniforms.uIsWaterfall.value).toBe(1.0);
    disposeWaterRig(waterfallRig);
  });

  it('toggles realisticWater via GameEngine and creates water part presets with tag "water"', () => {
    let realistic = true;
    const setRealisticWater = vi.fn((enabled: boolean) => {
      realistic = enabled;
    });
    const renderer: IRenderer = {
      init: () => {},
      render: () => {},
      resize: () => {},
      setCameraMode: () => {},
      getCameraMode: () => '3d',
      setCameraTarget: () => {},
      shakeCamera: () => {},
      setBloomEnabled: () => {},
      isBloomEnabled: () => true,
      setRealisticWater,
      isRealisticWater: () => realistic,
      setGizmoMode: () => {},
      getGizmoMode: () => 'translate',
      attachGizmo: () => {},
      setSelectedEntityId: () => {},
      dispose: () => {},
    };

    const engine = new GameEngine({
      container: {} as HTMLElement,
      renderer,
      physics: new SimpleAABBPhysics(),
    });

    expect(engine.getSnapshot().realisticWater).toBe(true);
    engine.setRealisticWater(false);
    expect(setRealisticWater).toHaveBeenCalledWith(false);
    expect(engine.isRealisticWater()).toBe(false);
    expect(engine.getSnapshot().realisticWater).toBe(false);

    engine.setRealisticWater(true);
    expect(engine.getSnapshot().realisticWater).toBe(true);

    const preset = createPresetOptions('water', 1);
    expect(preset.tag).toBe('water');
    expect(preset.isStatic).toBe(true);
    expect(preset.isTrigger).toBe(true);
  });
});
