import { beforeAll, describe, expect, it, vi } from 'vitest';
import {
  ClarityAIBridgeClient,
  GameEngine,
  SimpleAABBPhysics,
  executeAIBridgeTool,
  isLocalhostWebSocketUrl,
  preloadPythonRuntime,
  type CameraPose,
  type IRenderer,
} from '../index';
import { getAssetById } from '../../games/AssetCatalog';
import { SandboxGame } from '../../games/SandboxGame';

function createMockRenderer(
  captureSpy?: (mimeType?: string, cameraPose?: CameraPose) => string | null
): IRenderer {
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
    isBloomEnabled: () => true,
    setDebugCollidersVisible: () => {},
    isDebugCollidersVisible: () => false,
    getRenderStats: () => ({ fps: 60, drawCalls: 4, triangles: 40, geometries: 2 }),
    captureViewport: captureSpy ?? (() => 'data:image/png;base64,iVBORw0KGgo='),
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

describe('AI Integration Step 2: Local MCP Bridge & All 12 Tools', () => {
  beforeAll(async () => {
    await preloadPythonRuntime();
  });

  it('rejects non-localhost WebSocket URLs in ClarityAIBridgeClient', () => {
    expect(isLocalhostWebSocketUrl('ws://127.0.0.1:4175')).toBe(true);
    expect(isLocalhostWebSocketUrl('ws://localhost:4175')).toBe(true);
    expect(isLocalhostWebSocketUrl('ws://evil.example.com:4175')).toBe(false);
    expect(isLocalhostWebSocketUrl('http://127.0.0.1:4175')).toBe(false);

    const engine = new GameEngine({
      container: {} as HTMLElement,
      renderer: createMockRenderer(),
      physics: new SimpleAABBPhysics(),
      game: new SandboxGame(),
    });
    const client = new ClarityAIBridgeClient(engine);
    client.connect('ws://evil.example.com:4175', 'abc');
    expect(client.getSnapshot().status).toBe('error');
    engine.dispose();
  });

  it('executes core MCP tools safely with AST gate, schema validation, confirmation, and Undo', async () => {
    const captureSpy = vi.fn((_mimeType?: string, _pose?: CameraPose) => 'data:image/png;base64,iVBORw0KGgo=');
    const engine = new GameEngine({
      container: {} as HTMLElement,
      renderer: createMockRenderer(captureSpy),
      physics: new SimpleAABBPhysics(),
      game: new SandboxGame(),
    });
    engine.setGame(new SandboxGame());

    const opts = {
      resolveAsset: (assetId: string, x: number, y: number, z: number) =>
        getAssetById(assetId)?.buildEntities(x, y, z) ?? null,
    };

    // 1. get_scene_summary
    const sum1 = await executeAIBridgeTool(engine, 'get_scene_summary', {}, opts);
    expect(sum1.ok).toBe(true);
    expect((sum1.data as { entityCount: number }).entityCount).toBe(1);

    // 2. spawn_entities via AssetCatalog (compact response by default)
    const spawnRes = await executeAIBridgeTool(
      engine,
      'spawn_entities',
      { assetId: 'house_cabin', x: 4, y: 0, z: -4 },
      opts
    );
    expect(spawnRes.ok).toBe(true);
    const spawnData = spawnRes.data as {
      spawnedIds: string[];
      entityCount: number;
      summary?: unknown;
    };
    const spawnedIds = spawnData.spawnedIds;
    const firstId = spawnedIds[0];
    expect(firstId).toBeTruthy();
    expect(spawnData.summary).toBeUndefined();
    expect(spawnData.entityCount).toBe(engine.scene.getAll().length);

    // 3. update_entity (explicit includeSummary: true returns full summary)
    const updRes = await executeAIBridgeTool(
      engine,
      'update_entity',
      { id: firstId, patch: { name: 'AICabin' }, includeSummary: true },
      opts
    );
    expect(updRes.ok).toBe(true);
    expect((updRes.data as { summary?: { entityCount: number } }).summary?.entityCount).toBe(
      engine.scene.getAll().length
    );
    expect(engine.scene.get(firstId)?.name).toBe('AICabin');

    // 4. set_entity_script: blocks unsafe Python AST, allows safe Python
    const badScript = await executeAIBridgeTool(
      engine,
      'set_entity_script',
      { id: firstId, code: 'import js\njs.alert(1)' },
      opts
    );
    expect(badScript.ok).toBe(false);
    expect(badScript.error).toContain('禁止');

    const okScript = await executeAIBridgeTool(
      engine,
      'set_entity_script',
      {
        id: firstId,
        code: `def on_start(self, ctx, state):\n    ctx.set_variable("ai_boot", True)\n`,
      },
      opts
    );
    expect(okScript.ok).toBe(true);

    // 5. get_entity returns full script code & childrenIds
    const getRes = await executeAIBridgeTool(engine, 'get_entity', { id: firstId }, opts);
    expect(getRes.ok).toBe(true);
    const getData = getRes.data as {
      entity: { id: string; name: string; components?: { script?: { code?: string } } };
      childrenIds: string[];
    };
    expect(getData.entity.id).toBe(firstId);
    expect(getData.entity.components?.script?.code).toContain('ai_boot');
    expect(getData.childrenIds.length).toBeGreaterThan(0);

    const missingGet = await executeAIBridgeTool(engine, 'get_entity', { id: 'nonexistent' }, opts);
    expect(missingGet.ok).toBe(false);

    // 6. set_ui_widget
    const uiRes = await executeAIBridgeTool(
      engine,
      'set_ui_widget',
      { widget: { type: 'label', label: 'AI Status', bindVariable: 'ai_boot', x: 4, y: 4 } },
      opts
    );
    expect(uiRes.ok).toBe(true);
    expect(engine.scene.getUIWidgets()).toHaveLength(1);

    // 7. play_and_inspect
    const playRes = await executeAIBridgeTool(
      engine,
      'play_and_inspect',
      { frames: 3, stopAfter: true },
      opts
    );
    expect(playRes.ok).toBe(true);
    const playData = playRes.data as {
      framesExecuted: number;
      mode: string;
      entityCount: number;
      variables: Record<string, unknown>;
      scriptErrors: unknown[];
      summary?: unknown;
    };
    expect(playData.framesExecuted).toBe(3);
    expect(playData.mode).toBe('edit');
    expect(playData.variables.ai_boot).toBe(true);
    expect(playData.scriptErrors).toEqual([]);
    expect(playData.summary).toBeUndefined();
    expect(playData.entityCount).toBe(engine.scene.getAll().length);

    // 8. capture_viewport (default and cameraPose override)
    const capRes = await executeAIBridgeTool(engine, 'capture_viewport', {}, opts);
    expect(capRes.ok).toBe(true);
    expect(capRes.imageBase64).toBe('iVBORw0KGgo=');
    expect(capRes.imageMimeType).toBe('image/png');

    const pose: CameraPose = { x: 0, y: 12, z: 16, lookAtX: 0, lookAtY: 1, lookAtZ: 0, fov: 50 };
    const capPoseRes = await executeAIBridgeTool(
      engine,
      'capture_viewport',
      { mimeType: 'image/jpeg', cameraPose: pose },
      opts
    );
    expect(capPoseRes.ok).toBe(true);
    expect(captureSpy).toHaveBeenLastCalledWith('image/jpeg', pose);

    const badPoseRes = await executeAIBridgeTool(
      engine,
      'capture_viewport',
      { cameraPose: { x: 0, y: Number.NaN, z: 0, lookAtX: 0, lookAtY: 0, lookAtZ: 0 } },
      opts
    );
    expect(badPoseRes.ok).toBe(false);

    // 9. undo_last_action & confirmation cancel
    const undoRes = await executeAIBridgeTool(engine, 'undo_last_action', {}, opts);
    expect(undoRes.ok).toBe(true);
    expect((undoRes.data as { undone: boolean }).undone).toBe(true);
    expect((undoRes.data as { summary?: unknown }).summary).toBeUndefined();
    expect((undoRes.data as { entityCount: number }).entityCount).toBe(
      engine.scene.getAll().length
    );

    const confirmSpy = vi.fn(() => false);
    const cancelled = await executeAIBridgeTool(
      engine,
      'update_entity',
      { id: firstId, patch: { name: 'Blocked' } },
      { ...opts, requireConfirm: true, confirmAction: confirmSpy }
    );
    expect(cancelled.ok).toBe(false);
    expect(confirmSpy).toHaveBeenCalledTimes(1);

    engine.dispose();
  });

  it('supports delete_entity (with includeChildren), set_environment validation, input injection, and stop_play', async () => {
    const engine = new GameEngine({
      container: {} as HTMLElement,
      renderer: createMockRenderer(),
      physics: new SimpleAABBPhysics(),
      game: new SandboxGame(),
    });
    engine.setGame(new SandboxGame());

    // set_environment: valid update, invalid presets/keys/fog range rejected, Undo restores
    const badSky = await executeAIBridgeTool(engine, 'set_environment', {
      environment: { skyPreset: 'alien' },
    });
    expect(badSky.ok).toBe(false);

    const badBgm = await executeAIBridgeTool(engine, 'set_environment', {
      environment: { bgmPreset: 'retro' },
    });
    expect(badBgm.ok).toBe(false);

    const badUrl = await executeAIBridgeTool(engine, 'set_environment', {
      environment: { customBgmUrl: 'https://evil.example.com/a.mp3' },
    });
    expect(badUrl.ok).toBe(false);

    const badFog = await executeAIBridgeTool(engine, 'set_environment', {
      environment: { fogEnabled: true, fogNear: 40, fogFar: 20 },
    });
    expect(badFog.ok).toBe(false);

    const okEnv = await executeAIBridgeTool(engine, 'set_environment', {
      environment: {
        skyPreset: 'sunset',
        bgmPreset: 'dungeon',
        fogEnabled: true,
        fogNear: 10,
        fogFar: 80,
        ambientIntensity: 0.9,
      },
      includeSummary: false,
    });
    expect(okEnv.ok).toBe(true);
    expect((okEnv.data as { summary?: unknown }).summary).toBeUndefined();
    expect(engine.scene.getEnvironment().skyPreset).toBe('sunset');
    expect(engine.scene.getEnvironment().bgmPreset).toBe('dungeon');

    await executeAIBridgeTool(engine, 'undo_last_action', { includeSummary: false });
    expect(engine.scene.getEnvironment().skyPreset).toBe('none');

    // delete_entity with includeChildren & Undo
    const spawnParentChild = await executeAIBridgeTool(engine, 'spawn_entities', {
      entities: [
        {
          id: 'parent_box',
          name: 'Parent',
          tag: 'prop',
          transform: { x: 0, y: 1, z: 0, width: 1, height: 1, depth: 1 },
          renderable: { type: 'box3d', color: '#ff0000' },
        },
        {
          id: 'child_box',
          name: 'Child',
          tag: 'prop',
          parentId: 'parent_box',
          transform: { x: 1, y: 1, z: 0, width: 1, height: 1, depth: 1 },
          renderable: { type: 'box3d', color: '#00ff00' },
        },
      ],
      includeSummary: false,
    });
    expect(spawnParentChild.ok).toBe(true);

    const delMissing = await executeAIBridgeTool(engine, 'delete_entity', { id: 'does_not_exist' });
    expect(delMissing.ok).toBe(false);

    const delRes = await executeAIBridgeTool(engine, 'delete_entity', {
      id: 'parent_box',
      includeChildren: true,
      includeSummary: false,
    });
    expect(delRes.ok).toBe(true);
    expect((delRes.data as { count: number }).count).toBe(2);
    expect(engine.scene.has('parent_box')).toBe(false);
    expect(engine.scene.has('child_box')).toBe(false);

    await executeAIBridgeTool(engine, 'undo_last_action', { includeSummary: false });
    expect(engine.scene.has('parent_box')).toBe(true);
    expect(engine.scene.has('child_box')).toBe(true);

    // play_and_inspect with virtual key & axis injection + early stop + stop_play
    const spawnRunner = await executeAIBridgeTool(engine, 'spawn_entities', {
      entities: [
        {
          id: 'runner',
          name: 'Runner',
          tag: 'player',
          isStatic: false,
          gravityScale: 0,
          transform: { x: 0, y: 2, z: 0, width: 1, height: 1, depth: 1 },
          renderable: { type: 'box3d', color: '#4fc3f7' },
          components: {
            script: {
              enabled: true,
              language: 'python',
              code: `
def on_start(self, ctx, state):
    state.pressed = 0
    state.released = 0
    state.held = 0
    state.axis_max = 0.0

def on_update(self, ctx, dt, collisions, state):
    if ctx.input.was_pressed("KeyW"):
        state.pressed += 1
    if ctx.input.is_down("KeyW"):
        state.held += 1
        self.transform.z -= 6.0 * dt
    if ctx.input.was_released("KeyW"):
        state.released += 1
    ctx.set_variable("pressed", state.pressed)
    ctx.set_variable("held", state.held)
    ctx.set_variable("released", state.released)
    if state.held >= 12:
        ctx.set_hud({"phase": "clear"})
`,
            },
          },
        },
      ],
      includeSummary: false,
    });
    expect(spawnRunner.ok).toBe(true);

    const playInputRes = await executeAIBridgeTool(engine, 'play_and_inspect', {
      frames: 30,
      stopAfter: false,
      inputs: [{ key: 'KeyW', startFrame: 2, endFrame: 10 }],
      axes: [{ name: 'steer', value: 0.75, startFrame: 0, endFrame: 5 }],
      includeSummary: false,
    });
    expect(playInputRes.ok).toBe(true);
    const data = playInputRes.data as {
      framesExecuted: number;
      mode: string;
      variables: Record<string, unknown>;
      entityStates: Array<{
        id: string;
        deltaPos: [number, number, number] | null;
      }>;
      summary?: unknown;
    };
    expect(data.summary).toBeUndefined();
    expect(data.mode).toBe('play');
    expect(data.framesExecuted).toBe(30);
    expect(data.variables.pressed).toBe(1);
    expect(data.variables.held).toBe(8);
    expect(data.variables.released).toBe(1);
    expect(data.entityStates[0]?.id).toBe('runner');
    expect((data.entityStates[0]?.deltaPos?.[2] ?? 0)).toBeLessThan(-0.7);
    // Virtual keys and axes must be cleaned up after inspection
    expect(engine.input.isDown('KeyW')).toBe(false);
    expect(engine.input.getAxis('steer')).toBe(0);

    // stop_play exits Play mode cleanly and is idempotent
    const stop1 = await executeAIBridgeTool(engine, 'stop_play', {});
    expect(stop1.ok).toBe(true);
    expect((stop1.data as { stopped: boolean; mode: string }).stopped).toBe(true);
    expect((stop1.data as { stopped: boolean; mode: string }).mode).toBe('edit');

    const stop2 = await executeAIBridgeTool(engine, 'stop_play', {});
    expect(stop2.ok).toBe(true);
    expect((stop2.data as { stopped: boolean; mode: string }).stopped).toBe(false);

    // Verify early-stop reports actual framesExecuted rather than requested frames
    const earlyRes = await executeAIBridgeTool(engine, 'play_and_inspect', {
      frames: 40,
      stopAfter: true,
      inputs: [{ key: 'KeyW', startFrame: 0, endFrame: 30 }],
      includeSummary: false,
    });
    expect(earlyRes.ok).toBe(true);
    const earlyData = earlyRes.data as { framesExecuted: number; hud: { phase: string }; mode: string };
    expect(earlyData.framesExecuted).toBe(12);
    expect(earlyData.hud.phase).toBe('clear');
    expect(earlyData.mode).toBe('edit');
    expect(engine.input.isDown('KeyW')).toBe(false);

    engine.dispose();
  });
});
