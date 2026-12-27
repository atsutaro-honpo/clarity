import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createKartGrandPrixScene } from '../../games/KartSampleGame';
import {
  BR_ROYALE_MATCH_CONTROLLER_SCRIPT,
  BR_ROYALE_PLAYER_SCRIPT,
  createMiniBattleRoyaleScene,
} from '../../games/scenes/BattleRoyaleScene';
import {
  BLOCKACRAFT_ADVENTURE_SCRIPT,
  createNativeBlockaCraftScene,
} from '../../games/scenes/BlockaCraftScene';
import {
  formatKartTime,
  getKartBestTime,
  loadKartBestTimes,
  recordKartBestTime,
} from '../../utils/kartBestTimes';
import { SoundManager } from '../audio/SoundManager';
import { applyDamage, computeHurtDirection } from '../core/Behaviors';
import { createEntity } from '../core/Entity';
import type { GameContext, HudState } from '../core/GameContext';
import { InputManager } from '../core/InputManager';
import { Scene } from '../core/Scene';
import { preloadPythonRuntime, validatePythonSafety } from '../index';
import { ParticleSystem } from '../fx/ParticleSystem';
import { raycastScene } from '../physics/Raycast';
import { buildFpsWeaponModel } from '../renderer/FpsEquipmentModels';

function makeContext(scene: Scene, cameraYaw = 0): { ctx: GameContext; playToneSpy: ReturnType<typeof vi.spyOn> } {
  let hud: HudState = { phase: 'playing', score: 0, timeLeft: 0, message: '' };
  const sound = new SoundManager();
  sound.setMuted(true);
  const playToneSpy = vi.spyOn(sound, 'playTone');
  const ctx: GameContext = {
    scene,
    input: new InputManager(),
    particles: new ParticleSystem(),
    sound,
    setHud: (partial) => {
      hud = { ...hud, ...partial };
    },
    getHud: () => ({ ...hud }),
    shakeCamera: () => {},
    setCameraTarget: () => {},
    setCameraMode: () => {},
    getCameraYaw: () => cameraYaw,
    getVariable: (name) => scene.getVariable(name),
    setVariable: (name, value) => scene.setVariable(name, value),
    loadLevel: () => false,
    recordHistory: () => {},
    raycast: (origin, dir, opts) => raycastScene(scene, origin, dir, opts),
  };
  return { ctx, playToneSpy };
}

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

describe('Step 2 Game-Feel Polish', () => {
  beforeAll(async () => {
    await preloadPythonRuntime();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('computes hurt direction relative to camera yaw', () => {
    const target = { x: 0, z: 0 };
    expect(computeHurtDirection(target, undefined, 0)).toBe('all');
    expect(computeHurtDirection(target, { x: 0, z: 0 }, 0)).toBe('all');
    // yaw = 0 faces -Z, right is +X
    expect(computeHurtDirection(target, { x: 0, z: -5 }, 0)).toBe('front');
    expect(computeHurtDirection(target, { x: 0, z: 5 }, 0)).toBe('back');
    expect(computeHurtDirection(target, { x: 5, z: 0 }, 0)).toBe('right');
    expect(computeHurtDirection(target, { x: -5, z: 0 }, 0)).toBe('left');
    // yaw = +PI/2 faces -X, right is -Z
    expect(computeHurtDirection(target, { x: -5, z: 0 }, Math.PI / 2)).toBe('front');
    expect(computeHurtDirection(target, { x: 5, z: 0 }, Math.PI / 2)).toBe('back');
    expect(computeHurtDirection(target, { x: 0, z: -5 }, Math.PI / 2)).toBe('right');
    expect(computeHurtDirection(target, { x: 0, z: 5 }, Math.PI / 2)).toBe('left');
  });

  it('sets damage popup variables, plays hitmarker tone, and sets hurt direction on applyDamage', () => {
    const scene = new Scene();
    const { ctx, playToneSpy } = makeContext(scene, 0);
    const enemy = scene.add(
      createEntity({
        name: 'Bot',
        tag: 'enemy',
        components: {
          health: {
            maxHp: 50,
            hp: 50,
            maxShield: 30,
            shield: 30,
            team: 'enemy',
            invincibleTime: 0,
            destroyOnZero: false,
            showWorldHpBar: true,
          },
        },
      })
    );

    applyDamage(enemy, 20, 'player', ctx);
    expect(scene.getVariable('hit_damage')).toBe(20);
    expect(scene.getVariable('hit_damage_shield')).toBe(true);
    expect(scene.getVariable('hit_damage_defeated')).toBe(false);
    expect(Number(scene.getVariable('hitmarker_at'))).toBeGreaterThan(0);
    expect(playToneSpy).toHaveBeenCalledWith(980, 1480, 0.08, 'sine', 0.12);

    applyDamage(enemy, 60, 'player', ctx);
    expect(scene.getVariable('hit_damage')).toBe(60);
    expect(scene.getVariable('hit_damage_shield')).toBe(false);
    expect(scene.getVariable('hit_damage_defeated')).toBe(true);
    expect(playToneSpy).toHaveBeenCalledWith(1680, 2240, 0.055, 'triangle', 0.15);

    const player = scene.add(
      createEntity({
        name: 'Player',
        tag: 'player',
        transform: { x: 0, y: 1, z: 0 },
        components: {
          health: {
            maxHp: 100,
            hp: 100,
            maxShield: 50,
            shield: 50,
            team: 'player',
            invincibleTime: 0,
            destroyOnZero: false,
            showWorldHpBar: false,
          },
        },
      })
    );

    applyDamage(player, 15, 'enemy', ctx, { attackerPos: { x: 6, y: 1, z: 0 } });
    expect(scene.getVariable('player_hurt_dir')).toBe('right');
    expect(Number(scene.getVariable('player_hurt_at'))).toBeGreaterThan(0);
  });

  it('persists Kart GP best times safely and formats lap times', () => {
    const localStorage = createMemoryStorage();
    vi.stubGlobal('window', { localStorage });

    expect(formatKartTime(null)).toBe('--:--.--');
    expect(formatKartTime(64.25)).toBe('1:04.25');
    expect(formatKartTime(125.08)).toBe('2:05.08');

    expect(getKartBestTime('riviera_gp')).toBeNull();
    const first = recordKartBestTime('riviera_gp', 72.5);
    expect(first).toEqual({ bestTime: 72.5, isNewRecord: true });
    expect(getKartBestTime('riviera_gp')).toBe(72.5);

    const slower = recordKartBestTime('riviera_gp', 80.0);
    expect(slower).toEqual({ bestTime: 72.5, isNewRecord: false });
    expect(getKartBestTime('riviera_gp')).toBe(72.5);

    const faster = recordKartBestTime('riviera_gp', 68.12);
    expect(faster).toEqual({ bestTime: 68.12, isNewRecord: true });
    expect(getKartBestTime('riviera_gp')).toBe(68.12);

    // Corrupt JSON fallback
    localStorage.setItem('clarity_kart_best_times_v1', '{broken-json');
    expect(loadKartBestTimes()).toEqual({});
    expect(getKartBestTime('riviera_gp')).toBeNull();
  });

  it('builds BlockaCraft pickaxe (10) and diamond sword (11) FPS models', () => {
    const pickaxe = buildFpsWeaponModel(10, 2, false);
    const sword = buildFpsWeaponModel(11, 2, false);
    expect(pickaxe.children.length).toBeGreaterThan(0);
    expect(sword.children.length).toBeGreaterThan(0);
  });

  it('keeps all 3 flagship sample Python scripts AST-safe', () => {
    const brCheck1 = validatePythonSafety(BR_ROYALE_MATCH_CONTROLLER_SCRIPT);
    const brCheck2 = validatePythonSafety(BR_ROYALE_PLAYER_SCRIPT);
    const bcCheck = validatePythonSafety(BLOCKACRAFT_ADVENTURE_SCRIPT);

    expect(brCheck1.safe, JSON.stringify(brCheck1.issues)).toBe(true);
    expect(brCheck2.safe, JSON.stringify(brCheck2.issues)).toBe(true);
    expect(bcCheck.safe, JSON.stringify(bcCheck.issues)).toBe(true);

    const brScene = createMiniBattleRoyaleScene();
    expect(brScene.variables?.weapon_hud).toContain('弾 30/30');

    const bcScene = createNativeBlockaCraftScene();
    expect(bcScene.variables?.weapon_slot).toBe(10);
    expect(bcScene.variables?.player_underwater).toBe(false);

    const kartScene = createKartGrandPrixScene();
    const kartController = kartScene.entities.find((e) => e.name === 'KartRaceController');
    const kartScript = kartController?.components?.script as { code?: string } | undefined;
    expect(kartScript?.code).toBeTruthy();
    const kartCheck = validatePythonSafety(kartScript!.code!);
    expect(kartCheck.safe, JSON.stringify(kartCheck.issues)).toBe(true);
    expect(kartScene.variables?.kart_course_id).toBe('riviera_gp');
    expect(kartScene.variables?.kart_best_hud).toBe('🏆 BEST --:--.--');
  });
});
