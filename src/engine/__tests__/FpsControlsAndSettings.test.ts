import { describe, expect, it, vi } from 'vitest';
import { SoundManager } from '../audio/SoundManager';
import { GameEngine } from '../core/Engine';
import { SimpleAABBPhysics } from '../physics/SimpleAABBPhysics';
import type { IRenderer } from '../renderer/IRenderer';
import { SandboxGame } from '../../games/SandboxGame';
import {
  DEFAULT_USER_SETTINGS,
  USER_SETTINGS_STORAGE_KEY,
  clampUserSettings,
  loadUserSettings,
  saveUserSettings,
} from '../../utils/userSettings';
import type { StorageLike } from '../../utils/autosave';

function createMemoryStorage(): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => {
      store.set(k, v);
    },
    removeItem: (k) => {
      store.delete(k);
    },
  };
}

function createMockRenderer(): {
  renderer: IRenderer;
  setMode: (mode: '2d' | '3d' | 'fps') => void;
  setMouseSensitivity: ReturnType<typeof vi.fn>;
  setInvertY: ReturnType<typeof vi.fn>;
  setFpsFov: ReturnType<typeof vi.fn>;
  toggleShoulderView: ReturnType<typeof vi.fn>;
  requestFpsPointerLock: ReturnType<typeof vi.fn>;
  emitPointerLock: (locked: boolean) => void;
} {
  let cameraMode: '2d' | '3d' | 'fps' = '3d';
  let sensitivity = 1.0;
  let invertY = false;
  let fpsFov = 75;
  let shoulderView = false;
  const setMouseSensitivity = vi.fn((scale: number) => {
    sensitivity = scale;
  });
  const setInvertY = vi.fn((invert: boolean) => {
    invertY = invert;
  });
  const setFpsFov = vi.fn((fov: number) => {
    fpsFov = fov;
  });
  const toggleShoulderView = vi.fn((force?: boolean) => {
    shoulderView = typeof force === 'boolean' ? force : !shoulderView;
    return shoulderView;
  });
  const requestFpsPointerLock = vi.fn();

  const renderer: IRenderer = {
    init: () => {},
    render: () => {},
    resize: () => {},
    setCameraMode: (m) => {
      cameraMode = m;
    },
    getCameraMode: () => cameraMode,
    setCameraTarget: () => {},
    setCameraPose: () => {},
    getCameraYaw: () => 0,
    setFpsActive: () => {},
    setMouseSensitivity,
    getMouseSensitivity: () => sensitivity,
    setInvertY,
    isInvertY: () => invertY,
    setFpsFov,
    getFpsFov: () => fpsFov,
    toggleShoulderView,
    requestFpsPointerLock,
    isFpsPointerLocked: () => false,
    focusOnEntity: () => {},
    shakeCamera: () => {},
    setBloomEnabled: () => {},
    isBloomEnabled: () => true,
    setDebugCollidersVisible: () => {},
    isDebugCollidersVisible: () => false,
    getRenderStats: () => ({ fps: 60, drawCalls: 1, triangles: 2, geometries: 1 }),
    setGizmoMode: () => {},
    getGizmoMode: () => 'translate',
    setSnap: () => {},
    getSnap: () => null,
    attachGizmo: () => {},
    setSelectedEntityId: () => {},
    setSelectedEntityIds: () => {},
    dispose: () => {},
  };

  return {
    renderer,
    setMode: (m) => {
      cameraMode = m;
    },
    setMouseSensitivity,
    setInvertY,
    setFpsFov,
    toggleShoulderView,
    requestFpsPointerLock,
    emitPointerLock: (locked) => {
      renderer.onFpsPointerLockChange?.(locked);
    },
  };
}

describe('FPS controls, PointerLock auto-pause, SoundManager BGM/SE split, and userSettings', () => {
  it('saves, loads, clamps, and safely falls back on corrupt userSettings JSON', () => {
    const storage = createMemoryStorage();
    expect(loadUserSettings(storage)).toEqual(DEFAULT_USER_SETTINGS);

    const clamped = clampUserSettings({
      mouseSensitivity: 99,
      invertY: true,
      fpsFov: 150,
      masterVolume: -0.5,
      bgmVolume: 1.8,
      sfxVolume: Number.NaN,
    });
    expect(clamped).toEqual({
      mouseSensitivity: 2.5,
      invertY: true,
      fpsFov: 100,
      masterVolume: 0,
      bgmVolume: 1,
      sfxVolume: DEFAULT_USER_SETTINGS.sfxVolume,
    });

    expect(
      clampUserSettings({
        fpsFov: 30,
        invertY: 'yes' as unknown as boolean,
      })
    ).toMatchObject({
      fpsFov: 55,
      invertY: false,
    });

    expect(
      saveUserSettings(
        {
          mouseSensitivity: 1.45,
          invertY: true,
          fpsFov: 88,
          masterVolume: 0.6,
          bgmVolume: 0.25,
          sfxVolume: 0.8,
        },
        storage
      )
    ).toBe(true);
    expect(loadUserSettings(storage)).toEqual({
      mouseSensitivity: 1.45,
      invertY: true,
      fpsFov: 88,
      masterVolume: 0.6,
      bgmVolume: 0.25,
      sfxVolume: 0.8,
    });

    storage.store.set(USER_SETTINGS_STORAGE_KEY, '{broken-json');
    expect(loadUserSettings(storage)).toEqual(DEFAULT_USER_SETTINGS);
  });

  it('clamps BGM and SE volumes cleanly in SoundManager without throwing in Node', () => {
    const sound = new SoundManager();
    expect(sound.getBgmVolume()).toBe(0.35);
    expect(sound.getSfxVolume()).toBe(1.0);

    sound.setBgmVolume(1.5);
    sound.setSfxVolume(-0.2);
    expect(sound.getBgmVolume()).toBe(1);
    expect(sound.getSfxVolume()).toBe(0);

    sound.setBgmVolume(0.2);
    sound.setSfxVolume(0.65);
    expect(sound.getBgmVolume()).toBe(0.2);
    expect(sound.getSfxVolume()).toBe(0.65);

    expect(() => sound.playCoin()).not.toThrow();
    expect(() => sound.playTone(440, 440, 0.1)).not.toThrow();
    expect(() => sound.startBgm('adventure')).not.toThrow();
    sound.stopBgm();
  });

  it('auto-pauses on PointerLock exit only during FPS play and delegates sensitivity/invertY/FOV/volume controls', () => {
    const mock = createMockRenderer();
    const engine = new GameEngine({
      container: {} as HTMLElement,
      renderer: mock.renderer,
      physics: new SimpleAABBPhysics(),
      game: new SandboxGame(),
      initialCameraMode: '3d',
    });
    (engine as unknown as { bindRendererCallbacks: () => void }).bindRendererCallbacks();

    const lockListener = vi.fn();
    const unsub = engine.onFpsPointerLockChange(lockListener);

    // Edit モードや 3D モードでは PointerLock 解除でポーズしない
    mock.emitPointerLock(false);
    expect(engine.getSnapshot().isPaused).toBe(false);

    engine.play();
    mock.emitPointerLock(false);
    expect(engine.getSnapshot().isPaused).toBe(false);

    // FPS Play 中に PointerLock が解除されたら自動ポーズ
    mock.setMode('fps');
    mock.emitPointerLock(false);
    expect(engine.getSnapshot().isPaused).toBe(true);
    expect(lockListener).toHaveBeenCalledWith(false);

    // requestFpsPointerLock で再開 & ロック要求
    engine.requestFpsPointerLock();
    expect(engine.getSnapshot().isPaused).toBe(false);
    expect(mock.requestFpsPointerLock).toHaveBeenCalledTimes(1);

    // 感度・Y軸反転・FOV・肩越し視点・BGM/SE 音量委譲
    engine.setMouseSensitivity(1.75);
    expect(mock.setMouseSensitivity).toHaveBeenCalledWith(1.75);
    expect(engine.getMouseSensitivity()).toBe(1.75);

    engine.setInvertY(true);
    expect(mock.setInvertY).toHaveBeenCalledWith(true);
    expect(engine.isInvertY()).toBe(true);

    engine.setFpsFov(90);
    expect(mock.setFpsFov).toHaveBeenCalledWith(90);
    expect(engine.getFpsFov()).toBe(90);

    expect(engine.toggleShoulderView()).toBe(true);
    expect(engine.toggleShoulderView(false)).toBe(false);
    expect(mock.toggleShoulderView).toHaveBeenCalledTimes(2);

    engine.setBgmVolume(0.4);
    engine.setSfxVolume(0.7);
    expect(engine.getBgmVolume()).toBe(0.4);
    expect(engine.getSfxVolume()).toBe(0.7);

    unsub();
    engine.dispose();
  });
});
