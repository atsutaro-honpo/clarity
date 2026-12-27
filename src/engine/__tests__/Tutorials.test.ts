import { beforeAll, describe, expect, it } from 'vitest';
import { TUTORIAL_CATEGORIES, TUTORIAL_SCENES } from '../../games/TutorialScenes';
import { SoundManager } from '../audio/SoundManager';
import { BehaviorSystem } from '../core/Behaviors';
import type { GameContext, HudState } from '../core/GameContext';
import { InputManager } from '../core/InputManager';
import { Scene } from '../core/Scene';
import { preloadPythonRuntime, validatePythonSyntax } from '../core/ScriptRuntime';
import { ParticleSystem } from '../fx/ParticleSystem';
import { raycastScene } from '../physics/Raycast';

describe('TUTORIAL_SCENES integrity', () => {
  beforeAll(async () => {
    await preloadPythonRuntime();
  });

  it('validates all 11 curated tutorials follow STEP 1-3 roadmap and build valid scenes with valid Python scripts', () => {
    expect(TUTORIAL_SCENES).toHaveLength(11);
    expect(TUTORIAL_SCENES[0].id).toBe('open-world-first-game');

    const validCategories = new Set(TUTORIAL_CATEGORIES.map((c) => c.key));

    for (const tut of TUTORIAL_SCENES) {
      expect(tut.id.length).toBeGreaterThan(0);
      expect(validCategories.has(tut.category)).toBe(true);
      expect(tut.goal.length).toBeGreaterThan(0);
      expect(tut.steps.length).toBeGreaterThan(0);

      if (tut.createSceneJSON) {
        const json = tut.createSceneJSON();
        const scene = new Scene();
        scene.fromJSON(json);
        expect(scene.getAll().length).toBeGreaterThan(0);

        if (tut.id === 'open-world-first-game') {
          expect(scene.findOneByTag('player')).toBeDefined();
          expect(scene.findByTag('water').length).toBeGreaterThan(0);
          expect(scene.findByTag('coin').length).toBeGreaterThanOrEqual(3);
          expect(scene.findOneByTag('goal')).toBeDefined();
        }
        if (tut.id === 'blocka-ocarina') {
          expect(scene.get('oca_hero')).toBeDefined();
          expect(scene.get('oca_navi')).toBeDefined();
          expect(scene.get('oca_temple_of_time')).toBeDefined();
          expect(scene.get('oca_door_of_time')).toBeDefined();
          expect(scene.get('oca_master_pedestal')).toBeDefined();
          expect(scene.get('oca_chest_bow')).toBeDefined();
          expect(scene.get('oca_boss_gohma')).toBeDefined();
          expect(scene.findByTag('rupee').length).toBeGreaterThanOrEqual(6);
          expect(
            scene.getUIWidgets().some((w) => w.type === 'minimap' && w.minimapMode === 'radar')
          ).toBe(true);
        }
        if (tut.id === 'blocka-odyssey') {
          expect(scene.get('ody_ship')).toBeDefined();
          expect(scene.get('ody_player')).toBeDefined();
          expect(scene.get('ody_cappy')).toBeDefined();
          expect(scene.get('ody_frog')).toBeDefined();
          expect(scene.get('ody_pipe_2d_in')).toBeDefined();
          expect(scene.get('ody_pipe_2d_out')).toBeDefined();
          expect(scene.findByTag('moon')).toHaveLength(6);
          expect(scene.findByTag('purple_coin').length).toBeGreaterThanOrEqual(8);
          expect(
            scene.getUIWidgets().some((w) => w.type === 'minimap' && w.minimapMode === 'radar')
          ).toBe(true);
        }
        if (tut.id === 'native-blockacraft') {
          const voxels = scene.findByTag('voxel');
          expect(voxels.length).toBeGreaterThanOrEqual(2500);
          const usedPresets = new Set(voxels.map((v) => v.renderable.blockPreset).filter(Boolean));
          for (const required of [
            'stone_brick',
            'mossy_cobble',
            'brick',
            'obsidian',
            'diamond_ore',
            'gold_ore',
            'bookshelf',
            'lava',
            'snow',
          ]) {
            expect(usedPresets.has(required as never), `missing voxel preset ${required}`).toBe(true);
          }
          const enemies = scene.findByTag('enemy');
          expect(enemies.length).toBeGreaterThanOrEqual(6);
          expect(
            enemies.every(
              (e) =>
                e.renderable.type === 'character3d' &&
                e.renderable.character?.faceStyle === 'skull' &&
                Boolean(e.components.health)
            )
          ).toBe(true);
          expect(enemies.some((e) => e.id === 'mc_skel_king')).toBe(true);
          expect(scene.findByTag('coin').length).toBeGreaterThanOrEqual(5);
          expect(scene.findOneByTag('goal')).toBeDefined();
          expect(
            scene.getUIWidgets().some((w) => w.type === 'minimap' && w.minimapMode === 'radar')
          ).toBe(true);
          expect(
            scene.getUIWidgets().some((w) => w.type === 'bar' && w.bindVariable === 'player_hp')
          ).toBe(true);
          const animals = scene.findByTag('animal');
          expect(animals.length).toBeGreaterThanOrEqual(5);
          expect(
            animals.every(
              (a) =>
                a.renderable.type === 'character3d' &&
                a.renderable.character?.proportions === 'animal'
            )
          ).toBe(true);
        }
        if (tut.id === 'br-battle-royale') {
          const enemies = scene.findByTag('enemy');
          expect(enemies).toHaveLength(3);
          expect(
            enemies.every(
              (e) =>
                e.renderable.type === 'character3d' &&
                e.renderable.character?.proportions === 'heroic'
            )
          ).toBe(true);
          const zones = scene.findByComponent('safeZone');
          expect(zones).toHaveLength(1);
          expect((zones[0].components.safeZone as { visualColor?: string }).visualColor).toBe('#9333ea');
          expect(scene.getAll().length).toBeGreaterThanOrEqual(60);
          expect(scene.getUIWidgets().some((w) => w.type === 'minimap')).toBe(true);
          expect(scene.getUIWidgets().some((w) => w.type === 'hotbar' && w.hotbarMode === 'build')).toBe(true);
        }
        if (tut.id === 'open-world-highlands-quest') {
          expect(scene.getAll().some((e) => e.renderable.type === 'terrain3d')).toBe(true);
          expect(scene.findByTag('coin').length).toBeGreaterThanOrEqual(5);
          expect(scene.findByTag('enemy').length).toBeGreaterThanOrEqual(3);
          expect(scene.findOneByTag('goal')).toBeDefined();
          expect(
            scene.getUIWidgets().some((w) => w.type === 'minimap' && w.minimapMode === 'radar')
          ).toBe(true);
        }
        for (const ent of scene.findByComponent('script')) {
          const s = ent.components.script as { code?: string; language?: string };
          expect(s.language).toBe('python');
          expect(validatePythonSyntax(s.code ?? '').valid, `${tut.id}/${ent.name}`).toBe(true);
        }
      } else if (tut.createProjectJSON) {
        const proj = tut.createProjectJSON();
        expect(proj.format).toBe('blocka-project');
        expect(proj.levels.length).toBeGreaterThanOrEqual(2);
        for (const lvl of proj.levels) {
          const scene = new Scene();
          scene.fromJSON(lvl.scene);
          expect(scene.getAll().length).toBeGreaterThan(0);
        }
      } else {
        expect(typeof tut.createCustomGame).toBe('function');
      }
    }
  });

  it('runs br-battle-royale match cycle to VICTORY ROYALE! when all bots are defeated', () => {
    const tut = TUTORIAL_SCENES.find((t) => t.id === 'br-battle-royale')!;
    const scene = new Scene();
    scene.fromJSON(tut.createSceneJSON!());

    const sound = new SoundManager();
    sound.setMuted(true);
    let hud: HudState = { phase: 'playing', score: 0, timeLeft: 0, message: '' };
    const ctx: GameContext = {
      scene,
      input: new InputManager(),
      particles: new ParticleSystem(),
      sound,
      setHud: (p) => {
        hud = { ...hud, ...p };
      },
      getHud: () => ({ ...hud }),
      shakeCamera: () => {},
      setCameraTarget: () => {},
      setCameraMode: () => {},
      getCameraYaw: () => 0,
      getVariable: (n) => scene.getVariable(n),
      setVariable: (n, v) => scene.setVariable(n, v),
      loadLevel: () => false,
      recordHistory: () => {},
      raycast: (o, d, opts) => raycastScene(scene, o, d, opts),
    };

    const behaviors = new BehaviorSystem();
    behaviors.update(ctx, 1 / 60, []);
    expect(scene.getVariable('alive_count')).toBe(4);
    expect(scene.getVariable('elim_count')).toBe(0);

    for (const bot of scene.findByTag('enemy')) {
      scene.remove(bot.id);
    }
    behaviors.update(ctx, 1 / 60, []);
    expect(scene.getVariable('alive_count')).toBe(1);
    expect(scene.getVariable('elim_count')).toBe(3);
    expect(hud.phase).toBe('clear');
    expect(hud.message).toBe('VICTORY ROYALE!');
  });

  it('runs native-blockacraft adventure script, tracks zone/skeletons, and handles KeyE sword combat', () => {
    const tut = TUTORIAL_SCENES.find((t) => t.id === 'native-blockacraft')!;
    const scene = new Scene();
    scene.fromJSON(tut.createSceneJSON!());

    const sound = new SoundManager();
    sound.setMuted(true);
    const input = new InputManager();
    let hud: HudState = { phase: 'playing', score: 0, timeLeft: 0, message: '' };
    const ctx: GameContext = {
      scene,
      input,
      particles: new ParticleSystem(),
      sound,
      setHud: (p) => {
        hud = { ...hud, ...p };
      },
      getHud: () => ({ ...hud }),
      shakeCamera: () => {},
      setCameraTarget: () => {},
      setCameraMode: () => {},
      getCameraYaw: () => 0,
      getVariable: (n) => scene.getVariable(n),
      setVariable: (n, v) => scene.setVariable(n, v),
      loadLevel: () => false,
      recordHistory: () => {},
      raycast: (o, d, opts) => raycastScene(scene, o, d, opts),
    };

    const behaviors = new BehaviorSystem();
    behaviors.update(ctx, 1 / 60, []);
    expect(scene.getVariable('skeletons_left')).toBe(6);
    expect(hud.message).toContain('ブロッカタウン');

    // Place player right in front of a skeleton and trigger KeyE sword slash
    const player = scene.findOneByTag('player')!;
    const target = scene.findByTag('enemy')[0];
    const startHp = (target.components.health as { hp: number }).hp;
    player.transform.x = target.transform.x;
    player.transform.y = target.transform.y;
    player.transform.z = target.transform.z + 2.5;
    input.setVirtualKey('KeyE', true);
    behaviors.update(ctx, 1 / 60, []);
    input.setVirtualKey('KeyE', false);
    input.endFrame();

    const afterHp = (target.components.health as { hp: number }).hp;
    expect(afterHp).toBeLessThan(startHp);
  });
});
