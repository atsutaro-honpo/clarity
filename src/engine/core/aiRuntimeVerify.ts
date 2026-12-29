import type { CollisionEvent } from '../physics/Collision';
import { SimpleAABBPhysics } from '../physics/SimpleAABBPhysics';
import type { CameraMode, GizmoMode, IRenderer } from '../renderer/IRenderer';
import {
  evaluatePlayAssertions,
  type EntityKinematicsSnapshot,
  type PlayAssertionResult,
  type PlaytestPlan,
} from './aiPlayAssertions';
import { BehaviorSystem } from './Behaviors';
import { GameEngine } from './Engine';
import type { GameContext, IGameLogic } from './GameContext';
import { explainPythonError } from './pythonCoach';
import type { SceneJSON } from './Scene';
import { preloadPythonRuntime } from './ScriptRuntime';

export interface RuntimePlaytestIssue {
  severity: 'error' | 'warning';
  code:
    | 'script_runtime_error'
    | 'instant_game_over'
    | 'player_fell_out_of_world'
    | 'nan_transform'
    | 'player_unresponsive'
    | 'assertion_failed'
    | 'engine_error';
  entityId?: string;
  message: string;
}

export interface RuntimePlaytestScriptError {
  entityId: string;
  entityName: string;
  error: string;
  teacherAdvice?: { summaryJa: string; fixHintJa: string } | null;
}

export interface RuntimePlaytestResult {
  ok: boolean;
  framesRun: number;
  durationMs: number;
  hud: {
    phase: string;
    score: number;
    timeLeft: number;
    message: string;
  };
  scriptErrors: RuntimePlaytestScriptError[];
  issues: RuntimePlaytestIssue[];
  playerMovedDistance: number;
  summaryJa: string;
  usedPlaytestPlan?: boolean;
  assertionsPassed?: boolean;
  assertionResults?: PlayAssertionResult[];
}

export interface RuntimePlaytestOptions {
  /** 実行フレーム数（60〜180、既定 90 = 約 1.5 秒） */
  frames?: number;
  /** 1 フレームあたりの刻み秒数（既定 1/60） */
  dt?: number;
  /** 移動・ジャンプ入力プローブを実行するか（既定 true） */
  simulateInput?: boolean;
  /** AI が同時生成した Goal Contract 入力スケジュール＆アサーション計画 */
  playtestPlan?: PlaytestPlan;
}

function createHeadlessRenderer(): IRenderer {
  let cameraMode: CameraMode = '3d';
  let gizmoMode: GizmoMode = 'translate';
  let bloomEnabled = false;
  return {
    init: () => {},
    render: () => {},
    resize: () => {},
    setCameraMode: (m) => {
      cameraMode = m;
    },
    getCameraMode: () => cameraMode,
    setCameraTarget: () => {},
    setCameraPose: () => {},
    getCameraYaw: () => 0,
    getCameraAimRay: () => null,
    setFpsActive: () => {},
    focusOnEntity: () => {},
    shakeCamera: () => {},
    setBloomEnabled: (e) => {
      bloomEnabled = e;
    },
    isBloomEnabled: () => bloomEnabled,
    setDebugCollidersVisible: () => {},
    isDebugCollidersVisible: () => false,
    getRenderStats: () => ({ fps: 60, drawCalls: 0, triangles: 0, geometries: 0 }),
    captureViewport: () => null,
    setGizmoMode: (m) => {
      gizmoMode = m;
    },
    getGizmoMode: () => gizmoMode,
    setSnap: () => {},
    getSnap: () => null,
    attachGizmo: () => {},
    setSelectedEntityId: () => {},
    setSelectedEntityIds: () => {},
    dispose: () => {},
  };
}

class HeadlessPlaytestGame implements IGameLogic {
  readonly name = 'AIRuntimePlaytest';
  private readonly behaviors = new BehaviorSystem();

  init(): void {
    this.behaviors.reset();
  }

  onRestart(): void {
    this.behaviors.reset();
  }

  update(ctx: GameContext, dt: number, collisions: readonly CollisionEvent[]): void {
    this.behaviors.update(ctx, dt, [...collisions]);
  }
}

function clampFrames(raw: number | undefined): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 90;
  return Math.max(60, Math.min(180, Math.round(raw)));
}

/**
 * 編集中シーンや Undo 履歴を一切汚さずに、独立したヘッドレス GameEngine で
 * 60〜180 フレーム試しにプレイ実行し、Python 実行時エラー・即ゲームオーバー・
 * プレイヤー落下・NaN 座標などを自動検出する。
 */
export async function verifySceneRuntimePlaytest(
  sceneJson: SceneJSON,
  options: RuntimePlaytestOptions = {}
): Promise<RuntimePlaytestResult> {
  const plan = options.playtestPlan;
  const frames = clampFrames(plan?.frames ?? options.frames);
  const dt =
    typeof options.dt === 'number' && Number.isFinite(options.dt) && options.dt > 0
      ? Math.min(0.05, options.dt)
      : 1 / 60;
  const hasCustomInputs = Boolean(
    plan && ((plan.inputs && plan.inputs.length > 0) || (plan.axes && plan.axes.length > 0))
  );
  const simulateInput = options.simulateInput !== false;
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();

  const hasScripts = sceneJson.entities.some((e) => {
    const sc = e.components?.script as { enabled?: unknown; code?: unknown } | undefined;
    return Boolean(sc && sc.enabled !== false && typeof sc.code === 'string' && sc.code.trim());
  });
  if (hasScripts) {
    await preloadPythonRuntime();
  }

  const engine = new GameEngine({
    container: {} as HTMLElement,
    renderer: createHeadlessRenderer(),
    physics: new SimpleAABBPhysics(),
    game: new HeadlessPlaytestGame(),
    fixedTimeStep: dt,
  });

  const issues: RuntimePlaytestIssue[] = [];
  const scriptErrors: RuntimePlaytestScriptError[] = [];
  const seenScriptErrors = new Set<string>();
  let framesRun = 0;
  let playerMovedDistance = 0;
  let instantGameOverDetected = false;

  try {
    engine.scene.fromJSON(structuredClone(sceneJson));

    const playerInitial = engine.scene
      .getAll()
      .find((e) => e.tag.toLowerCase() === 'player' || Boolean(e.components?.playerControl));
    const playerId = playerInitial?.id ?? null;
    const playerStartPos = playerInitial
      ? {
          x: playerInitial.transform.x,
          y: playerInitial.transform.y,
          z: playerInitial.transform.z,
          hasControlOrScript: Boolean(
            playerInitial.components?.playerControl || playerInitial.components?.script
          ),
        }
      : null;

    engine.setMuted(true);
    engine.play();

    // Goal Contract アサーション対象の追跡スナップショットを事前記録
    const round3 = (n: number) => Math.round(n * 1000) / 1000;
    const planAssertions = plan?.assertions ?? [];
    const trackedIds = new Set<string>();
    if (playerId) trackedIds.add(playerId);
    for (const a of planAssertions) {
      if (a.target.startsWith('entity.')) {
        const rest = a.target.slice('entity.'.length);
        const lastDot = rest.lastIndexOf('.');
        if (lastDot > 0) trackedIds.add(rest.slice(0, lastDot));
      }
    }
    const beforeMap = new Map<string, EntityKinematicsSnapshot>();
    for (const tid of trackedIds) {
      const ent = engine.scene.get(tid);
      if (ent) {
        beforeMap.set(tid, {
          pos: [round3(ent.transform.x), round3(ent.transform.y), round3(ent.transform.z)],
          vel: [round3(ent.vx), round3(ent.vy), round3(ent.vz)],
          grounded: Boolean(ent.grounded),
        });
      }
    }

    const planInputs = plan?.inputs ?? [];
    const planAxes = plan?.axes ?? [];
    const planKeys = Array.from(new Set(planInputs.map((s) => s.key)));
    const planAxisNames = Array.from(new Set(planAxes.map((s) => s.name)));
    const heldPlanKeys = new Set<string>();
    const activePlanAxes = new Map<string, number>();
    const collisionMap = new Map<
      string,
      { aId: string; aTag: string; bId: string; bTag: string }
    >();

    const idleFrames = Math.min(30, Math.floor(frames / 3));
    const moveStart = idleFrames;
    const jumpStart = idleFrames + 12;
    const jumpEnd = Math.min(frames, jumpStart + 8);

    for (let f = 0; f < frames; f++) {
      if (hasCustomInputs) {
        for (const key of planKeys) {
          const shouldHold = planInputs.some(
            (s) => s.key === key && f >= s.startFrame && f < s.endFrame
          );
          if (shouldHold !== heldPlanKeys.has(key)) {
            engine.input.setVirtualKey(key, shouldHold);
            if (shouldHold) heldPlanKeys.add(key);
            else heldPlanKeys.delete(key);
          }
        }
        for (const axisName of planAxisNames) {
          let axisVal = 0;
          for (const s of planAxes) {
            if (s.name === axisName && f >= s.startFrame && f < s.endFrame) {
              axisVal = s.value;
            }
          }
          if ((activePlanAxes.get(axisName) ?? 0) !== axisVal) {
            engine.input.setVirtualAxis(axisName, axisVal);
            activePlanAxes.set(axisName, axisVal);
          }
        }
      } else if (simulateInput && playerStartPos) {
        engine.input.setVirtualKey('KeyW', f >= moveStart && f < frames - 5);
        engine.input.setVirtualKey('ArrowRight', f >= moveStart && f < moveStart + 25);
        engine.input.setVirtualKey('Space', f >= jumpStart && f < jumpEnd);
      }

      const frameCollisions = engine.stepOneFrame();
      framesRun = f + 1;

      for (const ev of frameCollisions) {
        const pairKey =
          ev.entityA.id < ev.entityB.id
            ? `${ev.entityA.id}|${ev.entityB.id}`
            : `${ev.entityB.id}|${ev.entityA.id}`;
        if (!collisionMap.has(pairKey) && collisionMap.size < 60) {
          collisionMap.set(pairKey, {
            aId: ev.entityA.id,
            aTag: ev.entityA.tag,
            bId: ev.entityB.id,
            bTag: ev.entityB.tag,
          });
        }
      }

      const hud = engine.getHud();
      if (f < 30 && hud.phase === 'gameover' && !instantGameOverDetected) {
        instantGameOverDetected = true;
        issues.push({
          severity: 'error',
          code: 'instant_game_over',
          message: `プレイ開始直後（${f + 1}フレーム目）にゲームオーバー（gameover）になりました。初期配置やハザード判定を見直してください。`,
        });
      }

      // 途中でスクリプトエラーが発生していれば記録
      for (const ent of engine.scene.getAll()) {
        const sc = ent.components?.script as { lastError?: unknown } | undefined;
        if (sc && typeof sc.lastError === 'string' && sc.lastError.trim()) {
          const errKey = `${ent.id}::${sc.lastError.trim()}`;
          if (!seenScriptErrors.has(errKey)) {
            seenScriptErrors.add(errKey);
            const advice = explainPythonError(sc.lastError.trim());
            scriptErrors.push({
              entityId: ent.id,
              entityName: ent.name,
              error: sc.lastError.trim(),
              teacherAdvice: advice
                ? { summaryJa: advice.summaryJa, fixHintJa: advice.fixHintJa }
                : null,
            });
            issues.push({
              severity: 'error',
              code: 'script_runtime_error',
              entityId: ent.id,
              message: `Entity "${ent.name}" の Python 実行時エラー: ${sc.lastError.trim()}`,
            });
          }
        }
      }
    }

    // 入力リセット
    engine.input.setVirtualKey('KeyW', false);
    engine.input.setVirtualKey('ArrowRight', false);
    engine.input.setVirtualKey('Space', false);
    for (const key of heldPlanKeys) {
      engine.input.setVirtualKey(key, false);
    }
    for (const axisName of activePlanAxes.keys()) {
      engine.input.setVirtualAxis(axisName, 0);
    }

    // 終了後の座標・落下・移動チェック
    for (const ent of engine.scene.getAll()) {
      const t = ent.transform;
      if (
        !Number.isFinite(t.x) ||
        !Number.isFinite(t.y) ||
        !Number.isFinite(t.z) ||
        !Number.isFinite(ent.vx) ||
        !Number.isFinite(ent.vy) ||
        !Number.isFinite(ent.vz)
      ) {
        issues.push({
          severity: 'error',
          code: 'nan_transform',
          entityId: ent.id,
          message: `Entity "${ent.name}" の座標または速度が NaN / Infinity になりました。ゼロ除算や不正な数値演算を修正してください。`,
        });
      }
    }

    const finalHud = engine.getHud();

    if (playerId && playerStartPos) {
      const livePlayer = engine.scene.get(playerId);
      if (livePlayer) {
        const dx = livePlayer.transform.x - playerStartPos.x;
        const dy = livePlayer.transform.y - playerStartPos.y;
        const dz = livePlayer.transform.z - playerStartPos.z;
        playerMovedDistance = Math.round(Math.hypot(dx, dy, dz) * 100) / 100;

        const fellViaHud =
          finalHud.phase === 'gameover' && /落下|fall/i.test(finalHud.message ?? '');
        if ((playerStartPos.y >= -10 && livePlayer.transform.y < -17.5) || fellViaHud) {
          issues.push({
            severity: 'error',
            code: 'player_fell_out_of_world',
            entityId: playerId,
            message: `プレイヤー "${livePlayer.name}" が奈落へ落下しました（初期 y=${playerStartPos.y.toFixed(1)} → ${livePlayer.transform.y.toFixed(1)}）。足元の床（isStatic: true）または初期 Y 座標を修正してください。`,
          });
        } else if (
          simulateInput &&
          playerStartPos.hasControlOrScript &&
          playerMovedDistance < 0.01 &&
          finalHud.phase === 'playing'
        ) {
          issues.push({
            severity: 'warning',
            code: 'player_unresponsive',
            entityId: playerId,
            message: `プレイヤー "${livePlayer.name}" がテスト入力（移動/ジャンプ）でほとんど動きませんでした（移動量 ${playerMovedDistance}m）。`,
          });
        }
      }
    }
    // Goal Contract アサーション評価（playtestPlan が含まれる場合）
    let assertionResults: PlayAssertionResult[] | undefined;
    let assertionsPassed: boolean | undefined;
    if (planAssertions.length > 0) {
      const entityStates = Array.from(trackedIds).map((tid) => {
        const before = beforeMap.get(tid);
        const live = engine.scene.get(tid);
        if (!live) {
          return { id: tid, removed: true, after: null, deltaPos: null };
        }
        const after: EntityKinematicsSnapshot = {
          pos: [round3(live.transform.x), round3(live.transform.y), round3(live.transform.z)],
          vel: [round3(live.vx), round3(live.vy), round3(live.vz)],
          grounded: Boolean(live.grounded),
        };
        const deltaPos: [number, number, number] | null = before
          ? [
              round3(after.pos[0] - before.pos[0]),
              round3(after.pos[1] - before.pos[1]),
              round3(after.pos[2] - before.pos[2]),
            ]
          : null;
        return { id: tid, removed: false, after, deltaPos };
      });
      const evalRes = evaluatePlayAssertions(planAssertions, {
        engine,
        hud: finalHud,
        variables: engine.scene.getVariables(),
        entityStates,
        collisionSummary: Array.from(collisionMap.values()),
        scriptErrorCount: scriptErrors.length,
      });
      assertionResults = evalRes.results;
      assertionsPassed = evalRes.passed;
      for (const r of evalRes.results) {
        if (!r.passed) {
          issues.push({
            severity: 'error',
            code: 'assertion_failed',
            message: `Goal Contract 不合格: ${r.message}`,
          });
        }
      }
    }

    const durationMs = Math.max(
      1,
      Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0)
    );
    const errorCount = issues.filter((i) => i.severity === 'error').length;
    const warnCount = issues.filter((i) => i.severity === 'warning').length;
    const ok = errorCount === 0;
    const assertionSuffix =
      assertionResults && assertionResults.length > 0
        ? ` / Goal Contract ${assertionResults.filter((r) => r.passed).length}/${assertionResults.length}`
        : '';

    const summaryJa = ok
      ? `✅ ${framesRun}フレーム実動作テスト合格（エラー 0件${warnCount > 0 ? ` / 注意 ${warnCount}件` : ''}${assertionSuffix} / HUD: ${finalHud.phase} / ${durationMs}ms）`
      : `❌ ${framesRun}フレーム実動作テストで問題 ${errorCount}件検出（Pythonエラー ${scriptErrors.length}件${assertionSuffix} / HUD: ${finalHud.phase}）`;

    return {
      ok,
      framesRun,
      durationMs,
      hud: {
        phase: finalHud.phase,
        score: finalHud.score,
        timeLeft: finalHud.timeLeft,
        message: finalHud.message,
      },
      scriptErrors,
      issues,
      playerMovedDistance,
      summaryJa,
      ...(plan ? { usedPlaytestPlan: true } : {}),
      ...(assertionResults ? { assertionsPassed, assertionResults } : {}),
    };
  } catch (err) {
    const durationMs = Math.max(
      1,
      Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0)
    );
    const msg = err instanceof Error ? err.message : String(err);
    issues.push({
      severity: 'error',
      code: 'engine_error',
      message: `ヘッドレス実行テスト中に例外が発生しました: ${msg}`,
    });
    return {
      ok: false,
      framesRun,
      durationMs,
      hud: { phase: 'error', score: 0, timeLeft: 0, message: msg },
      scriptErrors,
      issues,
      playerMovedDistance,
      summaryJa: `❌ 実動作テスト実行例外: ${msg}`,
    };
  } finally {
    try {
      engine.stopPlay();
    } catch {
      // ignore stopPlay errors on torn-down engine
    }
    try {
      engine.dispose();
    } catch {
      // ignore dispose errors
    }
  }
}
