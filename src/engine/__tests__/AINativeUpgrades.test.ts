import { beforeAll, describe, expect, it } from 'vitest';
import {
  GameEngine,
  Scene,
  SimpleAABBPhysics,
  applyScriptPatches,
  autoFixPythonApiCode,
  autoFixSceneIssues,
  buildAISelfRepairPrompt,
  buildWebAIBuilderPrompt,
  createEntity,
  createUIWidget,
  executeAIBridgeTool,
  extractAIJsonPayload,
  normalizeCharacterAppearance,
  parsePlaytestPlan,
  preloadPythonRuntime,
  previewBatchOpsOnScene,
  querySceneEntities,
  sampleTerrainHeight,
  verifySceneRuntimePlaytest,
  type IRenderer,
} from '../index';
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

function createHeadlessEngine(): GameEngine {
  const engine = new GameEngine({
    container: {} as HTMLElement,
    renderer: createMockRenderer(),
    physics: new SimpleAABBPhysics(),
    game: new SandboxGame(),
  });
  engine.setGame(new SandboxGame());
  return engine;
}

describe('AI-Native Upgrades: Deterministic Auto-Fix, Script Patch & Goal Contract', () => {
  beforeAll(async () => {
    await preloadPythonRuntime();
  });

  describe('Deterministic Auto-Fixer', () => {
    it('rewrites legacy camelCase Python hooks and APIs outside comments and strings', () => {
      const code = [
        '# keep onStart and ctx.setVariable in comment',
        'def onStart(self, ctx, state):',
        '    msg = "ctx.getVariable(\'score\') stays untouched"',
        '    if ctx.input.isDown("Space"):',
        '        ctx.setVariable("score", ctx.getVariable("score") + 1)',
        '        ctx.sound.playCoin()',
        '        applyDamage(self, 10)',
      ].join('\n');

      const res = autoFixPythonApiCode(code);
      expect(res.changed).toBe(true);
      expect(res.code).toContain('# keep onStart and ctx.setVariable in comment');
      expect(res.code).toContain('def on_start(self, ctx, state):');
      expect(res.code).toContain('msg = "ctx.getVariable(\'score\') stays untouched"');
      expect(res.code).toContain('ctx.input.is_down("Space")');
      expect(res.code).toContain('ctx.set_variable("score", ctx.get_variable("score") + 1)');
      expect(res.code).toContain('ctx.sound.play_coin()');
      expect(res.code).toContain('apply_damage(self, 10)');
    });

    it('fixes invalid transforms, non-static floors, preset typos, and buried terrain entities without touching floating platforms', () => {
      const scene = new Scene();
      const terrain = createEntity({
        id: 'terrain-main',
        name: 'MainTerrain',
        tag: 'terrain',
        isStatic: true,
        transform: { x: 0, y: 0, z: 0, width: 120, height: 1, depth: 120 },
        renderable: {
          type: 'terrain3d',
          color: '#4ade80',
          terrain: {
            biome: 'grassland',
            width: 120,
            depth: 120,
            segments: 16,
            heightScale: 6,
            seed: 7,
          },
        },
      });
      const groundY = sampleTerrainHeight(terrain, 5, 5);
      expect(groundY).not.toBeNull();
      const gy = groundY!;
      scene.add(terrain);
      scene.add(
        createEntity({
          id: 'floor-1',
          name: 'Stage Floor',
          tag: 'ground',
          isStatic: false,
          transform: { x: 0, y: -0.5, z: 0, width: 20, height: 1, depth: 20 },
          renderable: { type: 'box3d', color: '#64748b' },
        })
      );
      scene.add(
        createEntity({
          id: 'hero-1',
          name: 'Hero',
          tag: 'player',
          transform: { x: 5, y: gy - 5, z: 5, width: 1, height: 2, depth: 1 },
          renderable: {
            type: 'character3d',
            color: '#3b82f6',
            character: normalizeCharacterAppearance({ presetId: 'heroic_knigh' }),
          },
          components: {
            script: {
              enabled: true,
              language: 'python',
              code: 'def onUpdate(self, ctx, dt, collisions, state):\n    pass',
            },
          },
        })
      );
      scene.add(
        createEntity({
          id: 'floating-platform',
          name: 'Floating Platform',
          tag: 'platform',
          isStatic: true,
          transform: { x: 5, y: gy + 12, z: 5, width: 4, height: 1, depth: 4 },
          renderable: { type: 'box3d', color: '#f59e0b' },
        })
      );

      const json = scene.toJSON();
      json.entities[1].transform.scaleX = -2;

      const fixed = autoFixSceneIssues(json);
      expect(fixed.fixed).toBe(true);
      const floor = fixed.scene.entities.find((e) => e.id === 'floor-1')!;
      expect(floor.isStatic).toBe(true);
      expect(floor.transform.scaleX).toBe(1);

      const hero = fixed.scene.entities.find((e) => e.id === 'hero-1')!;
      expect(hero.renderable.character?.presetId).toBe('heroic_knight');
      expect(hero.transform.y).toBeCloseTo(gy + 1, 2);
      expect((hero.components?.script as { code: string }).code).toContain('def on_update(');

      // デフォルトでは浮遊足場は勝手に地面へ落とさない
      const plat = fixed.scene.entities.find((e) => e.id === 'floating-platform')!;
      expect(plat.transform.y).toBeCloseTo(gy + 12, 2);
    });

    it('supports auto_fix_scene MCP tool with dryRun and Undo', async () => {
      const engine = createHeadlessEngine();
      engine.scene.add(
        createEntity({
          id: 'bad-floor',
          name: 'Main Ground',
          tag: 'ground',
          isStatic: false,
          transform: { x: 0, y: 0, z: 0, width: 16, height: 1, depth: 16 },
          renderable: { type: 'box3d', color: '#22c55e' },
        })
      );

      const dry = await executeAIBridgeTool(engine, 'auto_fix_scene', { dryRun: true });
      expect(dry.ok).toBe(true);
      expect((dry.data as { applied: boolean; changeCount: number }).applied).toBe(false);
      expect((dry.data as { changeCount: number }).changeCount).toBeGreaterThan(0);
      expect(engine.scene.get('bad-floor')?.isStatic).toBe(false);

      const apply = await executeAIBridgeTool(engine, 'auto_fix_scene', {});
      expect(apply.ok).toBe(true);
      expect((apply.data as { applied: boolean }).applied).toBe(true);
      expect(engine.scene.get('bad-floor')?.isStatic).toBe(true);

      const undone = await executeAIBridgeTool(engine, 'undo_last_action', {});
      expect(undone.ok).toBe(true);
      expect(engine.scene.get('bad-floor')?.isStatic).toBe(false);
      engine.dispose();
    });
  });

  describe('patch_entity_script & batch patch_script', () => {
    it('applies search/replace and line-range edits atomically and reports diff summary', () => {
      const src = ['speed = 4', 'def on_update(self, ctx, dt, collisions, state):', '    x = speed * dt'].join('\n');
      const okRes = applyScriptPatches(src, [
        { search: 'speed = 4', replace: 'speed = 9' },
        { startLine: 3, endLine: 3, replace: '    self.transform.x += speed * dt' },
      ]);
      expect(okRes.ok).toBe(true);
      if (okRes.ok) {
        expect(okRes.code).toContain('speed = 9');
        expect(okRes.code).toContain('self.transform.x += speed * dt');
        expect(okRes.diffSummary.addedLines).toBeGreaterThan(0);
        expect(okRes.diffSummary.preview).toContain('@@');
      }

      // 2件目が失敗したらエラーを返す（原子性）
      const failRes = applyScriptPatches(src, [
        { search: 'speed = 4', replace: 'speed = 10' },
        { search: 'non_existent_token', replace: 'foo' },
      ]);
      expect(failRes.ok).toBe(false);
      if (!failRes.ok) {
        expect(failRes.failedIndex).toBe(1);
      }
    });

    it('rejects ambiguous search matches unless replaceAll is true', () => {
      const src = 'a = 1\nb = 1\n';
      const amb = applyScriptPatches(src, [{ search: '1', replace: '2' }]);
      expect(amb.ok).toBe(false);

      const all = applyScriptPatches(src, [{ search: '1', replace: '2', replaceAll: true }]);
      expect(all.ok).toBe(true);
      if (all.ok) {
        expect(all.code).toBe('a = 2\nb = 2\n');
      }
    });

    it('blocks unsafe patched Python via AST gate and supports preview/apply_batch', async () => {
      const engine = createHeadlessEngine();
      engine.scene.add(
        createEntity({
          id: 'runner',
          name: 'Runner',
          tag: 'player',
          transform: { x: 0, y: 1, z: 0, width: 1, height: 1, depth: 1 },
          renderable: { type: 'box3d', color: '#38bdf8' },
          components: {
            script: {
              enabled: true,
              language: 'python',
              code: 'def on_update(self, ctx, dt, collisions, state):\n    self.transform.x += 1.0 * dt',
            },
          },
        })
      );

      // 危険な import を混ぜるパッチは AST ゲートで拒否され、元コードは無傷
      const bad = await executeAIBridgeTool(engine, 'patch_entity_script', {
        id: 'runner',
        edits: [{ search: 'def on_update', replace: 'import os\ndef on_update' }],
      });
      expect(bad.ok).toBe(false);
      expect((engine.scene.get('runner')?.components.script as { code: string }).code).not.toContain(
        'import os'
      );

      // 正常パッチ（apply_batch 経由 + previewBatchOpsOnScene 経由）
      const preview = previewBatchOpsOnScene(engine.scene.toJSON(), [
        {
          op: 'patch_script',
          id: 'runner',
          edits: [{ search: '1.0 * dt', replace: '3.5 * dt' }],
        },
      ]);
      expect(preview.ok).toBe(true);
      if (preview.ok) {
        const sc = preview.previewScene.entities.find((e) => e.id === 'runner')?.components
          ?.script as { code: string };
        expect(sc.code).toContain('3.5 * dt');
      }

      const batchRes = await executeAIBridgeTool(engine, 'apply_batch', {
        ops: [
          {
            op: 'patch_script',
            id: 'runner',
            edits: [{ search: '1.0 * dt', replace: '3.5 * dt' }],
          },
        ],
      });
      expect(batchRes.ok).toBe(true);
      expect((engine.scene.get('runner')?.components.script as { code: string }).code).toContain(
        '3.5 * dt'
      );
      engine.dispose();
    });
  });

  describe('Goal Contract playtestPlan verification', () => {
    it('extracts optional playtestPlan from AI JSON without polluting SceneJSON', () => {
      const raw = JSON.stringify({
        version: 2,
        entities: [],
        playtestPlan: {
          frames: 90,
          inputs: [{ key: 'KeyW', startFrame: 0, endFrame: 60 }],
          assertions: [
            { label: 'No script errors', target: 'scriptErrors', op: '==', expected: 0 },
          ],
        },
      });
      const extracted = extractAIJsonPayload(raw);
      expect(extracted.ok).toBe(true);
      if (extracted.ok) {
        expect(extracted.payload.kind).toBe('scene');
        expect(extracted.payload.playtestPlan?.frames).toBe(90);
        expect(extracted.payload.playtestPlan?.assertions).toHaveLength(1);
        if (extracted.payload.kind === 'scene') {
          expect('playtestPlan' in extracted.payload.scene).toBe(false);
        }
      }

      const invalid = parsePlaytestPlan({ assertions: [{ target: 'score', op: 'invalid', expected: 1 }] });
      expect(invalid.error).toBeDefined();
    });

    it('evaluates Goal Contract assertions inside verifySceneRuntimePlaytest', async () => {
      const scene = new Scene();
      scene.add(
        createEntity({
          id: 'ground',
          name: 'Ground',
          tag: 'ground',
          isStatic: true,
          transform: { x: 0, y: -0.5, z: 0, width: 40, height: 1, depth: 40 },
          renderable: { type: 'box3d', color: '#4ade80' },
        })
      );
      scene.add(
        createEntity({
          id: 'hero',
          name: 'Hero',
          tag: 'player',
          transform: { x: 0, y: 1, z: 0, width: 1, height: 2, depth: 1 },
          renderable: { type: 'box3d', color: '#3b82f6' },
          components: {
            script: {
              enabled: true,
              language: 'python',
              code: [
                'def on_update(self, ctx, dt, collisions, state):',
                '    if ctx.input.is_down("KeyD"):',
                '        self.transform.x += 5.0 * dt',
                '        ctx.set_variable("moved", True)',
              ].join('\n'),
            },
          },
        })
      );

      const passRes = await verifySceneRuntimePlaytest(scene.toJSON(), {
        playtestPlan: {
          frames: 60,
          inputs: [{ key: 'KeyD', startFrame: 0, endFrame: 45 }],
          assertions: [
            { label: 'Moved right', target: 'entity.hero.deltaX', op: '>', expected: 1 },
            { label: 'Var set', target: 'var.moved', op: '==', expected: true },
            { label: 'No errors', target: 'scriptErrors', op: '==', expected: 0 },
          ],
        },
      });
      expect(passRes.ok).toBe(true);
      expect(passRes.usedPlaytestPlan).toBe(true);
      expect(passRes.assertionsPassed).toBe(true);
      expect(passRes.assertionResults?.every((r) => r.passed)).toBe(true);

      const failRes = await verifySceneRuntimePlaytest(scene.toJSON(), {
        playtestPlan: {
          frames: 60,
          inputs: [],
          assertions: [
            { label: 'Should fail without input', target: 'entity.hero.deltaX', op: '>', expected: 2 },
          ],
        },
      });
      expect(failRes.ok).toBe(false);
      expect(failRes.assertionsPassed).toBe(false);
      expect(failRes.issues.some((i) => i.code === 'assertion_failed')).toBe(true);

      const repairPrompt = buildAISelfRepairPrompt({
        assertionResults: failRes.assertionResults,
        autoFixSummary: '- Hero: Python "onUpdate(" → "on_update(" (1箇所)',
      });
      expect(repairPrompt).toContain('Goal Contract');
      expect(repairPrompt).toContain('Should fail without input');
      expect(repairPrompt).toContain('決定論的オートフィクサー');

      const genPrompt = buildWebAIBuilderPrompt({
        mode: 'new',
        goalJa: 'コインを集める 3D ゲーム',
        includePacks: ['core'],
      });
      expect(genPrompt).toContain('playtestPlan');
    });
  });

  describe('Priority A: query_entities & manage_checkpoints', () => {
    it('filters entities spatially and returns script/UI dependency graph', async () => {
      const engine = createHeadlessEngine();
      engine.scene.add(
        createEntity({
          id: 'hero',
          name: 'Hero',
          tag: 'player',
          transform: { x: 0, y: 1, z: 0, width: 1, height: 2, depth: 1 },
          renderable: { type: 'box3d', color: '#3b82f6' },
          components: {
            script: {
              enabled: true,
              language: 'python',
              code: 'def on_update(self, ctx, dt, collisions, state):\n    g = ctx.scene.get("goal_gate")\n    s = ctx.get_variable("score")\n    ctx.set_variable("score", s + 1)',
            },
          },
        })
      );
      engine.scene.add(
        createEntity({
          id: 'enemy_near',
          name: 'Near Slime',
          tag: 'enemy',
          transform: { x: 6, y: 1, z: 0, width: 1, height: 1, depth: 1 },
          renderable: { type: 'sphere3d', color: '#ef4444' },
        })
      );
      engine.scene.add(
        createEntity({
          id: 'enemy_far',
          name: 'Far Dragon',
          tag: 'enemy',
          transform: { x: 50, y: 1, z: 0, width: 3, height: 3, depth: 3 },
          renderable: { type: 'box3d', color: '#991b1b' },
        })
      );
      engine.scene.add(
        createEntity({
          id: 'goal_gate',
          name: 'Goal Gate',
          tag: 'goal',
          transform: { x: 10, y: 1, z: 0, width: 2, height: 3, depth: 1 },
          renderable: { type: 'box3d', color: '#facc15' },
        })
      );
      engine.scene.addUIWidget(
        createUIWidget({
          id: 'hud_score',
          type: 'label',
          label: 'Score',
          x: 2,
          y: 2,
          bindVariable: 'score',
        })
      );

      const nearRes = querySceneEntities(engine.scene, {
        near: { x: 0, z: 0, radius: 12 },
        tag: 'enemy',
      });
      expect(nearRes.totalMatched).toBe(1);
      expect(nearRes.entities[0].id).toBe('enemy_near');
      expect(nearRes.entities[0].distance).toBeCloseTo(6, 2);

      const varRes = await executeAIBridgeTool(engine, 'query_entities', {
        referencesVariable: 'score',
      });
      expect(varRes.ok).toBe(true);
      const data = varRes.data as {
        entities: Array<{ id: string; scriptCode?: string }>;
        dependencyGraph: { edges: Array<{ from: string; to: string; kind: string }> };
      };
      expect(data.entities.map((e) => e.id)).toEqual(['hero']);
      expect(data.entities[0].scriptCode).toBeUndefined(); // 既定は低トークン
      expect(data.dependencyGraph.edges.some((e) => e.kind === 'script_var_write' && e.to === 'var:score')).toBe(true);
      expect(data.dependencyGraph.edges.some((e) => e.kind === 'ui_var_bind' && e.from === 'ui:hud_score')).toBe(true);

      const refRes = querySceneEntities(engine.scene, { referencesEntityId: 'goal_gate' });
      expect(refRes.entities.map((e) => e.id)).toEqual(['hero']);
      engine.dispose();
    });

    it('saves, lists, compares, restores, and deletes named checkpoints for A/B experiments', async () => {
      const engine = createHeadlessEngine();
      engine.scene.setVariable('coins', 0);

      const saveA = await executeAIBridgeTool(engine, 'manage_checkpoints', {
        action: 'save',
        name: 'plan_a',
        note: 'initial layout',
      });
      expect(saveA.ok).toBe(true);

      engine.scene.add(
        createEntity({
          id: 'bonus_coin',
          name: 'Bonus Coin',
          tag: 'coin',
          transform: { x: 2, y: 1, z: 0, width: 1, height: 1, depth: 1 },
          renderable: { type: 'torus3d', color: '#facc15' },
        })
      );
      engine.scene.setVariable('coins', 5);

      const cmp = await executeAIBridgeTool(engine, 'manage_checkpoints', {
        action: 'compare',
        from: 'plan_a',
      });
      expect(cmp.ok).toBe(true);
      const cmpData = cmp.data as {
        entityCountDelta: number;
        variableDiff: { changed: Array<{ key: string; before: unknown; after: unknown }> };
        diff: { addedEntities: Array<{ id: string }> };
      };
      expect(cmpData.entityCountDelta).toBe(1);
      expect(cmpData.diff.addedEntities.map((e) => e.id)).toContain('bonus_coin');
      expect(cmpData.variableDiff.changed).toEqual([{ key: 'coins', before: 0, after: 5 }]);

      // 確認不要の読み取りアクションであることを確認
      const listRes = await executeAIBridgeTool(
        engine,
        'manage_checkpoints',
        { action: 'list' },
        { requireConfirm: true, confirmAction: () => false }
      );
      expect(listRes.ok).toBe(true);
      const cmpNoConfirm = await executeAIBridgeTool(
        engine,
        'manage_checkpoints',
        { action: 'compare', from: 'plan_a' },
        { requireConfirm: true, confirmAction: () => false }
      );
      expect(cmpNoConfirm.ok).toBe(true);

      const restoreRes = await executeAIBridgeTool(engine, 'manage_checkpoints', {
        action: 'restore',
        name: 'plan_a',
      });
      expect(restoreRes.ok).toBe(true);
      expect(engine.scene.has('bonus_coin')).toBe(false);
      expect(engine.scene.getVariable('coins')).toBe(0);

      const delRes = await executeAIBridgeTool(engine, 'manage_checkpoints', {
        action: 'delete',
        name: 'plan_a',
      });
      expect(delRes.ok).toBe(true);
      const afterList = await executeAIBridgeTool(engine, 'manage_checkpoints', { action: 'list' });
      expect((afterList.data as { checkpoints: unknown[] }).checkpoints).toHaveLength(0);
      engine.dispose();
    });
  });
});
