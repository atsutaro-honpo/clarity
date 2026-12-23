import { describe, expect, it } from 'vitest';
import { SoundManager } from '../audio/SoundManager';
import {
  BEHAVIOR_CATALOG,
  BEHAVIOR_PHASE_ORDER,
  BehaviorSystem,
} from '../core/Behaviors';
import { createEntity } from '../core/Entity';
import type { GameContext, HudState } from '../core/GameContext';
import { InputManager } from '../core/InputManager';
import { Scene } from '../core/Scene';
import { ParticleSystem } from '../fx/ParticleSystem';
import { raycastScene } from '../physics/Raycast';
import { ENGINE_NAME, STUDIO_NAME } from '../version';

function makeContext(scene: Scene): GameContext {
  let hud: HudState = { phase: 'playing', score: 0, timeLeft: 0, message: '' };
  return {
    scene,
    input: new InputManager(),
    particles: new ParticleSystem(),
    sound: new SoundManager(),
    setHud: (partial) => {
      hud = { ...hud, ...partial };
    },
    getHud: () => hud,
    shakeCamera: () => {},
    setCameraTarget: () => {},
    setCameraMode: () => {},
    getCameraYaw: () => 0,
    getVariable: (name) => scene.getVariable(name),
    setVariable: (name, value) => scene.setVariable(name, value),
    loadLevel: () => false,
    recordHistory: () => {},
    raycast: (origin, dir, opts) => raycastScene(scene, origin, dir, opts),
  };
}

describe('Phase 1 Foundation (Clarity Engine)', () => {
  it('exposes Clarity Engine / Clarity Studio metadata', () => {
    expect(ENGINE_NAME).toBe('Clarity Engine');
    expect(STUDIO_NAME).toBe('Clarity Studio');
  });

  it('executes registered Behavior plugins in fixed 4-phase order regardless of registration order', () => {
    const order: string[] = [];
    const system = new BehaviorSystem();

    system.registerPlugin({
      key: 'p_cleanup',
      phase: 'damage_cleanup',
      update: () => order.push('damage_cleanup'),
    });
    system.registerPlugin({
      key: 'p_combat',
      phase: 'combat_build',
      update: () => order.push('combat_build'),
    });
    system.registerPlugin({
      key: 'p_move',
      phase: 'movement_physics',
      update: () => order.push('movement_physics'),
    });
    system.registerPlugin({
      key: 'p_input',
      phase: 'input_ai',
      update: () => order.push('input_ai'),
    });

    const scene = new Scene();
    system.update(makeContext(scene), 1 / 60, []);
    expect(order).toEqual([...BEHAVIOR_PHASE_ORDER]);
  });

  it('propagates parent rotation and scale deltas accurately to descendants', () => {
    const scene = new Scene();
    const parent = scene.add(
      createEntity({
        id: 'parent',
        name: 'TurretBase',
        transform: {
          x: 10,
          y: 0,
          z: 0,
          rotationX: 0,
          rotationY: 0,
          rotationZ: 0,
          scaleX: 1,
          scaleY: 1,
          scaleZ: 1,
        },
      })
    );
    const child = scene.add(
      createEntity({
        id: 'child',
        name: 'Barrel',
        parentId: parent.id,
        transform: {
          x: 12,
          y: 1,
          z: 0,
          rotationX: 0,
          rotationY: 0,
          rotationZ: 0,
          scaleX: 1,
          scaleY: 1,
          scaleZ: 1,
        },
      })
    );

    const prev = { ...parent.transform };
    parent.transform.rotationY = Math.PI / 2;
    parent.transform.scaleX = 2;
    parent.transform.scaleY = 2;
    parent.transform.scaleZ = 2;
    scene.propagateParentTransformDelta(parent.id, prev, parent.transform);

    // 相対 (+2, +1, 0) × 2倍 = (+4, +2, 0) を Y 軸 +90° 回転 -> (0, +2, -4)
    expect(child.transform.x).toBeCloseTo(10, 4);
    expect(child.transform.y).toBeCloseTo(2, 4);
    expect(child.transform.z).toBeCloseTo(-4, 4);
    expect(child.transform.rotationY).toBeCloseTo(Math.PI / 2, 4);
    expect(child.transform.scaleX).toBeCloseTo(2, 4);
    expect(child.transform.scaleY).toBeCloseTo(2, 4);
    expect(child.transform.scaleZ).toBeCloseTo(2, 4);
  });

  it('intersects rotated boxes (OBB) accurately for ramps and rotated walls', () => {
    const scene = new Scene();
    // 幅 6, 高さ 3, 厚み 0.5 の壁を Y 軸 90° 回転（実際は Z 軸方向に伸びる薄い壁）
    const wall = scene.add(
      createEntity({
        name: 'RotatedWall',
        tag: 'wall',
        transform: {
          x: 0,
          y: 1.5,
          z: 0,
          rotationX: 0,
          rotationY: Math.PI / 2,
          rotationZ: 0,
          width: 6,
          height: 3,
          depth: 0.5,
        },
        isStatic: true,
      })
    );

    // X 方向から撃つと厚み 0.5 の表面 x=0.25 に当たる（距離 4.75）
    const hitX = raycastScene(scene, { x: 5, y: 1.5, z: 2.0 }, { x: -1, y: 0, z: 0 });
    expect(hitX).not.toBeNull();
    expect(hitX!.entity.id).toBe(wall.id);
    expect(hitX!.distance).toBeCloseTo(4.75, 3);
    expect(hitX!.normal.x).toBeCloseTo(1, 3);

    // 壁の延長線上から外れた場所（x=2.0, z=5 -> -Z方向）は AABB なら誤命中するが OBB なら外れる
    const missX = raycastScene(scene, { x: 2.0, y: 1.5, z: 5 }, { x: 0, y: 0, z: -1 });
    expect(missX).toBeNull();

    // 45° 斜め階段（ramp）へ上からレイキャストすると傾いた法線が返る
    const sceneRamp = new Scene();
    sceneRamp.add(
      createEntity({
        name: 'Ramp',
        tag: 'ramp',
        transform: {
          x: 0,
          y: 1,
          z: 0,
          rotationX: Math.PI / 4,
          width: 4,
          height: 0.3,
          depth: 4,
        },
        isStatic: true,
      })
    );
    const rampHit = raycastScene(sceneRamp, { x: 0, y: 10, z: 0 }, { x: 0, y: -1, z: 0 });
    expect(rampHit).not.toBeNull();
    expect(rampHit!.normal.y).toBeCloseTo(Math.SQRT1_2, 2);
  });

  it('propagates Play-mode spinner parent rotation to child entities without double rotation', () => {
    const scene = new Scene();
    const parent = scene.add(
      createEntity({
        id: 'spin_parent',
        name: 'SpinParent',
        isStatic: false,
        gravityScale: 0,
        transform: {
          x: 0,
          y: 2,
          z: 0,
          rotationX: 0,
          rotationY: 0,
          rotationZ: 0,
          scaleX: 1,
          scaleY: 1,
          scaleZ: 1,
        },
        components: {
          spinner: { speedX: 0, speedY: Math.PI / 2, speedZ: 0 },
        },
      })
    );
    const child = scene.add(
      createEntity({
        id: 'spin_child',
        name: 'SpinChild',
        parentId: parent.id,
        isStatic: false,
        gravityScale: 0,
        transform: {
          x: 4,
          y: 2,
          z: 0,
          rotationX: 0,
          rotationY: 0,
          rotationZ: 0,
          scaleX: 1,
          scaleY: 1,
          scaleZ: 1,
        },
      })
    );

    const system = new BehaviorSystem();
    const ctx = makeContext(scene);

    // 1 秒分（dt=1.0）進めると Y 軸に +90° 回転 -> 子は (4,2,0) から (0,2,-4) へ 1 回だけ回転
    system.update(ctx, 1.0, []);
    expect(parent.transform.rotationY).toBeCloseTo(Math.PI / 2, 4);
    expect(child.transform.rotationY).toBeCloseTo(Math.PI / 2, 4);
    expect(child.transform.x).toBeCloseTo(0, 3);
    expect(child.transform.y).toBeCloseTo(2, 3);
    expect(child.transform.z).toBeCloseTo(-4, 3);
  });

  it('tracks MouseLeft/MouseRight on canvas or pointer lock and ignores button clicks', () => {
    const input = new InputManager();
    const listeners = new Map<string, Array<(ev: unknown) => void>>();
    const mockWindow = {
      addEventListener: (type: string, fn: (ev: unknown) => void) => {
        const list = listeners.get(type) ?? [];
        list.push(fn);
        listeners.set(type, list);
      },
      removeEventListener: (type: string, fn: (ev: unknown) => void) => {
        const list = listeners.get(type) ?? [];
        listeners.set(type, list.filter((f) => f !== fn));
      },
    } as unknown as Window;

    class MockCanvas {}
    class MockButton {}
    const origCanvas = (globalThis as Record<string, unknown>).HTMLCanvasElement;
    const origDoc = (globalThis as Record<string, unknown>).document;
    const mockDoc = { activeElement: null, pointerLockElement: null as unknown };

    (globalThis as Record<string, unknown>).HTMLCanvasElement = MockCanvas;
    (globalThis as Record<string, unknown>).document = mockDoc;

    try {
      input.attach(mockWindow);
      const emit = (type: string, ev: unknown) => {
        for (const fn of listeners.get(type) ?? []) fn(ev);
      };

      // UI ボタン上のクリックは無視する
      emit('mousedown', { button: 0, target: new MockButton() });
      expect(input.isDown('MouseLeft')).toBe(false);
      expect(input.wasPressed('MouseLeft')).toBe(false);

      // Canvas 上の左クリックは検知する
      emit('mousedown', { button: 0, target: new MockCanvas() });
      expect(input.isDown('MouseLeft')).toBe(true);
      expect(input.wasPressed('MouseLeft')).toBe(true);
      input.endFrame();
      emit('mouseup', { button: 0 });
      expect(input.isDown('MouseLeft')).toBe(false);
      expect(input.wasReleased('MouseLeft')).toBe(true);

      // PointerLock 中は target に依らず右クリックを検知する
      input.endFrame();
      mockDoc.pointerLockElement = new MockCanvas();
      emit('mousedown', { button: 2, target: new MockButton() });
      expect(input.isDown('MouseRight')).toBe(true);
      expect(input.wasPressed('MouseRight')).toBe(true);
      emit('mouseup', { button: 2 });
      expect(input.isDown('MouseRight')).toBe(false);

      input.detach();
    } finally {
      (globalThis as Record<string, unknown>).HTMLCanvasElement = origCanvas;
      (globalThis as Record<string, unknown>).document = origDoc;
    }
  });

  it('propagates rotation accurately for static pathFollower parents and compound 3D rotations', () => {
    // 1. Static pathFollower parent rotates child along path
    const scene = new Scene();
    const pfParent = scene.add(
      createEntity({
        id: 'pf_parent',
        name: 'PathParent',
        isStatic: true,
        transform: { x: 0, y: 0, z: 0, rotationX: 0, rotationY: 0, rotationZ: 0 },
        components: {
          pathFollower: {
            points: [
              { x: 0, y: 0, z: 0 },
              { x: 10, y: 0, z: 0 },
              { x: 10, y: 0, z: -10 },
              { x: 0, y: 0, z: -10 },
            ],
            speed: 5,
            loop: true,
            orientToPath: true,
          },
        },
      })
    );
    const pfChild = scene.add(
      createEntity({
        id: 'pf_child',
        name: 'PathChild',
        parentId: pfParent.id,
        isStatic: true,
        transform: { x: 0, y: 0, z: 2, rotationX: 0, rotationY: 0, rotationZ: 0 },
      })
    );
    const startChildRotY = pfChild.transform.rotationY;
    const system = new BehaviorSystem();
    system.update(makeContext(scene), 0.5, []);
    expect(pfChild.transform.x).not.toBeCloseTo(0, 2);
    expect(pfChild.transform.rotationY).not.toBeCloseTo(startChildRotY, 2);

    // 2. Compound 3D parent rotation uses exact rotation matrix composition
    const scene2 = new Scene();
    const p = scene2.add(
      createEntity({
        id: 'comp_parent',
        name: 'CompParent',
        transform: { x: 0, y: 0, z: 0, rotationX: 0, rotationY: 0, rotationZ: 0 },
      })
    );
    const c = scene2.add(
      createEntity({
        id: 'comp_child',
        name: 'CompChild',
        parentId: p.id,
        transform: { x: 0, y: 0, z: 1, rotationX: 0, rotationY: Math.PI / 2, rotationZ: 0 },
      })
    );
    const prev = { ...p.transform };
    p.transform.rotationX = Math.PI / 2;
    p.transform.rotationY = Math.PI / 2;
    scene2.propagateParentTransformDelta(p.id, prev, p.transform);

    // R = Rx(90) * Ry(90), applied to child local pos (0, 0, 1):
    // Ry(90)*(0,0,1) = (1,0,0), Rx(90)*(1,0,0) = (1,0,0)
    expect(c.transform.x).toBeCloseTo(1, 4);
    expect(c.transform.y).toBeCloseTo(0, 4);
    expect(c.transform.z).toBeCloseTo(0, 4);
    // Child orientation forward vector (0,0,1) rotated by Ry(90) -> (1,0,0),
    // then parent Ry(90) -> (0,0,-1), then parent Rx(90) -> (0,+1,0)
    const cx = Math.cos(c.transform.rotationX);
    const sx = Math.sin(c.transform.rotationX);
    const cy = Math.cos(c.transform.rotationY);
    const sy = Math.sin(c.transform.rotationY);
    const fwdX = sy;
    const fwdY = -cy * sx;
    const fwdZ = cx * cy;
    expect(fwdX).toBeCloseTo(0, 4);
    expect(fwdY).toBeCloseTo(1, 4);
    expect(fwdZ).toBeCloseTo(0, 4);
  });

  it('registers all 23 individual behavior plugins and annotates minUIMode across catalog', () => {
    const system = new BehaviorSystem();
    const keys = system.getRegistry().listKeys();
    const expectedPluginKeys = [
      'health',
      'playerControl',
      'voxelBuilder',
      'chase',
      'botAI',
      'lookAt',
      'patrol',
      'particleEmitter',
      'soundSource',
      'spinner',
      'pathFollower',
      'spawner',
      'projectile',
      'buildGrid',
      'blueprint',
      'script',
      'projectile_collision',
      'jumpPad',
      'collectible',
      'triggerAction',
      'hazard',
      'goal',
      'safeZone',
    ];
    for (const k of expectedPluginKeys) {
      expect(keys).toContain(k);
    }

    expect(BEHAVIOR_CATALOG).toHaveLength(23);
    for (const item of BEHAVIOR_CATALOG) {
      expect(['beginner', 'standard', 'engineer']).toContain(item.minUIMode);
    }
  });

  it('serializes and instantiates Entity friction, restitution, and lockRotations cleanly', () => {
    const scene = new Scene();
    const ball = scene.add(
      createEntity({
        id: 'rubber_ball',
        name: 'RubberBall',
        colliderShape: 'sphere',
        gravityScale: 1,
        friction: 0.35,
        restitution: 0.9,
        lockRotations: false,
      })
    );
    scene.savePrefab('RubberBall', ball);

    const restored = new Scene();
    restored.fromJSON(scene.toJSON());
    const rBall = restored.get('rubber_ball')!;
    expect(rBall.friction).toBeCloseTo(0.35, 4);
    expect(rBall.restitution).toBeCloseTo(0.9, 4);
    expect(rBall.lockRotations).toBe(false);

    const spawned = restored.instantiatePrefab('RubberBall', { x: 5, y: 2, z: 0 })!;
    expect(spawned.friction).toBeCloseTo(0.35, 4);
    expect(spawned.restitution).toBeCloseTo(0.9, 4);
    expect(spawned.lockRotations).toBe(false);
  });
});
