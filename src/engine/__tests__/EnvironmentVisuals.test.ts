import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { GameEngine } from '../core/Engine';
import { createEntity } from '../core/Entity';
import { SimpleAABBPhysics } from '../physics/SimpleAABBPhysics';
import type { IRenderer } from '../renderer/IRenderer';
import { AtmosphericMotes } from '../renderer/AtmosphericMotes';
import { createCinematicPostPass, updateCinematicPostPass } from '../renderer/CinematicPostPass';
import {
  SKY_DEBUG_LAYERS,
  createSkyDome,
  disposeSkyDomeAssets,
  getSkyDirectionalLightConfig,
  getSkyShaderSnippetLines,
  getSkyStylizedFillConfig,
  getSkySunDirection,
  updateSkyDomeUniforms,
} from '../renderer/SkyDome';
import { getWaterShaderSnippetLines } from '../renderer/WaterShader';
import { computeTileRepeat, detectSurfaceKind } from '../renderer/SurfaceTextures';

describe('SkyDome (sun/moon/clouds/IBL) & SurfaceTextures', () => {
  it('builds GLSL sky domes for all 4 presets, updates uTime, and disposes cleanly', () => {
    expect(createSkyDome('none', true)).toBeNull();

    for (const preset of ['morning', 'day', 'sunset', 'night'] as const) {
      const assets = createSkyDome(preset, true);
      expect(assets).not.toBeNull();
      expect(assets!.realistic).toBe(true);
      expect(assets!.shaderMaterial).toBeDefined();
      updateSkyDomeUniforms(assets, 12.5);
      expect(assets!.shaderMaterial!.uniforms.uTime.value).toBe(12.5);

      const sunDir = getSkySunDirection(preset);
      expect(sunDir.length()).toBeCloseTo(1, 5);
      disposeSkyDomeAssets(assets);
    }

    // Node 環境では Canvas なしの軽量ドームは安全に null を返す
    expect(createSkyDome('day', false)).toBeNull();
  });

  it('detects surface texture kinds accurately and excludes water/voxels/emissives/transparent', () => {
    expect(
      detectSurfaceKind(
        createEntity({
          name: 'Meadow',
          tag: 'terrain',
          renderable: { type: 'box3d', color: '#4d7c0f' },
        })
      )
    ).toBe('grass');
    expect(
      detectSurfaceKind(
        createEntity({
          name: 'Desert Sand',
          tag: 'terrain',
          renderable: { type: 'box3d', color: '#eab308' },
        })
      )
    ).toBe('sand');
    expect(
      detectSurfaceKind(
        createEntity({
          name: 'Boulder_0',
          tag: 'terrain',
          renderable: { type: 'sphere3d', color: '#64748b' },
        })
      )
    ).toBe('rock');
    expect(
      detectSurfaceKind(
        createEntity({
          name: 'Wooden Pier',
          tag: 'building',
          renderable: { type: 'box3d', color: '#92400e' },
        })
      )
    ).toBe('wood');
    expect(
      detectSurfaceKind(
        createEntity({
          name: 'Main Avenue NS',
          tag: 'road',
          renderable: { type: 'box3d', color: '#0f172a' },
        })
      )
    ).toBe('asphalt');
    expect(
      detectSurfaceKind(
        createEntity({
          name: 'SnowCap',
          tag: 'terrain',
          renderable: { type: 'cone3d', color: '#f8fafc' },
        })
      )
    ).toBe('snow');

    // 除外対象
    expect(
      detectSurfaceKind(
        createEntity({ name: 'Lake', tag: 'water', renderable: { type: 'box3d', color: '#0ea5e9' } })
      )
    ).toBeNull();
    expect(
      detectSurfaceKind(
        createEntity({
          name: 'GrassBlock',
          tag: 'terrain',
          renderable: { type: 'box3d', color: '#22c55e', blockPreset: 'grass' },
        })
      )
    ).toBeNull();
    expect(
      detectSurfaceKind(
        createEntity({
          name: 'WindowBand',
          tag: 'building',
          renderable: { type: 'box3d', color: '#fde047', emissive: '#fde047', emissiveIntensity: 0.95 },
        })
      )
    ).toBeNull();
    expect(
      detectSurfaceKind(
        createEntity({
          name: 'GlassWall',
          tag: 'building',
          renderable: { type: 'box3d', color: '#bae6fd', opacity: 0.5 },
        })
      )
    ).toBeNull();
  });

  it('computes power-of-two tile repeats clamped to [1, 32]', () => {
    const small = computeTileRepeat('rock', 2, 2);
    expect(small.rx).toBe(1);
    expect(small.ry).toBe(1);

    const large = computeTileRepeat('grass', 200, 200);
    expect([1, 2, 4, 8, 16, 32]).toContain(large.rx);
    expect(large.rx).toBe(32);
    expect(large.ry).toBe(32);

    const huge = computeTileRepeat('wood', 2000, 2000);
    expect(huge.rx).toBe(32);
    expect(huge.ry).toBe(32);
  });

  it('toggles realisticEnvironment via GameEngine snapshot API', () => {
    let realisticEnv = true;
    const setRealisticEnvironment = vi.fn((enabled: boolean) => {
      realisticEnv = enabled;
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
      setRealisticEnvironment,
      isRealisticEnvironment: () => realisticEnv,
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

    expect(engine.getSnapshot().realisticEnvironment).toBe(true);
    engine.setRealisticEnvironment(false);
    expect(setRealisticEnvironment).toHaveBeenCalledWith(false);
    expect(engine.isRealisticEnvironment()).toBe(false);
    expect(engine.getSnapshot().realisticEnvironment).toBe(false);

    engine.setRealisticEnvironment(true);
    expect(engine.getSnapshot().realisticEnvironment).toBe(true);
  });

  it('supports SkyDome shader debug layers, uniforms, and live GLSL snippet highlights for sky & water', () => {
    expect(SKY_DEBUG_LAYERS).toHaveLength(5);
    const sky = createSkyDome('day', true)!;
    expect(sky.shaderMaterial!.uniforms.uDebugLayer.value).toBe(0);
    expect(sky.shaderMaterial!.uniforms.uCloudScale.value).toBe(1.0);
    expect(sky.shaderMaterial!.uniforms.uSunGlowScale.value).toBe(1.0);

    updateSkyDomeUniforms(sky, 5.0, {
      debugLayer: 4,
      cloudScale: 1.7,
      sunGlowScale: 0.4,
    });
    expect(sky.shaderMaterial!.uniforms.uTime.value).toBe(5.0);
    expect(sky.shaderMaterial!.uniforms.uDebugLayer.value).toBe(4);
    expect(sky.shaderMaterial!.uniforms.uCloudScale.value).toBe(1.7);
    expect(sky.shaderMaterial!.uniforms.uSunGlowScale.value).toBe(0.4);
    disposeSkyDomeAssets(sky);

    const skySnippet = getSkyShaderSnippetLines({
      debugLayer: 4,
      cloudScale: 1.7,
      sunGlowScale: 1.0,
    });
    expect(skySnippet.some((l) => l.code.includes('uCloudScale = 1.7') && l.highlight)).toBe(true);
    expect(skySnippet.some((l) => l.code.includes('fbmClouds') && l.highlight)).toBe(true);

    const waterSnippet = getWaterShaderSnippetLines({
      debugLayer: 3,
      waveScale: 2.1,
      fresnelScale: 1.0,
    });
    expect(waterSnippet.some((l) => l.code.includes('uWaveScale = 2.1') && l.highlight)).toBe(true);
    expect(waterSnippet.some((l) => l.code.includes('waveGrad') && l.highlight)).toBe(true);
  });

  it('returns stylized directional, hemisphere, and rim light configs for every sky preset', () => {
    const presets = ['day', 'morning', 'sunset', 'night', 'none'] as const;
    for (const preset of presets) {
      const dir = getSkyDirectionalLightConfig(preset);
      expect(dir.color).toMatch(/^#[0-9a-f]{6}$/i);
      expect(dir.intensity).toBeGreaterThan(0.5);

      const fill = getSkyStylizedFillConfig(preset);
      expect(fill.ambientColor).toMatch(/^#[0-9a-f]{6}$/i);
      expect(fill.hemiSky).toMatch(/^#[0-9a-f]{6}$/i);
      expect(fill.hemiGround).toMatch(/^#[0-9a-f]{6}$/i);
      expect(fill.hemiIntensity).toBeGreaterThan(0.3);
      expect(fill.rimColor).toMatch(/^#[0-9a-f]{6}$/i);
      expect(fill.rimIntensity).toBeGreaterThan(0.3);
    }

    const dayDir = getSkyDirectionalLightConfig('day');
    const nightDir = getSkyDirectionalLightConfig('night');
    expect(dayDir.intensity).toBeGreaterThan(nightDir.intensity);
    expect(dayDir.color).toBe('#fff6d6');
    expect(getSkyStylizedFillConfig('day').hemiGround).toBe('#86efac');

    // 夕焼けの見下ろし時に地平線下が真っ黒に近い帯にならないこと（十分な暖色輝度と緩やかな補間）
    const sunsetSky = createSkyDome('sunset', true)!;
    const groundCol = sunsetSky.shaderMaterial!.uniforms.uGroundColor.value;
    expect(Math.max(groundCol.r, groundCol.g, groundCol.b)).toBeGreaterThan(0.45);
    expect(sunsetSky.shaderMaterial!.fragmentShader).toContain('smoothstep(0.0, -0.68, h)');
    disposeSkyDomeAssets(sunsetSky);
  });

  it('detects new cobble, marble, and metal PBR surface kinds', () => {
    expect(
      detectSurfaceKind(
        createEntity({
          name: 'Castle Cobblestone Path',
          tag: 'road',
          renderable: { type: 'box3d', color: '#94a3b8' },
        })
      )
    ).toBe('cobble');
    expect(
      detectSurfaceKind(
        createEntity({
          name: 'Temple Marble Pillar',
          tag: 'building',
          renderable: { type: 'cylinder3d', color: '#f1f5f9' },
        })
      )
    ).toBe('marble');
    expect(
      detectSurfaceKind(
        createEntity({
          name: 'Iron Gate Armor',
          tag: 'obstacle',
          renderable: { type: 'box3d', color: '#94a3b8', metalness: 0.75 },
        })
      )
    ).toBe('metal');
  });

  it('initializes and updates CinematicPostPass, AtmosphericMotes, and Engine.setCinematicGraphics', () => {
    const pass = createCinematicPostPass(1280, 720);
    expect(pass.uniforms.uAoStrength.value).toBeGreaterThan(0);
    updateCinematicPostPass(pass, null, {
      cameraNear: 0.1,
      cameraFar: 600,
      isPerspective: true,
      sunScreenX: 0.6,
      sunScreenY: 0.75,
      sunVisibility: 0.85,
      skyPreset: 'sunset',
      resolutionX: 1280,
      resolutionY: 720,
    });
    expect(pass.uniforms.uHasDepth.value).toBe(0);
    expect(pass.uniforms.uSunVisibility.value).toBeCloseTo(0.85, 4);
    expect(pass.uniforms.uHazeStrength.value).toBeGreaterThan(0.2);

    const motes = new AtmosphericMotes();
    motes.update(4.2, new THREE.Vector3(10, 4, -8), 'night', 2, true);
    expect(motes.points.visible).toBe(true);
    motes.update(4.2, new THREE.Vector3(10, 4, -8), 'day', 1, false);
    expect(motes.points.visible).toBe(false);
    motes.dispose();

    let cinematic = true;
    const setCinematicGraphics = vi.fn((enabled: boolean) => {
      cinematic = enabled;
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
      setCinematicGraphics,
      isCinematicGraphics: () => cinematic,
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
    expect(engine.getSnapshot().cinematicGraphics).toBe(true);
    engine.setCinematicGraphics(false);
    expect(setCinematicGraphics).toHaveBeenCalledWith(false);
    expect(engine.isCinematicGraphics()).toBe(false);
    expect(engine.getSnapshot().cinematicGraphics).toBe(false);
  });
});
