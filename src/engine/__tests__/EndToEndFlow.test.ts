import { beforeAll, describe, expect, it } from 'vitest';
import { GameEngine } from '../core/Engine';
import { Scene } from '../core/Scene';
import { preloadPythonRuntime, ScriptRuntime } from '../core/ScriptRuntime';
import { SimpleAABBPhysics } from '../physics/SimpleAABBPhysics';
import type { IRenderer } from '../renderer/IRenderer';
import { createPrimitiveGeometry, lerpAngle } from '../renderer/PrimitiveGeometries';
import { getSkyDirectionalLightConfig } from '../renderer/SkyDome';
import { SoundManager } from '../audio/SoundManager';
import { getAssetById } from '../../games/AssetCatalog';
import { SandboxGame } from '../../games/SandboxGame';
import { TUTORIAL_SCENES } from '../../games/TutorialScenes';
import { buildStandaloneGameHtml } from '../../utils/exportHtml';
import { decodeProjectFromHash, encodeProjectToShareUrl } from '../../utils/shareUrl';
import { loadAutosave, saveAutosave, type StorageLike } from '../../utils/autosave';

function createMockRenderer(): IRenderer {
  return {
    init: () => {},
    render: () => {},
    resize: () => {},
    setCameraMode: () => {},
    getCameraMode: () => '3d',
    setCameraTarget: () => {},
    setCameraPose: () => {},
    getCameraYaw: () => 0,
    setFpsActive: () => {},
    focusOnEntity: () => {},
    shakeCamera: () => {},
    setBloomEnabled: () => {},
    isBloomEnabled: () => true,
    setDebugCollidersVisible: () => {},
    isDebugCollidersVisible: () => false,
    getRenderStats: () => ({ fps: 60, drawCalls: 12, triangles: 240, geometries: 8 }),
    setGizmoMode: () => {},
    getGizmoMode: () => 'translate',
    setSnap: () => {},
    getSnap: () => null,
    attachGizmo: () => {},
    setSelectedEntityId: () => {},
    setSelectedEntityIds: () => {},
    dispose: () => {},
  };
}

describe('End-to-End editor, audio, refactor, and distribution flow', () => {
  beforeAll(async () => {
    await preloadPythonRuntime();
  });

  it('completes a full authoring -> grouping -> bulk edit -> play/log -> stop rollback flow', () => {
    const engine = new GameEngine({
      container: {} as HTMLElement,
      renderer: createMockRenderer(),
      physics: new SimpleAABBPhysics(),
      game: new SandboxGame(),
    });
    engine.setGame(new SandboxGame());

    // 1. Load tutorial #1
    const tut1 = TUTORIAL_SCENES[0];
    engine.importSceneJSON(JSON.stringify(tut1.createSceneJSON!()));
    const baseCount = engine.scene.getAll().length;
    expect(baseCount).toBeGreaterThanOrEqual(2);

    // 2. Stamp-spawn cabin house & tree assets
    const house = getAssetById('house_cabin')!;
    const spawnedHouse = engine.spawnEntitiesBatch(house.buildEntities(10, 0, 10));
    expect(spawnedHouse).toHaveLength(4);

    // 3. Group & bulk update
    const rootIds = [spawnedHouse[0].id];
    engine.selectEntities(rootIds);
    const group = engine.groupSelectedEntities('TownGroup');
    expect(group?.renderable.type).toBe('empty');

    engine.updateEntitiesBulk([group!.id], { deltaX: 5, visible: true });
    expect(engine.scene.get(group!.id)!.transform.x).toBe(15);

    // 4. Custom audio environment sync
    engine.updateEnvironment({
      customBgmUrl: 'https://example.com/bgm.mp3',
      customBgmName: 'bgm.mp3',
      customSfxUrls: { jump: 'https://example.com/jump.wav', coin: 'https://example.com/coin.wav' },
    });
    expect(engine.sound.getCustomBgmUrl()).toBe('https://example.com/bgm.mp3');
    expect(engine.sound.getCustomSfxUrls().jump).toBe('https://example.com/jump.wav');

    // 5. Play -> Script logs -> Stop rollback
    engine.play();
    expect(engine.getConsoleLogs().some((l) => l.message.includes('Play started'))).toBe(true);

    const runtime = new ScriptRuntime();
    const bot = engine.addEntity({ name: 'E2EBot', tag: 'bot' });
    runtime.stepEntity(
      bot,
      { enabled: true, language: 'python', code: `def on_start(self, ctx, state):\n    log("e2e ready")\n` },
      {
        scene: engine.scene,
        input: engine.input,
        particles: engine.particles,
        sound: engine.sound,
        setHud: () => {},
        getHud: () => ({ phase: 'playing', score: 0, timeLeft: 0, message: '' }),
        shakeCamera: () => {},
        setCameraTarget: () => {},
        setCameraMode: () => {},
        getCameraYaw: () => 0,
        getVariable: () => undefined,
        setVariable: () => {},
        loadLevel: () => false,
        recordHistory: () => {},
        log: (m, l, s, id) => engine.appendConsoleLog(m, l, s, id),
      },
      1 / 60,
      [],
      []
    );
    expect(engine.getConsoleLogs().some((l) => l.message === 'e2e ready')).toBe(true);

    engine.stopPlay();
    expect(engine.scene.get(bot.id)).toBeUndefined();
    expect(engine.scene.get(group!.id)).toBeDefined();
    engine.dispose();
  });

  it('persists custom audio across Scene JSON, share URL, standalone HTML, and autosave', async () => {
    const scene = new Scene();
    scene.setEnvironment({
      bgmPreset: 'none',
      customBgmUrl: 'data:audio/wav;base64,UklGRg==',
      customBgmName: 'test.wav',
      customSfxUrls: { coin: 'data:audio/wav;base64,UklGRg==' },
    });

    const restored = new Scene();
    restored.fromJSON(scene.toJSON());
    expect(restored.getEnvironment().customBgmName).toBe('test.wav');
    expect(restored.getEnvironment().customSfxUrls?.coin).toBe('data:audio/wav;base64,UklGRg==');

    const projectJson = JSON.stringify({
      format: 'blocka-project',
      version: 1,
      activeLevelId: 'level_1',
      levels: [{ id: 'level_1', name: 'Main', scene: scene.toJSON() }],
    });

    const shareUrl = await encodeProjectToShareUrl(projectJson, 'https://example.com/');
    const decoded = await decodeProjectFromHash(shareUrl.slice(shareUrl.indexOf('#play=')));
    expect(decoded).toBe(projectJson);

    const html = buildStandaloneGameHtml(projectJson, 'Blocka E2E');
    expect(html).toContain('test.wav');

    const store = new Map<string, string>();
    const storage: StorageLike = {
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => { store.set(k, v); },
      removeItem: (k) => { store.delete(k); },
    };
    expect(saveAutosave({ savedAt: Date.now(), projectJson, activeTutorialId: 'open-world-first-game' }, storage)).toBe(true);
    expect(loadAutosave(storage)?.projectJson).toBe(projectJson);
  });

  it('verifies extracted PrimitiveGeometries, SkyDome lighting, and SoundManager safe Node fallback', () => {
    const types = ['box3d', 'sphere3d', 'cylinder3d', 'cone3d', 'capsule3d', 'torus3d', 'plane2d'] as const;
    for (const type of types) {
      const geo = createPrimitiveGeometry(type, 1.5, 2.0, 1.2);
      expect(geo.getAttribute('position').count).toBeGreaterThan(0);
      geo.dispose();
    }
    const sharp = createPrimitiveGeometry('box3d', 1, 1, 1, 0);
    expect(sharp.getAttribute('position').count).toBe(24);
    sharp.dispose();

    // Shortest angle wrap-around interpolation
    expect(lerpAngle(Math.PI - 0.1, -Math.PI + 0.1, 0.5)).toBeCloseTo(Math.PI, 1);

    expect(getSkyDirectionalLightConfig('morning').intensity).toBe(1.24);
    expect(getSkyDirectionalLightConfig('sunset').color).toBe('#fb923c');
    expect(getSkyDirectionalLightConfig('night').intensity).toBe(0.62);
    expect(getSkyDirectionalLightConfig('day').color).toBe('#fff6d6');

    const sound = new SoundManager();
    sound.setCustomBgmUrl('https://example.com/music.mp3');
    sound.setCustomSfxUrl('jump', 'https://example.com/jump.wav');
    expect(() => sound.startBgm('none')).not.toThrow();
    expect(() => sound.playJump()).not.toThrow();
    expect(() => sound.setBgmTempo(1.5)).not.toThrow();
    sound.clearCustomAudio();
    expect(sound.getCustomBgmUrl()).toBeNull();
    expect(sound.getCustomSfxUrls()).toEqual({});
  });
});
