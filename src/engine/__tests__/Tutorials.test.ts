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

  it('validates all 24 tutorials follow STEP 1-4 roadmap and build valid scenes with valid Python scripts', () => {
    expect(TUTORIAL_SCENES).toHaveLength(24);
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
        if (tut.id === 'br-shooting-range') {
          expect(scene.findOneByTag('player')).toBeDefined();
          const targets = scene.findByTag('target');
          expect(targets.length).toBeGreaterThanOrEqual(5);
          expect(targets.every((t) => Boolean(t.components.health))).toBe(true);
        }
        if (tut.id === 'native-blockacraft') {
          expect(scene.findByTag('voxel').length).toBeGreaterThanOrEqual(1000);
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
});
