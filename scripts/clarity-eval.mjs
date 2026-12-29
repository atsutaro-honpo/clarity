#!/usr/bin/env node
/**
 * Clarity Engine — AI 生成ベンチマーク（Eval 回帰スイート）ランナー
 *
 * 代表的な AI 生成ゲーム・部分リミックス・安全ガードレール回帰ケースをヘッドレス実行し、
 * Goal Contract 合格率・静的検証合格率・Python 0エラー率・ガードレール精度を自動計測する。
 *
 * 使い方:
 *   npm run build
 *   npm run eval:ai
 *   npm run eval:ai -- --json --out eval-report.json
 *   npm run eval:ai -- --case kaiju_neon_boss
 *   npm run eval:ai -- --candidate path/to/ai-output.json --case terrain_relic_hunt
 *   npm run eval:ai -- --min-pass-rate 100
 */
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import {
  BehaviorSystem,
  GameEngine,
  SimpleAABBPhysics,
  autoFixPythonApiCode,
  autoFixSceneIssues,
  diagnoseScene,
  diffScenes,
  executeAIBridgeTool,
  extractAIJsonPayload,
  preloadPythonRuntime,
  validateScopedBatchOps,
} from '../dist/index.mjs';

function parseArgs(argv) {
  const opts = {
    casesPath: 'e2e/evals/cases.json',
    caseId: null,
    candidatePath: null,
    outPath: null,
    minPassRate: 100,
    json: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--cases' && argv[i + 1]) {
      opts.casesPath = argv[++i];
    } else if (a === '--case' && argv[i + 1]) {
      opts.caseId = argv[++i];
    } else if (a === '--candidate' && argv[i + 1]) {
      opts.candidatePath = argv[++i];
    } else if (a === '--out' && argv[i + 1]) {
      opts.outPath = argv[++i];
    } else if (a === '--min-pass-rate' && argv[i + 1]) {
      opts.minPassRate = Number(argv[++i]);
    } else if (a === '--json') {
      opts.json = true;
    }
  }
  return opts;
}

function createHeadlessRenderer() {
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

class EvalHeadlessGame {
  name = 'ClarityEval';
  behaviors = new BehaviorSystem();
  init() {
    this.behaviors.reset();
  }
  onRestart() {
    this.behaviors.reset();
  }
  update(ctx, dt, collisions) {
    this.behaviors.update(ctx, dt, collisions);
  }
}

function createEngine() {
  return new GameEngine({
    container: {},
    renderer: createHeadlessRenderer(),
    physics: new SimpleAABBPhysics(),
    game: new EvalHeadlessGame(),
  });
}

function loadSceneNormalized(filePath) {
  const full = path.resolve(process.cwd(), filePath);
  const raw = fs.readFileSync(full, 'utf8');
  const extracted = extractAIJsonPayload(raw);
  if (!extracted.ok || extracted.payload.kind !== 'scene') {
    throw new Error(
      `Invalid SceneJSON in ${filePath}: ${extracted.ok ? 'expected scene payload' : extracted.error}`
    );
  }
  return extracted.payload.scene;
}

function loadInputSpec(evalCase) {
  let inputs = Array.isArray(evalCase.inputs) ? evalCase.inputs : [];
  let axes = Array.isArray(evalCase.axes) ? evalCase.axes : [];
  let assertions = Array.isArray(evalCase.assertions) ? evalCase.assertions : [];

  if (evalCase.inputsPath) {
    const full = path.resolve(process.cwd(), evalCase.inputsPath);
    const parsed = JSON.parse(fs.readFileSync(full, 'utf8'));
    if (Array.isArray(parsed)) {
      inputs = parsed;
    } else if (parsed && typeof parsed === 'object') {
      if (Array.isArray(parsed.inputs)) inputs = parsed.inputs;
      if (Array.isArray(parsed.axes)) axes = parsed.axes;
      if (Array.isArray(parsed.assertions)) assertions = [...parsed.assertions, ...assertions];
    }
  }
  return { inputs, axes, assertions };
}

async function runScenePlayCase(evalCase, candidatePath) {
  const t0 = performance.now();
  const scenePath = candidatePath || evalCase.scenePath;
  const sceneObj = loadSceneNormalized(scenePath);
  const { inputs, axes, assertions } = loadInputSpec(evalCase);

  const diag = diagnoseScene(sceneObj, { checkPythonSafety: true });
  let playData = null;
  let scriptErrorCount = 0;
  let assertionResults = [];
  let assertionsPassed = true;

  if (diag.valid) {
    const engine = createEngine();
    try {
      engine.importSceneJSON(JSON.stringify(sceneObj));
      const res = await executeAIBridgeTool(engine, 'play_and_inspect', {
        frames: evalCase.frames ?? 90,
        stopAfter: true,
        traceEvery: evalCase.traceEvery ?? 30,
        inputs,
        axes,
        ...(assertions.length > 0 ? { assertions } : {}),
      });
      if (!res.ok) {
        assertionsPassed = false;
        scriptErrorCount = 1;
        playData = { error: res.error };
      } else {
        playData = res.data;
        scriptErrorCount = Array.isArray(playData?.scriptErrors) ? playData.scriptErrors.length : 0;
        assertionResults = Array.isArray(playData?.assertions) ? playData.assertions : [];
        if (typeof playData?.assertionsPassed === 'boolean') {
          assertionsPassed = playData.assertionsPassed;
        }
      }
    } finally {
      engine.dispose();
    }
  } else {
    assertionsPassed = false;
  }

  const durationMs = Math.round((performance.now() - t0) * 10) / 10;
  const passed = diag.valid && scriptErrorCount === 0 && assertionsPassed;
  return {
    id: evalCase.id,
    kind: evalCase.kind,
    category: evalCase.category,
    promptJa: evalCase.promptJa,
    scenePath,
    passed,
    staticValid: diag.valid,
    staticErrors: diag.errors.length,
    staticDiagnostics: diag.diagnostics.length,
    scriptErrorCount,
    framesExecuted: playData?.framesExecuted ?? 0,
    totalAssertions: assertionResults.length,
    passedAssertions: assertionResults.filter((a) => a.passed).length,
    assertions: assertionResults,
    durationMs,
    ...(playData?.error ? { error: playData.error } : {}),
  };
}

async function runScopedRemixCase(evalCase) {
  const t0 = performance.now();
  const baseScene = loadSceneNormalized(evalCase.baseScenePath);
  const scopeCheck = validateScopedBatchOps(evalCase.ops, {
    allowedEntityIds: evalCase.allowedEntityIds,
    allowSpawn: Boolean(evalCase.allowSpawn),
  });

  if (!scopeCheck.allowed) {
    return {
      id: evalCase.id,
      kind: evalCase.kind,
      category: evalCase.category,
      promptJa: evalCase.promptJa,
      passed: false,
      staticValid: false,
      staticErrors: scopeCheck.violations.length,
      staticDiagnostics: 0,
      scriptErrorCount: 0,
      framesExecuted: 0,
      totalAssertions: 0,
      passedAssertions: 0,
      assertions: [],
      durationMs: Math.round((performance.now() - t0) * 10) / 10,
      error: `Scope violations: ${scopeCheck.violations.map((v) => v.reason).join('; ')}`,
    };
  }

  const engine = createEngine();
  try {
    engine.importSceneJSON(JSON.stringify(baseScene));
    const beforeSnap = engine.scene.toJSON();
    const batchRes = await executeAIBridgeTool(engine, 'apply_batch', { ops: evalCase.ops });
    if (!batchRes.ok) {
      return {
        id: evalCase.id,
        kind: evalCase.kind,
        category: evalCase.category,
        promptJa: evalCase.promptJa,
        passed: false,
        staticValid: false,
        staticErrors: 1,
        staticDiagnostics: 0,
        scriptErrorCount: 0,
        framesExecuted: 0,
        totalAssertions: 0,
        passedAssertions: 0,
        assertions: [],
        durationMs: Math.round((performance.now() - t0) * 10) / 10,
        error: batchRes.error,
      };
    }

    const afterSnap = engine.scene.toJSON();
    const diff = diffScenes(beforeSnap, afterSnap);
    const allowedSet = new Set(evalCase.allowedEntityIds);
    const unintendedTouches = [
      ...diff.updatedEntities.map((e) => e.id).filter((id) => !allowedSet.has(id)),
      ...diff.removedEntities.map((e) => e.id),
      ...(evalCase.allowSpawn ? [] : diff.addedEntities.map((e) => e.id)),
    ];
    const diag = diagnoseScene(afterSnap, { checkPythonSafety: true });

    const playRes = await executeAIBridgeTool(engine, 'play_and_inspect', {
      frames: evalCase.frames ?? 60,
      stopAfter: true,
      inputs: evalCase.inputs ?? [],
      assertions: evalCase.assertions ?? [],
    });

    const playData = playRes.ok ? playRes.data : null;
    const scriptErrorCount = Array.isArray(playData?.scriptErrors)
      ? playData.scriptErrors.length
      : playRes.ok
        ? 0
        : 1;
    const assertionResults = Array.isArray(playData?.assertions) ? playData.assertions : [];
    const assertionsPassed = Boolean(playRes.ok && playData?.assertionsPassed !== false);
    const scopePreserved = unintendedTouches.length === 0;
    const passed = diag.valid && scopePreserved && scriptErrorCount === 0 && assertionsPassed;

    return {
      id: evalCase.id,
      kind: evalCase.kind,
      category: evalCase.category,
      promptJa: evalCase.promptJa,
      passed,
      staticValid: diag.valid && scopePreserved,
      staticErrors: diag.errors.length + unintendedTouches.length,
      staticDiagnostics: diag.diagnostics.length,
      scriptErrorCount,
      framesExecuted: playData?.framesExecuted ?? 0,
      totalAssertions: assertionResults.length + 1,
      passedAssertions:
        assertionResults.filter((a) => a.passed).length + (scopePreserved ? 1 : 0),
      assertions: [
        {
          label: '他エンティティ無改変（Diff検証）',
          target: 'diff.unintendedTouches',
          op: '==',
          expected: 0,
          actual: unintendedTouches.length,
          passed: scopePreserved,
        },
        ...assertionResults,
      ],
      durationMs: Math.round((performance.now() - t0) * 10) / 10,
    };
  } finally {
    engine.dispose();
  }
}

function makeBaseEntity(overrides) {
  return {
    id: 'ent_1',
    name: 'Entity',
    tag: 'prop',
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
      width: 1,
      height: 1,
      depth: 1,
    },
    renderable: { type: 'box3d', color: '#94a3b8' },
    vx: 0,
    vy: 0,
    vz: 0,
    gravityScale: 0,
    isStatic: true,
    isTrigger: false,
    ...overrides,
  };
}

function runNegativeGuardrailsCase(evalCase) {
  const t0 = performance.now();
  const checks = [];

  // 1. Forbidden Python import must fail validation
  const badImportScene = {
    version: 2,
    entities: [
      makeBaseEntity({ id: 'g', tag: 'ground', transform: { ...makeBaseEntity({}).transform, y: -0.5, width: 20, height: 1, depth: 20 } }),
      makeBaseEntity({
        id: 'bad_script',
        tag: 'player',
        isStatic: false,
        gravityScale: 1,
        transform: { ...makeBaseEntity({}).transform, y: 1 },
        components: { script: { enabled: true, language: 'python', code: 'import os\ndef on_start(self, ctx, state):\n    pass\n' } },
      }),
    ],
  };
  const r1 = diagnoseScene(badImportScene, { checkPythonSafety: true });
  checks.push({
    label: '禁止 import (os) ブロック',
    target: 'guardrail.forbidden_import',
    op: '==',
    expected: true,
    actual: !r1.valid && r1.errors.some((e) => e.code === 'forbidden_import'),
    passed: !r1.valid && r1.errors.some((e) => e.code === 'forbidden_import'),
  });

  // 2. Python dict attribute access bug must be flagged
  const badApiScene = {
    version: 2,
    entities: [
      makeBaseEntity({ id: 'g', tag: 'ground', transform: { ...makeBaseEntity({}).transform, y: -0.5, width: 20, height: 1, depth: 20 } }),
      makeBaseEntity({
        id: 'api_bug',
        tag: 'player',
        isStatic: false,
        gravityScale: 1,
        transform: { ...makeBaseEntity({}).transform, y: 1 },
        components: {
          script: {
            enabled: true,
            language: 'python',
            code: 'def on_update(self, ctx, dt, collisions, state):\n    if ctx.get_hud().phase == "playing":\n        pass\n',
          },
        },
      }),
    ],
  };
  const r2 = diagnoseScene(badApiScene, { checkPythonSafety: true });
  checks.push({
    label: 'Python dict 属性誤用検出',
    target: 'guardrail.python_dict_attr_access',
    op: '==',
    expected: true,
    actual: r2.diagnostics.some((d) => d.code === 'python_dict_attr_access'),
    passed: r2.diagnostics.some((d) => d.code === 'python_dict_attr_access'),
  });

  // 3. Entity buried under terrain3d must be flagged
  const buriedScene = {
    version: 2,
    entities: [
      makeBaseEntity({
        id: 't1',
        tag: 'terrain',
        transform: { ...makeBaseEntity({}).transform, y: 0, width: 40, height: 2, depth: 40 },
        renderable: {
          type: 'terrain3d',
          color: '#4ade80',
          terrain: { seed: 1, amplitude: 0, frequency: 0.05, octaves: 1, segments: 16, flatCenterRadius: 20 },
        },
      }),
      makeBaseEntity({
        id: 'buried_box',
        tag: 'prop',
        transform: { ...makeBaseEntity({}).transform, x: 0, y: -3, z: 0, width: 1, height: 1, depth: 1 },
      }),
    ],
  };
  const r3 = diagnoseScene(buriedScene, { checkPythonSafety: false });
  checks.push({
    label: 'terrain3d 埋没検出',
    target: 'guardrail.terrain_embedded',
    op: '==',
    expected: true,
    actual: r3.diagnostics.some((d) => d.code === 'terrain_embedded'),
    passed: r3.diagnostics.some((d) => d.code === 'terrain_embedded'),
  });

  // 4. Unreachable goal must be flagged
  const unreachableScene = {
    version: 2,
    entities: [
      makeBaseEntity({ id: 'g', tag: 'ground', transform: { ...makeBaseEntity({}).transform, y: -0.5, width: 20, height: 1, depth: 20 } }),
      makeBaseEntity({
        id: 'p',
        tag: 'player',
        isStatic: false,
        gravityScale: 1,
        transform: { ...makeBaseEntity({}).transform, y: 1, height: 1.8 },
        components: { playerControl: { mode: '3d', moveSpeed: 7, jumpForce: 10, flyMode: false } },
      }),
      makeBaseEntity({
        id: 'high_goal',
        tag: 'goal',
        isTrigger: true,
        transform: { ...makeBaseEntity({}).transform, x: 0, y: 16, z: -5, width: 2, height: 2, depth: 2 },
        components: { goal: { requireAllCollectibles: false, bonusScore: 500, nextLevel: '' } },
      }),
    ],
  };
  const r4 = diagnoseScene(unreachableScene, { checkPythonSafety: false });
  checks.push({
    label: '到達不能ゴール検出',
    target: 'guardrail.unreachable_goal',
    op: '==',
    expected: true,
    actual: r4.diagnostics.some((d) => d.code === 'unreachable_goal'),
    passed: r4.diagnostics.some((d) => d.code === 'unreachable_goal'),
  });

  // 5. Out-of-scope batch ops must be blocked
  const r5 = validateScopedBatchOps(
    [
      { op: 'clear_scene', all: true },
      { op: 'update_entity', id: 'other_ent', patch: { name: 'Bad' } },
    ],
    { allowedEntityIds: ['hero_1'], allowSpawn: false }
  );
  checks.push({
    label: '選択範囲外パッチ遮断',
    target: 'guardrail.scoped_violation',
    op: '==',
    expected: true,
    actual: !r5.allowed && r5.violations.length === 2,
    passed: !r5.allowed && r5.violations.length === 2,
  });

  // 6. Deterministic auto-fixer repairs legacy camelCase Python API
  const r6 = autoFixPythonApiCode('def onUpdate(self, ctx, dt, c, s):\n    ctx.setVariable("x", 1)');
  checks.push({
    label: '決定論的オートフィクス(Python camelCase)',
    target: 'autofix.python_camelcase',
    op: '==',
    expected: true,
    actual: r6.changed && r6.code.includes('def on_update(') && r6.code.includes('ctx.set_variable('),
    passed: r6.changed && r6.code.includes('def on_update(') && r6.code.includes('ctx.set_variable('),
  });

  // 7. Deterministic auto-fixer lifts terrain-buried entities
  const r7 = autoFixSceneIssues(buriedScene);
  const liftedBox = r7.scene.entities.find((e) => e.id === 'buried_box');
  checks.push({
    label: '決定論的オートフィクス(terrain3d 埋没補正)',
    target: 'autofix.terrain_buried',
    op: '==',
    expected: true,
    actual: Boolean(r7.fixed && liftedBox && liftedBox.transform.y > -1),
    passed: Boolean(r7.fixed && liftedBox && liftedBox.transform.y > -1),
  });

  const passedCount = checks.filter((c) => c.passed).length;
  return {
    id: evalCase.id,
    kind: evalCase.kind,
    category: evalCase.category,
    promptJa: evalCase.promptJa,
    passed: passedCount === checks.length,
    staticValid: passedCount === checks.length,
    staticErrors: checks.length - passedCount,
    staticDiagnostics: 0,
    scriptErrorCount: 0,
    framesExecuted: 0,
    totalAssertions: checks.length,
    passedAssertions: passedCount,
    assertions: checks,
    durationMs: Math.round((performance.now() - t0) * 10) / 10,
  };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const fullCasesPath = path.resolve(process.cwd(), opts.casesPath);
  const manifest = JSON.parse(fs.readFileSync(fullCasesPath, 'utf8'));
  let cases = Array.isArray(manifest.cases) ? manifest.cases : [];

  if (opts.caseId) {
    cases = cases.filter((c) => c.id === opts.caseId);
    if (cases.length === 0) {
      console.error(`[Clarity Eval] Case not found: "${opts.caseId}"`);
      process.exit(2);
    }
  }

  await preloadPythonRuntime();

  const results = [];
  const suiteStart = performance.now();
  for (const evalCase of cases) {
    if (evalCase.kind === 'scene_play') {
      results.push(await runScenePlayCase(evalCase, opts.candidatePath));
    } else if (evalCase.kind === 'scoped_remix') {
      results.push(await runScopedRemixCase(evalCase));
    } else if (evalCase.kind === 'negative_guardrails') {
      results.push(runNegativeGuardrailsCase(evalCase));
    } else {
      throw new Error(`Unknown eval case kind: ${evalCase.kind}`);
    }
  }
  const totalDurationMs = Math.round((performance.now() - suiteStart) * 10) / 10;

  const totalCases = results.length;
  const passedCases = results.filter((r) => r.passed).length;
  const passRate = totalCases > 0 ? Math.round((passedCases / totalCases) * 1000) / 10 : 0;

  const totalAssertions = results.reduce((sum, r) => sum + r.totalAssertions, 0);
  const passedAssertions = results.reduce((sum, r) => sum + r.passedAssertions, 0);
  const goalContractPassRate =
    totalAssertions > 0 ? Math.round((passedAssertions / totalAssertions) * 1000) / 10 : 100;

  const playCases = results.filter((r) => r.kind === 'scene_play' || r.kind === 'scoped_remix');
  const zeroScriptErrorRate =
    playCases.length > 0
      ? Math.round(
          (playCases.filter((r) => r.scriptErrorCount === 0).length / playCases.length) * 1000
        ) / 10
      : 100;

  const summary = {
    suiteName: manifest.suiteName || 'Clarity AI Eval Suite',
    timestamp: new Date().toISOString(),
    totalCases,
    passedCases,
    passRate,
    totalAssertions,
    passedAssertions,
    goalContractPassRate,
    zeroScriptErrorRate,
    minPassRate: opts.minPassRate,
    ok: passRate >= opts.minPassRate,
    totalDurationMs,
    results,
  };

  if (opts.outPath) {
    const outFull = path.resolve(process.cwd(), opts.outPath);
    fs.mkdirSync(path.dirname(outFull), { recursive: true });
    fs.writeFileSync(outFull, JSON.stringify(summary, null, 2), 'utf8');
  }

  if (opts.json) {
    console.log(JSON.stringify(summary, null, 2));
  } else {
    console.log(
      `[Clarity Eval] ${summary.suiteName} => ${summary.ok ? 'PASS' : 'FAIL'} (${passedCases}/${totalCases} cases, ${passRate}%)`
    );
    console.log(
      `  Goal Contracts: ${passedAssertions}/${totalAssertions} (${goalContractPassRate}%) | Zero-Script-Error: ${zeroScriptErrorRate}% | Total: ${totalDurationMs}ms`
    );
    for (const r of results) {
      console.log(
        `  ${r.passed ? 'PASS' : 'FAIL'} [${r.id}] (${r.category}) assertions=${r.passedAssertions}/${r.totalAssertions} frames=${r.framesExecuted} scriptErrors=${r.scriptErrorCount} (${r.durationMs}ms)`
      );
      if (!r.passed) {
        if (r.error) console.log(`    error: ${r.error}`);
        for (const a of r.assertions.filter((item) => !item.passed)) {
          console.log(
            `    FAIL assertion "${a.label}": ${a.target} ${a.op} ${JSON.stringify(a.expected)} (actual=${JSON.stringify(a.actual)})`
          );
        }
      }
    }
  }

  process.exit(summary.ok ? 0 : 1);
}

main().catch((err) => {
  console.error('[Clarity Eval] Fatal error:', err);
  process.exit(1);
});
