import { beforeAll, describe, expect, it } from 'vitest';
import { createBlockaOdysseyScene, ODYSSEY_PLAYER_SCRIPT } from '../../games/scenes/OdysseyKingdomScene';
import { SoundManager } from '../audio/SoundManager';
import { BehaviorSystem } from '../core/Behaviors';
import { buildCharacterRig, CHARACTER_PRESETS } from '../core/CharacterModel';
import { createEntity } from '../core/Entity';
import type { GameContext, HudState } from '../core/GameContext';
import { InputManager } from '../core/InputManager';
import { Scene } from '../core/Scene';
import { preloadPythonRuntime, validatePythonSyntax } from '../core/ScriptRuntime';
import { ParticleSystem } from '../fx/ParticleSystem';
import { raycastScene } from '../physics/Raycast';
import type { CameraPose } from '../renderer/IRenderer';
import { buildVisualPresetRig, VISUAL_PRESET_CATALOG } from '../renderer/VisualPresetRegistry';

function makeOdysseyTestContext(scene: Scene): {
  ctx: GameContext;
  input: InputManager;
  getHud: () => HudState;
  getLastCameraPose: () => CameraPose | null | undefined;
} {
  const sound = new SoundManager();
  sound.setMuted(true);
  const input = new InputManager();
  let hud: HudState = { phase: 'playing', score: 0, timeLeft: 0, message: '' };
  let lastCameraPose: CameraPose | null | undefined = undefined;

  const ctx: GameContext = {
    scene,
    input,
    particles: new ParticleSystem(),
    sound,
    setHud: (patch) => {
      hud = { ...hud, ...patch };
    },
    getHud: () => ({ ...hud }),
    shakeCamera: () => {},
    setCameraTarget: () => {},
    setCameraMode: () => {},
    setCameraPose: (pose) => {
      lastCameraPose = pose;
    },
    getCameraYaw: () => 0,
    getVariable: (name) => scene.getVariable(name),
    setVariable: (name, value) => scene.setVariable(name, value),
    loadLevel: () => false,
    recordHistory: () => {},
    raycast: (origin, dir, opts) => raycastScene(scene, origin, dir, opts),
  };

  return {
    ctx,
    input,
    getHud: () => ({ ...hud }),
    getLastCameraPose: () => lastCameraPose,
  };
}

describe('Blocka Odyssey flagship sample', () => {
  beforeAll(async () => {
    await preloadPythonRuntime();
  });

  it('registers all 7 custom Odyssey 3D visual presets and builds valid Three.js rigs', () => {
    const expectedIds = [
      'odyssey_airship',
      'power_moon',
      'cappy_hat',
      'warp_pipe',
      'question_block',
      'bouncy_frog',
      'purple_coin',
    ] as const;

    const catalogIds = new Set(VISUAL_PRESET_CATALOG.map((item) => item.id));
    for (const id of expectedIds) {
      expect(catalogIds.has(id), `missing visual preset ${id}`).toBe(true);
      const entity = createEntity({
        name: id,
        renderable: { type: 'box3d', visualPreset: id },
      });
      const rig = buildVisualPresetRig(entity);
      expect(rig).not.toBeNull();
      expect(rig!.group.children.length).toBeGreaterThan(0);
    }
  });

  it('has valid Python syntax, 3-head-tall Mario-style chibi player rig, 6 Power Moons, and HUD widgets', () => {
    expect(validatePythonSyntax(ODYSSEY_PLAYER_SCRIPT).valid).toBe(true);
    expect(CHARACTER_PRESETS.some((p) => p.id === 'odyssey_plumber')).toBe(true);

    const scene = new Scene();
    scene.fromJSON(createBlockaOdysseyScene());

    const player = scene.get('ody_player')!;
    expect(player).toBeDefined();
    expect(player.renderable.character?.proportions).toBe('chibi');
    const chibiRig = buildCharacterRig(player.renderable.character);
    expect(chibiRig.root.children.length).toBeGreaterThan(0);
    expect(chibiRig.headPivot.children.length).toBeGreaterThanOrEqual(4);
    let headVertices = 0;
    chibiRig.headPivot.traverse((obj) => {
      if ('geometry' in obj && obj.geometry && typeof obj.geometry === 'object') {
        const geo = obj.geometry as { attributes?: { position?: { count?: number } } };
        headVertices += geo.attributes?.position?.count ?? 0;
      }
    });
    expect(headVertices).toBeGreaterThan(500);

    expect(scene.get('ody_ship')).toBeDefined();
    expect(scene.get('ody_cappy')).toBeDefined();
    expect(scene.get('ody_frog')).toBeDefined();
    expect(scene.get('ody_gp_switch')).toBeDefined();
    expect(scene.get('ody_pipe_2d_in')).toBeDefined();
    expect(scene.get('ody_pipe_2d_out')).toBeDefined();
    expect(scene.findByTag('moon')).toHaveLength(6);
    expect(scene.findByTag('qblock').length).toBeGreaterThanOrEqual(3);
    expect(scene.findByTag('purple_coin').length).toBeGreaterThanOrEqual(8);
    expect(scene.getUIWidgets().some((w) => w.type === 'minimap' && w.minimapMode === 'radar')).toBe(
      true
    );
  });

  it('places a close behind-the-back 3D camera that calmly follows behind the player without sudden dizzying spins', () => {
    const scene = new Scene();
    scene.fromJSON(createBlockaOdysseyScene());
    const { ctx, input, getLastCameraPose } = makeOdysseyTestContext(scene);
    const behaviors = new BehaviorSystem();

    const player = scene.get('ody_player')!;
    player.grounded = true;

    // Frame 1: camera starts close behind player (+Z since player faces -Z)
    behaviors.update(ctx, 1 / 60, []);
    input.endFrame();
    const initialPose = getLastCameraPose();
    expect(initialPose).toBeDefined();
    expect(initialPose).not.toBeNull();
    const initDist = Math.hypot(
      initialPose!.x - player.transform.x,
      initialPose!.z - player.transform.z
    );
    expect(initDist).toBeGreaterThan(7.5);
    expect(initDist).toBeLessThan(9.2);
    expect(initialPose!.z).toBeGreaterThan(player.transform.z);

    // Hold D (turn/move right) for 60 frames (1s): camera smoothly glides behind (-X) with gentle capped angular speed
    input.setVirtualKey('KeyD', true);
    let prevAngle = Math.atan2(
      initialPose!.x - player.transform.x,
      initialPose!.z - player.transform.z
    );
    let maxStepAngle = 0;
    for (let i = 0; i < 60; i++) {
      behaviors.update(ctx, 1 / 60, []);
      input.endFrame();
      const pose = getLastCameraPose()!;
      const curAngle = Math.atan2(pose.x - player.transform.x, pose.z - player.transform.z);
      let step = curAngle - prevAngle;
      while (step > Math.PI) step -= Math.PI * 2;
      while (step < -Math.PI) step += Math.PI * 2;
      maxStepAngle = Math.max(maxStepAngle, Math.abs(step));
      prevAngle = curAngle;
    }
    input.setVirtualKey('KeyD', false);
    input.endFrame();

    const turnedPose = getLastCameraPose();
    expect(turnedPose).not.toBeNull();
    // Camera follows smoothly behind on the -X side looking right (+X)
    expect(turnedPose!.x).toBeLessThan(player.transform.x - 2.0);
    expect(turnedPose!.lookAtX).toBeGreaterThan(player.transform.x);
    // Angular speed per 60Hz tick stays calm (<= ~1.5 deg/frame, never dizzying!)
    expect(maxStepAngle).toBeLessThan(0.03);
    // FOV stays steady during regular play
    expect(turnedPose!.fov).toBeCloseTo(52, 1);
  });

  it('runs Cappy throw, ? block Moon reveal, Frog Capture super jump, 2D Pipe wall mode, Ground Pound switch, and Airship victory', () => {
    const scene = new Scene();
    scene.fromJSON(createBlockaOdysseyScene());
    const { ctx, input, getHud, getLastCameraPose } = makeOdysseyTestContext(scene);
    const behaviors = new BehaviorSystem();

    const player = scene.get('ody_player')!;
    const cappy = scene.get('ody_cappy')!;
    const qblock2 = scene.get('ody_qblock_2')!;
    const moon1 = scene.get('ody_moon_1')!;
    const frog = scene.get('ody_frog')!;
    const gpSwitch = scene.get('ody_gp_switch')!;
    const moon5 = scene.get('ody_moon_5')!;
    const pipeIn = scene.get('ody_pipe_2d_in')!;
    const ship = scene.get('ody_ship')!;

    // Frame 1: on_start runs and hides Cappy
    player.grounded = true;
    behaviors.update(ctx, 1 / 60, []);
    input.endFrame();
    expect(cappy.renderable.visible).toBe(false);
    expect(moon1.renderable.visible).toBe(false);

    // 1. Throw Cappy into ? Block #2 -> reveals Moon #1
    player.transform.x = qblock2.transform.x;
    player.transform.y = qblock2.transform.y - 0.35;
    player.transform.z = qblock2.transform.z - 2.0;
    player.transform.rotationY = 0; // faces +Z toward qblock2
    input.setVirtualKey('KeyE', true);
    behaviors.update(ctx, 1 / 60, []);
    input.setVirtualKey('KeyE', false);
    input.endFrame();
    expect(cappy.renderable.visible).toBe(true);

    for (let i = 0; i < 6; i++) {
      behaviors.update(ctx, 1 / 60, []);
      input.endFrame();
    }
    expect(moon1.renderable.visible).toBe(true);

    // 2. Throw Cappy at Bouncy Frog -> enters Frog Capture & Space gives super jump (vy >= 19)
    // First recall Cappy by letting time pass
    for (let i = 0; i < 90; i++) {
      behaviors.update(ctx, 1 / 60, []);
      input.endFrame();
    }
    player.transform.x = frog.transform.x;
    player.transform.y = frog.transform.y - 0.3;
    player.transform.z = frog.transform.z - 2.2;
    player.transform.rotationY = 0;
    player.grounded = true;
    input.setVirtualKey('KeyE', true);
    behaviors.update(ctx, 1 / 60, []);
    input.setVirtualKey('KeyE', false);
    input.endFrame();
    for (let i = 0; i < 6; i++) {
      behaviors.update(ctx, 1 / 60, []);
      input.endFrame();
    }
    expect(String(scene.getVariable('odyssey_mode'))).toContain('カエル変身中');

    player.grounded = true;
    input.setVirtualKey('Space', true);
    behaviors.update(ctx, 1 / 60, []);
    input.setVirtualKey('Space', false);
    input.endFrame();
    expect(player.vy).toBeGreaterThanOrEqual(19.5);

    // Release Frog Capture with Q
    input.setVirtualKey('KeyQ', true);
    behaviors.update(ctx, 1 / 60, []);
    input.setVirtualKey('KeyQ', false);
    input.endFrame();
    expect(String(scene.getVariable('odyssey_mode'))).not.toContain('カエル変身中');

    // 3. Ground Pound onto Fortress Switch -> reveals Moon #5
    expect(moon5.renderable.visible).toBe(false);
    player.transform.x = gpSwitch.transform.x;
    player.transform.y = gpSwitch.transform.y + 1.8;
    player.transform.z = gpSwitch.transform.z;
    player.grounded = false;
    behaviors.update(ctx, 1 / 60, []);
    input.endFrame();
    input.setVirtualKey('ShiftLeft', true);
    behaviors.update(ctx, 1 / 60, []);
    input.setVirtualKey('ShiftLeft', false);
    input.endFrame();
    // Advance past stall (0.14s) into slam phase
    for (let i = 0; i < 12; i++) {
      behaviors.update(ctx, 1 / 60, []);
      input.endFrame();
    }
    // Land on the switch
    player.transform.y = gpSwitch.transform.y + 0.9;
    player.grounded = true;
    behaviors.update(ctx, 1 / 60, []);
    input.endFrame();
    expect(moon5.renderable.visible).toBe(true);

    // 4. Touch 2D Retro Wall Entry Pipe -> locks 2D side-scroll camera & mode
    player.transform.x = pipeIn.transform.x;
    player.transform.y = pipeIn.transform.y;
    player.transform.z = pipeIn.transform.z;
    behaviors.update(ctx, 1 / 60, []);
    input.endFrame();
    expect(String(scene.getVariable('odyssey_mode'))).toContain('2D壁画モード');
    behaviors.update(ctx, 1 / 60, []);
    input.endFrame();
    const pose2d = getLastCameraPose();
    expect(pose2d).not.toBeNull();
    expect(pose2d).toBeDefined();
    expect(pose2d!.z).toBeCloseTo(-16.5, 1);

    // Exit 2D mode via Q after cooldown
    for (let i = 0; i < 80; i++) {
      behaviors.update(ctx, 1 / 60, []);
      input.endFrame();
    }
    input.setVirtualKey('KeyQ', true);
    behaviors.update(ctx, 1 / 60, []);
    input.setVirtualKey('KeyQ', false);
    input.endFrame();
    expect(getLastCameraPose()).toBeNull();

    // 5. Collect 4 Power Moons and return to Odyssey Airship -> Stage Clear!
    const visibleMoons = scene.findByTag('moon').filter((m) => m.renderable.visible);
    expect(visibleMoons.length).toBeGreaterThanOrEqual(4);
    for (const moon of visibleMoons.slice(0, 4)) {
      player.transform.x = moon.transform.x;
      player.transform.y = moon.transform.y;
      player.transform.z = moon.transform.z;
      behaviors.update(ctx, 1 / 60, []);
      input.endFrame();
    }
    expect(Number(scene.getVariable('moons'))).toBeGreaterThanOrEqual(4);

    player.transform.x = ship.transform.x;
    player.transform.y = ship.transform.y + 1.0;
    player.transform.z = ship.transform.z;
    behaviors.update(ctx, 1 / 60, []);
    input.endFrame();

    expect(getHud().phase).toBe('clear');
    expect(getHud().message).toContain('ODYSSEY CLEAR');
    // Phase 3: キャッピー通信・出航オーラ＆光柱・リザルトランク永続ペイロード確認
    expect(String(scene.getVariable('clarity_game_id'))).toBe('blocka-odyssey');
    expect(String(scene.getVariable('clarity_result') ?? '')).toContain('"rank"');
    expect(scene.get('ody_ship_aura')?.renderable.visible).toBe(true);
    expect(scene.get('ody_ship_beacon')?.renderable.visible).toBe(true);
    const dlg = JSON.parse(String(scene.getVariable('clarity_dialogue') ?? '{}')) as {
      lines?: Array<{ speaker?: string }>;
    };
    expect(dlg.lines?.[0]?.speaker).toBe('キャッピー');
  });
});
