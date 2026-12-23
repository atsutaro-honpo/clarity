import { beforeAll, describe, expect, it } from 'vitest';
import {
  BEHAVIOR_CATALOG,
  createEntity,
  generateAISpecMarkdown,
  getSceneSummary,
  preloadPythonRuntime,
  serializeEntity,
  validatePythonSafety,
  validateSceneJSON,
  type SceneJSON,
} from '../index';
import { ASSET_CATALOG } from '../../games/AssetCatalog';
import { createKartGrandPrixScene } from '../../games/KartSampleGame';
import { TUTORIAL_SCENES } from '../../games/TutorialScenes';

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

  it('generates AI specification markdown from live BEHAVIOR_CATALOG and supplied assets', () => {
    const md = generateAISpecMarkdown({
      assets: ASSET_CATALOG.map((a) => ({
        id: a.id,
        name: a.name,
        category: a.category,
        description: a.description,
      })),
    });

    for (const item of BEHAVIOR_CATALOG) {
      expect(md).toContain(`\`${item.key}\``);
    }
    expect(md).toContain('on_start');
    expect(md).toContain('on_update');
    expect(md).toContain('on_collide');
    expect(md).toContain('apply_damage');
    expect(md).toContain('禁止 import');
    expect(md).toContain(`(${ASSET_CATALOG.length} 種)`);
  });
});
