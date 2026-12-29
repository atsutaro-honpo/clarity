import { beforeAll, describe, expect, it, vi } from 'vitest';
import {
  AI_MCP_TOOL_CATALOG,
  CHARACTER_PRESETS,
  ClarityAIBridgeClient,
  GameEngine,
  SimpleAABBPhysics,
  VISUAL_PRESET_CATALOG,
  executeAIBridgeTool,
  isLocalhostWebSocketUrl,
  preloadPythonRuntime,
  type CameraPose,
  type IRenderer,
} from '../index';
import { ASSET_CATALOG, getAssetById } from '../../games/AssetCatalog';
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

describe('AI Integration Step 2: Local MCP Bridge & All 27 Tools', () => {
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

  it('supports get_ai_spec, list_assets, atomic apply_batch with rollback/single Undo, traceEvery, and collisionSummary', async () => {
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
      listAssets: () =>
        ASSET_CATALOG.map((a) => ({
          id: a.id,
          name: a.name,
          category: a.category,
          description: a.description,
        })),
    };

    // get_ai_spec: defaults to core-only (no genre packs)
    const coreSpec = await executeAIBridgeTool(engine, 'get_ai_spec', {}, opts);
    expect(coreSpec.ok).toBe(true);
    const coreData = coreSpec.data as { includePacks: string[]; specMarkdown: string };
    expect(coreData.includePacks).toEqual(['core']);
    expect(coreData.specMarkdown).toContain('## Core Behavior 一覧 (19 種');
    expect(coreData.specMarkdown).not.toContain('Pack: Battle Royale');

    const fullSpec = await executeAIBridgeTool(
      engine,
      'get_ai_spec',
      { includePacks: ['core', 'royale'], includeAssets: true },
      opts
    );
    expect(fullSpec.ok).toBe(true);
    const fullData = fullSpec.data as { assetCount: number; specMarkdown: string };
    expect(fullData.assetCount).toBe(ASSET_CATALOG.length);
    expect(fullData.specMarkdown).toContain('Pack: Battle Royale');

    const badSpec = await executeAIBridgeTool(
      engine,
      'get_ai_spec',
      { includePacks: ['unknown'] },
      opts
    );
    expect(badSpec.ok).toBe(false);

    // list_assets: category and keyword filtering
    const assetsAll = await executeAIBridgeTool(engine, 'list_assets', {}, opts);
    expect(assetsAll.ok).toBe(true);
    expect((assetsAll.data as { totalCount: number }).totalCount).toBe(ASSET_CATALOG.length);

    const assetsFiltered = await executeAIBridgeTool(
      engine,
      'list_assets',
      { category: 'nature', query: 'oak' },
      opts
    );
    expect(assetsFiltered.ok).toBe(true);
    const fAssets = (assetsFiltered.data as { assets: Array<{ id: string }> }).assets;
    expect(fAssets.some((a) => a.id === 'tree_oak')).toBe(true);
    expect(fAssets.every((a) => a.id.includes('oak') || a.id === 'tree_oak')).toBe(true);

    // apply_batch rollback on invalid script (0 entities leaked, 0 history entries added)
    const countBefore = engine.scene.getAll().length;
    const failedBatch = await executeAIBridgeTool(
      engine,
      'apply_batch',
      {
        ops: [
          {
            op: 'spawn',
            entities: [
              {
                id: 'temp_batch_ent',
                name: 'Temp',
                tag: 'prop',
                transform: { x: 0, y: 1, z: 0, width: 1, height: 1, depth: 1 },
                renderable: { type: 'box3d', color: '#ff0000' },
              },
            ],
          },
          { op: 'set_environment', environment: { skyPreset: 'night' } },
          { op: 'set_script', id: 'temp_batch_ent', code: 'import os\nos.system("ls")' },
        ],
      },
      opts
    );
    expect(failedBatch.ok).toBe(false);
    expect((failedBatch.data as { rolledBack: boolean }).rolledBack).toBe(true);
    expect(engine.scene.getAll().length).toBe(countBefore);
    expect(engine.scene.has('temp_batch_ent')).toBe(false);
    expect(engine.scene.getEnvironment().skyPreset).toBe('none');
    expect(engine.getSnapshot().history.canUndo).toBe(false);

    // apply_batch success commits as ONE single Undo step
    const okBatch = await executeAIBridgeTool(
      engine,
      'apply_batch',
      {
        ops: [
          {
            op: 'spawn',
            entities: [
              {
                id: 'batch_player',
                name: 'BatchPlayer',
                tag: 'player',
                isStatic: false,
                gravityScale: 1,
                transform: { x: 0, y: 2.0, z: 0, width: 1, height: 1, depth: 1 },
                renderable: { type: 'box3d', color: '#38bdf8' },
              },
            ],
          },
          { op: 'set_environment', environment: { skyPreset: 'morning' } },
          {
            op: 'set_script',
            id: 'batch_player',
            code: 'def on_start(self, ctx, state):\n    ctx.set_variable("batched", True)\n',
          },
          {
            op: 'set_ui',
            widget: { id: 'ui_b', type: 'label', label: 'OK', x: 5, y: 5 },
          },
        ],
      },
      opts
    );
    expect(okBatch.ok).toBe(true);
    expect((okBatch.data as { appliedCount: number }).appliedCount).toBe(4);
    expect(engine.scene.has('batch_player')).toBe(true);
    expect(engine.scene.getEnvironment().skyPreset).toBe('morning');
    expect(engine.scene.getUIWidgets()).toHaveLength(1);

    // play_and_inspect with traceEvery & collisionSummary (falling onto Base Ground at y=-3.0)
    const playTrace = await executeAIBridgeTool(
      engine,
      'play_and_inspect',
      { frames: 50, stopAfter: true, traceEvery: 10 },
      opts
    );
    expect(playTrace.ok).toBe(true);
    const traceData = playTrace.data as {
      variables: Record<string, unknown>;
      entityStates: Array<{
        id: string;
        trace?: Array<[number, number, number, number, number, boolean]>;
      }>;
      collisionSummary?: Array<{
        aTag: string;
        bTag: string;
        count: number;
      }>;
    };
    expect(traceData.variables.batched).toBe(true);
    const playerTrace = traceData.entityStates.find((e) => e.id === 'batch_player')?.trace;
    expect(playerTrace).toBeDefined();
    expect(playerTrace!.length).toBeGreaterThanOrEqual(3);
    expect(playerTrace![0][0]).toBe(0);
    expect(traceData.collisionSummary).toBeDefined();
    expect(
      traceData.collisionSummary!.some(
        (c) => (c.aTag === 'player' && c.bTag === 'ground') || (c.aTag === 'ground' && c.bTag === 'player')
      )
    ).toBe(true);

    // ONE single Undo reverts the entire 4-op batch
    const singleUndo = await executeAIBridgeTool(engine, 'undo_last_action', {}, opts);
    expect(singleUndo.ok).toBe(true);
    expect(engine.scene.has('batch_player')).toBe(false);
    expect(engine.scene.getEnvironment().skyPreset).toBe('none');
    expect(engine.scene.getUIWidgets()).toHaveLength(0);

    engine.dispose();
  });

  it('supports non-blocking async confirmAction, delete_ui_widget, clear_scene, and load_sample', async () => {
    const engine = new GameEngine({
      container: {} as HTMLElement,
      renderer: createMockRenderer(),
      physics: new SimpleAABBPhysics(),
      game: new SandboxGame(),
    });
    engine.setGame(new SandboxGame());

    const mockSamples = [
      { id: 'kart-grand-prix', title: 'Blocka Kart GP', category: 'script' },
    ];
    const loadSpy = vi.fn(async (sampleId: string, opts?: { autoPlay?: boolean }) => {
      if (sampleId !== 'kart-grand-prix') return null;
      return {
        id: sampleId,
        title: 'Blocka Kart GP',
        entityCount: 210,
        uiWidgetCount: 11,
        mode: opts?.autoPlay ? ('play' as const) : ('edit' as const),
      };
    });

    const opts = {
      listSamples: () => mockSamples,
      loadSample: loadSpy,
    };

    // 1. Non-blocking async confirmAction: read-only get_scene_summary resolves while mutating tool waits
    let releaseConfirm!: (allowed: boolean) => void;
    const pendingMutation = executeAIBridgeTool(
      engine,
      'set_ui_widget',
      { widget: { id: 'ui_async', type: 'label', label: 'Async', x: 1, y: 1 } },
      {
        ...opts,
        requireConfirm: true,
        confirmAction: () =>
          new Promise<boolean>((resolve) => {
            releaseConfirm = resolve;
          }),
      }
    );
    const readWhilePending = await executeAIBridgeTool(engine, 'get_scene_summary', {}, opts);
    expect(readWhilePending.ok).toBe(true);
    expect(engine.scene.getUIWidget('ui_async')).toBeUndefined();
    releaseConfirm(true);
    const mutationDone = await pendingMutation;
    expect(mutationDone.ok).toBe(true);
    expect(engine.scene.getUIWidget('ui_async')).toBeDefined();

    // 2. delete_ui_widget: missing ID fails cleanly without polluting Undo; valid ID deletes & Undo restores
    const badDel = await executeAIBridgeTool(engine, 'delete_ui_widget', { id: 'missing' }, opts);
    expect(badDel.ok).toBe(false);

    const okDel = await executeAIBridgeTool(engine, 'delete_ui_widget', { id: 'ui_async' }, opts);
    expect(okDel.ok).toBe(true);
    expect((okDel.data as { uiWidgetCount: number }).uiWidgetCount).toBe(0);
    expect(engine.scene.getUIWidget('ui_async')).toBeUndefined();

    await executeAIBridgeTool(engine, 'undo_last_action', {}, opts);
    expect(engine.scene.getUIWidget('ui_async')).toBeDefined();

    // 3. apply_batch delete_ui
    const batchDel = await executeAIBridgeTool(
      engine,
      'apply_batch',
      { ops: [{ op: 'delete_ui', id: 'ui_async' }] },
      opts
    );
    expect(batchDel.ok).toBe(true);
    expect(engine.scene.getUIWidget('ui_async')).toBeUndefined();
    await executeAIBridgeTool(engine, 'undo_last_action', {}, opts);
    expect(engine.scene.getUIWidget('ui_async')).toBeDefined();

    // 4. clear_scene (entities-only keeps UIWidget; all: true clears UIWidget + env + variables)
    engine.scene.setVariable('score', 50);
    engine.updateEnvironment({ skyPreset: 'sunset' });
    const clearEnts = await executeAIBridgeTool(engine, 'clear_scene', { all: false }, opts);
    expect(clearEnts.ok).toBe(true);
    expect((clearEnts.data as { entityCount: number; uiWidgetCount: number }).entityCount).toBe(0);
    expect((clearEnts.data as { entityCount: number; uiWidgetCount: number }).uiWidgetCount).toBe(1);

    await executeAIBridgeTool(engine, 'undo_last_action', {}, opts);
    expect(engine.scene.getAll().length).toBeGreaterThan(0);

    const clearAll = await executeAIBridgeTool(engine, 'clear_scene', { all: true }, opts);
    expect(clearAll.ok).toBe(true);
    expect((clearAll.data as { entityCount: number; uiWidgetCount: number }).entityCount).toBe(0);
    expect((clearAll.data as { entityCount: number; uiWidgetCount: number }).uiWidgetCount).toBe(0);
    expect(engine.scene.getEnvironment().skyPreset).toBe('none');
    expect(engine.scene.getVariable('score')).toBeUndefined();

    await executeAIBridgeTool(engine, 'undo_last_action', {}, opts);
    expect(engine.scene.getAll().length).toBeGreaterThan(0);
    expect(engine.scene.getUIWidgets()).toHaveLength(1);
    expect(engine.scene.getEnvironment().skyPreset).toBe('sunset');

    // 5. load_sample: invalid/empty returns availableSamples, valid loads cleanly
    const missingSample = await executeAIBridgeTool(
      engine,
      'load_sample',
      { sampleId: 'nonexistent' },
      opts
    );
    expect(missingSample.ok).toBe(false);
    expect((missingSample.data as { availableSamples: unknown[] }).availableSamples).toEqual(
      mockSamples
    );

    const loaded = await executeAIBridgeTool(
      engine,
      'load_sample',
      { sampleId: 'kart-grand-prix', autoPlay: true },
      opts
    );
    expect(loaded.ok).toBe(true);
    expect(loadSpy).toHaveBeenCalledWith('kart-grand-prix', { autoPlay: true });
    expect((loaded.data as { entityCount: number; mode: string }).entityCount).toBe(210);
    expect((loaded.data as { mode: string }).mode).toBe('play');

    engine.dispose();
  });

  it('supports validate_scene spatial diagnostics, export_scene, and auto-reconnect backoff', async () => {
    const engine = new GameEngine({
      container: {} as HTMLElement,
      renderer: createMockRenderer(),
      physics: new SimpleAABBPhysics(),
      game: new SandboxGame(),
    });
    engine.setGame(new SandboxGame());

    // Place a floating unhandled trigger coin, a duplicate solid box, and an unbound UI widget
    await executeAIBridgeTool(engine, 'spawn_entities', {
      entities: [
        {
          id: 'dup_a',
          name: 'DupA',
          tag: 'prop',
          isStatic: true,
          transform: { x: 10, y: 1, z: 0, width: 2, height: 2, depth: 2 },
          renderable: { type: 'box3d', color: '#94a3b8' },
        },
        {
          id: 'dup_b',
          name: 'DupB',
          tag: 'prop',
          isStatic: true,
          transform: { x: 10, y: 1, z: 0, width: 2, height: 2, depth: 2 },
          renderable: { type: 'box3d', color: '#94a3b8' },
        },
        {
          id: 'fx_a',
          name: 'HiddenFxA',
          tag: 'fx',
          isStatic: true,
          transform: { x: 12, y: 1, z: 0, width: 0.4, height: 0.4, depth: 0.4 },
          renderable: { type: 'sphere3d', color: '#38bdf8', visible: false },
        },
        {
          id: 'fx_b',
          name: 'HiddenFxB',
          tag: 'fx',
          isStatic: true,
          transform: { x: 12, y: 1, z: 0, width: 0.4, height: 0.4, depth: 0.4 },
          renderable: { type: 'sphere3d', color: '#38bdf8', visible: false },
        },
        {
          id: 'float_coin',
          name: 'FloatCoin',
          tag: 'coin',
          isStatic: true,
          isTrigger: true,
          transform: { x: 50, y: 20, z: 50, width: 1, height: 1, depth: 1 },
          renderable: { type: 'sphere3d', color: '#facc15' },
        },
      ],
    });
    await executeAIBridgeTool(engine, 'set_ui_widget', {
      widget: { id: 'ui_missing_var', type: 'label', label: 'Score', bindVariable: 'no_such_var', x: 2, y: 2 },
    });

    const valRes = await executeAIBridgeTool(engine, 'validate_scene', {});
    expect(valRes.ok).toBe(true);
    const valData = valRes.data as {
      valid: boolean;
      diagnostics: Array<{ code: string }>;
      stats: { entityCount: number; triggerCount: number; uiWidgetCount: number };
    };
    expect(valData.valid).toBe(true);
    expect(valData.stats.triggerCount).toBe(1);
    expect(valData.stats.uiWidgetCount).toBe(1);
    const codes = new Set(valData.diagnostics.map((d) => d.code));
    expect(codes.has('duplicate_solid_position')).toBe(true);
    const dupDiags = valData.diagnostics.filter((d) => d.code === 'duplicate_solid_position');
    expect(dupDiags).toHaveLength(1);
    expect(codes.has('floating_collectible')).toBe(true);
    expect(codes.has('trigger_without_handler')).toBe(true);
    expect(codes.has('unbound_ui_variable')).toBe(true);
    expect(codes.has('missing_player')).toBe(true);

    const expRes = await executeAIBridgeTool(engine, 'export_scene', {});
    expect(expRes.ok).toBe(true);
    const expData = expRes.data as {
      scene: { version: number; entities: unknown[] };
      entityCount: number;
    };
    expect(expData.scene.version).toBe(2);
    expect(expData.entityCount).toBe(engine.scene.getAll().length);

    // Auto-reconnect on unexpected socket close, cancelled cleanly by disconnect()
    const origWS = (globalThis as { WebSocket?: unknown }).WebSocket;
    let openCount = 0;
    let lastInstance: { onclose?: () => void; onopen?: () => void; close: () => void } | null = null;
    class FakeWebSocket {
      readyState = 0;
      onopen?: () => void;
      onclose?: () => void;
      onerror?: () => void;
      onmessage?: (ev: { data: unknown }) => void;
      constructor(_url: string) {
        openCount++;
        // eslint-disable-next-line @typescript-eslint/no-this-alias
        lastInstance = this;
      }
      close(): void {
        this.readyState = 3;
      }
      send(): void {}
    }
    vi.useFakeTimers();
    (globalThis as { WebSocket?: unknown }).WebSocket = FakeWebSocket;
    try {
      const client = new ClarityAIBridgeClient(engine);
      client.connect('ws://127.0.0.1:4175', 'tok', { autoReconnect: true });
      expect(openCount).toBe(1);
      lastInstance!.onclose?.();
      expect(client.getSnapshot().reconnectAttempt).toBe(1);
      expect(client.getSnapshot().autoReconnect).toBe(true);
      await vi.advanceTimersByTimeAsync(1100);
      expect(openCount).toBe(2);
      client.disconnect();
      expect(client.getSnapshot().autoReconnect).toBe(false);
      expect(client.getSnapshot().reconnectAttempt).toBe(0);
    } finally {
      (globalThis as { WebSocket?: unknown }).WebSocket = origWS;
      vi.useRealTimers();
    }

    engine.dispose();
  });

  it('supports list_character_presets, characterPreset shortcuts, set_environment visuals, load_world_preset, and manage_levels', async () => {
    const setBloomSpy = vi.fn();
    const setWaterSpy = vi.fn();
    const setEnvSpy = vi.fn();
    const setSkyLabSpy = vi.fn();
    const setWaterLabSpy = vi.fn();
    const mockRenderer: IRenderer = {
      ...createMockRenderer(),
      setBloomEnabled: setBloomSpy,
      isBloomEnabled: () => setBloomSpy.mock.calls.at(-1)?.[0] ?? true,
      setRealisticWater: setWaterSpy,
      isRealisticWater: () => setWaterSpy.mock.calls.at(-1)?.[0] ?? true,
      setRealisticEnvironment: setEnvSpy,
      isRealisticEnvironment: () => setEnvSpy.mock.calls.at(-1)?.[0] ?? true,
      setSkyShaderLab: setSkyLabSpy,
      setWaterShaderLab: setWaterLabSpy,
    };

    const engine = new GameEngine({
      container: {} as HTMLElement,
      renderer: mockRenderer,
      physics: new SimpleAABBPhysics(),
      game: new SandboxGame(),
    });
    engine.setGame(new SandboxGame());

    const worldPresets = [
      { key: 'plains', label: '広大な平原', description: '草原' },
      { key: 'desert_oasis', label: '砂漠とオアシス', description: '砂丘' },
    ];
    const loadWorldSpy = vi.fn((biome: string, timeOfDay: string) => {
      if (!worldPresets.some((w) => w.key === biome)) return null;
      return { biome, timeOfDay, entityCount: 45 };
    });
    const opts = {
      listWorldPresets: () => worldPresets,
      loadWorldPreset: loadWorldSpy,
    };

    // 1. list_character_presets
    const allChars = await executeAIBridgeTool(engine, 'list_character_presets', {}, opts);
    expect(allChars.ok).toBe(true);
    expect((allChars.data as { totalCount: number }).totalCount).toBe(CHARACTER_PRESETS.length);

    const beastChars = await executeAIBridgeTool(
      engine,
      'list_character_presets',
      { proportions: 'beast' },
      opts
    );
    expect(beastChars.ok).toBe(true);
    const beastIds = (beastChars.data as { presets: Array<{ id: string }> }).presets.map((p) => p.id);
    expect(beastIds).toContain('trex');
    expect(beastIds).toContain('kaiju_neon');

    const sheepChars = await executeAIBridgeTool(
      engine,
      'list_character_presets',
      { query: 'sheep' },
      opts
    );
    expect(sheepChars.ok).toBe(true);
    const sheepIds = (sheepChars.data as { presets: Array<{ id: string }> }).presets.map((p) => p.id);
    expect(sheepIds).toContain('sheep_white');
    expect(sheepIds).toContain('sheep_pink');

    const badProp = await executeAIBridgeTool(
      engine,
      'list_character_presets',
      { proportions: 'giant' },
      opts
    );
    expect(badProp.ok).toBe(false);

    // 2. spawn_entities & update_entity with characterPreset shortcut and partial overrides
    const spawnBadPreset = await executeAIBridgeTool(
      engine,
      'spawn_entities',
      {
        entities: [{ id: 'bad_p', name: 'Bad', tag: 'npc', characterPreset: 'unknown_monster' }],
      },
      opts
    );
    expect(spawnBadPreset.ok).toBe(false);

    const spawnPreset = await executeAIBridgeTool(
      engine,
      'spawn_entities',
      {
        entities: [
          {
            id: 'ai_trex',
            name: 'AI Dino',
            tag: 'enemy',
            characterPreset: 'trex',
            renderable: {
              type: 'character3d',
              color: '#22c55e',
              character: { hatStyle: 'crown' },
            },
          },
        ],
      },
      opts
    );
    expect(spawnPreset.ok).toBe(true);
    const spawned = engine.scene.get('ai_trex');
    expect(spawned?.renderable.type).toBe('character3d');
    expect(spawned?.renderable.character?.presetId).toBe('trex');
    expect(spawned?.renderable.character?.proportions).toBe('beast');
    expect(spawned?.renderable.character?.hatStyle).toBe('crown');

    const updBadPreset = await executeAIBridgeTool(
      engine,
      'update_entity',
      { id: 'ai_trex', patch: { characterPreset: 'nonexistent_preset' } },
      opts
    );
    expect(updBadPreset.ok).toBe(false);

    const updPreset = await executeAIBridgeTool(
      engine,
      'update_entity',
      {
        id: 'ai_trex',
        patch: {
          characterPreset: 'sheep_pink',
          renderable: { type: 'character3d', character: { accessory: 'wings' } },
        },
      },
      opts
    );
    expect(updPreset.ok).toBe(true);
    expect(engine.scene.get('ai_trex')?.renderable.character?.presetId).toBe('sheep_pink');
    expect(engine.scene.get('ai_trex')?.renderable.character?.proportions).toBe('animal');
    expect(engine.scene.get('ai_trex')?.renderable.character?.accessory).toBe('wings');

    // 3. set_environment with visuals & validation
    const okVisuals = await executeAIBridgeTool(
      engine,
      'set_environment',
      {
        environment: { skyPreset: 'night' },
        visuals: {
          bloomEnabled: false,
          realisticWater: true,
          realisticEnvironment: true,
          cloudScale: 1.5,
          waveScale: 2.0,
        },
      },
      opts
    );
    expect(okVisuals.ok).toBe(true);
    expect(setBloomSpy).toHaveBeenCalledWith(false);
    expect(setWaterSpy).toHaveBeenCalledWith(true);
    expect(setEnvSpy).toHaveBeenCalledWith(true);
    expect(setSkyLabSpy).toHaveBeenCalledWith({ cloudScale: 1.5 });
    expect(setWaterLabSpy).toHaveBeenCalledWith({ waveScale: 2.0 });

    const badVisualKey = await executeAIBridgeTool(
      engine,
      'set_environment',
      { visuals: { hackFlag: true } },
      opts
    );
    expect(badVisualKey.ok).toBe(false);

    const badVisualRange = await executeAIBridgeTool(
      engine,
      'set_environment',
      { visuals: { waveScale: 9.9 } },
      opts
    );
    expect(badVisualRange.ok).toBe(false);

    const badEnvUrl = await executeAIBridgeTool(
      engine,
      'set_environment',
      { environment: { customBgmUrl: 'https://evil.example.com/bgm.mp3' } },
      opts
    );
    expect(badEnvUrl.ok).toBe(false);

    // 4. load_world_preset
    const badTime = await executeAIBridgeTool(
      engine,
      'load_world_preset',
      { biome: 'plains', timeOfDay: 'midnight' },
      opts
    );
    expect(badTime.ok).toBe(false);

    const unknownBiome = await executeAIBridgeTool(
      engine,
      'load_world_preset',
      { biome: 'volcano', timeOfDay: 'sunset' },
      opts
    );
    expect(unknownBiome.ok).toBe(false);
    expect((unknownBiome.data as { availableBiomes: unknown[] }).availableBiomes).toEqual(
      worldPresets
    );

    const okWorld = await executeAIBridgeTool(
      engine,
      'load_world_preset',
      { biome: 'desert_oasis', timeOfDay: 'sunset' },
      opts
    );
    expect(okWorld.ok).toBe(true);
    expect(loadWorldSpy).toHaveBeenCalledWith('desert_oasis', 'sunset');

    // 5. manage_levels (list exempt from requireConfirm; add/rename/switch/delete; cannot delete last)
    const confirmSpy = vi.fn(() => true);
    const listRes = await executeAIBridgeTool(
      engine,
      'manage_levels',
      { action: 'list' },
      { ...opts, requireConfirm: true, confirmAction: confirmSpy }
    );
    expect(listRes.ok).toBe(true);
    expect(confirmSpy).not.toHaveBeenCalled();
    const initialLevelId = (listRes.data as { activeLevelId: string }).activeLevelId;

    const addRes = await executeAIBridgeTool(
      engine,
      'manage_levels',
      { action: 'add', name: 'Stage 2' },
      opts
    );
    expect(addRes.ok).toBe(true);
    const stage2Id = (addRes.data as { createdLevel: { id: string } }).createdLevel.id;

    const renameRes = await executeAIBridgeTool(
      engine,
      'manage_levels',
      { action: 'rename', id: stage2Id, name: 'Boss Stage' },
      opts
    );
    expect(renameRes.ok).toBe(true);
    expect(
      (renameRes.data as { levels: Array<{ id: string; name: string }> }).levels.find(
        (l) => l.id === stage2Id
      )?.name
    ).toBe('Boss Stage');

    const switchRes = await executeAIBridgeTool(
      engine,
      'manage_levels',
      { action: 'switch', id: initialLevelId, carryVariables: true },
      opts
    );
    expect(switchRes.ok).toBe(true);
    expect((switchRes.data as { activeLevelId: string }).activeLevelId).toBe(initialLevelId);

    const delStage2 = await executeAIBridgeTool(
      engine,
      'manage_levels',
      { action: 'delete', id: stage2Id },
      opts
    );
    expect(delStage2.ok).toBe(true);

    const delLast = await executeAIBridgeTool(
      engine,
      'manage_levels',
      { action: 'delete', id: initialLevelId },
      opts
    );
    expect(delLast.ok).toBe(false);

    engine.dispose();
  });

  it('supports set_variables (with Undo), apply_batch clear/set_variables, and validates update_entity & set_ui_widget patches', async () => {
    const engine = new GameEngine({
      container: {} as HTMLElement,
      renderer: createMockRenderer(),
      physics: new SimpleAABBPhysics(),
      game: new SandboxGame(),
    });
    engine.setGame(new SandboxGame());

    // 1. set_variables: rejects invalid values (NaN / object), sets & deletes valid keys, supports Undo
    const badVar = await executeAIBridgeTool(engine, 'set_variables', {
      variables: { score: Number.NaN },
    });
    expect(badVar.ok).toBe(false);

    const okVars = await executeAIBridgeTool(engine, 'set_variables', {
      variables: { coins: 0, lives: 3, stageName: 'Forest', hardMode: true },
    });
    expect(okVars.ok).toBe(true);
    expect(engine.scene.getVariable('coins')).toBe(0);
    expect(engine.scene.getVariable('lives')).toBe(3);
    expect(engine.scene.getVariable('stageName')).toBe('Forest');
    expect(engine.scene.getVariable('hardMode')).toBe(true);

    const delVars = await executeAIBridgeTool(engine, 'set_variables', {
      variables: { hardMode: null },
      deleteKeys: ['stageName'],
    });
    expect(delVars.ok).toBe(true);
    expect(engine.scene.getVariable('hardMode')).toBeUndefined();
    expect(engine.scene.getVariable('stageName')).toBeUndefined();

    await executeAIBridgeTool(engine, 'undo_last_action', {});
    expect(engine.scene.getVariable('hardMode')).toBe(true);
    expect(engine.scene.getVariable('stageName')).toBe('Forest');

    // 2. apply_batch with clear + set_variables + spawn + set_ui in one atomic Undo step
    const batchRes = await executeAIBridgeTool(engine, 'apply_batch', {
      ops: [
        { op: 'clear', all: true },
        { op: 'set_variables', variables: { coins: 5 } },
        {
          op: 'spawn',
          entities: [
            {
              id: 'val_box',
              name: 'ValBox',
              tag: 'prop',
              transform: { x: 0, y: 1, z: 0, width: 2, height: 2, depth: 2 },
              renderable: { type: 'box3d', color: '#38bdf8' },
            },
          ],
        },
        {
          op: 'set_ui',
          widget: { id: 'ui_coins', type: 'label', label: 'Coins', bindVariable: 'coins', x: 10, y: 10 },
        },
      ],
    });
    expect(batchRes.ok).toBe(true);
    expect(engine.scene.getAll()).toHaveLength(1);
    expect(engine.scene.getVariable('coins')).toBe(5);
    const diag = await executeAIBridgeTool(engine, 'validate_scene', {});
    expect(diag.ok).toBe(true);
    expect(
      (diag.data as { diagnostics: Array<{ code: string }> }).diagnostics.some(
        (d) => d.code === 'unbound_ui_variable'
      )
    ).toBe(false);

    // 3. update_entity rejects non-positive dimensions / NaN / invalid renderable.type
    const badDim = await executeAIBridgeTool(engine, 'update_entity', {
      id: 'val_box',
      patch: { transform: { width: -2 } },
    });
    expect(badDim.ok).toBe(false);
    expect(engine.scene.get('val_box')?.transform.width).toBe(2);

    const badNaN = await executeAIBridgeTool(engine, 'update_entity', {
      id: 'val_box',
      patch: { transform: { x: Number.NaN } },
    });
    expect(badNaN.ok).toBe(false);

    const badRenderType = await executeAIBridgeTool(engine, 'update_entity', {
      id: 'val_box',
      patch: { renderable: { type: 'invalidMesh' } },
    });
    expect(badRenderType.ok).toBe(false);

    // 4. set_ui_widget rejects unknown widget type and NaN coordinates
    const badWidget = await executeAIBridgeTool(engine, 'set_ui_widget', {
      widget: { type: 'unknownWidget', label: 'Bad', x: 10, y: 10 },
    });
    expect(badWidget.ok).toBe(false);

    const badWidgetCoord = await executeAIBridgeTool(engine, 'set_ui_widget', {
      widget: { id: 'ui_coins', x: Number.NaN },
    });
    expect(badWidgetCoord.ok).toBe(false);

    engine.dispose();
  });

  it('list_visual_presets supports category/query filters and spawn_entities preserves visualPreset', async () => {
    const engine = new GameEngine({
      container: {} as HTMLElement,
      renderer: createMockRenderer(),
      physics: new SimpleAABBPhysics(),
      game: new SandboxGame(),
    });
    engine.setGame(new SandboxGame());

    const allRes = await executeAIBridgeTool(engine, 'list_visual_presets', {});
    expect(allRes.ok).toBe(true);
    const allData = allRes.data as { totalCount: number; presets: Array<{ id: string }> };
    expect(allData.totalCount).toBe(VISUAL_PRESET_CATALOG.length);

    const royaleRes = await executeAIBridgeTool(engine, 'list_visual_presets', {
      category: 'royale',
    });
    expect(royaleRes.ok).toBe(true);
    const royaleIds = (royaleRes.data as { presets: Array<{ id: string }> }).presets.map(
      (p) => p.id
    );
    expect(royaleIds).toContain('battle_bus');
    expect(royaleIds).toContain('loot_llama');
    expect(royaleIds).toContain('treasure_chest');

    const queryRes = await executeAIBridgeTool(engine, 'list_visual_presets', {
      query: 'crystal',
    });
    expect(queryRes.ok).toBe(true);
    expect(
      (queryRes.data as { presets: Array<{ id: string }> }).presets.map((p) => p.id)
    ).toContain('crystal_cluster');

    const badCat = await executeAIBridgeTool(engine, 'list_visual_presets', {
      category: 'nonexistent_cat',
    });
    expect(badCat.ok).toBe(false);

    const spawnRes = await executeAIBridgeTool(engine, 'spawn_entities', {
      entities: [
        {
          id: 'vp_chest',
          name: 'Golden Chest',
          tag: 'prop',
          transform: { x: 2, y: 0.5, z: -3, width: 1.4, height: 1.0, depth: 1.0 },
          renderable: {
            type: 'box3d',
            color: '#f59e0b',
            visualPreset: 'treasure_chest',
            visualAccent: '#fef08a',
          },
        },
      ],
    });
    expect(spawnRes.ok).toBe(true);
    const spawned = engine.scene.get('vp_chest');
    expect(spawned?.renderable.visualPreset).toBe('treasure_chest');
    expect(spawned?.renderable.visualAccent).toBe('#fef08a');

    engine.dispose();
  });

  it('exposes all 31 unique tools in AI_MCP_TOOL_CATALOG including query_entities and manage_checkpoints', () => {
    expect(AI_MCP_TOOL_CATALOG).toHaveLength(31);
    const names = AI_MCP_TOOL_CATALOG.map((t) => t.name);
    expect(new Set(names).size).toBe(31);
    expect(names).toContain('patch_entity_script');
    expect(names).toContain('auto_fix_scene');
    expect(names).toContain('query_entities');
    expect(names).toContain('manage_checkpoints');
    expect(names).toContain('list_visual_presets');
    expect(names).toContain('sample_terrain_height');
    expect(names).toContain('scatter_on_terrain');
  });

  it('evaluates Goal Contract assertions in play_and_inspect (PASS and FAIL reporting)', async () => {
    const engine = new GameEngine({
      container: {} as HTMLElement,
      renderer: createMockRenderer(),
      physics: new SimpleAABBPhysics(),
      game: new SandboxGame(),
    });
    engine.setGame(new SandboxGame());

    const batchRes = await executeAIBridgeTool(engine, 'apply_batch', {
      ops: [
        { op: 'clear', all: true },
        { op: 'set_variables', variables: { picked: 0 } },
        {
          op: 'spawn',
          entities: [
            {
              id: 'gc_ground',
              name: 'Ground',
              tag: 'terrain',
              isStatic: true,
              transform: { x: 0, y: -0.5, z: 0, width: 30, height: 1, depth: 30 },
              renderable: { type: 'box3d', color: '#4ade80' },
            },
            {
              id: 'gc_hero',
              name: 'Hero',
              tag: 'player',
              isStatic: false,
              transform: { x: 0, y: 1.0, z: 4, width: 1, height: 1.8, depth: 1 },
              renderable: { type: 'box3d', color: '#38bdf8' },
              components: { playerControl: { mode: '3d', moveSpeed: 8, jumpForce: 10 } },
            },
            {
              id: 'gc_coin',
              name: 'Coin',
              tag: 'coin',
              isStatic: true,
              isTrigger: true,
              transform: { x: 0, y: 1.0, z: 1.5, width: 1.2, height: 1.2, depth: 1.2 },
              renderable: { type: 'sphere3d', color: '#facc15' },
              components: { collectible: { score: 150, destroyOnCollect: true } },
            },
          ],
        },
        {
          op: 'set_script',
          id: 'gc_hero',
          code: `
def on_collide(self, other, ctx, state):
    if other.tag == "coin":
        ctx.set_variable("picked", 1)
`,
        },
      ],
    });
    expect(batchRes.ok, batchRes.error).toBe(true);

    const passRes = await executeAIBridgeTool(engine, 'play_and_inspect', {
      frames: 45,
      stopAfter: true,
      inputs: [{ key: 'KeyW', startFrame: 0, endFrame: 45 }],
      assertions: [
        { label: 'コイン獲得スコア', target: 'score', op: '>=', expected: 150 },
        { target: 'var.picked', op: '==', expected: 1 },
        { target: 'entity.gc_hero.distanceMoved', op: '>', expected: 1.5 },
        { target: 'entity.gc_coin.removed', op: '==', expected: true },
        { target: 'collision.player:coin', op: '==', expected: true },
        { target: 'scriptErrors', op: '==', expected: 0 },
      ],
    });
    expect(passRes.ok, passRes.error).toBe(true);
    const passData = passRes.data as {
      assertionsPassed: boolean;
      assertions: Array<{ passed: boolean; target: string }>;
    };
    expect(passData.assertionsPassed).toBe(true);
    expect(passData.assertions).toHaveLength(6);
    expect(passData.assertions.every((a) => a.passed)).toBe(true);

    const failRes = await executeAIBridgeTool(engine, 'play_and_inspect', {
      frames: 15,
      stopAfter: true,
      assertions: [
        { label: '未移動で高スコアは失敗するはず', target: 'score', op: '>=', expected: 999 },
      ],
    });
    expect(failRes.ok).toBe(true);
    const failData = failRes.data as {
      assertionsPassed: boolean;
      assertions: Array<{ passed: boolean; message: string }>;
    };
    expect(failData.assertionsPassed).toBe(false);
    expect(failData.assertions[0].passed).toBe(false);
    expect(failData.assertions[0].message).toContain('失敗');

    engine.dispose();
  });
});
