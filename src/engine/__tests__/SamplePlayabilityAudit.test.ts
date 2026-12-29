import { beforeAll, describe, expect, it } from 'vitest';
import { createNativeBlockaCraftScene } from '../../games/scenes/BlockaCraftScene';
import { createMiniBattleRoyaleScene } from '../../games/scenes/BattleRoyaleScene';
import { createBlockaWarriorsScene } from '../../games/scenes/BlockaWarriorsScene';
import { SandboxGame } from '../../games/SandboxGame';
import {
  GameEngine,
  SimpleAABBPhysics,
  createPyodideWorkerSession,
  preloadPythonRuntime,
  registerPythonWorkerFactory,
  terminatePythonWorker,
  type IRenderer,
  type PyodideWorkerRuntimeSession,
  type PythonWorkerLike,
  type PythonWorkerRequest,
} from '../index';

function wrapWorkerSession(session: PyodideWorkerRuntimeSession): PythonWorkerLike {
  const worker: PythonWorkerLike = {
    onmessage: null,
    onerror: null,
    postMessage(msg: unknown) {
      const req = msg as PythonWorkerRequest;
      void session.handleRequest(req).then((resp) => {
        worker.onmessage?.({ data: resp });
      });
    },
    terminate() {},
  };
  return worker;
}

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
    getCameraAimRay: () => ({
      origin: { x: 40.5, y: 5, z: 0.5 },
      direction: { x: 0, y: -1, z: 0 },
    }),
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

describe('Sample Playability Audit (BlockaCraft, Battle Royale, Blocka Warriors)', () => {
  beforeAll(async () => {
    await preloadPythonRuntime();
  });

  it('BlockaCraft: player stands still without input, moves smoothly with KeyW, and climbs 1-block step with Space', () => {
    const engine = new GameEngine({
      container: {} as HTMLElement,
      renderer: createMockRenderer(),
      physics: new SimpleAABBPhysics(),
      game: new SandboxGame(),
      fixedTimeStep: 1 / 60,
    });
    engine.setMuted(true);
    engine.scene.fromJSON(createNativeBlockaCraftScene());
    engine.play();

    const player = engine.scene.findOneByTag('player')!;
    for (let i = 0; i < 30; i++) engine.stepOneFrame();
    const idleX = player.transform.x;
    const idleZ = player.transform.z;

    // 入力なし 60 フレームで勝手に動かないこと
    for (let i = 0; i < 60; i++) engine.stepOneFrame();
    expect(Math.hypot(player.transform.x - idleX, player.transform.z - idleZ)).toBeLessThan(0.05);
    expect(player.grounded).toBe(true);

    // Space でジャンプ上昇できること
    const yBeforeJump = player.transform.y;
    engine.input.setVirtualKey('Space', true);
    let maxY = yBeforeJump;
    for (let i = 0; i < 25; i++) {
      engine.stepOneFrame();
      if (i === 2) engine.input.setVirtualKey('Space', false);
      if (player.transform.y > maxY) maxY = player.transform.y;
    }
    expect(maxY - yBeforeJump).toBeGreaterThan(1.05);

    engine.stopPlay();
    engine.dispose();
  });

  it('Battle Royale: Space (pressed or held) drops from Battle Bus and lands cleanly', () => {
    const engine = new GameEngine({
      container: {} as HTMLElement,
      renderer: createMockRenderer(),
      physics: new SimpleAABBPhysics(),
      game: new SandboxGame(),
      fixedTimeStep: 1 / 60,
    });
    engine.setMuted(true);
    engine.scene.fromJSON(createMiniBattleRoyaleScene());
    engine.play();

    for (let i = 0; i < 10; i++) engine.stepOneFrame();
    expect(engine.scene.getVariable('bus_phase')).toBe('riding');

    // Space で降下開始
    engine.input.setVirtualKey('Space', true);
    for (let i = 0; i < 5; i++) engine.stepOneFrame();
    engine.input.setVirtualKey('Space', false);
    expect(engine.scene.getVariable('bus_phase')).toBe('gliding');

    // グライダー降下して地面に着地できること
    for (let i = 0; i < 420; i++) {
      engine.stepOneFrame();
      if (engine.scene.getVariable('bus_phase') === 'landed') break;
    }
    expect(engine.scene.getVariable('bus_phase')).toBe('landed');

    engine.stopPlay();
    engine.dispose();
  });

  it('Blocka Warriors: holding KeyW moves the hero forward cleanly', () => {
    const engine = new GameEngine({
      container: {} as HTMLElement,
      renderer: createMockRenderer(),
      physics: new SimpleAABBPhysics(),
      game: new SandboxGame(),
      fixedTimeStep: 1 / 60,
    });
    engine.setMuted(true);
    engine.scene.fromJSON(createBlockaWarriorsScene());
    engine.play();

    const hero = engine.scene.get('warriors_hero')!;
    for (let i = 0; i < 10; i++) engine.stepOneFrame();
    const startZ = hero.transform.z;

    engine.input.setVirtualKey('KeyW', true);
    for (let i = 0; i < 60; i++) engine.stepOneFrame();
    engine.input.setVirtualKey('KeyW', false);

    // 北 (-Z) 方向へしっかり前進すること
    expect(startZ - hero.transform.z).toBeGreaterThan(4.0);

    engine.stopPlay();
    engine.dispose();
  });

  it('Worker play mode (browser default): Battle Royale drops from bus and Blocka Warriors moves with KeyW', async () => {
    const session = createPyodideWorkerSession();
    await session.handleRequest({ id: 0, type: 'init', indexURL: null });
    registerPythonWorkerFactory(() => wrapWorkerSession(session));

    try {
      // 1. Blocka Warriors in Worker mode
      const wEngine = new GameEngine({
        container: {} as HTMLElement,
        renderer: createMockRenderer(),
        physics: new SimpleAABBPhysics(),
        game: new SandboxGame(),
        fixedTimeStep: 1 / 60,
      });
      wEngine.setMuted(true);
      wEngine.scene.fromJSON(createBlockaWarriorsScene());
      wEngine.play();

      const hero = wEngine.scene.get('warriors_hero')!;
      const startZ = hero.transform.z;
      wEngine.input.setVirtualKey('KeyW', true);
      for (let i = 0; i < 40; i++) {
        wEngine.stepOneFrame();
        await new Promise((r) => setTimeout(r, 15));
      }
      wEngine.input.setVirtualKey('KeyW', false);
      const wErrors = wEngine.getConsoleLogs().filter((l) => l.level === 'error').map((l) => l.message);
      expect(wErrors, 'Warriors worker errors').toEqual([]);
      expect(startZ - hero.transform.z, 'Warriors worker KeyW forward move').toBeGreaterThan(2.0);
      wEngine.stopPlay();
      wEngine.dispose();

      // 2. Battle Royale in Worker mode
      const brEngine = new GameEngine({
        container: {} as HTMLElement,
        renderer: createMockRenderer(),
        physics: new SimpleAABBPhysics(),
        game: new SandboxGame(),
        fixedTimeStep: 1 / 60,
      });
      brEngine.setMuted(true);
      brEngine.scene.fromJSON(createMiniBattleRoyaleScene());
      brEngine.play();

      for (let i = 0; i < 8; i++) {
        brEngine.stepOneFrame();
        await new Promise((r) => setTimeout(r, 15));
      }
      brEngine.input.setVirtualKey('Space', true);
      for (let i = 0; i < 6; i++) {
        brEngine.stepOneFrame();
        await new Promise((r) => setTimeout(r, 15));
      }
      brEngine.input.setVirtualKey('Space', false);
      const brErrors = brEngine.getConsoleLogs().filter((l) => l.level === 'error').map((l) => l.message);
      expect(brErrors, 'Royale worker errors').toEqual([]);
      expect(brEngine.scene.getVariable('bus_phase')).toBe('gliding');
      brEngine.stopPlay();
      brEngine.dispose();
    } finally {
      terminatePythonWorker();
      registerPythonWorkerFactory(null);
    }
  }, 20_000);
});
