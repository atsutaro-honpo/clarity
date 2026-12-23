import { beforeAll, describe, expect, it, vi } from 'vitest';
import {
  ClarityAIBridgeClient,
  GameEngine,
  SimpleAABBPhysics,
  executeAIBridgeTool,
  isLocalhostWebSocketUrl,
  preloadPythonRuntime,
  type IRenderer,
} from '../index';
import { getAssetById } from '../../games/AssetCatalog';
import { SandboxGame } from '../../games/SandboxGame';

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
    isBloomEnabled: () => true,
    setDebugCollidersVisible: () => {},
    isDebugCollidersVisible: () => false,
    getRenderStats: () => ({ fps: 60, drawCalls: 4, triangles: 40, geometries: 2 }),
    captureViewport: () => 'data:image/png;base64,iVBORw0KGgo=',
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

describe('AI Integration Step 2: Local MCP Bridge & All 8 Tools', () => {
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

  it('executes all 8 MCP tools safely with AST gate, schema validation, confirmation, and Undo', async () => {
    const engine = new GameEngine({
      container: {} as HTMLElement,
      renderer: createMockRenderer(),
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

    // 2. spawn_entities via AssetCatalog
    const spawnRes = await executeAIBridgeTool(
      engine,
      'spawn_entities',
      { assetId: 'house_cabin', x: 4, y: 0, z: -4 },
      opts
    );
    expect(spawnRes.ok).toBe(true);
    const firstId = (spawnRes.data as { spawnedIds: string[] }).spawnedIds[0];
    expect(firstId).toBeTruthy();

    // 3. update_entity
    const updRes = await executeAIBridgeTool(
      engine,
      'update_entity',
      { id: firstId, patch: { name: 'AICabin' } },
      opts
    );
    expect(updRes.ok).toBe(true);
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

    // 5. set_ui_widget
    const uiRes = await executeAIBridgeTool(
      engine,
      'set_ui_widget',
      { widget: { type: 'label', label: 'AI Status', bindVariable: 'ai_boot', x: 4, y: 4 } },
      opts
    );
    expect(uiRes.ok).toBe(true);
    expect(engine.scene.getUIWidgets()).toHaveLength(1);

    // 6. play_and_inspect
    const playRes = await executeAIBridgeTool(
      engine,
      'play_and_inspect',
      { frames: 3, stopAfter: true },
      opts
    );
    expect(playRes.ok).toBe(true);
    const playData = playRes.data as {
      variables: Record<string, unknown>;
      scriptErrors: unknown[];
    };
    expect(playData.variables.ai_boot).toBe(true);
    expect(playData.scriptErrors).toEqual([]);

    // 7. capture_viewport
    const capRes = await executeAIBridgeTool(engine, 'capture_viewport', {}, opts);
    expect(capRes.ok).toBe(true);
    expect(capRes.imageBase64).toBe('iVBORw0KGgo=');
    expect(capRes.imageMimeType).toBe('image/png');

    // 8. undo_last_action & confirmation cancel
    const undoRes = await executeAIBridgeTool(engine, 'undo_last_action', {}, opts);
    expect(undoRes.ok).toBe(true);
    expect((undoRes.data as { undone: boolean }).undone).toBe(true);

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
});
