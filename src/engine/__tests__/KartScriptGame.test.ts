import { beforeAll, describe, expect, it } from 'vitest';
import { SoundManager } from '../audio/SoundManager';
import type { GameContext, HudState } from '../core/GameContext';
import { InputManager } from '../core/InputManager';
import { SplinePath } from '../core/Path';
import { Scene } from '../core/Scene';
import { preloadPythonRuntime } from '../core/ScriptRuntime';
import { ParticleSystem } from '../fx/ParticleSystem';
import { stepPhysics } from '../physics/Collision';
import { raycastScene } from '../physics/Raycast';
import { BehaviorSystem } from '../core/Behaviors';
import { createEntity, type VisualPresetId } from '../core/Entity';
import { buildSplineRoadMesh, disposeSplineRoadRig } from '../renderer/SplineRoadMesh';
import {
  animateVisualPresetRig,
  buildVisualPresetRig,
  disposeVisualPresetRig,
} from '../renderer/KartVisuals';
import { getAssetById } from '../../games/AssetCatalog';
import { createKartGrandPrixScene, KartSampleGame } from '../../games/KartSampleGame';

function createKartTestContext(): {
  ctx: GameContext;
  press: (code: string) => void;
  release: (code: string) => void;
  setAxis: (name: string, value: number) => void;
} {
  const scene = new Scene();
  const keysDown = new Set<string>();
  const keysPressed = new Set<string>();
  const keysReleased = new Set<string>();
  const axes = new Map<string, number>();
  const input = {
    isDown: (code: string) => keysDown.has(code),
    isAnyDown: (codes: readonly string[]) => codes.some((c) => keysDown.has(c)),
    wasPressed: (code: string) => keysPressed.has(code),
    wasAnyPressed: (codes: readonly string[]) => codes.some((c) => keysPressed.has(c)),
    wasReleased: (code: string) => keysReleased.has(code),
    getAxis: (name: string) => axes.get(name) ?? 0,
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
      axes.clear();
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
    setAxis: (name: string, value: number) => {
      const clamped = Math.max(-1, Math.min(1, value));
      if (Math.abs(clamped) < 1e-4) {
        axes.delete(name);
      } else {
        axes.set(name, clamped);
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

  it('projects offset points accurately on tight curves without stalling s', () => {
    const json = createKartGrandPrixScene();
    const road = json.entities.find((e) => e.name === 'GrandPrixTrack')!;
    const cfg = road.renderable.splineRoad!;
    const track = new SplinePath(cfg.controlPoints, {
      closed: cfg.closed ?? true,
      segments: 180,
    });

    // Find tightest curve position on the track
    let minDot = 1;
    let worstS = 0;
    for (let s = 0; s < track.totalLength; s += 2) {
      const a = track.sampleAt(s);
      const b = track.sampleAt(s + 10);
      const dot = a.tx * b.tx + a.tz * b.tz;
      if (dot < minDot) {
        minDot = dot;
        worstS = s;
      }
    }

    for (const expectedLat of [-6, 6]) {
      let prevS = track.normalizeS(worstS - 12);
      for (let step = 0; step < 12; step++) {
        const targetS = track.normalizeS(worstS - 10 + step * 2);
        const pt = track.samplePointOffset(targetS, expectedLat, 0.55);
        const proj = track.projectPosition(pt.x, pt.y, pt.z, prevS);
        expect(Math.abs(proj.lateral - expectedLat)).toBeLessThan(0.8);
        expect(track.wrappedDeltaS(prevS, proj.s)).toBeGreaterThan(0);
        prevS = proj.s;
      }
    }
  });

  it('starts on a straight section with auto_accel enabled and avoids stall or Lakitu recovery', () => {
    const game = new KartSampleGame();
    const { ctx, setAxis } = createKartTestContext();

    game.init(ctx);
    const controller = ctx.scene.getAll().find((e) => e.name === 'KartRaceController');
    const player = ctx.scene.getAll().find((e) => e.tag === 'player')!;
    const startX = player.transform.x;
    const startZ = player.transform.z;

    setAxis('auto_accel', 1);
    let sawStall = false;
    let sawLakitu = false;
    for (let i = 0; i < 360; i++) {
      const cols = stepPhysics(ctx.scene.getAll(), 1 / 60);
      game.update(ctx, 1 / 60, cols);
      ctx.input.endFrame();
      const banner = String(ctx.getVariable('kart_banner') ?? '');
      if (banner.includes('STALL')) sawStall = true;
      if (banner.includes('ジュゲム')) sawLakitu = true;
    }

    expect(controller?.components.script.lastError).toBeUndefined();
    expect(sawStall).toBe(false);
    expect(sawLakitu).toBe(false);
    const movedDist = Math.hypot(player.transform.x - startX, player.transform.z - startZ);
    expect(movedDist).toBeGreaterThan(30);
  });

  it('steers smoothly with analog steer axis and keeps karts contained via full-course guardrails', () => {
    const game = new KartSampleGame();
    const { ctx, setAxis } = createKartTestContext();

    game.init(ctx);
    const controller = ctx.scene.getAll().find((e) => e.name === 'KartRaceController');

    setAxis('auto_accel', 1);
    let sawLakitu = false;
    // Drive through the countdown (90 steps) and hold full left steer past the elevated downhill bridge (60s total)
    const dt = 1 / 30;
    for (let i = 0; i < 1800; i++) {
      setAxis('steer', i >= 90 ? -1.0 : 0.0);
      const cols = stepPhysics(ctx.scene.getAll(), dt);
      game.update(ctx, dt, cols);
      ctx.input.endFrame();
      const banner = String(ctx.getVariable('kart_banner') ?? '');
      if (banner.includes('ジュゲム')) sawLakitu = true;
    }

    expect(controller?.components.script.lastError).toBeUndefined();
    expect(sawLakitu).toBe(false);
  }, 30000);

  it('drives a kart assembled purely from AssetCatalog (race_track + race_kart + race_boost_pad) upright with helmet attached', () => {
    const { ctx, press, release } = createKartTestContext();
    const behaviors = new BehaviorSystem();

    const trackOpts = getAssetById('race_track')!.buildEntities(0, 0, 0);
    const kartOpts = getAssetById('race_kart')!.buildEntities(0, 0, 36);
    const boostOpts = getAssetById('race_boost_pad')!.buildEntities(12.06, 0.09, 34.21);
    boostOpts[0].transform = {
      ...boostOpts[0].transform,
      rotationY: -1.2979,
    };
    for (const opt of [...trackOpts, ...kartOpts, ...boostOpts]) {
      ctx.scene.add(createEntity(opt));
    }

    const kart = ctx.scene.findOneByTag('player')!;
    const helmet = ctx.scene.getAll().find((e) => e.name === 'Driver Helmet')!;
    const startX = kart.transform.x;
    const startZ = kart.transform.z;

    // Euler XYZ 回転行列からローカル +Y (上方向ベクトル) の Y 成分を算出
    const localUpY = (rx: number, ry: number, rz: number): number =>
      Math.cos(rx) * Math.cos(rz) - Math.sin(rx) * Math.sin(ry) * Math.sin(rz);

    let maxSpeedKmh = 0;
    let minUpY = 1;
    let hitSouthHeading = false;

    for (let i = 0; i < 150; i++) {
      press('KeyW');
      if (i >= 45 && i < 90) {
        press('Space');
        press('KeyD');
      } else {
        release('Space');
        release('KeyD');
      }
      const cols = stepPhysics(ctx.scene.getAll(), 1 / 60);
      behaviors.update(ctx, 1 / 60, cols);
      ctx.input.endFrame();

      const upY = localUpY(
        kart.transform.rotationX,
        kart.transform.rotationY,
        kart.transform.rotationZ
      );
      if (upY < minUpY) minUpY = upY;
      if (kart.vz > 1.0) hitSouthHeading = true;

      const kmh = Number.parseInt(String(ctx.getVariable('kart_speed')), 10) || 0;
      if (kmh > maxSpeedKmh) maxSpeedKmh = kmh;
    }

    expect((kart.components.script as { lastError?: string }).lastError).toBeUndefined();
    const moved = Math.hypot(kart.transform.x - startX, kart.transform.z - startZ);
    expect(moved).toBeGreaterThan(3);
    expect(String(ctx.getVariable('kart_speed'))).toContain('km/h');
    // 南向き (+Z) に旋回しても上下反転せず上向き (+Y) を維持すること
    expect(hitSouthHeading).toBe(true);
    expect(minUpY).toBeGreaterThan(0.5);
    // isStatic 親カートに追従して Driver Helmet がカート頭上に留まること
    const helmetDist = Math.hypot(
      helmet.transform.x - kart.transform.x,
      helmet.transform.z - kart.transform.z
    );
    expect(helmetDist).toBeLessThan(0.5);
    expect(helmet.transform.y).toBeGreaterThan(kart.transform.y + 0.4);
    // Boost Pad (12.06, 34.21) またはミニターボで通常最高速 (32 m/s = 115 km/h) を超えること
    expect(maxSpeedKmh).toBeGreaterThan(130);
  });

  it('boosts speed immediately when a race_kart drives over a race_boost_pad', () => {
    const { ctx, press } = createKartTestContext();
    const behaviors = new BehaviorSystem();

    const trackOpts = getAssetById('race_track')!.buildEntities(0, 0, 0);
    const kartOpts = getAssetById('race_kart')!.buildEntities(0, 0, 36);
    const boostOpts = getAssetById('race_boost_pad')!.buildEntities(12.06, 0.09, 34.21);
    boostOpts[0].transform = {
      ...boostOpts[0].transform,
      rotationY: -1.2979,
    };
    for (const opt of [...trackOpts, ...kartOpts, ...boostOpts]) {
      ctx.scene.add(createEntity(opt));
    }

    const kart = ctx.scene.findOneByTag('player')!;
    let maxSpeedKmh = 0;
    for (let i = 0; i < 80; i++) {
      press('KeyW');
      const cols = stepPhysics(ctx.scene.getAll(), 1 / 60);
      behaviors.update(ctx, 1 / 60, cols);
      ctx.input.endFrame();
      const kmh = Number.parseInt(String(ctx.getVariable('kart_speed')), 10) || 0;
      if (kmh > maxSpeedKmh) maxSpeedKmh = kmh;
    }

    expect((kart.components.script as { lastError?: string }).lastError).toBeUndefined();
    // 通常最高速 115 km/h を大きく上回るブースト（44 m/s ≈ 158 km/h）が出ること
    expect(maxSpeedKmh).toBeGreaterThan(150);
  });

  it('keeps all 12 karts strictly aligned with finite transforms throughout the 3s countdown', () => {
    const game = new KartSampleGame();
    const { ctx } = createKartTestContext();

    game.init(ctx);
    const controller = ctx.scene.getAll().find((e) => e.name === 'KartRaceController');
    const karts = ctx.scene.getAll().filter((e) => e.tag === 'player' || e.tag === 'ai_kart');
    expect(karts).toHaveLength(12);

    game.update(ctx, 1 / 60, []);
    ctx.input.endFrame();
    const baseline = karts.map((k) => ({
      name: k.name,
      x: k.transform.x,
      y: k.transform.y,
      z: k.transform.z,
      rx: k.transform.rotationX,
      ry: k.transform.rotationY,
      rz: k.transform.rotationZ,
    }));

    for (let i = 0; i < 160; i++) {
      game.update(ctx, 1 / 60, []);
      ctx.input.endFrame();
    }

    expect(controller?.components.script.lastError).toBeUndefined();
    karts.forEach((k, idx) => {
      const b = baseline[idx];
      expect(Number.isFinite(k.transform.x)).toBe(true);
      expect(Number.isFinite(k.transform.y)).toBe(true);
      expect(Number.isFinite(k.transform.z)).toBe(true);
      expect(Number.isFinite(k.transform.rotationX)).toBe(true);
      expect(Number.isFinite(k.transform.rotationY)).toBe(true);
      expect(Number.isFinite(k.transform.rotationZ)).toBe(true);
      expect(Math.abs(k.transform.x - b.x)).toBeLessThan(1e-4);
      expect(Math.abs(k.transform.y - b.y)).toBeLessThan(1e-4);
      expect(Math.abs(k.transform.z - b.z)).toBeLessThan(1e-4);
      expect(Math.abs(k.transform.rotationX - b.rx)).toBeLessThan(1e-4);
      expect(Math.abs(k.transform.rotationY - b.ry)).toBeLessThan(1e-4);
      expect(Math.abs(k.transform.rotationZ - b.rz)).toBeLessThan(1e-4);
    });
  });

  it('builds and animates all coastal kart visual presets and wooden road fences cleanly', () => {
    const json = createKartGrandPrixScene();
    const road = json.entities.find((e) => e.name === 'GrandPrixTrack');
    expect(road?.renderable.splineRoad?.guardrailStyle).toBe('wood');

    const karts = json.entities.filter((e) => e.tag === 'player' || e.tag === 'ai_kart');
    expect(karts).toHaveLength(12);
    expect(karts.every((k) => k.renderable.visualPreset === 'racing_kart')).toBe(true);

    expect(json.entities.some((e) => e.tag === 'water' && e.name === 'MediterraneanSea')).toBe(true);
    expect(json.entities.some((e) => e.renderable.visualPreset === 'checkered_arch')).toBe(true);
    expect(json.entities.some((e) => e.renderable.visualPreset === 'checkered_line')).toBe(true);
    expect(json.entities.filter((e) => e.renderable.visualPreset === 'rainbow_itembox').length).toBeGreaterThanOrEqual(8);
    expect(json.entities.filter((e) => e.renderable.visualPreset === 'boost_chevron').length).toBeGreaterThanOrEqual(4);
    expect(json.entities.filter((e) => e.renderable.visualPreset === 'palm_tree').length).toBeGreaterThanOrEqual(20);
    expect(json.entities.filter((e) => e.renderable.visualPreset === 'sailboat').length).toBeGreaterThanOrEqual(4);
    expect(json.entities.filter((e) => e.renderable.visualPreset === 'coastal_villa').length).toBeGreaterThanOrEqual(8);
    expect(json.entities.filter((e) => e.renderable.visualPreset === 'coastal_cliff').length).toBeGreaterThanOrEqual(8);
    expect(json.entities.filter((e) => e.renderable.visualPreset === 'spectator').length).toBeGreaterThanOrEqual(6);

    const allPresets: VisualPresetId[] = [
      'racing_kart',
      'rainbow_itembox',
      'checkered_arch',
      'checkered_line',
      'boost_chevron',
      'jump_ramp',
      'palm_tree',
      'sailboat',
      'coastal_villa',
      'coastal_cliff',
      'spectator',
      'gold_coin',
      'banana_peel',
      'green_shell',
      'red_shell',
      'blue_shell',
      'lakitu_cloud',
    ];

    for (const preset of allPresets) {
      const ent = createEntity({
        name: `Test_${preset}`,
        tag: 'prop',
        transform: { x: 1, y: 2, z: 3, width: 2.2, height: 1.5, depth: 3.1 },
        renderable: {
          type: 'box3d',
          color: '#ef4444',
          visualPreset: preset,
          visualAccent: '#f8fafc',
          emissive: '#fb923c',
          emissiveIntensity: 1.2,
        },
      });
      const rig = buildVisualPresetRig(ent);
      expect(rig).not.toBeNull();
      expect(rig!.group.children.length).toBeGreaterThan(0);
      animateVisualPresetRig(rig!, ent, 1.5, 1 / 60);
      disposeVisualPresetRig(rig!);
    }
  });

  it('includes wider track, tunnel, river bridge, Thwomps, Piranha Flowers, and Bullet Bill / Mega / Fire Flower / Lightning items', () => {
    const json = createKartGrandPrixScene();
    const road = json.entities.find((e) => e.name === 'GrandPrixTrack')!;
    expect(road.renderable.splineRoad?.roadWidth).toBeGreaterThanOrEqual(24);

    expect(json.entities.filter((e) => e.tag === 'tunnel').length).toBeGreaterThanOrEqual(20);
    expect(json.entities.some((e) => e.name === 'KartRiverWater')).toBe(true);
    expect(json.entities.filter((e) => e.tag === 'bridge').length).toBeGreaterThanOrEqual(9);
    expect(json.entities.filter((e) => e.name.startsWith('Thwomp_')).length).toBe(3);
    expect(json.entities.filter((e) => e.name.startsWith('PiranhaHead_')).length).toBe(4);

    const controller = json.entities.find((e) => e.name === 'KartRaceController')!;
    const code = controller.components?.script?.code ?? '';
    expect(code).toContain('"bullet_bill"');
    expect(code).toContain('"mega_mushroom"');
    expect(code).toContain('"fire_flower"');
    expect(code).toContain('"lightning"');

    // ドッスンとパックンフラワーがレース中にエラーなく動作すること
    const game = new KartSampleGame();
    const { ctx } = createKartTestContext();
    game.init(ctx);
    const thwomp0 = ctx.scene.getAll().find((e) => e.name === 'Thwomp_0')!;
    const startY = thwomp0.transform.y;
    let thwompMoved = false;
    for (let i = 0; i < 360; i++) {
      const cols = stepPhysics(ctx.scene.getAll(), 1 / 60);
      game.update(ctx, 1 / 60, cols);
      ctx.input.endFrame();
      if (Math.abs(thwomp0.transform.y - startY) > 0.5) {
        thwompMoved = true;
      }
    }
    const runtimeCtrl = ctx.scene.getAll().find((e) => e.name === 'KartRaceController');
    expect(runtimeCtrl?.components.script.lastError).toBeUndefined();
    expect(thwompMoved).toBe(true);
  });
});
