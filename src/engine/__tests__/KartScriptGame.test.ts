import { beforeAll, describe, expect, it } from 'vitest';
import { SoundManager } from '../audio/SoundManager';
import type { GameContext, HudState } from '../core/GameContext';
import { InputManager } from '../core/InputManager';
import { Scene } from '../core/Scene';
import { preloadPythonRuntime } from '../core/ScriptRuntime';
import { ParticleSystem } from '../fx/ParticleSystem';
import { stepPhysics } from '../physics/Collision';
import { raycastScene } from '../physics/Raycast';
import { BehaviorSystem } from '../core/Behaviors';
import { createEntity } from '../core/Entity';
import { buildSplineRoadMesh, disposeSplineRoadRig } from '../renderer/SplineRoadMesh';
import { getAssetById } from '../../games/AssetCatalog';
import { createKartGrandPrixScene, KartSampleGame } from '../../games/KartSampleGame';

function createKartTestContext(): {
  ctx: GameContext;
  press: (code: string) => void;
  release: (code: string) => void;
} {
  const scene = new Scene();
  const keysDown = new Set<string>();
  const keysPressed = new Set<string>();
  const keysReleased = new Set<string>();
  const input = {
    isDown: (code: string) => keysDown.has(code),
    isAnyDown: (codes: readonly string[]) => codes.some((c) => keysDown.has(c)),
    wasPressed: (code: string) => keysPressed.has(code),
    wasAnyPressed: (codes: readonly string[]) => codes.some((c) => keysPressed.has(c)),
    wasReleased: (code: string) => keysReleased.has(code),
    attach: () => {},
    detach: () => {},
    endFrame: () => {
      keysPressed.clear();
      keysReleased.clear();
    },
    reset: () => {
      keysDown.clear();
      keysPressed.clear();
      keysReleased.clear();
    },
  } as unknown as InputManager;
  const particles = new ParticleSystem();
  const sound = new SoundManager();
  let hud: HudState = { phase: 'playing', score: 0, timeLeft: 0, message: '' };

  const ctx: GameContext = {
    scene,
    input,
    particles,
    sound,
    setHud: (partial) => {
      hud = { ...hud, ...partial };
    },
    getHud: () => hud,
    shakeCamera: () => {},
    setCameraTarget: () => {},
    setCameraPose: () => {},
    setCameraMode: () => {},
    getCameraYaw: () => 0,
    getVariable: (name) => scene.getVariable(name),
    setVariable: (name, value) => scene.setVariable(name, value),
    loadLevel: () => false,
    recordHistory: () => {},
    raycast: (origin, dir, opts) => raycastScene(scene, origin, dir, opts),
  };

  return {
    ctx,
    press: (code: string) => {
      if (!keysDown.has(code)) keysPressed.add(code);
      keysDown.add(code);
    },
    release: (code: string) => {
      if (keysDown.has(code)) {
        keysDown.delete(code);
        keysReleased.add(code);
      }
    },
  };
}

describe('Blocka Kart GP (generic Script + SplinePath + Minimap)', () => {
  beforeAll(async () => {
    await preloadPythonRuntime();
  });

  it('builds a valid SceneJSON with KartRaceController script, 12 karts, and a minimap widget', () => {
    const json = createKartGrandPrixScene();
    const controller = json.entities.find((e) => e.name === 'KartRaceController');
    expect(controller).toBeDefined();
    expect(controller?.components?.script?.enabled).toBe(true);
    expect(controller?.components?.script?.code).toContain('on_update');

    const players = json.entities.filter((e) => e.tag === 'player');
    const aiKarts = json.entities.filter((e) => e.tag === 'ai_kart');
    expect(players).toHaveLength(1);
    expect(aiKarts).toHaveLength(11);

    const minimap = json.uiWidgets?.find((w) => w.type === 'minimap');
    expect(minimap).toBeDefined();
    expect(minimap?.trackTag).toBe('road');
    expect(minimap?.playerTag).toBe('player');
    expect(minimap?.markerTag).toBe('ai_kart');
    expect(json.variables?.kart_lap).toBe('LAP 1 / 3');

    const road = json.entities.find((e) => e.name === 'GrandPrixTrack');
    expect(road?.renderable.type).toBe('splineRoad3d');
    expect(road?.renderable.splineRoad?.controlPoints.length).toBeGreaterThan(8);

    // 昼の街＆郊外シーナリーが配置されていること
    expect(json.entities.filter((e) => e.tag === 'terrain').length).toBeGreaterThan(5);
    expect(json.entities.filter((e) => e.tag === 'building').length).toBeGreaterThan(10);
    expect(json.entities.filter((e) => e.tag === 'nature').length).toBeGreaterThan(10);

    // SplineRoadMesh が有効な頂点・UV・法線を持つ連続メッシュを生成＆破棄できること
    const rig = buildSplineRoadMesh(road!.renderable.splineRoad!, { entityId: road!.id });
    expect(rig.group.children.length).toBeGreaterThanOrEqual(2);
    rig.group.traverse((child) => {
      expect(child.userData.entityId).toBe(road!.id);
    });
    disposeSplineRoadRig(rig);
  });

  it('runs countdown, driving, and drifting through generic BehaviorSystem without script errors', () => {
    const game = new KartSampleGame();
    const { ctx, press, release } = createKartTestContext();

    game.init(ctx);
    const controller = ctx.scene.getAll().find((e) => e.name === 'KartRaceController');
    const player = ctx.scene.getAll().find((e) => e.tag === 'player');
    expect(controller).toBeDefined();
    expect(player).toBeDefined();

    const startX = player!.transform.x;
    const startZ = player!.transform.z;

    // カウントダウン中〜スタート直後
    for (let i = 0; i < 240; i++) {
      if (i > 120) {
        press('KeyW');
      }
      if (i > 200 && i < 225) {
        press('Space');
        press('KeyD');
      } else {
        release('Space');
        release('KeyD');
      }
      const cols = stepPhysics(ctx.scene.getAll(), 1 / 60);
      game.update(ctx, 1 / 60, cols);
      ctx.input.endFrame();
    }

    expect(controller?.components.script.lastError).toBeUndefined();
    const movedDist = Math.hypot(player!.transform.x - startX, player!.transform.z - startZ);
    expect(movedDist).toBeGreaterThan(2);
    expect(String(ctx.getVariable('kart_lap'))).toContain('LAP');

    game.onRestart(ctx);
    expect(controller?.components.script.lastError).toBeUndefined();
  });

  it('drives a kart assembled purely from AssetCatalog (race_track + race_kart) with zero script errors', () => {
    const { ctx, press, release } = createKartTestContext();
    const behaviors = new BehaviorSystem();

    const trackOpts = getAssetById('race_track')!.buildEntities(0, 0, 0);
    const kartOpts = getAssetById('race_kart')!.buildEntities(0, 0, 36);
    for (const opt of [...trackOpts, ...kartOpts]) {
      ctx.scene.add(createEntity(opt));
    }

    const kart = ctx.scene.findOneByTag('player')!;
    const startX = kart.transform.x;
    const startZ = kart.transform.z;

    for (let i = 0; i < 120; i++) {
      press('KeyW');
      if (i > 60 && i < 90) {
        press('Space');
        press('KeyD');
      } else {
        release('Space');
        release('KeyD');
      }
      const cols = stepPhysics(ctx.scene.getAll(), 1 / 60);
      behaviors.update(ctx, 1 / 60, cols);
      ctx.input.endFrame();
    }

    expect((kart.components.script as { lastError?: string }).lastError).toBeUndefined();
    const moved = Math.hypot(kart.transform.x - startX, kart.transform.z - startZ);
    expect(moved).toBeGreaterThan(3);
    expect(String(ctx.getVariable('kart_speed'))).toContain('km/h');
  });
});
