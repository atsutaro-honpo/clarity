import type { GameEngine } from './Engine';

export type PlayAssertionOperator = '==' | '!=' | '>' | '>=' | '<' | '<=' | 'contains';

export interface PlayAssertion {
  label?: string;
  /**
   * 評価対象キー:
   * - "score" / "hud.score" / "hud.phase" / "hud.timeLeft" / "hud.message"
   * - "scriptErrors"
   * - "var.<name>"
   * - "entity.<id>.<x|y|z|vx|vy|vz|grounded|deltaX|deltaY|deltaZ|distanceMoved|exists|removed|hp|shield>"
   * - "collision.<idOrTagA>:<idOrTagB>"
   */
  target: string;
  op: PlayAssertionOperator;
  expected: string | number | boolean;
}

export interface PlayAssertionResult {
  label: string;
  target: string;
  op: PlayAssertionOperator;
  expected: string | number | boolean;
  actual: string | number | boolean | null;
  passed: boolean;
  message: string;
}

export interface InputKeySchedule {
  key: string;
  startFrame: number;
  endFrame: number;
}

export interface InputAxisSchedule {
  name: string;
  value: number;
  startFrame: number;
  endFrame: number;
}

export interface PlaytestPlan {
  frames?: number;
  inputs?: InputKeySchedule[];
  axes?: InputAxisSchedule[];
  assertions?: PlayAssertion[];
}

export interface EntityKinematicsSnapshot {
  pos: [number, number, number];
  vel: [number, number, number];
  grounded: boolean;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export function parseInputSchedules(
  raw: unknown,
  frames: number
): { schedules: InputKeySchedule[]; error?: string } {
  if (raw === undefined || raw === null) return { schedules: [] };
  if (!Array.isArray(raw)) {
    return { schedules: [], error: 'inputs は配列で指定してください。' };
  }
  const schedules: InputKeySchedule[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return { schedules: [], error: `inputs[${i}] はオブジェクトで指定してください。` };
    }
    const obj = item as Record<string, unknown>;
    const key = typeof obj.key === 'string' ? obj.key.trim() : '';
    if (!key) {
      return { schedules: [], error: `inputs[${i}].key は空でない文字列で指定してください。` };
    }
    const startRaw = obj.startFrame === undefined ? 0 : Number(obj.startFrame);
    const endRaw = obj.endFrame === undefined ? frames : Number(obj.endFrame);
    if (!Number.isFinite(startRaw) || !Number.isFinite(endRaw)) {
      return {
        schedules: [],
        error: `inputs[${i}] の startFrame / endFrame は有限数値で指定してください。`,
      };
    }
    const startFrame = Math.max(0, Math.min(frames, Math.floor(startRaw)));
    const endFrame = Math.max(startFrame, Math.min(frames, Math.floor(endRaw)));
    schedules.push({ key, startFrame, endFrame });
  }
  return { schedules };
}

export function parseAxisSchedules(
  raw: unknown,
  frames: number
): { schedules: InputAxisSchedule[]; error?: string } {
  if (raw === undefined || raw === null) return { schedules: [] };
  if (!Array.isArray(raw)) {
    return { schedules: [], error: 'axes は配列で指定してください。' };
  }
  const schedules: InputAxisSchedule[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return { schedules: [], error: `axes[${i}] はオブジェクトで指定してください。` };
    }
    const obj = item as Record<string, unknown>;
    const name = typeof obj.name === 'string' ? obj.name.trim() : '';
    if (!name) {
      return { schedules: [], error: `axes[${i}].name は空でない文字列で指定してください。` };
    }
    if (typeof obj.value !== 'number' || !Number.isFinite(obj.value)) {
      return { schedules: [], error: `axes[${i}].value は有限数値で指定してください。` };
    }
    const startRaw = obj.startFrame === undefined ? 0 : Number(obj.startFrame);
    const endRaw = obj.endFrame === undefined ? frames : Number(obj.endFrame);
    if (!Number.isFinite(startRaw) || !Number.isFinite(endRaw)) {
      return {
        schedules: [],
        error: `axes[${i}] の startFrame / endFrame は有限数値で指定してください。`,
      };
    }
    const startFrame = Math.max(0, Math.min(frames, Math.floor(startRaw)));
    const endFrame = Math.max(startFrame, Math.min(frames, Math.floor(endRaw)));
    schedules.push({
      name,
      value: Math.max(-1, Math.min(1, obj.value)),
      startFrame,
      endFrame,
    });
  }
  return { schedules };
}

const VALID_ASSERTION_OPS = new Set<PlayAssertionOperator>([
  '==',
  '!=',
  '>',
  '>=',
  '<',
  '<=',
  'contains',
]);

export function parsePlayAssertions(
  raw: unknown
): { assertions: PlayAssertion[]; error?: string } {
  if (raw === undefined || raw === null) return { assertions: [] };
  if (!Array.isArray(raw)) {
    return { assertions: [], error: 'assertions は配列で指定してください。' };
  }
  if (raw.length > 30) {
    return { assertions: [], error: 'assertions は最大 30 件までです。' };
  }
  const assertions: PlayAssertion[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return { assertions: [], error: `assertions[${i}] はオブジェクトで指定してください。` };
    }
    const obj = item as Record<string, unknown>;
    const target = typeof obj.target === 'string' ? obj.target.trim() : '';
    if (!target) {
      return { assertions: [], error: `assertions[${i}].target は空でない文字列で指定してください。` };
    }
    const op =
      typeof obj.op === 'string'
        ? (obj.op.trim() as PlayAssertionOperator)
        : ('' as PlayAssertionOperator);
    if (!VALID_ASSERTION_OPS.has(op)) {
      return {
        assertions: [],
        error: `assertions[${i}].op は ==, !=, >, >=, <, <=, contains のいずれかで指定してください。`,
      };
    }
    const expected = obj.expected;
    if (
      typeof expected !== 'string' &&
      typeof expected !== 'boolean' &&
      !(typeof expected === 'number' && Number.isFinite(expected))
    ) {
      return {
        assertions: [],
        error: `assertions[${i}].expected は string / boolean / 有限 number で指定してください。`,
      };
    }
    const label =
      typeof obj.label === 'string' && obj.label.trim() ? obj.label.trim() : undefined;
    assertions.push({ label, target, op, expected });
  }
  return { assertions };
}

export function parsePlaytestPlan(
  raw: unknown,
  defaultFrames = 90
): { plan?: PlaytestPlan; error?: string } {
  if (raw === undefined || raw === null) return {};
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    return { error: 'playtestPlan はオブジェクトで指定してください。' };
  }
  const obj = raw as Record<string, unknown>;
  let frames = defaultFrames;
  if (obj.frames !== undefined && obj.frames !== null) {
    const f = Number(obj.frames);
    if (!Number.isFinite(f)) {
      return { error: 'playtestPlan.frames は有限数値で指定してください。' };
    }
    frames = Math.max(30, Math.min(180, Math.round(f)));
  }

  const parsedInputs = parseInputSchedules(obj.inputs, frames);
  if (parsedInputs.error) return { error: `playtestPlan.${parsedInputs.error}` };
  const parsedAxes = parseAxisSchedules(obj.axes, frames);
  if (parsedAxes.error) return { error: `playtestPlan.${parsedAxes.error}` };
  const parsedAssertions = parsePlayAssertions(obj.assertions);
  if (parsedAssertions.error) return { error: `playtestPlan.${parsedAssertions.error}` };

  return {
    plan: {
      frames,
      inputs: parsedInputs.schedules,
      axes: parsedAxes.schedules,
      assertions: parsedAssertions.assertions,
    },
  };
}

function compareAssertionValue(
  actual: string | number | boolean | null,
  op: PlayAssertionOperator,
  expected: string | number | boolean
): boolean {
  if (actual === null) {
    return op === '!=' ? true : false;
  }
  switch (op) {
    case '==':
      return actual === expected;
    case '!=':
      return actual !== expected;
    case '>':
      return typeof actual === 'number' && typeof expected === 'number' && actual > expected;
    case '>=':
      return typeof actual === 'number' && typeof expected === 'number' && actual >= expected;
    case '<':
      return typeof actual === 'number' && typeof expected === 'number' && actual < expected;
    case '<=':
      return typeof actual === 'number' && typeof expected === 'number' && actual <= expected;
    case 'contains':
      return String(actual).includes(String(expected));
  }
}

export function evaluatePlayAssertions(
  assertions: readonly PlayAssertion[],
  ctx: {
    engine: GameEngine;
    hud: { phase: string; score: number; timeLeft: number; message: string };
    variables: Record<string, unknown>;
    entityStates: ReadonlyArray<{
      id: string;
      removed: boolean;
      after: EntityKinematicsSnapshot | null;
      deltaPos: [number, number, number] | null;
    }>;
    collisionSummary: ReadonlyArray<{
      aId: string;
      aTag: string;
      bId: string;
      bTag: string;
    }>;
    scriptErrorCount: number;
  }
): { passed: boolean; results: PlayAssertionResult[] } {
  const stateById = new Map(ctx.entityStates.map((s) => [s.id, s]));
  const results: PlayAssertionResult[] = [];

  for (const a of assertions) {
    const t = a.target;
    let actual: string | number | boolean | null = null;

    if (t === 'score' || t === 'hud.score') {
      actual = ctx.hud.score;
    } else if (t === 'hud.phase') {
      actual = ctx.hud.phase;
    } else if (t === 'hud.timeLeft') {
      actual = round3(ctx.hud.timeLeft);
    } else if (t === 'hud.message') {
      actual = ctx.hud.message;
    } else if (t === 'scriptErrors') {
      actual = ctx.scriptErrorCount;
    } else if (t.startsWith('var.')) {
      const varName = t.slice(4);
      const rawVal = ctx.variables[varName];
      if (typeof rawVal === 'string' || typeof rawVal === 'number' || typeof rawVal === 'boolean') {
        actual = rawVal;
      }
    } else if (t.startsWith('collision.')) {
      const pair = t.slice('collision.'.length);
      const sepIdx = pair.indexOf(':');
      if (sepIdx > 0) {
        const keyA = pair.slice(0, sepIdx);
        const keyB = pair.slice(sepIdx + 1);
        actual = ctx.collisionSummary.some(
          (c) =>
            ((c.aId === keyA || c.aTag === keyA) && (c.bId === keyB || c.bTag === keyB)) ||
            ((c.aId === keyB || c.aTag === keyB) && (c.bId === keyA || c.bTag === keyA))
        );
      } else {
        actual = false;
      }
    } else if (t.startsWith('entity.')) {
      const rest = t.slice('entity.'.length);
      const lastDot = rest.lastIndexOf('.');
      if (lastDot > 0) {
        const entityId = rest.slice(0, lastDot);
        const prop = rest.slice(lastDot + 1);
        const tracked = stateById.get(entityId);
        const live = ctx.engine.scene.get(entityId);
        if (prop === 'exists') {
          actual = Boolean(live) && !tracked?.removed;
        } else if (prop === 'removed') {
          actual = Boolean(tracked?.removed || !live);
        } else if (prop === 'x') {
          actual = tracked?.after ? tracked.after.pos[0] : live ? round3(live.transform.x) : null;
        } else if (prop === 'y') {
          actual = tracked?.after ? tracked.after.pos[1] : live ? round3(live.transform.y) : null;
        } else if (prop === 'z') {
          actual = tracked?.after ? tracked.after.pos[2] : live ? round3(live.transform.z) : null;
        } else if (prop === 'vx') {
          actual = tracked?.after ? tracked.after.vel[0] : live ? round3(live.vx) : null;
        } else if (prop === 'vy') {
          actual = tracked?.after ? tracked.after.vel[1] : live ? round3(live.vy) : null;
        } else if (prop === 'vz') {
          actual = tracked?.after ? tracked.after.vel[2] : live ? round3(live.vz) : null;
        } else if (prop === 'grounded') {
          actual = tracked?.after ? tracked.after.grounded : live ? Boolean(live.grounded) : null;
        } else if (prop === 'deltaX') {
          actual = tracked?.deltaPos ? tracked.deltaPos[0] : null;
        } else if (prop === 'deltaY') {
          actual = tracked?.deltaPos ? tracked.deltaPos[1] : null;
        } else if (prop === 'deltaZ') {
          actual = tracked?.deltaPos ? tracked.deltaPos[2] : null;
        } else if (prop === 'distanceMoved') {
          actual = tracked?.deltaPos
            ? round3(Math.hypot(tracked.deltaPos[0], tracked.deltaPos[1], tracked.deltaPos[2]))
            : null;
        } else if (prop === 'hp' || prop === 'shield') {
          const health = live?.components?.health as { hp?: unknown; shield?: unknown } | undefined;
          const hv = prop === 'hp' ? health?.hp : health?.shield;
          actual = typeof hv === 'number' && Number.isFinite(hv) ? round3(hv) : null;
        }
      }
    }

    const passed = compareAssertionValue(actual, a.op, a.expected);
    const label = a.label ?? `${a.target} ${a.op} ${String(a.expected)}`;
    const message = passed
      ? `${label} (actual=${String(actual)})`
      : `${label} に失敗: actual=${String(actual)}, expected ${a.op} ${String(a.expected)}`;
    results.push({
      label,
      target: a.target,
      op: a.op,
      expected: a.expected,
      actual,
      passed,
      message,
    });
  }

  return {
    passed: results.every((r) => r.passed),
    results,
  };
}
