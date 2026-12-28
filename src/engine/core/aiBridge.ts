import { BGM_PRESET_IDS, type BgmPreset } from '../audio/SoundManager';
import type { CameraPose } from '../renderer/IRenderer';
import { diffScenes, type SceneDiffReport } from './aiEducation';
import {
  resolveCharacterPresetOnEntity,
  resolveCharacterPresetOnPatch,
} from './aiPayload';
import { ALL_BEHAVIOR_PACKS, CORE_BEHAVIOR_CATALOG } from './behaviors/catalog';
import type { BehaviorPackId } from './behaviors/types';
import { CHARACTER_PRESETS, type CharacterProportions } from './CharacterModel';
import type { GameEngine, EntityUpdatePatch } from './Engine';
import type { CreateEntityOptions, Entity } from './Entity';
import {
  VISUAL_PRESET_CATALOG,
  VISUAL_PRESET_CATEGORIES,
} from '../renderer/VisualPresetRegistry';
import { explainPythonError } from './pythonCoach';
import { serializeEntity, type SkyPreset, type WorldEnvironment } from './Scene';
import {
  type AISpecAssetEntry,
  type AISpecWorldPresetEntry,
  VALID_CHARACTER_ACCESSORIES,
  VALID_CHARACTER_FACE_STYLES,
  VALID_CHARACTER_HAT_STYLES,
  VALID_CHARACTER_PROPORTIONS,
  diagnoseScene,
  generateAISpecMarkdown,
  getSceneSummary,
  validateSceneJSON,
} from './sceneSchema';
import { preloadPythonRuntime, validatePythonSafety } from './ScriptRuntime';
import {
  generateTerrainScatterPoints,
  sampleSceneTerrainHeight,
} from './Terrain';
import type { CreateUIWidgetOptions } from './UIWidget';

export type AIBridgeConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export interface AIBridgeToolResult {
  ok: boolean;
  data?: unknown;
  imageBase64?: string;
  imageMimeType?: string;
  error?: string;
}

export interface AIBridgeActivityEntry {
  id: number;
  timestamp: number;
  toolName: string;
  ok: boolean;
  summaryJa: string;
  diff?: SceneDiffReport;
}

export interface AIBridgeStateSnapshot {
  status: AIBridgeConnectionStatus;
  url: string;
  lastError: string | null;
  lastToolName: string | null;
  lastToolAt: number | null;
  toolCallCount: number;
  reconnectAttempt: number;
  autoReconnect: boolean;
  lastDiff: SceneDiffReport | null;
  recentActivities: readonly AIBridgeActivityEntry[];
}

export interface AISampleEntry {
  id: string;
  title: string;
  category: string;
  summary?: string;
}

export interface AILoadSampleResult {
  id: string;
  title: string;
  entityCount: number;
  uiWidgetCount: number;
  mode: 'edit' | 'play';
}

export interface AILoadWorldPresetResult {
  biome: string;
  timeOfDay: string;
  entityCount: number;
}

export interface AIBridgeToolOptions {
  resolveAsset?: (assetId: string, x: number, y: number, z: number) => CreateEntityOptions[] | null;
  listAssets?: () => readonly AISpecAssetEntry[];
  listSamples?: () => Promise<readonly AISampleEntry[]> | readonly AISampleEntry[];
  loadSample?: (
    sampleId: string,
    options?: { autoPlay?: boolean }
  ) => Promise<AILoadSampleResult | null> | AILoadSampleResult | null;
  listWorldPresets?: () => readonly AISpecWorldPresetEntry[];
  loadWorldPreset?: (
    biome: string,
    timeOfDay: SkyPreset
  ) => Promise<AILoadWorldPresetResult | null> | AILoadWorldPresetResult | null;
  requireConfirm?: boolean;
  confirmAction?: (toolName: string, summaryJa: string) => boolean | Promise<boolean>;
}

export type PlayAssertionOperator = '==' | '!=' | '>' | '>=' | '<' | '<=' | 'contains';

export interface PlayAssertion {
  label?: string;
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

export interface AIMcpToolCatalogItem {
  name: string;
  label: string;
  kind: 'read' | 'write' | 'run';
}

export const AI_MCP_TOOL_CATALOG: readonly AIMcpToolCatalogItem[] = [
  { name: 'get_ai_spec', label: '仕様書取得', kind: 'read' },
  { name: 'list_assets', label: 'アセット検索', kind: 'read' },
  { name: 'list_character_presets', label: 'キャラ一覧', kind: 'read' },
  { name: 'list_visual_presets', label: '3Dモデル一覧', kind: 'read' },
  { name: 'get_scene_summary', label: '軽量要約', kind: 'read' },
  { name: 'validate_scene', label: 'AST・診断', kind: 'read' },
  { name: 'export_scene', label: 'JSON書出', kind: 'read' },
  { name: 'get_entity', label: '個体詳細', kind: 'read' },
  { name: 'spawn_entities', label: '一括配置', kind: 'write' },
  { name: 'update_entity', label: '個体更新', kind: 'write' },
  { name: 'delete_entity', label: '削除', kind: 'write' },
  { name: 'set_entity_script', label: 'Python書込', kind: 'write' },
  { name: 'set_variables', label: 'グローバル変数', kind: 'write' },
  { name: 'set_ui_widget', label: 'UI追加/更新', kind: 'write' },
  { name: 'delete_ui_widget', label: 'UI削除', kind: 'write' },
  { name: 'clear_scene', label: 'シーン消去', kind: 'write' },
  { name: 'load_sample', label: 'サンプル読込', kind: 'write' },
  { name: 'load_world_preset', label: '地形読込', kind: 'write' },
  { name: 'sample_terrain_height', label: '地形標高取得', kind: 'read' },
  { name: 'scatter_on_terrain', label: '地形自動配置', kind: 'write' },
  { name: 'set_environment', label: '環境/シェーダー', kind: 'write' },
  { name: 'manage_levels', label: 'ステージ管理', kind: 'write' },
  { name: 'apply_batch', label: '一括Undo適用', kind: 'write' },
  { name: 'play_and_inspect', label: '自動プレイ検証', kind: 'run' },
  { name: 'stop_play', label: 'Play終了', kind: 'run' },
  { name: 'capture_viewport', label: '視点撮影', kind: 'run' },
  { name: 'undo_last_action', label: 'Undo', kind: 'write' },
];

const MUTATING_TOOLS = new Set([
  'spawn_entities',
  'update_entity',
  'delete_entity',
  'set_entity_script',
  'set_variables',
  'set_ui_widget',
  'delete_ui_widget',
  'set_environment',
  'clear_scene',
  'load_sample',
  'load_world_preset',
  'scatter_on_terrain',
  'manage_levels',
  'apply_batch',
  'undo_last_action',
]);

function isMutatingToolCall(name: string, args: Record<string, unknown> = {}): boolean {
  if (name === 'manage_levels' && args.action === 'list') {
    return false;
  }
  return MUTATING_TOOLS.has(name);
}

const VALID_PACK_IDS = new Set<BehaviorPackId>(ALL_BEHAVIOR_PACKS);
const BATCH_OP_TO_TOOL: Record<string, string> = {
  clear: 'clear_scene',
  clear_scene: 'clear_scene',
  spawn: 'spawn_entities',
  spawn_entities: 'spawn_entities',
  scatter_on_terrain: 'scatter_on_terrain',
  update: 'update_entity',
  update_entity: 'update_entity',
  delete: 'delete_entity',
  delete_entity: 'delete_entity',
  set_script: 'set_entity_script',
  set_entity_script: 'set_entity_script',
  set_variables: 'set_variables',
  set_ui: 'set_ui_widget',
  set_ui_widget: 'set_ui_widget',
  delete_ui: 'delete_ui_widget',
  delete_ui_widget: 'delete_ui_widget',
  set_environment: 'set_environment',
};

const VALID_SKY_PRESETS = new Set<SkyPreset>(['none', 'morning', 'day', 'sunset', 'night']);
const VALID_TIME_OF_DAY = new Set<'morning' | 'day' | 'sunset' | 'night'>([
  'morning',
  'day',
  'sunset',
  'night',
]);
const VALID_BGM_PRESETS = new Set<BgmPreset>(BGM_PRESET_IDS);
const ALLOWED_ENV_KEYS = new Set([
  'backgroundColor',
  'skyPreset',
  'bgmPreset',
  'fogEnabled',
  'fogColor',
  'fogNear',
  'fogFar',
  'ambientIntensity',
]);
const ALLOWED_VISUAL_KEYS = new Set([
  'bloomEnabled',
  'realisticWater',
  'realisticEnvironment',
  'cloudScale',
  'sunGlowScale',
  'waveScale',
  'fresnelScale',
]);

interface InputKeySchedule {
  key: string;
  startFrame: number;
  endFrame: number;
}

interface InputAxisSchedule {
  name: string;
  value: number;
  startFrame: number;
  endFrame: number;
}

interface EntityKinematicsSnapshot {
  pos: [number, number, number];
  rot: [number, number, number];
  vel: [number, number, number];
  grounded: boolean;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function snapshotEntityKinematics(entity: Entity): EntityKinematicsSnapshot {
  const t = entity.transform;
  return {
    pos: [round3(t.x), round3(t.y), round3(t.z)],
    rot: [round3(t.rotationX), round3(t.rotationY), round3(t.rotationZ)],
    vel: [round3(entity.vx), round3(entity.vy), round3(entity.vz)],
    grounded: Boolean(entity.grounded),
  };
}

function toSafeEnvironment(env: WorldEnvironment): Omit<WorldEnvironment, 'customBgmUrl' | 'customBgmName' | 'customSfxUrls'> {
  return {
    backgroundColor: env.backgroundColor,
    skyPreset: env.skyPreset ?? 'none',
    bgmPreset: env.bgmPreset ?? 'none',
    fogEnabled: Boolean(env.fogEnabled),
    fogColor: env.fogColor,
    fogNear: env.fogNear,
    fogFar: env.fogFar,
    ambientIntensity: env.ambientIntensity,
  };
}

function parseCameraPoseArg(raw: unknown): { pose?: CameraPose; error?: string } {
  if (raw === undefined || raw === null) return {};
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    return { error: 'cameraPose はオブジェクトで指定してください。' };
  }
  const obj = raw as Record<string, unknown>;
  const reqKeys = ['x', 'y', 'z', 'lookAtX', 'lookAtY', 'lookAtZ'] as const;
  for (const key of reqKeys) {
    if (typeof obj[key] !== 'number' || !Number.isFinite(obj[key])) {
      return { error: `cameraPose.${key} は有限の数値で指定してください。` };
    }
  }
  const optKeys = ['upX', 'upY', 'upZ', 'fov'] as const;
  for (const key of optKeys) {
    if (obj[key] !== undefined && (typeof obj[key] !== 'number' || !Number.isFinite(obj[key]))) {
      return { error: `cameraPose.${key} は有限の数値で指定してください。` };
    }
  }
  return {
    pose: {
      x: obj.x as number,
      y: obj.y as number,
      z: obj.z as number,
      lookAtX: obj.lookAtX as number,
      lookAtY: obj.lookAtY as number,
      lookAtZ: obj.lookAtZ as number,
      ...(obj.upX !== undefined ? { upX: obj.upX as number } : {}),
      ...(obj.upY !== undefined ? { upY: obj.upY as number } : {}),
      ...(obj.upZ !== undefined ? { upZ: obj.upZ as number } : {}),
      ...(obj.fov !== undefined ? { fov: obj.fov as number } : {}),
    },
  };
}

function parseEnvironmentPatch(
  raw: unknown,
  current: WorldEnvironment
): { patch?: Partial<WorldEnvironment>; error?: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { error: 'environment オブジェクトを指定してください。' };
  }
  const obj = raw as Record<string, unknown>;
  const keys = Object.keys(obj);
  if (keys.length === 0) {
    return { error: 'environment に更新対象フィールドを 1 つ以上指定してください。' };
  }

  const patch: Partial<WorldEnvironment> = {};
  for (const key of keys) {
    if (!ALLOWED_ENV_KEYS.has(key)) {
      return { error: `未対応または許可されていない環境設定キーです: "${key}"` };
    }
    const val = obj[key];
    switch (key) {
      case 'backgroundColor':
      case 'fogColor': {
        if (typeof val !== 'string' || !val.trim()) {
          return { error: `${key} は空でないカラー文字列で指定してください。` };
        }
        patch[key] = val.trim();
        break;
      }
      case 'skyPreset': {
        if (typeof val !== 'string' || !VALID_SKY_PRESETS.has(val as SkyPreset)) {
          return {
            error: `skyPreset は ${Array.from(VALID_SKY_PRESETS).join(' / ')} のいずれかで指定してください。`,
          };
        }
        patch.skyPreset = val as SkyPreset;
        break;
      }
      case 'bgmPreset': {
        if (typeof val !== 'string' || !VALID_BGM_PRESETS.has(val as BgmPreset)) {
          return {
            error: `bgmPreset は ${Array.from(VALID_BGM_PRESETS).join(' / ')} のいずれかで指定してください。`,
          };
        }
        patch.bgmPreset = val as BgmPreset;
        break;
      }
      case 'fogEnabled': {
        if (typeof val !== 'boolean') {
          return { error: 'fogEnabled は boolean で指定してください。' };
        }
        patch.fogEnabled = val;
        break;
      }
      case 'fogNear':
      case 'fogFar': {
        if (typeof val !== 'number' || !Number.isFinite(val) || val < 0) {
          return { error: `${key} は 0 以上の有限数値で指定してください。` };
        }
        patch[key] = val;
        break;
      }
      case 'ambientIntensity': {
        if (typeof val !== 'number' || !Number.isFinite(val) || val < 0 || val > 5) {
          return { error: 'ambientIntensity は 0〜5 の有限数値で指定してください。' };
        }
        patch.ambientIntensity = val;
        break;
      }
    }
  }

  const nextFogEnabled = patch.fogEnabled ?? current.fogEnabled;
  const nextFogNear = patch.fogNear ?? current.fogNear;
  const nextFogFar = patch.fogFar ?? current.fogFar;
  if (nextFogEnabled && nextFogFar <= nextFogNear) {
    return {
      error: `fogEnabled が true のとき fogFar (${nextFogFar}) は fogNear (${nextFogNear}) より大きい必要があります。`,
    };
  }

  return { patch };
}

interface VisualsPatch {
  bloomEnabled?: boolean;
  realisticWater?: boolean;
  realisticEnvironment?: boolean;
  cloudScale?: number;
  sunGlowScale?: number;
  waveScale?: number;
  fresnelScale?: number;
}

function parseVisualsPatch(raw: unknown): { patch?: VisualsPatch; error?: string } {
  if (raw === undefined || raw === null) return {};
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    return { error: 'visuals はオブジェクトで指定してください。' };
  }
  const obj = raw as Record<string, unknown>;
  const keys = Object.keys(obj);
  if (keys.length === 0) return {};

  const patch: VisualsPatch = {};
  for (const key of keys) {
    if (!ALLOWED_VISUAL_KEYS.has(key)) {
      return { error: `未対応または許可されていない visuals キーです: "${key}"` };
    }
    const val = obj[key];
    if (key === 'bloomEnabled' || key === 'realisticWater' || key === 'realisticEnvironment') {
      if (typeof val !== 'boolean') {
        return { error: `visuals.${key} は boolean で指定してください。` };
      }
      patch[key] = val;
    } else {
      if (typeof val !== 'number' || !Number.isFinite(val) || val < 0 || val > 3) {
        return { error: `visuals.${key} は 0〜3 の有限数値で指定してください。` };
      }
      patch[key as 'cloudScale' | 'sunGlowScale' | 'waveScale' | 'fresnelScale'] = val;
    }
  }
  return { patch };
}

function parseInputSchedules(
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
      return { schedules: [], error: `inputs[${i}] の startFrame / endFrame は有限数値で指定してください。` };
    }
    const startFrame = Math.max(0, Math.min(frames, Math.floor(startRaw)));
    const endFrame = Math.max(startFrame, Math.min(frames, Math.floor(endRaw)));
    schedules.push({ key, startFrame, endFrame });
  }
  return { schedules };
}

function parseAxisSchedules(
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
      return { schedules: [], error: `axes[${i}] の startFrame / endFrame は有限数値で指定してください。` };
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

function parsePlayAssertions(raw: unknown): { assertions: PlayAssertion[]; error?: string } {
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
    const op = typeof obj.op === 'string' ? (obj.op.trim() as PlayAssertionOperator) : ('' as PlayAssertionOperator);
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
    const label = typeof obj.label === 'string' && obj.label.trim() ? obj.label.trim() : undefined;
    assertions.push({ label, target, op, expected });
  }
  return { assertions };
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

function evaluatePlayAssertions(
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

export function isLocalhostWebSocketUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'ws:' && parsed.protocol !== 'wss:') return false;
    return parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost';
  } catch {
    return false;
  }
}

/**
 * 外部 AI (MCP) から受け取った 27 種の AI 制作・検証ツール要求を、
 * 安全ゲート（Python AST / Scene スキーマ / Undo 記録 / 非ブロッキング確認）経由で実行する。
 */
export async function executeAIBridgeTool(
  engine: GameEngine,
  name: string,
  args: Record<string, unknown> = {},
  options: AIBridgeToolOptions = {}
): Promise<AIBridgeToolResult> {
  if (options.requireConfirm && isMutatingToolCall(name, args) && options.confirmAction) {
    const allowed = await options.confirmAction(
      name,
      `外部 AI がツール「${name}」でシーンまたはスクリプトを変更しようとしています。実行しますか？（Undo で戻せます）`
    );
    if (!allowed) {
      return { ok: false, error: 'ユーザーによって変更がキャンセルされました。' };
    }
  }

  const includeSummary = args.includeSummary === true;

  switch (name) {
    case 'get_ai_spec': {
      let includePacks: BehaviorPackId[] = ['core'];
      if (args.includePacks !== undefined) {
        if (!Array.isArray(args.includePacks)) {
          return { ok: false, error: 'includePacks は配列で指定してください。' };
        }
        const validated: BehaviorPackId[] = [];
        for (const p of args.includePacks) {
          if (typeof p !== 'string' || !VALID_PACK_IDS.has(p as BehaviorPackId)) {
            return {
              ok: false,
              error: `未知のパック ID です: "${String(p)}" (${ALL_BEHAVIOR_PACKS.join(' / ')})`,
            };
          }
          if (!validated.includes(p as BehaviorPackId)) {
            validated.push(p as BehaviorPackId);
          }
        }
        includePacks = validated;
      }
      const includeAssets = args.includeAssets === true;
      const assets = includeAssets && options.listAssets ? options.listAssets() : undefined;
      const worldPresets = options.listWorldPresets ? options.listWorldPresets() : undefined;
      const specMarkdown = generateAISpecMarkdown({
        includePacks,
        ...(assets ? { assets } : {}),
        ...(worldPresets ? { worldPresets } : {}),
      });
      return {
        ok: true,
        data: {
          includePacks,
          coreBehaviorCount: CORE_BEHAVIOR_CATALOG.length,
          characterPresetCount: CHARACTER_PRESETS.length,
          visualPresetCount: VISUAL_PRESET_CATALOG.length,
          worldPresetCount: worldPresets?.length ?? 6,
          assetCount: assets?.length ?? 0,
          specMarkdown,
        },
      };
    }

    case 'list_visual_presets': {
      const catFilter =
        typeof args.category === 'string' && args.category.trim()
          ? args.category.trim().toLowerCase()
          : null;
      const validCats = new Set<string>(VISUAL_PRESET_CATEGORIES.map((c) => c.key));
      if (catFilter && !validCats.has(catFilter)) {
        return {
          ok: false,
          error: `category は ${Array.from(validCats).join(' / ')} のいずれかで指定してください。`,
        };
      }
      const query =
        typeof args.query === 'string' && args.query.trim()
          ? args.query.trim().toLowerCase()
          : null;
      const filtered = VISUAL_PRESET_CATALOG.filter((p) => {
        if (catFilter && p.category !== catFilter) return false;
        if (query) {
          const hay = `${p.id} ${p.label} ${p.description} ${p.category}`.toLowerCase();
          if (!hay.includes(query)) return false;
        }
        return true;
      }).map((p) => ({
        id: p.id,
        label: p.label,
        emoji: p.emoji,
        category: p.category,
        description: p.description,
        defaultColor: p.defaultColor,
        defaultAccent: p.defaultAccent,
        defaultSize: p.defaultSize,
        instancingEligible: Boolean(p.instancingEligible),
      }));
      return {
        ok: true,
        data: {
          presets: filtered,
          filteredCount: filtered.length,
          totalCount: VISUAL_PRESET_CATALOG.length,
          categories: VISUAL_PRESET_CATEGORIES.map((c) => c.key),
        },
      };
    }

    case 'list_character_presets': {
      const propRaw =
        typeof args.proportions === 'string' && args.proportions.trim()
          ? args.proportions.trim()
          : null;
      if (propRaw && !VALID_CHARACTER_PROPORTIONS.has(propRaw as CharacterProportions)) {
        return {
          ok: false,
          error: `proportions は ${Array.from(VALID_CHARACTER_PROPORTIONS).join(' / ')} のいずれかで指定してください。`,
        };
      }
      const query =
        typeof args.query === 'string' && args.query.trim()
          ? args.query.trim().toLowerCase()
          : null;
      const filtered = CHARACTER_PRESETS.filter((p) => {
        const prop = p.appearance.proportions ?? 'blocky';
        if (propRaw && prop !== propRaw) return false;
        if (query) {
          const hay = `${p.id} ${p.label} ${p.description} ${prop}`.toLowerCase();
          if (!hay.includes(query)) return false;
        }
        return true;
      }).map((p) => ({
        id: p.id,
        label: p.label,
        emoji: p.emoji,
        description: p.description,
        proportions: p.appearance.proportions ?? 'blocky',
        faceStyle: p.appearance.faceStyle,
        hatStyle: p.appearance.hatStyle,
        accessory: p.appearance.accessory,
      }));
      return {
        ok: true,
        data: {
          presets: filtered,
          filteredCount: filtered.length,
          totalCount: CHARACTER_PRESETS.length,
          proportions: Array.from(VALID_CHARACTER_PROPORTIONS),
          faceStyles: Array.from(VALID_CHARACTER_FACE_STYLES),
          hatStyles: Array.from(VALID_CHARACTER_HAT_STYLES),
          accessories: Array.from(VALID_CHARACTER_ACCESSORIES),
        },
      };
    }

    case 'list_assets': {
      if (!options.listAssets) {
        return { ok: false, error: 'AssetCatalog 一覧リゾルバが未設定です。' };
      }
      const all = options.listAssets();
      const categories = Array.from(new Set(all.map((a) => a.category)));
      const catFilter =
        typeof args.category === 'string' && args.category.trim() ? args.category.trim() : null;
      const query =
        typeof args.query === 'string' && args.query.trim()
          ? args.query.trim().toLowerCase()
          : null;
      const filtered = all.filter((a) => {
        if (catFilter && a.category !== catFilter) return false;
        if (query) {
          const hay = `${a.id} ${a.name} ${a.category} ${a.description}`.toLowerCase();
          if (!hay.includes(query)) return false;
        }
        return true;
      });
      return {
        ok: true,
        data: {
          assets: filtered,
          filteredCount: filtered.length,
          totalCount: all.length,
          categories,
        },
      };
    }

    case 'get_scene_summary': {
      return { ok: true, data: getSceneSummary(engine.scene) };
    }

    case 'validate_scene': {
      const checkPythonSafety = args.checkPythonSafety !== false;
      const report = diagnoseScene(engine.scene, { checkPythonSafety });
      return { ok: true, data: report };
    }

    case 'export_scene': {
      const sceneJson = engine.scene.toJSON();
      return {
        ok: true,
        data: {
          scene: sceneJson,
          entityCount: sceneJson.entities.length,
          uiWidgetCount: sceneJson.uiWidgets?.length ?? 0,
        },
      };
    }

    case 'get_entity': {
      const id = typeof args.id === 'string' ? args.id.trim() : '';
      if (!id) {
        return { ok: false, error: 'Entity の id を指定してください。' };
      }
      const entity = engine.scene.get(id);
      if (!entity) {
        return { ok: false, error: `対象 Entity が見つかりません: "${id}"` };
      }
      return {
        ok: true,
        data: {
          entity: serializeEntity(entity),
          childrenIds: engine.scene.getChildren(id).map((c) => c.id),
        },
      };
    }

    case 'spawn_entities': {
      let toSpawn: CreateEntityOptions[];
      if (typeof args.assetId === 'string' && args.assetId.trim()) {
        if (!options.resolveAsset) {
          return { ok: false, error: 'AssetCatalog リゾルバが未設定です。' };
        }
        const x = Number.isFinite(Number(args.x)) ? Number(args.x) : 0;
        const y = Number.isFinite(Number(args.y)) ? Number(args.y) : 0;
        const z = Number.isFinite(Number(args.z)) ? Number(args.z) : 0;
        const resolved = options.resolveAsset(args.assetId.trim(), x, y, z);
        if (!resolved || resolved.length === 0) {
          return { ok: false, error: `未知の assetId です: "${args.assetId}"` };
        }
        toSpawn = resolved;
      } else if (Array.isArray(args.entities)) {
        const resolvedList: CreateEntityOptions[] = [];
        for (let i = 0; i < args.entities.length; i++) {
          const item = args.entities[i];
          if (!item || typeof item !== 'object' || Array.isArray(item)) {
            return { ok: false, error: `entities[${i}] はオブジェクトで指定してください。` };
          }
          const resolved = resolveCharacterPresetOnEntity(item as Record<string, unknown>);
          if (!resolved.entity) {
            return {
              ok: false,
              error: `entities[${i}]: ${resolved.error ?? '不正な characterPreset です'}`,
            };
          }
          resolvedList.push(resolved.entity as CreateEntityOptions);
        }
        toSpawn = resolvedList;
      } else {
        return { ok: false, error: 'assetId または entities 配列を指定してください。' };
      }

      // 配置候補に script が含まれる場合は Python AST 安全検証を通す
      const hasScript = toSpawn.some((e) => Boolean(e.components?.script));
      if (hasScript) {
        await preloadPythonRuntime();
      }
      const previewCheck = validateSceneJSON({
        version: 2,
        entities: toSpawn.map((e, i) => ({
          id: e.id ?? `ai_spawn_${i}`,
          name: e.name ?? `Entity_${i}`,
          tag: e.tag ?? 'prop',
          ...(e.parentId !== undefined ? { parentId: e.parentId } : {}),
          ...(e.transform ? { transform: e.transform } : {}),
          ...(e.renderable ? { renderable: e.renderable } : {}),
          ...(e.colliderShape ? { colliderShape: e.colliderShape } : {}),
          ...(e.friction !== undefined ? { friction: e.friction } : {}),
          ...(e.restitution !== undefined ? { restitution: e.restitution } : {}),
          ...(e.gravityScale !== undefined ? { gravityScale: e.gravityScale } : {}),
          ...(e.components ? { components: e.components } : {}),
        })),
      });
      if (!previewCheck.valid) {
        return {
          ok: false,
          error: `スキーマ検証エラー: ${previewCheck.errors.map((e) => `${e.path}: ${e.message}`).join('; ')}`,
          data: { errors: previewCheck.errors },
        };
      }

      const created = engine.spawnEntitiesBatch(toSpawn);
      return {
        ok: true,
        data: {
          spawnedIds: created.map((e) => e.id),
          count: created.length,
          entityCount: engine.scene.getAll().length,
          ...(includeSummary ? { summary: getSceneSummary(engine.scene) } : {}),
        },
      };
    }

    case 'update_entity': {
      const id = typeof args.id === 'string' ? args.id.trim() : '';
      if (!id || !engine.scene.has(id)) {
        return { ok: false, error: `対象 Entity が見つかりません: "${id}"` };
      }
      const rawPatch =
        args.patch && typeof args.patch === 'object' && !Array.isArray(args.patch)
          ? (args.patch as Record<string, unknown>)
          : null;
      if (!rawPatch) {
        return { ok: false, error: 'patch オブジェクトを指定してください。' };
      }
      const existing = engine.scene.get(id)!;
      const resolvedPatch = resolveCharacterPresetOnPatch(
        rawPatch,
        existing.renderable.character
      );
      if (!resolvedPatch.patch) {
        return { ok: false, error: resolvedPatch.error ?? '不正な characterPreset です。' };
      }

      const patchObj = resolvedPatch.patch;
      const serialized = serializeEntity(existing);
      const mergedTransform =
        patchObj.transform && typeof patchObj.transform === 'object' && !Array.isArray(patchObj.transform)
          ? { ...serialized.transform, ...(patchObj.transform as Record<string, unknown>) }
          : patchObj.transform !== undefined
            ? patchObj.transform
            : serialized.transform;
      const mergedRenderable =
        patchObj.renderable && typeof patchObj.renderable === 'object' && !Array.isArray(patchObj.renderable)
          ? { ...serialized.renderable, ...(patchObj.renderable as Record<string, unknown>) }
          : patchObj.renderable !== undefined
            ? patchObj.renderable
            : serialized.renderable;

      const mergedComponents: Record<string, unknown> = {
        ...(serialized.components ?? {}),
      };
      let patchHasScript = false;
      if (
        patchObj.components &&
        typeof patchObj.components === 'object' &&
        !Array.isArray(patchObj.components)
      ) {
        for (const [ck, cv] of Object.entries(patchObj.components as Record<string, unknown>)) {
          if (cv === null || cv === undefined) {
            delete mergedComponents[ck];
          } else {
            mergedComponents[ck] = cv;
            if (ck === 'script') patchHasScript = true;
          }
        }
      }
      if (patchHasScript) {
        await preloadPythonRuntime();
      }

      const previewEntity: Record<string, unknown> = {
        ...serialized,
        ...patchObj,
        id: serialized.id,
        parentId: undefined,
        transform: mergedTransform,
        renderable: mergedRenderable,
        components: mergedComponents,
      };
      const patchCheck = validateSceneJSON(
        { version: 2, entities: [previewEntity] },
        { checkPythonSafety: patchHasScript }
      );
      if (!patchCheck.valid) {
        return {
          ok: false,
          error: `update_entity 検証エラー: ${patchCheck.errors.map((e) => `${e.path}: ${e.message}`).join('; ')}`,
          data: { errors: patchCheck.errors },
        };
      }

      engine.updateEntity(id, patchObj as EntityUpdatePatch);
      return {
        ok: true,
        data: {
          updatedId: id,
          entityCount: engine.scene.getAll().length,
          ...(includeSummary ? { summary: getSceneSummary(engine.scene) } : {}),
        },
      };
    }

    case 'delete_entity': {
      const candidateIds: string[] = [];
      if (typeof args.id === 'string' && args.id.trim()) {
        candidateIds.push(args.id.trim());
      }
      if (Array.isArray(args.ids)) {
        for (const item of args.ids) {
          if (typeof item === 'string' && item.trim()) {
            candidateIds.push(item.trim());
          }
        }
      }
      const uniqueIds = Array.from(new Set(candidateIds));
      if (uniqueIds.length === 0) {
        return { ok: false, error: '削除する Entity の id または ids 配列を指定してください。' };
      }
      const deletedIds = engine.removeEntities(uniqueIds, {
        includeChildren: Boolean(args.includeChildren),
      });
      if (deletedIds.length === 0) {
        return { ok: false, error: `対象 Entity が見つかりません: ${uniqueIds.join(', ')}` };
      }
      return {
        ok: true,
        data: {
          deletedIds,
          count: deletedIds.length,
          entityCount: engine.scene.getAll().length,
          ...(includeSummary ? { summary: getSceneSummary(engine.scene) } : {}),
        },
      };
    }

    case 'set_entity_script': {
      const id = typeof args.id === 'string' ? args.id.trim() : '';
      if (!id || !engine.scene.has(id)) {
        return { ok: false, error: `対象 Entity が見つかりません: "${id}"` };
      }
      if (typeof args.code !== 'string') {
        return { ok: false, error: 'code (Python 文字列) を指定してください。' };
      }
      await preloadPythonRuntime();
      const safety = validatePythonSafety(args.code);
      if (!safety.safe) {
        const first = safety.issues[0];
        const teacher = explainPythonError(first?.message, first?.line);
        return {
          ok: false,
          error: `Python 安全/構文エラー: ${safety.issues.map((i) => `${i.line ? `L${i.line} ` : ''}${i.message}`).join('; ')}`,
          data: { issues: safety.issues, teacherAdvice: teacher },
        };
      }
      engine.setEntityComponent(id, 'script', {
        enabled: args.enabled !== false,
        language: 'python',
        code: args.code,
      });
      return { ok: true, data: { entityId: id, safety } };
    }

    case 'set_variables': {
      const rawVars = args.variables;
      const rawDelete = args.deleteKeys;
      const hasVars = rawVars !== undefined;
      const hasDeletes = rawDelete !== undefined;
      if (!hasVars && !hasDeletes) {
        return {
          ok: false,
          error: 'variables オブジェクトまたは deleteKeys 配列を指定してください。',
        };
      }

      const toSet: Array<[string, number | string | boolean]> = [];
      const toDelete = new Set<string>();

      if (hasVars) {
        if (!rawVars || typeof rawVars !== 'object' || Array.isArray(rawVars)) {
          return { ok: false, error: 'variables はオブジェクトで指定してください。' };
        }
        for (const [k, v] of Object.entries(rawVars as Record<string, unknown>)) {
          const key = k.trim();
          if (!key) {
            return { ok: false, error: '変数名は空でない文字列で指定してください。' };
          }
          if (v === null) {
            toDelete.add(key);
            continue;
          }
          if (
            typeof v === 'string' ||
            typeof v === 'boolean' ||
            (typeof v === 'number' && Number.isFinite(v))
          ) {
            toSet.push([key, v]);
          } else {
            return {
              ok: false,
              error: `変数 "${key}" は有限数値 / 文字列 / boolean（または削除用 null）のみ指定できます。`,
            };
          }
        }
      }

      if (hasDeletes) {
        if (!Array.isArray(rawDelete)) {
          return { ok: false, error: 'deleteKeys は文字列配列で指定してください。' };
        }
        for (let i = 0; i < rawDelete.length; i++) {
          const item = rawDelete[i];
          if (typeof item !== 'string' || !item.trim()) {
            return { ok: false, error: `deleteKeys[${i}] は空でない文字列で指定してください。` };
          }
          toDelete.add(item.trim());
        }
      }

      if (toSet.length === 0 && toDelete.size === 0) {
        return { ok: false, error: '更新または削除する変数を 1 つ以上指定してください。' };
      }

      engine.pushHistory();
      const updatedKeys: string[] = [];
      const deletedKeys: string[] = [];
      for (const [k, v] of toSet) {
        engine.setVariable(k, v);
        updatedKeys.push(k);
      }
      for (const k of toDelete) {
        if (engine.deleteVariable(k)) {
          deletedKeys.push(k);
        }
      }

      return {
        ok: true,
        data: {
          updatedKeys,
          deletedKeys,
          variables: engine.scene.getVariables(),
          ...(includeSummary ? { summary: getSceneSummary(engine.scene) } : {}),
        },
      };
    }

    case 'set_ui_widget': {
      const raw =
        args.widget && typeof args.widget === 'object' && !Array.isArray(args.widget)
          ? (args.widget as CreateUIWidgetOptions)
          : null;
      if (!raw) {
        return { ok: false, error: 'widget オブジェクトを指定してください。' };
      }
      const existing = raw.id
        ? engine.scene.getUIWidgets().find((w) => w.id === raw.id)
        : undefined;
      const previewWidget = existing ? { ...existing, ...raw } : raw;
      const widgetCheck = validateSceneJSON(
        { version: 2, entities: [], uiWidgets: [previewWidget] },
        { checkPythonSafety: false }
      );
      if (!widgetCheck.valid) {
        return {
          ok: false,
          error: `set_ui_widget 検証エラー: ${widgetCheck.errors.map((e) => `${e.path}: ${e.message}`).join('; ')}`,
          data: { errors: widgetCheck.errors },
        };
      }
      if (existing) {
        engine.updateUIWidget(existing.id, raw);
        return { ok: true, data: { widgetId: existing.id, action: 'updated' } };
      }
      const created = engine.addUIWidget(raw);
      return { ok: true, data: { widgetId: created.id, action: 'added' } };
    }

    case 'delete_ui_widget': {
      const id = typeof args.id === 'string' ? args.id.trim() : '';
      if (!id) {
        return { ok: false, error: '削除する UIWidget の id を指定してください。' };
      }
      if (!engine.scene.getUIWidget(id)) {
        return { ok: false, error: `対象 UIWidget が見つかりません: "${id}"` };
      }
      engine.removeUIWidget(id);
      return {
        ok: true,
        data: {
          deletedId: id,
          uiWidgetCount: engine.scene.getUIWidgets().length,
          ...(includeSummary ? { summary: getSceneSummary(engine.scene) } : {}),
        },
      };
    }

    case 'clear_scene': {
      const all = args.all === true;
      engine.clearScene({ all });
      return {
        ok: true,
        data: {
          clearedAll: all,
          entityCount: engine.scene.getAll().length,
          uiWidgetCount: engine.scene.getUIWidgets().length,
          ...(includeSummary ? { summary: getSceneSummary(engine.scene) } : {}),
        },
      };
    }

    case 'load_sample': {
      if (!options.loadSample) {
        return { ok: false, error: 'サンプルローダーが未設定です。' };
      }
      const sampleId = typeof args.sampleId === 'string' ? args.sampleId.trim() : '';
      if (!sampleId) {
        const availableSamples = options.listSamples ? await options.listSamples() : [];
        return {
          ok: false,
          error: 'sampleId を指定してください。',
          data: { availableSamples },
        };
      }
      const loaded = await options.loadSample(sampleId, { autoPlay: args.autoPlay === true });
      if (!loaded) {
        const availableSamples = options.listSamples ? await options.listSamples() : [];
        return {
          ok: false,
          error: `サンプルが見つかりません: "${sampleId}"`,
          data: { availableSamples },
        };
      }
      return {
        ok: true,
        data: {
          ...loaded,
          ...(includeSummary ? { summary: getSceneSummary(engine.scene) } : {}),
        },
      };
    }

    case 'load_world_preset': {
      if (!options.loadWorldPreset) {
        return { ok: false, error: 'ワールドプリセットローダーが未設定です。' };
      }
      const biome = typeof args.biome === 'string' ? args.biome.trim() : '';
      const rawTime = args.timeOfDay === undefined ? 'day' : args.timeOfDay;
      if (
        typeof rawTime !== 'string' ||
        !VALID_TIME_OF_DAY.has(rawTime as 'morning' | 'day' | 'sunset' | 'night')
      ) {
        return {
          ok: false,
          error: `timeOfDay は ${Array.from(VALID_TIME_OF_DAY).join(' / ')} のいずれかで指定してください。`,
          data: {
            availableBiomes: options.listWorldPresets?.() ?? [],
            timeOfDayOptions: ['morning', 'day', 'sunset', 'night'],
          },
        };
      }
      const timeOfDay = rawTime as 'morning' | 'day' | 'sunset' | 'night';
      if (!biome) {
        return {
          ok: false,
          error: 'biome を指定してください。',
          data: {
            availableBiomes: options.listWorldPresets?.() ?? [],
            timeOfDayOptions: ['morning', 'day', 'sunset', 'night'],
          },
        };
      }
      const loaded = await options.loadWorldPreset(biome, timeOfDay);
      if (!loaded) {
        return {
          ok: false,
          error: `ワールドプリセットが見つかりません: "${biome}"`,
          data: {
            availableBiomes: options.listWorldPresets?.() ?? [],
            timeOfDayOptions: ['morning', 'day', 'sunset', 'night'],
          },
        };
      }
      return {
        ok: true,
        data: {
          ...loaded,
          ...(includeSummary ? { summary: getSceneSummary(engine.scene) } : {}),
        },
      };
    }

    case 'sample_terrain_height': {
      const terrainId =
        typeof args.terrainId === 'string' && args.terrainId.trim()
          ? args.terrainId.trim()
          : undefined;
      const allEntities = engine.scene.getAll();

      if (Array.isArray(args.points)) {
        const samples = args.points.slice(0, 200).map((pt) => {
          const obj = pt as { x?: unknown; z?: unknown } | null;
          const x = typeof obj?.x === 'number' && Number.isFinite(obj.x) ? obj.x : 0;
          const z = typeof obj?.z === 'number' && Number.isFinite(obj.z) ? obj.z : 0;
          const hit = sampleSceneTerrainHeight(allEntities, x, z, terrainId);
          return hit
            ? { x, z, y: hit.y, normal: hit.normal, terrainId: hit.entity.id }
            : { x, z, y: null, normal: null, terrainId: null };
        });
        return { ok: true, data: { samples } };
      }

      const x = typeof args.x === 'number' && Number.isFinite(args.x) ? args.x : NaN;
      const z = typeof args.z === 'number' && Number.isFinite(args.z) ? args.z : NaN;
      if (!Number.isFinite(x) || !Number.isFinite(z)) {
        return {
          ok: false,
          error: 'x と z（または points 配列）を有限数値で指定してください。',
        };
      }
      const hit = sampleSceneTerrainHeight(allEntities, x, z, terrainId);
      if (!hit) {
        return {
          ok: true,
          data: { x, z, y: null, normal: null, terrainId: null },
        };
      }
      return {
        ok: true,
        data: {
          x,
          z,
          y: hit.y,
          normal: hit.normal,
          terrainId: hit.entity.id,
        },
      };
    }

    case 'scatter_on_terrain': {
      const terrainId =
        typeof args.terrainId === 'string' && args.terrainId.trim()
          ? args.terrainId.trim()
          : undefined;
      const allEntities = engine.scene.getAll();
      const terrain = terrainId
        ? allEntities.find((e) => e.id === terrainId && e.renderable.type === 'terrain3d')
        : allEntities.find((e) => e.renderable.type === 'terrain3d');

      if (!terrain) {
        return {
          ok: false,
          error: terrainId
            ? `terrain3d Entity が見つかりません: "${terrainId}"`
            : 'シーン内に terrain3d Entity が見つかりません。先に terrain3d を配置してください。',
        };
      }

      const assetId =
        typeof args.assetId === 'string' && args.assetId.trim() ? args.assetId.trim() : '';
      const rawTemplate =
        args.entityTemplate && typeof args.entityTemplate === 'object'
          ? (args.entityTemplate as Record<string, unknown>)
          : null;

      if (!assetId && !rawTemplate) {
        return {
          ok: false,
          error: 'assetId（例: "tree_oak", "tree_pine", "boulder"）または entityTemplate を指定してください。',
        };
      }
      if (assetId && !options.resolveAsset) {
        return {
          ok: false,
          error: 'アセットリゾルバーが未設定です。entityTemplate を使用してください。',
        };
      }

      const count =
        typeof args.count === 'number' && Number.isFinite(args.count)
          ? Math.max(1, Math.min(200, Math.round(args.count)))
          : 25;
      const yOffset =
        typeof args.yOffset === 'number' && Number.isFinite(args.yOffset) ? args.yOffset : -0.15;
      const scaleRangeRaw = Array.isArray(args.scaleRange) ? args.scaleRange : undefined;
      const scaleRange: [number, number] | undefined =
        scaleRangeRaw &&
        scaleRangeRaw.length >= 2 &&
        typeof scaleRangeRaw[0] === 'number' &&
        typeof scaleRangeRaw[1] === 'number'
          ? [scaleRangeRaw[0], scaleRangeRaw[1]]
          : undefined;

      const points = generateTerrainScatterPoints(terrain, {
        count,
        seed: typeof args.seed === 'number' && Number.isFinite(args.seed) ? args.seed : undefined,
        minRadiusFromCenter:
          typeof args.minRadiusFromCenter === 'number' && Number.isFinite(args.minRadiusFromCenter)
            ? args.minRadiusFromCenter
            : undefined,
        maxRadius:
          typeof args.maxRadius === 'number' && Number.isFinite(args.maxRadius)
            ? args.maxRadius
            : undefined,
        minSpacing:
          typeof args.minSpacing === 'number' && Number.isFinite(args.minSpacing)
            ? args.minSpacing
            : undefined,
        maxSlopeDeg:
          typeof args.maxSlopeDeg === 'number' && Number.isFinite(args.maxSlopeDeg)
            ? args.maxSlopeDeg
            : undefined,
        minLocalHeight:
          typeof args.minLocalHeight === 'number' && Number.isFinite(args.minLocalHeight)
            ? args.minLocalHeight
            : undefined,
        maxLocalHeight:
          typeof args.maxLocalHeight === 'number' && Number.isFinite(args.maxLocalHeight)
            ? args.maxLocalHeight
            : undefined,
        scaleRange,
      });

      const toSpawn: CreateEntityOptions[] = [];
      for (let i = 0; i < points.length; i++) {
        const pt = points[i];
        if (assetId && options.resolveAsset) {
          const built = options.resolveAsset(assetId, pt.x, pt.y + yOffset, pt.z);
          if (!built || built.length === 0) {
            return {
              ok: false,
              error: `未知の assetId です: "${assetId}"`,
            };
          }
          for (const item of built) {
            toSpawn.push(item);
          }
        } else if (rawTemplate) {
          const tpl = structuredClone(rawTemplate) as CreateEntityOptions;
          const baseTransform = tpl.transform ?? {};
          const h = typeof baseTransform.height === 'number' ? baseTransform.height : 1;
          const w = typeof baseTransform.width === 'number' ? baseTransform.width : 1;
          const d = typeof baseTransform.depth === 'number' ? baseTransform.depth : 1;
          const sc = pt.scale;
          const resolved = resolveCharacterPresetOnEntity({
            ...tpl,
            id: undefined,
            name: `${tpl.name ?? 'Scattered'}_${i + 1}`,
            transform: {
              ...baseTransform,
              x: pt.x,
              y: pt.y + (h * sc) * 0.5 + yOffset,
              z: pt.z,
              width: w * sc,
              height: h * sc,
              depth: d * sc,
              rotationY: pt.rotationY,
            },
            isStatic: tpl.isStatic ?? true,
          } as Record<string, unknown>);
          if (!resolved.entity) {
            return {
              ok: false,
              error: `entityTemplate: ${resolved.error ?? '不正な characterPreset です'}`,
            };
          }
          toSpawn.push(resolved.entity as CreateEntityOptions);
        }
      }

      const spawned = toSpawn.length > 0 ? engine.spawnEntitiesBatch(toSpawn) : [];
      return {
        ok: true,
        data: {
          terrainId: terrain.id,
          requestedCount: count,
          placedPoints: points.length,
          spawnedCount: spawned.length,
          spawnedIds: spawned.slice(0, 50).map((e) => e.id),
          ...(includeSummary ? { summary: getSceneSummary(engine.scene) } : {}),
        },
      };
    }

    case 'set_environment': {
      const hasEnv = args.environment !== undefined;
      const hasVisuals = args.visuals !== undefined;
      if (!hasEnv && !hasVisuals) {
        return {
          ok: false,
          error: 'environment または visuals の少なくとも一方を指定してください。',
        };
      }

      let envPatch: Partial<WorldEnvironment> | undefined;
      if (hasEnv) {
        const parsedEnv = parseEnvironmentPatch(args.environment, engine.scene.getEnvironment());
        if (!parsedEnv.patch) {
          return { ok: false, error: parsedEnv.error ?? '環境設定が不正です。' };
        }
        envPatch = parsedEnv.patch;
      }

      let visualsPatch: VisualsPatch | undefined;
      if (hasVisuals) {
        const parsedVisuals = parseVisualsPatch(args.visuals);
        if (parsedVisuals.error) {
          return { ok: false, error: parsedVisuals.error };
        }
        visualsPatch = parsedVisuals.patch;
        if (!envPatch && !visualsPatch) {
          return {
            ok: false,
            error: 'visuals に更新対象フィールドを 1 つ以上指定してください。',
          };
        }
      }

      if (envPatch) {
        engine.updateEnvironment(envPatch);
      }
      if (visualsPatch) {
        if (visualsPatch.bloomEnabled !== undefined) {
          engine.setBloomEnabled(visualsPatch.bloomEnabled);
        }
        if (visualsPatch.realisticWater !== undefined) {
          engine.setRealisticWater(visualsPatch.realisticWater);
        }
        if (visualsPatch.realisticEnvironment !== undefined) {
          engine.setRealisticEnvironment(visualsPatch.realisticEnvironment);
        }
        if (visualsPatch.cloudScale !== undefined || visualsPatch.sunGlowScale !== undefined) {
          engine.setSkyShaderLab({
            ...(visualsPatch.cloudScale !== undefined
              ? { cloudScale: visualsPatch.cloudScale }
              : {}),
            ...(visualsPatch.sunGlowScale !== undefined
              ? { sunGlowScale: visualsPatch.sunGlowScale }
              : {}),
          });
        }
        if (visualsPatch.waveScale !== undefined || visualsPatch.fresnelScale !== undefined) {
          engine.setWaterShaderLab({
            ...(visualsPatch.waveScale !== undefined ? { waveScale: visualsPatch.waveScale } : {}),
            ...(visualsPatch.fresnelScale !== undefined
              ? { fresnelScale: visualsPatch.fresnelScale }
              : {}),
          });
        }
      }

      return {
        ok: true,
        data: {
          environment: toSafeEnvironment(engine.scene.getEnvironment()),
          visuals: {
            bloomEnabled: engine.isBloomEnabled(),
            realisticWater: engine.isRealisticWater(),
            realisticEnvironment: engine.isRealisticEnvironment(),
          },
          entityCount: engine.scene.getAll().length,
          ...(includeSummary ? { summary: getSceneSummary(engine.scene) } : {}),
        },
      };
    }

    case 'manage_levels': {
      const action = typeof args.action === 'string' ? args.action.trim() : '';
      const snap = engine.getSnapshot();
      switch (action) {
        case 'list': {
          return {
            ok: true,
            data: {
              action: 'list',
              activeLevelId: snap.activeLevelId,
              levels: snap.levels,
            },
          };
        }
        case 'add': {
          const nameArg =
            typeof args.name === 'string' && args.name.trim() ? args.name.trim() : undefined;
          const created = engine.addLevel(nameArg);
          const nextSnap = engine.getSnapshot();
          return {
            ok: true,
            data: {
              action: 'add',
              createdLevel: { id: created.id, name: created.name },
              activeLevelId: nextSnap.activeLevelId,
              levels: nextSnap.levels,
            },
          };
        }
        case 'switch': {
          const target =
            typeof args.id === 'string' && args.id.trim()
              ? args.id.trim()
              : typeof args.name === 'string' && args.name.trim()
                ? args.name.trim()
                : '';
          if (!target) {
            return { ok: false, error: 'switch には id または name を指定してください。' };
          }
          const switched = engine.switchLevel(target, args.carryVariables === true);
          if (!switched) {
            return {
              ok: false,
              error: `指定されたステージが見つかりません: "${target}"`,
              data: { levels: snap.levels },
            };
          }
          const nextSnap = engine.getSnapshot();
          return {
            ok: true,
            data: {
              action: 'switch',
              activeLevelId: nextSnap.activeLevelId,
              levels: nextSnap.levels,
              ...(includeSummary ? { summary: getSceneSummary(engine.scene) } : {}),
            },
          };
        }
        case 'rename': {
          const targetId = typeof args.id === 'string' ? args.id.trim() : '';
          const nextName = typeof args.name === 'string' ? args.name.trim() : '';
          if (!targetId || !nextName) {
            return { ok: false, error: 'rename には id と空でない name を指定してください。' };
          }
          if (!snap.levels.some((l) => l.id === targetId)) {
            return { ok: false, error: `指定されたステージ ID が見つかりません: "${targetId}"` };
          }
          engine.renameLevel(targetId, nextName);
          const nextSnap = engine.getSnapshot();
          return {
            ok: true,
            data: {
              action: 'rename',
              activeLevelId: nextSnap.activeLevelId,
              levels: nextSnap.levels,
            },
          };
        }
        case 'delete': {
          const targetId = typeof args.id === 'string' ? args.id.trim() : '';
          if (!targetId) {
            return { ok: false, error: 'delete には id を指定してください。' };
          }
          if (!snap.levels.some((l) => l.id === targetId)) {
            return { ok: false, error: `指定されたステージ ID が見つかりません: "${targetId}"` };
          }
          if (snap.levels.length <= 1) {
            return { ok: false, error: '最後の 1 つのステージは削除できません。' };
          }
          const deleted = engine.deleteLevel(targetId);
          if (!deleted) {
            return { ok: false, error: `ステージを削除できませんでした: "${targetId}"` };
          }
          const nextSnap = engine.getSnapshot();
          return {
            ok: true,
            data: {
              action: 'delete',
              deletedId: targetId,
              activeLevelId: nextSnap.activeLevelId,
              levels: nextSnap.levels,
            },
          };
        }
        default:
          return {
            ok: false,
            error: 'manage_levels の action は list / add / switch / rename / delete のいずれかで指定してください。',
          };
      }
    }

    case 'apply_batch': {
      if (!Array.isArray(args.ops) || args.ops.length === 0) {
        return { ok: false, error: 'ops に 1 件以上の操作配列を指定してください。' };
      }
      if (args.ops.length > 50) {
        return { ok: false, error: 'apply_batch の ops は最大 50 件までです。' };
      }

      const rawOps = args.ops;
      const normalizedOps: Array<{ index: number; op: string; toolName: string; opArgs: Record<string, unknown> }> = [];
      for (let i = 0; i < rawOps.length; i++) {
        const entry = rawOps[i];
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
          return { ok: false, error: `ops[${i}] はオブジェクトで指定してください。` };
        }
        const obj = entry as Record<string, unknown>;
        const op = typeof obj.op === 'string' ? obj.op.trim() : '';
        const toolName = BATCH_OP_TO_TOOL[op];
        if (!toolName) {
          return {
            ok: false,
            error: `ops[${i}].op が不正です: "${op}" (${Object.keys(BATCH_OP_TO_TOOL).join(' / ')})`,
          };
        }
        const { op: _ignored, ...rest } = obj;
        normalizedOps.push({
          index: i,
          op,
          toolName,
          opArgs: { ...rest, includeSummary: false },
        });
      }

      const batchOutcome = await engine.runAtomicBatch(
        async () => {
          const results: Array<{ index: number; op: string; data?: unknown }> = [];
          for (const item of normalizedOps) {
            const subRes = await executeAIBridgeTool(engine, item.toolName, item.opArgs, {
              resolveAsset: options.resolveAsset,
              listAssets: options.listAssets,
              listSamples: options.listSamples,
              loadSample: options.loadSample,
              listWorldPresets: options.listWorldPresets,
              loadWorldPreset: options.loadWorldPreset,
              requireConfirm: false,
            });
            if (!subRes.ok) {
              return {
                ok: false as const,
                failedIndex: item.index,
                failedOp: item.op,
                error: subRes.error ?? 'バッチ内の操作に失敗しました。',
                completed: results,
              };
            }
            results.push({ index: item.index, op: item.op, data: subRes.data });
          }
          return { ok: true as const, results };
        },
        (res) => !res.ok
      );

      if (!batchOutcome.result.ok) {
        return {
          ok: false,
          error: `apply_batch ロールバック (ops[${batchOutcome.result.failedIndex}] ${batchOutcome.result.failedOp}): ${batchOutcome.result.error}`,
          data: {
            rolledBack: batchOutcome.rolledBack,
            failedIndex: batchOutcome.result.failedIndex,
            failedOp: batchOutcome.result.failedOp,
            entityCount: engine.scene.getAll().length,
          },
        };
      }

      return {
        ok: true,
        data: {
          appliedCount: batchOutcome.result.results.length,
          results: batchOutcome.result.results,
          entityCount: engine.scene.getAll().length,
          ...(includeSummary ? { summary: getSceneSummary(engine.scene) } : {}),
        },
      };
    }

    case 'play_and_inspect': {
      const frames = Math.max(1, Math.min(180, Math.floor(Number(args.frames ?? 30) || 30)));
      const stopAfter = Boolean(args.stopAfter);
      let traceEvery: number | null = null;
      if (args.traceEvery !== undefined && args.traceEvery !== null) {
        const te = Number(args.traceEvery);
        if (!Number.isFinite(te) || te < 1) {
          return { ok: false, error: 'traceEvery は 1 以上の有限数値で指定してください。' };
        }
        traceEvery = Math.max(1, Math.min(frames, Math.floor(te)));
      }
      const parsedInputs = parseInputSchedules(args.inputs, frames);
      if (parsedInputs.error) {
        return { ok: false, error: parsedInputs.error };
      }
      const parsedAxes = parseAxisSchedules(args.axes, frames);
      if (parsedAxes.error) {
        return { ok: false, error: parsedAxes.error };
      }
      const parsedAssertions = parsePlayAssertions(args.assertions);
      if (parsedAssertions.error) {
        return { ok: false, error: parsedAssertions.error };
      }
      const inputSchedules = parsedInputs.schedules;
      const axisSchedules = parsedAxes.schedules;
      const assertionSpecs = parsedAssertions.assertions;
      const wasEdit = engine.getSnapshot().mode === 'edit';

      if (wasEdit) {
        engine.play();
      }
      if (engine.scene.findByComponent('script').length > 0) {
        await preloadPythonRuntime();
      }

      // 追跡対象エンティティ（未指定時は playerControl / player タグを最大 8 件自動追跡 + assertions 参照 ID）
      const assertionEntityIds: string[] = [];
      for (const a of assertionSpecs) {
        if (a.target.startsWith('entity.')) {
          const rest = a.target.slice('entity.'.length);
          const lastDot = rest.lastIndexOf('.');
          if (lastDot > 0) {
            assertionEntityIds.push(rest.slice(0, lastDot));
          }
        }
      }
      const trackedMeta: Array<{
        id: string;
        name: string;
        tag: string;
        before: EntityKinematicsSnapshot;
      }> = [];
      const baseTargetIds = Array.isArray(args.trackEntityIds)
        ? args.trackEntityIds
            .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
            .map((v) => v.trim())
        : [
            ...engine.scene.findByComponent('playerControl').map((e) => e.id),
            ...engine.scene.findByTag('player').map((e) => e.id),
          ].slice(0, 8);
      const targetIds = Array.from(new Set([...baseTargetIds, ...assertionEntityIds]));
      for (const tid of targetIds) {
        const ent = engine.scene.get(tid);
        if (ent) {
          trackedMeta.push({
            id: ent.id,
            name: ent.name,
            tag: ent.tag,
            before: snapshotEntityKinematics(ent),
          });
        }
      }

      const allKeys = Array.from(new Set(inputSchedules.map((s) => s.key)));
      const allAxes = Array.from(new Set(axisSchedules.map((s) => s.name)));
      const heldKeys = new Set<string>();
      const activeAxes = new Map<string, number>();
      const collisionMap = new Map<
        string,
        {
          aId: string;
          aName: string;
          aTag: string;
          bId: string;
          bName: string;
          bTag: string;
          isTrigger: boolean;
          count: number;
          firstFrame: number;
          lastFrame: number;
        }
      >();
      const traceById = new Map<string, Array<[number, number, number, number, number, boolean]>>();
      if (traceEvery !== null) {
        for (const item of trackedMeta) {
          traceById.set(item.id, []);
        }
      }
      let framesExecuted = 0;

      try {
        for (let i = 0; i < frames; i++) {
          if (engine.getHud().phase !== 'playing') break;

          for (const key of allKeys) {
            const shouldHold = inputSchedules.some(
              (s) => s.key === key && i >= s.startFrame && i < s.endFrame
            );
            if (shouldHold !== heldKeys.has(key)) {
              engine.input.setVirtualKey(key, shouldHold);
              if (shouldHold) {
                heldKeys.add(key);
              } else {
                heldKeys.delete(key);
              }
            }
          }

          for (const axisName of allAxes) {
            let axisVal = 0;
            for (const s of axisSchedules) {
              if (s.name === axisName && i >= s.startFrame && i < s.endFrame) {
                axisVal = s.value;
              }
            }
            if ((activeAxes.get(axisName) ?? 0) !== axisVal) {
              engine.input.setVirtualAxis(axisName, axisVal);
              activeAxes.set(axisName, axisVal);
            }
          }

          const frameCollisions = engine.stepOneFrame();
          framesExecuted++;

          for (let c = 0; c < frameCollisions.length; c++) {
            const ev = frameCollisions[c];
            const swap = ev.entityA.id > ev.entityB.id;
            const a = swap ? ev.entityB : ev.entityA;
            const b = swap ? ev.entityA : ev.entityB;
            const pairKey = `${a.id}|${b.id}|${ev.isTrigger ? 1 : 0}`;
            const existing = collisionMap.get(pairKey);
            if (existing) {
              existing.count++;
              existing.lastFrame = i;
            } else if (collisionMap.size < 40) {
              collisionMap.set(pairKey, {
                aId: a.id,
                aName: a.name,
                aTag: a.tag,
                bId: b.id,
                bName: b.name,
                bTag: b.tag,
                isTrigger: ev.isTrigger,
                count: 1,
                firstFrame: i,
                lastFrame: i,
              });
            }
          }

          if (traceEvery !== null && (i % traceEvery === 0 || i === frames - 1)) {
            for (const item of trackedMeta) {
              const samples = traceById.get(item.id);
              const cur = engine.scene.get(item.id);
              if (samples && cur && samples.length < 32) {
                samples.push([
                  i,
                  round3(cur.transform.x),
                  round3(cur.transform.y),
                  round3(cur.transform.z),
                  round3(cur.vy),
                  Boolean(cur.grounded),
                ]);
              }
            }
          }
        }
      } finally {
        for (const key of heldKeys) {
          engine.input.setVirtualKey(key, false);
        }
        for (const [axisName, val] of activeAxes.entries()) {
          if (val !== 0) {
            engine.input.setVirtualAxis(axisName, 0);
          }
        }
        if (allKeys.length > 0 || allAxes.length > 0) {
          engine.input.endFrame();
        }
      }

      const entityStates = trackedMeta.map((item) => {
        const current = engine.scene.get(item.id);
        const trace = traceEvery !== null ? traceById.get(item.id) : undefined;
        if (!current) {
          return {
            id: item.id,
            name: item.name,
            tag: item.tag,
            removed: true,
            before: item.before,
            after: null,
            deltaPos: null,
            ...(trace ? { trace } : {}),
          };
        }
        const after = snapshotEntityKinematics(current);
        return {
          id: item.id,
          name: current.name,
          tag: current.tag,
          removed: false,
          before: item.before,
          after,
          deltaPos: [
            round3(after.pos[0] - item.before.pos[0]),
            round3(after.pos[1] - item.before.pos[1]),
            round3(after.pos[2] - item.before.pos[2]),
          ] as [number, number, number],
          ...(trace ? { trace } : {}),
        };
      });

      const collisionSummary = Array.from(collisionMap.values())
        .sort((x, y) => x.firstFrame - y.firstFrame)
        .slice(0, 25);

      const scriptErrors = engine.scene
        .findByComponent('script')
        .map((e) => {
          const s = e.components.script as { lastError?: string } | undefined;
          if (!s?.lastError) return null;
          return {
            entityId: e.id,
            entityName: e.name,
            error: s.lastError,
            teacherAdvice: explainPythonError(s.lastError),
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);

      const hud = engine.getHud();
      const variables = engine.scene.getVariables();
      const rawProfile = engine.getFrameProfile();
      const profile = {
        physicsMs: round3(rawProfile.physicsMs),
        logicMs: round3(rawProfile.logicMs),
        renderMs: round3(rawProfile.renderMs),
        totalMs: round3(rawProfile.totalMs),
      };
      const consoleLogs = engine.getConsoleLogs().slice(-25);
      const entityCount = engine.scene.getAll().length;
      const summary = includeSummary ? getSceneSummary(engine.scene) : undefined;
      const assertionEval =
        assertionSpecs.length > 0
          ? evaluatePlayAssertions(assertionSpecs, {
              engine,
              hud,
              variables,
              entityStates,
              collisionSummary,
              scriptErrorCount: scriptErrors.length,
            })
          : null;

      if (stopAfter && engine.getSnapshot().mode === 'play') {
        engine.stopPlay();
      }

      const report = {
        framesExecuted,
        mode: engine.getSnapshot().mode,
        entityCount,
        hud,
        variables,
        profile,
        entityStates,
        ...(collisionSummary.length > 0 ? { collisionSummary } : {}),
        scriptErrors,
        consoleLogs,
        ...(assertionEval
          ? {
              assertionsPassed: assertionEval.passed,
              assertions: assertionEval.results,
            }
          : {}),
        ...(inputSchedules.length > 0 ? { inputsApplied: inputSchedules } : {}),
        ...(axisSchedules.length > 0 ? { axesApplied: axisSchedules } : {}),
        ...(summary ? { summary } : {}),
      };

      return { ok: true, data: report };
    }

    case 'stop_play': {
      const wasPlaying = engine.getSnapshot().mode === 'play';
      if (wasPlaying) {
        engine.stopPlay();
      }
      return {
        ok: true,
        data: {
          stopped: wasPlaying,
          mode: engine.getSnapshot().mode,
          hud: engine.getHud(),
        },
      };
    }

    case 'capture_viewport': {
      const mimeType =
        typeof args.mimeType === 'string' && args.mimeType.startsWith('image/')
          ? args.mimeType
          : 'image/jpeg';
      const parsedPose = parseCameraPoseArg(args.cameraPose);
      if (parsedPose.error) {
        return { ok: false, error: parsedPose.error };
      }
      const dataUrl = engine.captureViewport(mimeType, parsedPose.pose);
      if (!dataUrl) {
        return { ok: false, error: 'ビューポート画像を取得できませんでした（WebGL 未初期化等）。' };
      }
      const commaIdx = dataUrl.indexOf(',');
      const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
      const detectedMime =
        dataUrl.startsWith('data:image/png') ? 'image/png' : mimeType;
      return {
        ok: true,
        imageBase64: base64,
        imageMimeType: detectedMime,
        data: {
          mimeType: detectedMime,
          bytesApprox: Math.round(base64.length * 0.75),
          ...(parsedPose.pose ? { cameraPose: parsedPose.pose } : {}),
        },
      };
    }

    case 'undo_last_action': {
      const undone = engine.undo();
      return {
        ok: true,
        data: {
          undone,
          entityCount: engine.scene.getAll().length,
          ...(includeSummary ? { summary: getSceneSummary(engine.scene) } : {}),
        },
      };
    }

    default:
      return { ok: false, error: `未知の MCP ツールです: "${name}"` };
  }
}

/**
 * ブラウザ側オプトイン接続クライアント（127.0.0.1 / localhost のみ許可）。
 */
export class ClarityAIBridgeClient {
  private static readonly MAX_RECONNECT_ATTEMPTS = 12;
  private ws: WebSocket | null = null;
  private status: AIBridgeConnectionStatus = 'disconnected';
  private url = 'ws://127.0.0.1:4175';
  private lastToken = '';
  private autoReconnect = false;
  private reconnectAttempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private lastError: string | null = null;
  private lastToolName: string | null = null;
  private lastToolAt: number | null = null;
  private toolCallCount = 0;
  private requireConfirm = true;
  private nextActivityId = 1;
  private lastDiff: SceneDiffReport | null = null;
  private recentActivities: AIBridgeActivityEntry[] = [];
  private readonly listeners = new Set<(snap: AIBridgeStateSnapshot) => void>();

  constructor(
    private readonly engine: GameEngine,
    private readonly options: Omit<AIBridgeToolOptions, 'requireConfirm'> = {}
  ) {}

  setRequireConfirm(requireConfirm: boolean): void {
    this.requireConfirm = requireConfirm;
  }

  getSnapshot(): AIBridgeStateSnapshot {
    return {
      status: this.status,
      url: this.url,
      lastError: this.lastError,
      lastToolName: this.lastToolName,
      lastToolAt: this.lastToolAt,
      toolCallCount: this.toolCallCount,
      reconnectAttempt: this.reconnectAttempt,
      autoReconnect: this.autoReconnect,
      lastDiff: this.lastDiff,
      recentActivities: [...this.recentActivities],
    };
  }

  onChange(listener: (snap: AIBridgeStateSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private scheduleReconnect(): void {
    if (!this.autoReconnect || !this.lastToken || !isLocalhostWebSocketUrl(this.url)) {
      return;
    }
    if (this.reconnectAttempt >= ClarityAIBridgeClient.MAX_RECONNECT_ATTEMPTS) {
      this.autoReconnect = false;
      this.status = 'error';
      this.lastError =
        'MCP サーバーへの自動再接続上限に達しました（サーバー状態・トークンを確認してください）。';
      this.emit();
      return;
    }
    this.reconnectAttempt++;
    const delayMs = Math.min(5000, Math.round(1000 * Math.pow(1.5, this.reconnectAttempt - 1)));
    this.status = 'connecting';
    this.lastError = `MCP サーバーへ再接続中 (${this.reconnectAttempt}/${ClarityAIBridgeClient.MAX_RECONNECT_ATTEMPTS})...`;
    this.emit();
    this.clearReconnectTimer();
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.autoReconnect && this.lastToken) {
        this.openSocket(this.url, this.lastToken);
      }
    }, delayMs);
  }

  private openSocket(trimmedUrl: string, trimmedToken: string): void {
    const connectUrl = new URL(trimmedUrl);
    connectUrl.searchParams.set('token', trimmedToken);
    this.url = trimmedUrl;
    this.status = 'connecting';
    this.emit();

    const ws = new WebSocket(connectUrl.toString());
    this.ws = ws;

    ws.onopen = () => {
      if (this.ws !== ws) return;
      this.clearReconnectTimer();
      this.reconnectAttempt = 0;
      this.status = 'connected';
      this.lastError = null;
      this.emit();
      // MCP 接続時に Pyodide をバックグラウンドで事前ロードし、初回 set_entity_script の待ち時間を短縮する
      void preloadPythonRuntime().catch(() => {});
    };

    ws.onerror = () => {
      if (this.ws !== ws) return;
      if (!this.autoReconnect) {
        this.status = 'error';
        this.lastError = 'ローカル MCP ブリッジへの接続に失敗しました（URL・ポート・トークンを確認）。';
        this.emit();
      }
    };

    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      if (this.autoReconnect) {
        this.scheduleReconnect();
        return;
      }
      if (this.status !== 'error') {
        this.status = 'disconnected';
      }
      this.emit();
    };

    ws.onmessage = (event) => {
      void this.handleMessage(ws, String(event.data));
    };
  }

  connect(rawUrl: string, token: string, options?: { autoReconnect?: boolean }): void {
    this.disconnect();
    const trimmedUrl = rawUrl.trim();
    const trimmedToken = token.trim();

    if (!isLocalhostWebSocketUrl(trimmedUrl)) {
      this.status = 'error';
      this.lastError = 'セキュリティ制限により ws://127.0.0.1 または ws://localhost のみ接続できます。';
      this.emit();
      return;
    }
    if (!trimmedToken) {
      this.status = 'error';
      this.lastError = 'npm run mcp が表示したセッショントークンを入力してください。';
      this.emit();
      return;
    }

    this.lastToken = trimmedToken;
    this.autoReconnect = options?.autoReconnect ?? true;
    this.reconnectAttempt = 0;
    this.lastError = null;
    this.openSocket(trimmedUrl, trimmedToken);
  }

  private async handleMessage(ws: WebSocket, raw: string): Promise<void> {
    let msg: { id?: string | number; type?: string; tool?: string; args?: Record<string, unknown> };
    try {
      msg = JSON.parse(raw) as typeof msg;
    } catch {
      return;
    }
    if (msg.type !== 'tool_call' || !msg.tool || msg.id === undefined) return;

    this.lastToolName = msg.tool;
    this.lastToolAt = Date.now();
    this.toolCallCount++;
    this.emit();

    const isMutating = isMutatingToolCall(msg.tool, msg.args ?? {});
    const beforeSnap = isMutating ? this.engine.scene.toJSON() : null;

    const result = await executeAIBridgeTool(this.engine, msg.tool, msg.args ?? {}, {
      resolveAsset: this.options.resolveAsset,
      listAssets: this.options.listAssets,
      listSamples: this.options.listSamples,
      loadSample: this.options.loadSample,
      listWorldPresets: this.options.listWorldPresets,
      loadWorldPreset: this.options.loadWorldPreset,
      requireConfirm: this.requireConfirm,
      confirmAction: this.options.confirmAction,
    });

    if (isMutating && beforeSnap) {
      const afterSnap = this.engine.scene.toJSON();
      const diff = diffScenes(beforeSnap, afterSnap);
      if (result.ok && diff.hasChanges) {
        this.lastDiff = diff;
      }
      this.recentActivities = [
        {
          id: this.nextActivityId++,
          timestamp: Date.now(),
          toolName: msg.tool,
          ok: result.ok,
          summaryJa: result.ok
            ? diff.summaryJa
            : result.error ?? 'ツール実行に失敗しました',
          ...(diff.hasChanges ? { diff } : {}),
        },
        ...this.recentActivities,
      ].slice(0, 30);
      this.emit();
    }

    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ id: msg.id, type: 'tool_result', result }));
    }
  }

  disconnect(): void {
    this.autoReconnect = false;
    this.reconnectAttempt = 0;
    this.lastToken = '';
    this.clearReconnectTimer();
    const prev = this.ws;
    this.ws = null;
    if (prev) {
      try {
        prev.close();
      } catch {
        // ignore
      }
    }
    this.status = 'disconnected';
    this.emit();
  }
}
