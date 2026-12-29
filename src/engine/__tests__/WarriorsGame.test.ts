import { beforeAll, describe, expect, it } from 'vitest';
import { createBlockaWarriorsScene } from '../../games/scenes/BlockaWarriorsScene';
import { SandboxGame } from '../../games/SandboxGame';
import {
  GameEngine,
  SimpleAABBPhysics,
  diagnoseScene,
  preloadPythonRuntime,
  type IRenderer,
} from '../index';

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
    isBloomEnabled: () => false,
    setDebugCollidersVisible: () => {},
    isDebugCollidersVisible: () => false,
    getRenderStats: () => ({ fps: 60, drawCalls: 0, triangles: 0, geometries: 0 }),
    captureViewport: () => null,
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

function stepFrames(engine: GameEngine, count: number): void {
  for (let i = 0; i < count; i++) {
    engine.stepOneFrame();
  }
}

function tapKey(engine: GameEngine, key: string, holdFrames = 2, waitFrames = 14): void {
  engine.input.setVirtualKey(key, true);
  stepFrames(engine, holdFrames);
  engine.input.setVirtualKey(key, false);
  stepFrames(engine, waitFrames);
}

describe('Blocka Warriors (Hyrule Warriors-inspired flagship sample)', () => {
  beforeAll(async () => {
    await preloadPythonRuntime();
  });

  it('passes schema/AST diagnostics and includes chibi units, battlefield scenery, 36+ mobs, and live minimap HUD', () => {
    const sceneJson = createBlockaWarriorsScene();
    const diag = diagnoseScene(sceneJson, { checkPythonSafety: true });
    expect(diag.valid, JSON.stringify(diag.errors)).toBe(true);
    expect(diag.errors).toHaveLength(0);

    const mobs = sceneJson.entities.filter((e) => e.id.startsWith('warriors_mob_'));
    const rocks = sceneJson.entities.filter((e) => e.id.startsWith('warriors_rock_'));
    const trees = sceneJson.entities.filter((e) => e.id.startsWith('warriors_tree_'));
    const grass = sceneJson.entities.filter((e) => e.id.startsWith('warriors_grass_'));
    const houses = sceneJson.entities.filter(
      (e) => e.id.startsWith('warriors_house_') || e.id.startsWith('warriors_villa_')
    );
    const chibiChars = sceneJson.entities.filter(
      (e) => e.renderable.type === 'character3d' && e.renderable.character?.proportions === 'chibi'
    );

    expect(mobs.length).toBeGreaterThanOrEqual(36);
    expect(rocks.length).toBeGreaterThanOrEqual(12);
    expect(trees.length).toBeGreaterThanOrEqual(20);
    expect(grass.length).toBeGreaterThanOrEqual(20);
    expect(houses.length).toBeGreaterThanOrEqual(6);
    expect(chibiChars.length).toBeGreaterThanOrEqual(40);
    expect(sceneJson.uiWidgets?.some((w) => w.type === 'minimap')).toBe(true);
    expect(sceneJson.environment?.bgmPreset).toBe('hyrule_field');
  });

  it('runs crowd combos, Musou special, keep captures with sunset transition, Weak Point Smash, and boss victory with zero script errors', () => {
    const engine = new GameEngine({
      container: {} as HTMLElement,
      renderer: createMockRenderer(),
      physics: new SimpleAABBPhysics(),
      game: new SandboxGame(),
      fixedTimeStep: 1 / 60,
    });
    engine.setMuted(true);
    engine.scene.fromJSON(createBlockaWarriorsScene());

    const assertZeroScriptErrors = () => {
      const errorLogs = engine.getConsoleLogs().filter((l) => l.level === 'error');
      expect(errorLogs.map((l) => l.message), 'Console error logs').toEqual([]);
      for (const ent of engine.scene.getAll()) {
        const sc = ent.components?.script as { lastError?: string } | undefined;
        expect(sc?.lastError ?? '', `Script error on ${ent.name}`).toBe('');
      }
    };

    try {
      engine.play();
      stepFrames(engine, 5);

      expect(engine.scene.getVariable('ko_count')).toBe('0 KO');
      expect(engine.scene.getVariable('musou_gauge')).toBe(35);
      expect(engine.scene.getVariable('ally_base_hp')).toBe(100);

      const hero = engine.scene.get('warriors_hero')!;
      expect(hero).toBeDefined();

      // 1. 中央前線の雑魚群へ飛び込んで通常(J)＆強攻撃(K)で複数撃破
      hero.transform.x = 0;
      hero.transform.z = 10;
      hero.transform.y = 1.2;
      stepFrames(engine, 4);

      for (let i = 0; i < 6; i++) {
        tapKey(engine, i % 2 === 0 ? 'KeyJ' : 'KeyK', 2, 24);
      }

      assertZeroScriptErrors();
      const koAfterCrowd = parseInt(String(engine.scene.getVariable('ko_count') ?? '0'), 10);
      expect(koAfterCrowd).toBeGreaterThan(0);
      expect(engine.getHud().score).toBeGreaterThan(0);
      expect(Number(engine.scene.getVariable('musou_gauge'))).toBeGreaterThan(35);

      // 2. 無双ゲージを100まで溜めて無双乱舞(Q)を発動
      for (let i = 0; i < 18 && Number(engine.scene.getVariable('musou_gauge')) < 100; i++) {
        hero.transform.x = -34;
        hero.transform.z = 4;
        tapKey(engine, 'KeyK', 2, 25);
        if (Number(engine.scene.getVariable('musou_gauge')) < 100) {
          hero.transform.x = 34;
          hero.transform.z = -4;
          tapKey(engine, 'KeyK', 2, 25);
        }
      }
      // 念のため雑魚群の中心で100%へ到達していなくても、もう1ウェーブ叩き込む
      let musouActivated = false;
      for (let attempt = 0; attempt < 25; attempt++) {
        if (Number(engine.scene.getVariable('musou_gauge')) >= 100) {
          tapKey(engine, 'KeyQ', 2, 30);
          musouActivated = true;
          break;
        }
        tapKey(engine, 'KeyK', 2, 26);
      }
      expect(musouActivated).toBe(true);
      expect(Number(engine.scene.getVariable('musou_gauge'))).toBeLessThan(100);
      expect(String(engine.scene.getVariable('battle_log'))).toContain('無双乱舞');

      // 3. 西砦兵長・東砦兵長でウィークポイント露出→スマッシュ＆2砦制圧・封印解除・夕景遷移を確認
      const capWest = engine.scene.get('warriors_cap_west');
      const capEast = engine.scene.get('warriors_cap_east');

      // まず西砦兵長へ接近して WP 露出を観測
      let sawWpExposed = false;
      let sawSmashLog = false;
      const trySmashTarget = (target: { transform: { x: number; z: number } }) => {
        for (let k = 0; k < 5; k++) {
          hero.transform.x = target.transform.x;
          hero.transform.z = target.transform.z + 2.5;
          tapKey(engine, 'KeyK', 2, 25);
          if (String(engine.scene.getVariable('battle_log')).includes('スマッシュ')) {
            sawSmashLog = true;
            return true;
          }
        }
        return false;
      };
      if (capWest && capWest.renderable.visible) {
        hero.transform.x = capWest.transform.x;
        hero.transform.z = capWest.transform.z + 3.2;
        for (let step = 0; step < 30; step++) {
          stepFrames(engine, 12);
          const wpHud = String(engine.scene.getVariable('boss_wp_hud') ?? '');
          if (wpHud.includes('WP露出')) {
            sawWpExposed = true;
            trySmashTarget(capWest);
            break;
          }
        }
      }

      // もし西砦兵長が上の強攻撃で既に倒れていた場合は東砦兵長で WP 露出を確認
      if (!sawWpExposed && capEast && capEast.renderable.visible) {
        hero.transform.x = capEast.transform.x;
        hero.transform.z = capEast.transform.z + 3.2;
        for (let step = 0; step < 30; step++) {
          stepFrames(engine, 12);
          const wpHud = String(engine.scene.getVariable('boss_wp_hud') ?? '');
          if (wpHud.includes('WP露出')) {
            sawWpExposed = true;
            trySmashTarget(capEast);
            break;
          }
        }
      }

      // 西・東の砦を両方制圧するまで各兵長を攻撃
      for (const capId of ['warriors_cap_west', 'warriors_cap_east']) {
        const cap = engine.scene.get(capId);
        if (!cap) continue;
        for (let i = 0; i < 16 && cap.renderable.visible; i++) {
          hero.transform.x = cap.transform.x;
          hero.transform.z = cap.transform.z + 2.8;
          tapKey(engine, 'KeyK', 2, 25);
        }
      }

      expect(String(engine.scene.getVariable('keeps_hud'))).toContain('2/2');
      const seal = engine.scene.get('warriors_boss_seal');
      expect(seal?.renderable.visible).toBe(false);
      expect(engine.scene.getEnvironment().skyPreset).toBe('sunset');
      const unsealDlg = JSON.parse(String(engine.scene.getVariable('clarity_dialogue') ?? '{}')) as {
        lines?: Array<{ speaker?: string }>;
      };
      expect(unsealDlg.lines?.[0]?.speaker).toContain('魔王将軍');

      // 4. 封印解除された魔王将軍で WP 露出/スマッシュ（未観測なら）＆撃破クリア確認
      const boss = engine.scene.get('warriors_boss')!;
      expect(boss).toBeDefined();
      if (!sawSmashLog) {
        hero.transform.x = boss.transform.x;
        hero.transform.z = boss.transform.z + 3.4;
        for (let step = 0; step < 35; step++) {
          stepFrames(engine, 12);
          if (String(engine.scene.getVariable('boss_wp_hud') ?? '').includes('WP露出')) {
            sawWpExposed = true;
            trySmashTarget(boss);
            break;
          }
        }
      }
      expect(sawWpExposed).toBe(true);
      expect(
        sawSmashLog,
        `log=${String(engine.scene.getVariable('battle_log'))} wp=${String(engine.scene.getVariable('boss_wp_hud'))}`
      ).toBe(true);

      for (let i = 0; i < 30 && engine.getHud().phase === 'playing'; i++) {
        hero.transform.x = boss.transform.x;
        hero.transform.z = boss.transform.z + 2.8;
        tapKey(engine, 'KeyK', 2, 25);
      }

      expect(engine.getHud().phase).toBe('clear');
      // Phase 2: 物語通信・共通 VFX プリセット・リザルトランク永続ペイロード確認
      expect(String(engine.scene.getVariable('clarity_game_id'))).toBe('blocka-warriors');
      const parsedDlg = JSON.parse(String(engine.scene.getVariable('clarity_dialogue') ?? '{}')) as {
        lines?: Array<{ speaker?: string }>;
      };
      expect(parsedDlg.lines?.length).toBeGreaterThanOrEqual(1);
      expect(String(engine.scene.getVariable('clarity_result') ?? '')).toContain('"rank"');
      expect(engine.scene.get('warriors_slash_arc')?.renderable.visualPreset).toBe('slash_arc');
      expect(engine.scene.get('warriors_musou_ring')?.renderable.visualPreset).toBe('shockwave_ring');
      expect(engine.scene.get('warriors_wp_ring')?.renderable.visualPreset).toBe('aura_pillar');
      assertZeroScriptErrors();
    } finally {
      engine.stopPlay();
      engine.dispose();
    }
  });
});
