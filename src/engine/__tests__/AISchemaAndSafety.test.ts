import { beforeAll, describe, expect, it } from 'vitest';
import {
  BEHAVIOR_CATALOG,
  BGM_PRESET_IDS,
  CHARACTER_PRESETS,
  DEFAULT_WORLD_PRESET_ENTRIES,
  GameEngine,
  SimpleAABBPhysics,
  analyzePythonCodeSmells,
  buildAISelfRepairPrompt,
  buildWebAIBuilderPrompt,
  createEntity,
  diagnoseScene,
  diffScenes,
  executeAIBridgeTool,
  extractAIJsonPayload,
  generateAISpecMarkdown,
  getSceneSummary,
  preloadPythonRuntime,
  previewBatchOpsOnScene,
  serializeEntity,
  validatePythonSafety,
  validateSceneJSON,
  validateScopedBatchOps,
  type IRenderer,
  type SceneJSON,
} from '../index';
import { ASSET_CATALOG } from '../../games/AssetCatalog';
import { createKartGrandPrixScene } from '../../games/KartSampleGame';
import { SandboxGame } from '../../games/SandboxGame';
import { TUTORIAL_SCENES } from '../../games/TutorialScenes';
import { WORLD_BIOME_PRESETS } from '../../games/WorldPresets';
import { AI_STUDIO_BLUEPRINTS } from '../../studios/aiStudioPresets';

function createHeadlessRenderer(): IRenderer {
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
    getRenderStats: () => ({ fps: 60, drawCalls: 1, triangles: 12, geometries: 1 }),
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

describe('AI Integration Step 1: SceneJSON Schema, Summary, AST Safety & Spec Generator', () => {
  beforeAll(async () => {
    await preloadPythonRuntime();
  });

  it('allows safe spec-compliant Python code and blocks dangerous imports, calls, and dunder escapes via AST', () => {
    const safeCode = `
import math
import json
from dataclasses import dataclass
from clarity import apply_damage, create_entity

@dataclass
class Stats:
    hp: int

class Base:
    def __init__(self, x):
        self.x = x

class Hero(Base):
    def __init__(self, x):
        super().__init__(x)

def on_start(self, ctx, state):
    h = Hero(1)
    state.info = json.dumps({"v": math.floor(3.14), "x": h.x})
`;
    const safeRes = validatePythonSafety(safeCode);
    expect(safeRes.checkedByAst).toBe(true);
    expect(safeRes.safe).toBe(true);
    expect(safeRes.issues).toEqual([]);

    const cases: Array<{ name: string; code: string; expectedCode: string }> = [
      { name: 'import js', code: 'import js\njs.alert(1)', expectedCode: 'forbidden_import' },
      { name: 'from pyodide', code: 'from pyodide.ffi import to_js', expectedCode: 'forbidden_import' },
      { name: 'import os', code: 'import os', expectedCode: 'forbidden_import' },
      { name: 'eval', code: 'x = eval("1+1")', expectedCode: 'forbidden_call' },
      { name: 'exec', code: 'exec("a=1")', expectedCode: 'forbidden_call' },
      { name: 'open', code: 'open("/etc/passwd")', expectedCode: 'forbidden_call' },
      { name: '__import__', code: '__import__("os")', expectedCode: 'forbidden_call' },
      { name: 'dunder attr', code: 'x = ().__class__.__subclasses__()', expectedCode: 'forbidden_attribute' },
      { name: 'getattr dunder', code: 'getattr(on_start, "__globals__")', expectedCode: 'forbidden_attribute' },
      { name: 'while True without exit', code: 'def on_update(self, ctx, dt, collisions, state):\n    while True:\n        x = 1', expectedCode: 'infinite_loop' },
      { name: 'while 1 without exit', code: 'while 1:\n    pass', expectedCode: 'infinite_loop' },
      { name: 'while True with nested def return', code: 'while True:\n    def f():\n        return 1', expectedCode: 'infinite_loop' },
      { name: 'syntax error', code: 'def broken(:\n    pass', expectedCode: 'syntax_error' },
    ];

    // break 付きの while True は静的チェックを通過させる（実行時ループ上限が保護）
    expect(validatePythonSafety('while True:\n    if True:\n        break').safe).toBe(true);

    for (const c of cases) {
      const res = validatePythonSafety(c.code);
      expect(res.safe, c.name).toBe(false);
      expect(
        res.issues.some((i) => i.code === c.expectedCode),
        `${c.name}: ${JSON.stringify(res.issues)}`
      ).toBe(true);
    }
  });

  it('validates real scenes (#16 Kart GP & #24 Battle Royale) cleanly', () => {
    const kartRes = validateSceneJSON(createKartGrandPrixScene());
    expect(kartRes.valid, JSON.stringify(kartRes.errors)).toBe(true);
    expect(kartRes.safetyCheckedByAst).toBe(true);

    const br = TUTORIAL_SCENES.find((t) => t.id === 'br-battle-royale')!;
    const brRes = validateSceneJSON(br.createSceneJSON!());
    expect(brRes.valid, JSON.stringify(brRes.errors)).toBe(true);
    expect(brRes.safetyCheckedByAst).toBe(true);
  });

  it('rejects unknown behaviors, duplicate IDs, NaN, cycles, invalid languages, and unsafe AI scripts', () => {
    const badScene = {
      version: 2,
      entities: [
        {
          id: 'a',
          name: 'A',
          tag: 'prop',
          parentId: 'b',
          transform: { x: 0, y: NaN, z: 0, width: -1, height: 1, depth: 1 },
          renderable: { type: 'unknownShape', color: '#fff' },
          components: {
            rigidBody: { mass: 1 },
            patrol: { axis: 'x', range: 3, speed: 'fast', dir: 1 },
            script: { enabled: true, language: 'javascript', code: 'function onUpdate() {}' },
          },
        },
        {
          id: 'b',
          name: 'B',
          tag: 'prop',
          parentId: 'a',
          transform: { x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1 },
          renderable: { type: 'box3d', color: '#fff' },
          components: {
            script: { enabled: true, language: 'python', code: 'import js\njs.fetch("http://evil")' },
          },
        },
        {
          id: 'a',
          name: 'DupA',
          tag: 'prop',
          parentId: 'ghost_parent',
        },
      ],
      uiWidgets: [{ id: 'w1', type: 'invalidWidget', x: 0, y: 0 }],
    };

    const res = validateSceneJSON(badScene);
    expect(res.valid).toBe(false);
    const codes = new Set(res.errors.map((e) => e.code));
    expect(codes.has('invalid_number')).toBe(true);
    expect(codes.has('non_positive_dimension')).toBe(true);
    expect(codes.has('unknown_renderable_type')).toBe(true);
    expect(codes.has('unknown_behavior')).toBe(true);
    expect(codes.has('invalid_field_type')).toBe(true);
    expect(codes.has('unsupported_script_language')).toBe(true);
    expect(codes.has('forbidden_import')).toBe(true);
    expect(codes.has('duplicate_id')).toBe(true);
    expect(codes.has('parent_cycle')).toBe(true);
    expect(codes.has('unknown_widget_type')).toBe(true);
  });

  it('validates character3d proportions/styles/scales and splineRoad3d controlPoints', () => {
    const validScene = {
      version: 2,
      entities: [
        {
          id: 'hero',
          name: 'Hero',
          tag: 'player',
          renderable: {
            type: 'character3d',
            color: '#2563eb',
            character: { presetId: 'heroic_knight', proportions: 'heroic', faceStyle: 'determined', headScale: 1.0 },
          },
        },
        {
          id: 'dino',
          name: 'Dino',
          tag: 'enemy',
          renderable: {
            type: 'character3d',
            color: '#16a34a',
            character: { presetId: 'trex', proportions: 'beast' },
          },
        },
        {
          id: 'sheep',
          name: 'Sheep',
          tag: 'animal',
          renderable: {
            type: 'character3d',
            color: '#f8fafc',
            character: { presetId: 'sheep_white', proportions: 'animal' },
          },
        },
      ],
    };
    const okRes = validateSceneJSON(validScene);
    expect(okRes.valid, JSON.stringify(okRes.errors)).toBe(true);
    expect(okRes.warnings).toEqual([]);

    const badCharAndRoad = {
      version: 2,
      entities: [
        {
          id: 'bad_char',
          name: 'BadChar',
          tag: 'npc',
          renderable: {
            type: 'character3d',
            color: '#fff',
            character: {
              presetId: 'not_a_real_preset',
              proportions: 'giant',
              faceStyle: 'angry_laser',
              headScale: -1,
            },
          },
        },
        {
          id: 'bad_road_short',
          name: 'ShortRoad',
          tag: 'road',
          renderable: {
            type: 'splineRoad3d',
            color: '#333',
            splineRoad: { controlPoints: [{ x: 0, y: 0, z: 0 }] },
          },
        },
        {
          id: 'bad_road_nan',
          name: 'NaNRoad',
          tag: 'road',
          renderable: {
            type: 'splineRoad3d',
            color: '#333',
            splineRoad: {
              controlPoints: [
                { x: 0, y: 0, z: 0 },
                { x: Number.NaN, y: 0, z: 10 },
              ],
            },
          },
        },
      ],
    };
    const badRes = validateSceneJSON(badCharAndRoad);
    expect(badRes.valid).toBe(false);
    expect(badRes.warnings.some((w) => w.code === 'unknown_character_preset')).toBe(true);
    expect(badRes.errors.filter((e) => e.code === 'invalid_character_field').length).toBeGreaterThanOrEqual(3);
    expect(badRes.errors.filter((e) => e.code === 'invalid_spline_road').length).toBeGreaterThanOrEqual(2);
  });

  it('produces compact getSceneSummary omitting Data URLs and large spline arrays', () => {
    const road = createEntity({
      id: 'road_1',
      name: 'Track',
      tag: 'road',
      renderable: {
        type: 'splineRoad3d',
        color: '#334155',
        textureUrl: 'data:image/png;base64,' + 'A'.repeat(2000),
        splineRoad: {
          controlPoints: [
            { x: 0, y: 0, z: 0 },
            { x: 10, y: 0, z: 0 },
            { x: 10, y: 0, z: 10 },
          ],
        },
      },
      components: {
        script: { enabled: true, language: 'python', code: 'def on_start(self, ctx, state):\n    pass\n' },
      },
    });
    const sceneJson: SceneJSON = {
      version: 2,
      entities: [serializeEntity(road)],
      variables: { wood: 40 },
    };

    const summary = getSceneSummary(sceneJson);
    const raw = JSON.stringify(summary);
    expect(raw.includes('data:image/png')).toBe(false);
    expect(summary.entityCount).toBe(1);
    expect(summary.entities[0].splinePointsCount).toBe(3);
    expect(summary.entities[0].scriptInfo?.lines).toBe(3);
    expect(summary.variables.wood).toBe(40);
  });

  it('generates AI specification markdown with all 15 character presets, shaders, world presets, and level APIs', () => {
    const md = generateAISpecMarkdown({
      assets: ASSET_CATALOG.map((a) => ({
        id: a.id,
        name: a.name,
        category: a.category,
        description: a.description,
      })),
      worldPresets: WORLD_BIOME_PRESETS.map(({ key, label, description }) => ({
        key,
        label,
        description,
      })),
    });

    for (const item of BEHAVIOR_CATALOG) {
      expect(md).toContain(`\`${item.key}\``);
    }
    for (const preset of CHARACTER_PRESETS) {
      expect(md).toContain(`\`${preset.id}\``);
    }
    expect(md).toContain('on_start');
    expect(md).toContain('on_update');
    expect(md).toContain('on_collide');
    expect(md).toContain('apply_damage');
    expect(md).toContain('WaterShader');
    expect(md).toContain('SurfaceTextures');
    expect(md).toContain('manage_levels');
    expect(md).toContain('ctx.load_level');
    expect(md).toContain('load_world_preset');
    expect(md).toContain('set_variables');
    expect(md).toContain('ctx.get_hud().get("phase")');
    expect(md).toContain('最小動作例');
    expect(md).toContain('禁止 import');
    expect(md).toContain(`(${ASSET_CATALOG.length} 種)`);
  });

  it('extracts raw JSON, fenced Markdown JSON, batch ops, and builds new/remix/repair prompts', () => {
    const rawScene = extractAIJsonPayload(
      JSON.stringify({
        version: 2,
        entities: [{ id: 'p', name: 'Player', tag: 'player', characterPreset: 'trex' }],
      })
    );
    expect(rawScene.ok).toBe(true);
    if (rawScene.ok && rawScene.payload.kind === 'scene') {
      expect(rawScene.payload.scene.entities[0].renderable.type).toBe('character3d');
      expect(rawScene.payload.scene.entities[0].renderable.character?.presetId).toBe('trex');
    } else {
      throw new Error('Expected scene payload');
    }

    const fenced = extractAIJsonPayload(
      '以下がゲーム JSON です:\n```json\n{"version":2,"visuals":{"bloomEnabled":true},"entities":[{"id":"s","name":"Sheep","tag":"animal","characterPreset":"sheep_pink"}]}\n```\n楽しんでください！'
    );
    expect(fenced.ok).toBe(true);
    if (fenced.ok && fenced.payload.kind === 'scene') {
      expect(fenced.payload.visuals?.bloomEnabled).toBe(true);
      expect(fenced.payload.scene.entities[0].renderable.character?.presetId).toBe('sheep_pink');
    } else {
      throw new Error('Expected fenced scene payload');
    }

    const batch = extractAIJsonPayload('```json\n{"ops":[{"op":"set_environment","environment":{"skyPreset":"night"}}]}\n```');
    expect(batch.ok).toBe(true);
    expect(batch.ok && batch.payload.kind).toBe('batch');

    const bad = extractAIJsonPayload('これは JSON ではないテキストです');
    expect(bad.ok).toBe(false);

    const newPrompt = buildWebAIBuilderPrompt({
      goalJa: '恐竜から逃げるゲーム',
      mode: 'new',
      includePacks: ['core'],
      worldPresets: WORLD_BIOME_PRESETS.map(({ key, label, description }) => ({ key, label, description })),
    });
    expect(newPrompt).toContain('恐竜から逃げるゲーム');
    expect(newPrompt).toContain('SceneJSON (version: 2)');

    const summary = getSceneSummary({ version: 2, entities: [] });
    const remixPrompt = buildWebAIBuilderPrompt({
      goalJa: '夜にしてボスを追加',
      mode: 'remix',
      includePacks: ['core', 'royale'],
      currentSummary: summary,
    });
    expect(remixPrompt).toContain('現在のシーン要約');
    expect(remixPrompt).toContain('apply_batch');

    const repairPrompt = buildAISelfRepairPrompt({
      diagnostics: {
        valid: false,
        safetyCheckedByAst: true,
        errors: [{ path: '$.entities[0]', code: 'forbidden_import', message: 'import js 禁止' }],
        warnings: [],
        diagnostics: [{ severity: 'warning', code: 'floating_collectible', path: '$.entities[1]', message: '浮いています' }],
        stats: { entityCount: 2, triggerCount: 0, scriptCount: 1, uiWidgetCount: 0, playerCount: 1 },
      },
      currentSummary: summary,
    });
    expect(repairPrompt).toContain('forbidden_import');
    expect(repairPrompt).toContain('floating_collectible');
  });

  it('validates all 4 AI_STUDIO_BLUEPRINTS (0 errors, 0 diagnostics) and runs 60 frames with 0 scriptErrors including kaiju KeyF damage and open-world terrain quest', async () => {
    expect(AI_STUDIO_BLUEPRINTS).toHaveLength(4);

    for (const bp of AI_STUDIO_BLUEPRINTS) {
      const diag = diagnoseScene(bp.scene, { checkPythonSafety: true });
      expect(diag.valid, `${bp.id} errors: ${JSON.stringify(diag.errors)}`).toBe(true);
      expect(diag.errors, bp.id).toEqual([]);
      expect(diag.diagnostics, `${bp.id} diagnostics: ${JSON.stringify(diag.diagnostics)}`).toEqual([]);

      const playerDef = bp.scene.entities.find((e) => e.tag === 'player');
      expect(playerDef?.components?.playerControl, `${bp.id} playerControl`).toBeDefined();
      expect((playerDef?.components?.playerControl as { mode?: string } | undefined)?.mode, bp.id).toBe('3d');

      const engine = new GameEngine({
        container: {} as HTMLElement,
        renderer: createHeadlessRenderer(),
        physics: new SimpleAABBPhysics(),
        game: new SandboxGame(),
      });
      engine.importSceneJSON(JSON.stringify(bp.scene));

      const startZ = playerDef?.transform.z ?? 0;
      const inspectRes = await executeAIBridgeTool(engine, 'play_and_inspect', {
        frames: 60,
        stopAfter: true,
        ...(bp.id === 'kaiju_arena'
          ? { inputs: [{ key: 'KeyF', startFrame: 5, endFrame: 7 }] }
          : bp.id === 'dino_escape' || bp.id === 'open_world_dino_frontier'
            ? { inputs: [{ key: 'ArrowUp', startFrame: 5, endFrame: 25 }] }
            : {}),
      });
      expect(inspectRes.ok, `${bp.id}: ${inspectRes.error ?? ''}`).toBe(true);
      const data = inspectRes.data as {
        scriptErrors: unknown[];
        variables: Record<string, unknown>;
        entityStates: Array<{ id: string; after: { pos: [number, number, number] } | null; deltaPos: [number, number, number] | null }>;
      };
      expect(data.scriptErrors, `${bp.id} scriptErrors`).toEqual([]);

      if (bp.id === 'dino_escape') {
        const dinoPlayer = data.entityStates.find((s) => s.id === 'dino_player');
        expect(dinoPlayer?.after?.pos[2]).toBeLessThan(startZ - 1.5);
      }

      if (bp.id === 'open_world_dino_frontier') {
        const owPlayer = data.entityStates.find((s) => s.id === 'ow_player');
        expect(owPlayer?.after?.pos[2]).toBeLessThan(startZ - 1.5);
        expect(bp.scene.entities.some((e) => e.renderable.type === 'terrain3d')).toBe(true);
        expect(bp.scene.uiWidgets?.some((w) => w.type === 'minimap' && w.minimapMode === 'radar')).toBe(true);
      }

      if (bp.id === 'kaiju_arena') {
        expect(Number(data.variables.boss_hp)).toBeLessThan(120);
      }

      engine.dispose();
    }
  });

  it('keeps generateAISpecMarkdown in sync with all BGM_PRESET_IDS and DEFAULT_WORLD_PRESET_ENTRIES', () => {
    const spec = generateAISpecMarkdown({ includePacks: ['core'] });
    for (const bgm of BGM_PRESET_IDS) {
      expect(spec, `missing bgmPreset ${bgm}`).toContain(`\`${bgm}\``);
    }
    expect(DEFAULT_WORLD_PRESET_ENTRIES).toHaveLength(WORLD_BIOME_PRESETS.length);
    for (const wp of WORLD_BIOME_PRESETS) {
      expect(spec, `missing world preset ${wp.key}`).toContain(`\`${wp.key}\``);
    }
  });

  it('detects Python API misuses (dict attr access, camelCase hooks/APIs, unknown entity IDs & variables) without false positives', () => {
    const buggyScene: SceneJSON = {
      version: 2,
      variables: { declared_var: 1 },
      entities: [
        {
          id: 'ground',
          name: 'Ground',
          tag: 'terrain',
          isStatic: true,
          isTrigger: false,
          vx: 0,
          vy: 0,
          vz: 0,
          gravityScale: 0,
          transform: {
            x: 0,
            y: -0.5,
            z: 0,
            rotationX: 0,
            rotationY: 0,
            rotationZ: 0,
            scaleX: 1,
            scaleY: 1,
            scaleZ: 1,
            width: 20,
            height: 1,
            depth: 20,
          },
          renderable: { type: 'box3d', color: '#4ade80' },
        },
        {
          id: 'hero',
          name: 'Hero',
          tag: 'player',
          isStatic: false,
          isTrigger: false,
          vx: 0,
          vy: 0,
          vz: 0,
          gravityScale: 1,
          transform: {
            x: 0,
            y: 1,
            z: 0,
            rotationX: 0,
            rotationY: 0,
            rotationZ: 0,
            scaleX: 1,
            scaleY: 1,
            scaleZ: 1,
            width: 1,
            height: 1.8,
            depth: 1,
          },
          renderable: { type: 'box3d', color: '#38bdf8' },
          components: {
            script: {
              enabled: true,
              language: 'python',
              code: `
def onUpdate(self, ctx, dt, collisions, state):
    if ctx.get_hud().phase != "playing":
        return
    hud = ctx.get_hud()
    s = hud.score
    ray = ctx.get_camera_aim_ray()
    if ray:
        o = ray.origin
    ctx.setVariable("x", s)
    if ctx.input.wasPressed("KeyF"):
        applyDamage(self, 5, "enemy", ctx)
    missing = ctx.scene.get("does_not_exist")
    val = ctx.get_variable("undeclared_var")
`,
            },
          },
        },
      ],
    };

    const diag = diagnoseScene(buggyScene, { checkPythonSafety: true });
    expect(diag.valid).toBe(true);
    const codes = diag.diagnostics.map((d) => d.code);
    expect(codes).toContain('python_camelcase_hook');
    expect(codes).toContain('python_dict_attr_access');
    expect(codes.filter((c) => c === 'python_dict_attr_access').length).toBeGreaterThanOrEqual(3);
    expect(codes).toContain('python_camelcase_api');
    expect(codes).toContain('python_unknown_entity_id');
    expect(codes).toContain('python_unknown_variable');

    const smells = analyzePythonCodeSmells('if ctx.get_hud().phase == "playing":\n    pass\n');
    expect(smells.some((s) => s.id.startsWith('dict_attr_'))).toBe(true);

    // Clean script using dict .get(), subscript, dynamic create_entity ID, and reassigned variable
    const cleanScene: SceneJSON = {
      ...buggyScene,
      entities: [
        buggyScene.entities[0],
        {
          ...buggyScene.entities[1],
          components: {
            script: {
              enabled: true,
              language: 'python',
              code: `
from clarity import create_entity, apply_damage

def on_start(self, ctx, state):
    ctx.set_variable("runtime_score", 0)
    bullet = create_entity({"id": "dyn_bullet", "name": "Bullet", "tag": "bullet"})
    ctx.scene.add(bullet)

def on_update(self, ctx, dt, collisions, state):
    hud = ctx.get_hud()
    if hud.get("phase") != "playing":
        return
    hud = self
    _tag = hud.tag
    ray = ctx.get_camera_aim_ray()
    if ray:
        _o = ray["origin"]
    _b = ctx.scene.get("dyn_bullet")
    _g = ctx.scene.get("ground")
    _v1 = ctx.get_variable("declared_var")
    _v2 = ctx.get_variable("runtime_score")
`,
            },
          },
        },
      ],
    };

    const cleanDiag = diagnoseScene(cleanScene, { checkPythonSafety: true });
    expect(cleanDiag.valid).toBe(true);
    expect(cleanDiag.diagnostics).toEqual([]);
  });

  it('detects terrain_embedded, terrain_floating, and unreachable_goal playability issues without false positives', () => {
    const terrainScene: SceneJSON = {
      version: 2,
      entities: [
        {
          id: 'ter',
          name: 'Highlands',
          tag: 'ground',
          isStatic: true,
          isTrigger: false,
          vx: 0,
          vy: 0,
          vz: 0,
          gravityScale: 0,
          transform: {
            x: 0,
            y: 0,
            z: 0,
            rotationX: 0,
            rotationY: 0,
            rotationZ: 0,
            scaleX: 1,
            scaleY: 1,
            scaleZ: 1,
            width: 120,
            height: 1,
            depth: 120,
          },
          renderable: {
            type: 'terrain3d',
            color: '#4ade80',
            terrain: { seed: 42, width: 120, depth: 120, heightScale: 12, flatCenterRadius: 15 },
          },
        },
        {
          id: 'ok_player',
          name: 'Hero',
          tag: 'player',
          isStatic: false,
          isTrigger: false,
          vx: 0,
          vy: 0,
          vz: 0,
          gravityScale: 1,
          transform: {
            x: 0,
            y: 0.9,
            z: 0,
            rotationX: 0,
            rotationY: 0,
            rotationZ: 0,
            scaleX: 1,
            scaleY: 1,
            scaleZ: 1,
            width: 1,
            height: 1.8,
            depth: 1,
          },
          renderable: { type: 'box3d', color: '#38bdf8' },
          components: { playerControl: { mode: '3d', moveSpeed: 7, jumpForce: 10, flyMode: false } },
        },
        {
          id: 'buried_coin',
          name: 'Buried Coin',
          tag: 'coin',
          isStatic: true,
          isTrigger: true,
          vx: 0,
          vy: 0,
          vz: 0,
          gravityScale: 0,
          transform: {
            x: 2,
            y: -5,
            z: 2,
            rotationX: 0,
            rotationY: 0,
            rotationZ: 0,
            scaleX: 1,
            scaleY: 1,
            scaleZ: 1,
            width: 1,
            height: 1,
            depth: 1,
          },
          renderable: { type: 'sphere3d', color: '#facc15' },
          components: { collectible: { score: 100, destroyOnCollect: true } },
        },
        {
          id: 'sky_coin',
          name: 'Sky Coin',
          tag: 'coin',
          isStatic: true,
          isTrigger: true,
          vx: 0,
          vy: 0,
          vz: 0,
          gravityScale: 0,
          transform: {
            x: -2,
            y: 12,
            z: 2,
            rotationX: 0,
            rotationY: 0,
            rotationZ: 0,
            scaleX: 1,
            scaleY: 1,
            scaleZ: 1,
            width: 1,
            height: 1,
            depth: 1,
          },
          renderable: { type: 'sphere3d', color: '#facc15' },
          components: { collectible: { score: 100, destroyOnCollect: true } },
        },
      ],
    };

    const terDiag = diagnoseScene(terrainScene);
    expect(terDiag.diagnostics.some((d) => d.code === 'terrain_embedded' && d.entityId === 'buried_coin')).toBe(true);
    expect(terDiag.diagnostics.some((d) => d.code === 'terrain_floating' && d.entityId === 'sky_coin')).toBe(true);
    expect(terDiag.diagnostics.some((d) => d.entityId === 'ok_player')).toBe(false);

    // Unreachable platform goal (jumpForce=10 => maxJumpHeight ~2.08m, goal at y=15m)
    const highGoalScene: SceneJSON = {
      version: 2,
      entities: [
        {
          id: 'base_floor',
          name: 'Base Floor',
          tag: 'terrain',
          isStatic: true,
          isTrigger: false,
          vx: 0,
          vy: 0,
          vz: 0,
          gravityScale: 0,
          transform: { x: 0, y: -0.5, z: 0, rotationX: 0, rotationY: 0, rotationZ: 0, scaleX: 1, scaleY: 1, scaleZ: 1, width: 20, height: 1, depth: 20 },
          renderable: { type: 'box3d', color: '#4ade80' },
        },
        {
          id: 'high_ledge',
          name: 'High Ledge',
          tag: 'terrain',
          isStatic: true,
          isTrigger: false,
          vx: 0,
          vy: 0,
          vz: 0,
          gravityScale: 0,
          transform: { x: 0, y: 14, z: -8, rotationX: 0, rotationY: 0, rotationZ: 0, scaleX: 1, scaleY: 1, scaleZ: 1, width: 6, height: 1, depth: 6 },
          renderable: { type: 'box3d', color: '#94a3b8' },
        },
        {
          id: 'jumper',
          name: 'Jumper',
          tag: 'player',
          isStatic: false,
          isTrigger: false,
          vx: 0,
          vy: 0,
          vz: 0,
          gravityScale: 1,
          transform: { x: 0, y: 1, z: 0, rotationX: 0, rotationY: 0, rotationZ: 0, scaleX: 1, scaleY: 1, scaleZ: 1, width: 1, height: 1.8, depth: 1 },
          renderable: { type: 'box3d', color: '#38bdf8' },
          components: { playerControl: { mode: '3d', moveSpeed: 7, jumpForce: 10, flyMode: false } },
        },
        {
          id: 'high_goal',
          name: 'High Goal',
          tag: 'goal',
          isStatic: true,
          isTrigger: true,
          vx: 0,
          vy: 0,
          vz: 0,
          gravityScale: 0,
          transform: { x: 0, y: 15.5, z: -8, rotationX: 0, rotationY: 0, rotationZ: 0, scaleX: 1, scaleY: 1, scaleZ: 1, width: 2, height: 2, depth: 2 },
          renderable: { type: 'box3d', color: '#10b981' },
          components: { goal: { requireAllCollectibles: false, bonusScore: 500, nextLevel: '' } },
        },
      ],
    };

    const reachDiag = diagnoseScene(highGoalScene);
    expect(reachDiag.diagnostics.some((d) => d.code === 'unreachable_goal' && d.entityId === 'high_goal')).toBe(true);

    // Adding a jumpPad suppresses unreachable_goal since player can launch up
    const withPadScene: SceneJSON = {
      ...highGoalScene,
      entities: [
        ...highGoalScene.entities,
        {
          id: 'pad_1',
          name: 'Jump Pad',
          tag: 'jumppad',
          isStatic: true,
          isTrigger: false,
          vx: 0,
          vy: 0,
          vz: 0,
          gravityScale: 0,
          transform: { x: 0, y: 0.25, z: -3, rotationX: 0, rotationY: 0, rotationZ: 0, scaleX: 1, scaleY: 1, scaleZ: 1, width: 2, height: 0.5, depth: 2 },
          renderable: { type: 'cylinder3d', color: '#f59e0b' },
          components: { jumpPad: { bounceForce: 28 } },
        },
      ],
    };
    const padDiag = diagnoseScene(withPadScene);
    expect(padDiag.diagnostics.some((d) => d.code === 'unreachable_goal')).toBe(false);
  });

  it('validates scoped entity remix ops and generates strict scoped_remix & repair prompts', () => {
    const hero = serializeEntity(
      createEntity({
        id: 'hero_1',
        name: 'Hero',
        tag: 'player',
        transform: { x: 0, y: 1, z: 0, width: 1, height: 1.8, depth: 1 },
      })
    );

    const prompt = buildWebAIBuilderPrompt({
      goalJa: '見た目を変えて浮遊させて',
      mode: 'scoped_remix',
      includePacks: ['core'],
      targetEntities: [hero],
      allowSpawn: false,
    });
    expect(prompt).toContain('選択エンティティ限定の部分リミックス');
    expect(prompt).toContain('`hero_1`');
    expect(prompt).toContain('{ "ops": [...] }');
    expect(prompt).toContain('"name": "Hero"');

    const okCheck = validateScopedBatchOps(
      [
        { op: 'update_entity', id: 'hero_1', patch: { characterPreset: 'trex' } },
        {
          op: 'set_entity_script',
          id: 'hero_1',
          code: 'def on_update(self, ctx, dt, collisions, state):\n    pass\n',
        },
      ],
      { allowedEntityIds: ['hero_1'] }
    );
    expect(okCheck.allowed).toBe(true);
    expect(okCheck.violations).toHaveLength(0);
    expect(okCheck.touchedEntityIds).toEqual(['hero_1']);

    const badCheck = validateScopedBatchOps(
      [
        { op: 'clear_scene', all: true },
        { op: 'update_entity', id: 'ground_1', patch: { name: 'Hacked' } },
        { op: 'spawn_entities', entities: [{ name: 'Extra' }] },
        { op: 'delete_entity', id: 'hero_1' },
        { op: 'set_environment', environment: { skyPreset: 'night' } },
      ],
      { allowedEntityIds: ['hero_1'], allowSpawn: false }
    );
    expect(badCheck.allowed).toBe(false);
    expect(badCheck.violations).toHaveLength(5);

    const spawnAllowed = validateScopedBatchOps(
      [{ op: 'spawn_entities', entities: [{ name: 'ShieldOrb' }] }],
      { allowedEntityIds: ['hero_1'], allowSpawn: true }
    );
    expect(spawnAllowed.allowed).toBe(true);

    const repair = buildAISelfRepairPrompt({
      scopedViolations: badCheck.violations,
      scopedTargetIds: ['hero_1'],
      allowSpawn: false,
    });
    expect(repair).toContain('選択エンティティ限定スコープ違反');
    expect(repair).toContain('`hero_1`');
    expect(repair).toContain('ground_1');
  });

  it('previews batch ops on a scratch scene without mutating baseScene and produces accurate pre-apply diff', () => {
    const baseScene: SceneJSON = {
      version: 2,
      entities: [
        serializeEntity(
          createEntity({
            id: 'ground_1',
            name: 'Ground',
            tag: 'ground',
            isStatic: true,
            transform: { x: 0, y: -0.5, z: 0, width: 20, height: 1, depth: 20 },
          })
        ),
        serializeEntity(
          createEntity({
            id: 'hero_1',
            name: 'Hero',
            tag: 'player',
            transform: { x: 0, y: 1, z: 0, width: 1, height: 1.8, depth: 1 },
          })
        ),
      ],
      variables: { score_bonus: 0 },
    };

    const preview = previewBatchOpsOnScene(baseScene, [
      { op: 'update', id: 'hero_1', patch: { characterPreset: 'trex', transform: { x: 3 } } },
      { op: 'set_script', id: 'hero_1', code: 'def on_start(self, ctx, state):\n    ctx.set_variable("ready", True)\n' },
      { op: 'spawn', entities: [{ id: 'orb_1', name: 'Orb', tag: 'coin', isTrigger: true }] },
      { op: 'delete', id: 'ground_1' },
      { op: 'set_variables', variables: { score_bonus: 50 }, deleteKeys: [] },
      { op: 'set_environment', environment: { skyPreset: 'sunset' } },
    ]);

    expect(preview.ok).toBe(true);
    if (!preview.ok) return;

    // baseScene must remain untouched
    expect(baseScene.entities).toHaveLength(2);
    expect(baseScene.entities[1].transform.x).toBe(0);
    expect(baseScene.variables?.score_bonus).toBe(0);

    const diff = diffScenes(baseScene, preview.previewScene);
    expect(diff.addedEntities.map((e) => e.id)).toEqual(['orb_1']);
    expect(diff.removedEntities.map((e) => e.id)).toEqual(['ground_1']);
    expect(diff.updatedEntities.some((e) => e.id === 'hero_1' && Boolean(e.codeDiff))).toBe(true);
    expect(preview.previewScene.variables?.score_bonus).toBe(50);
    expect(preview.previewScene.environment?.skyPreset).toBe('sunset');

    const bad = previewBatchOpsOnScene(baseScene, [{ op: 'update', id: 'missing_id', patch: { name: 'X' } }]);
    expect(bad.ok).toBe(false);
  });
});
