#!/usr/bin/env node
/**
 * Clarity Engine — ヘッドレス AI シーン検証 CLI
 *
 * ブラウザを開かずに SceneJSON を読み込み、以下を自動実行して終了コード 0/1 を返す:
 *   1. diagnoseScene()（スキーマ検証 + Python AST 安全検証 + 空間/ゲームプレイ診断）
 *   2. GameEngine + SimpleAABBPhysics + Pyodide によるヘッドレス play_and_inspect
 *
 * 使い方:
 *   npm run build
 *   npm run verify:scene -- e2e/fixtures/verify-sample.scene.json --frames 40 --trace-every 10
 *   npm run verify:scene -- my-scene.json --inputs my-inputs.json --json
 *   npm run verify:scene -- my-scene.json --skip-play
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  BehaviorSystem,
  GameEngine,
  SimpleAABBPhysics,
  diagnoseScene,
  executeAIBridgeTool,
  preloadPythonRuntime,
} from '../dist/index.mjs';

function warnIfDistStale() {
  try {
    const distPath = path.resolve(process.cwd(), 'dist/index.mjs');
    const distMtime = fs.statSync(distPath).mtimeMs;
    const watchFiles = [
      'src/engine/core/sceneSchema.ts',
      'src/engine/core/aiBridge.ts',
      'src/engine/core/aiPayload.ts',
      'src/engine/core/Engine.ts',
    ];
    for (const rel of watchFiles) {
      const full = path.resolve(process.cwd(), rel);
      if (fs.existsSync(full) && fs.statSync(full).mtimeMs > distMtime) {
        console.error(
          `[Clarity Verify] Warning: dist/index.mjs is older than ${rel}. Run "npm run build" to verify with the latest engine code.`
        );
        return;
      }
    }
  } catch {
    // ignore stat errors
  }
}

function parseArgs(argv) {
  const opts = {
    scenePath: null,
    frames: 60,
    traceEvery: 15,
    inputsPath: null,
    assertionsPath: null,
    json: false,
    skipPlay: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--frames' && argv[i + 1]) {
      opts.frames = Number(argv[++i]);
    } else if (a === '--trace-every' && argv[i + 1]) {
      opts.traceEvery = Number(argv[++i]);
    } else if (a === '--inputs' && argv[i + 1]) {
      opts.inputsPath = argv[++i];
    } else if (a === '--assertions' && argv[i + 1]) {
      opts.assertionsPath = argv[++i];
    } else if (a === '--json') {
      opts.json = true;
    } else if (a === '--skip-play') {
      opts.skipPlay = true;
    } else if (!a.startsWith('-') && !opts.scenePath) {
      opts.scenePath = a;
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

class HeadlessSceneGame {
  name = 'HeadlessVerify';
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

async function main() {
  warnIfDistStale();
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.scenePath) {
    console.error('Usage: npm run verify:scene -- <scene.json> [--frames 60] [--trace-every 15] [--inputs inputs.json] [--assertions assertions.json] [--skip-play] [--json]');
    process.exit(2);
  }

  const fullScenePath = path.resolve(process.cwd(), opts.scenePath);
  const rawScene = fs.readFileSync(fullScenePath, 'utf8');
  let parsedScene;
  try {
    parsedScene = JSON.parse(rawScene);
  } catch (err) {
    console.error(`JSON parse error in ${fullScenePath}: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }

  let inputConfig = { inputs: [], axes: [], assertions: [] };
  if (opts.inputsPath) {
    const fullInputsPath = path.resolve(process.cwd(), opts.inputsPath);
    const parsedInputs = JSON.parse(fs.readFileSync(fullInputsPath, 'utf8'));
    if (Array.isArray(parsedInputs)) {
      inputConfig = { inputs: parsedInputs, axes: [], assertions: [] };
    } else if (parsedInputs && typeof parsedInputs === 'object') {
      inputConfig = {
        inputs: Array.isArray(parsedInputs.inputs) ? parsedInputs.inputs : [],
        axes: Array.isArray(parsedInputs.axes) ? parsedInputs.axes : [],
        assertions: Array.isArray(parsedInputs.assertions) ? parsedInputs.assertions : [],
      };
    }
  }
  if (opts.assertionsPath) {
    const fullAssertionsPath = path.resolve(process.cwd(), opts.assertionsPath);
    const parsedAssertions = JSON.parse(fs.readFileSync(fullAssertionsPath, 'utf8'));
    const extra = Array.isArray(parsedAssertions)
      ? parsedAssertions
      : Array.isArray(parsedAssertions?.assertions)
        ? parsedAssertions.assertions
        : [];
    inputConfig.assertions = [...inputConfig.assertions, ...extra];
  }

  const hasScripts =
    Array.isArray(parsedScene?.entities) &&
    parsedScene.entities.some((e) => e?.components?.script?.code);
  if (hasScripts) {
    await preloadPythonRuntime();
  }

  const diagnostics = diagnoseScene(parsedScene, { checkPythonSafety: hasScripts });
  let playResult = null;
  let scriptErrors = [];
  let assertionsPassed = true;

  if (!opts.skipPlay && diagnostics.valid) {
    const engine = new GameEngine({
      container: {},
      renderer: createHeadlessRenderer(),
      physics: new SimpleAABBPhysics(),
      game: new HeadlessSceneGame(),
    });
    try {
      engine.importSceneJSON(rawScene);
      const res = await executeAIBridgeTool(engine, 'play_and_inspect', {
        frames: Math.max(1, Math.min(180, Math.floor(opts.frames || 60))),
        stopAfter: true,
        traceEvery: Math.max(1, Math.floor(opts.traceEvery || 15)),
        inputs: inputConfig.inputs,
        axes: inputConfig.axes,
        ...(inputConfig.assertions.length > 0 ? { assertions: inputConfig.assertions } : {}),
      });
      if (!res.ok) {
        playResult = { ok: false, error: res.error };
        scriptErrors = [{ entityId: 'engine', error: res.error }];
        assertionsPassed = false;
      } else {
        playResult = res.data;
        scriptErrors = Array.isArray(res.data?.scriptErrors) ? res.data.scriptErrors : [];
        if (typeof res.data?.assertionsPassed === 'boolean') {
          assertionsPassed = res.data.assertionsPassed;
        }
      }
    } finally {
      engine.dispose();
    }
  }

  const ok = diagnostics.valid && scriptErrors.length === 0 && assertionsPassed;
  const report = {
    ok,
    scenePath: opts.scenePath,
    validation: diagnostics,
    play: playResult,
  };

  if (opts.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`[Clarity Verify] ${opts.scenePath} => ${ok ? 'PASS' : 'FAIL'}`);
    console.log(
      `  stats: entities=${diagnostics.stats.entityCount}, players=${diagnostics.stats.playerCount}, triggers=${diagnostics.stats.triggerCount}, scripts=${diagnostics.stats.scriptCount}, ui=${diagnostics.stats.uiWidgetCount}`
    );
    if (diagnostics.errors.length > 0) {
      console.log(`  errors (${diagnostics.errors.length}):`);
      for (const e of diagnostics.errors) console.log(`    - [${e.code}] ${e.path}: ${e.message}`);
    }
    if (diagnostics.diagnostics.length > 0) {
      console.log(`  diagnostics (${diagnostics.diagnostics.length}):`);
      for (const d of diagnostics.diagnostics) console.log(`    - (${d.severity}) [${d.code}] ${d.message}`);
    }
    if (playResult && playResult.framesExecuted !== undefined) {
      console.log(
        `  play: frames=${playResult.framesExecuted}, score=${playResult.hud?.score ?? 0}, phase=${playResult.hud?.phase ?? ''}, scriptErrors=${scriptErrors.length}`
      );
      if (playResult.collisionSummary?.length) {
        console.log(`  collisions: ${JSON.stringify(playResult.collisionSummary)}`);
      }
      if (playResult.variables && Object.keys(playResult.variables).length > 0) {
        console.log(`  variables: ${JSON.stringify(playResult.variables)}`);
      }
      if (Array.isArray(playResult.assertions) && playResult.assertions.length > 0) {
        console.log(
          `  assertions (${playResult.assertionsPassed ? 'PASS' : 'FAIL'}):`
        );
        for (const a of playResult.assertions) {
          console.log(`    - [${a.passed ? 'PASS' : 'FAIL'}] ${a.message}`);
        }
      }
    }
    if (scriptErrors.length > 0) {
      console.log('  scriptErrors:');
      for (const err of scriptErrors) console.log(`    - ${JSON.stringify(err)}`);
    }
  }

  process.exit(ok ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
