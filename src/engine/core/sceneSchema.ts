import type { BgmPreset } from '../audio/SoundManager';
import {
  ALL_BEHAVIOR_PACKS,
  BEHAVIOR_CATALOG,
  BEHAVIOR_PACK_META,
  getBehaviorCatalogByPack,
} from './behaviors/catalog';
import type { BehaviorPackId } from './behaviors/types';
import type { RenderableType } from './Entity';
import type { Scene, SceneJSON, SkyPreset, VariableValue } from './Scene';
import { validatePythonSafety } from './ScriptRuntime';
import type { UIWidgetType } from './UIWidget';

export interface SceneSchemaIssue {
  path: string;
  code: string;
  message: string;
  line?: number;
}

export interface SceneValidationResult {
  valid: boolean;
  errors: SceneSchemaIssue[];
  warnings: SceneSchemaIssue[];
  safetyCheckedByAst: boolean;
}

export interface ValidateSceneOptions {
  /** Pyodide が準備完了している場合に Python AST 安全検証を実行する（デフォルト true） */
  checkPythonSafety?: boolean;
}

const VALID_RENDERABLE_TYPES = new Set<RenderableType>([
  'box3d',
  'plane2d',
  'sphere3d',
  'cylinder3d',
  'cone3d',
  'capsule3d',
  'torus3d',
  'splineRoad3d',
  'model3d',
  'pointLight',
  'character3d',
  'empty',
]);

const VALID_COLLIDER_SHAPES = new Set(['box', 'sphere', 'capsule']);
const VALID_WIDGET_TYPES = new Set<UIWidgetType>([
  'button',
  'label',
  'bar',
  'crosshair',
  'hotbar',
  'minimap',
]);
const VALID_SKY_PRESETS = new Set<SkyPreset>(['none', 'morning', 'day', 'sunset', 'night']);
const VALID_BGM_PRESETS = new Set<BgmPreset>(['none', 'adventure', 'dungeon', 'chill']);
const KNOWN_BEHAVIOR_MAP = new Map(BEHAVIOR_CATALOG.map((item) => [item.key, item]));
const INTERNAL_COMPONENT_KEYS = new Set(['buildPiece']);

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function isFiniteNumber(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val);
}

function isVariableValue(val: unknown): val is VariableValue {
  if (typeof val === 'string' || typeof val === 'boolean') return true;
  return typeof val === 'number' && Number.isFinite(val);
}

/**
 * 外部 AI 生成や手編集の SceneJSON を厳密検証する。
 * Behavior キー・数値型/NaN・parentId 参照/循環・Python AST 安全性まで一括チェックする。
 */
export function validateSceneJSON(
  input: unknown,
  options: ValidateSceneOptions = {}
): SceneValidationResult {
  const errors: SceneSchemaIssue[] = [];
  const warnings: SceneSchemaIssue[] = [];
  let safetyCheckedByAst = true;
  const checkSafety = options.checkPythonSafety ?? true;

  let parsed: unknown = input;
  if (typeof input === 'string') {
    try {
      parsed = JSON.parse(input);
    } catch (err) {
      return {
        valid: false,
        errors: [
          {
            path: '$',
            code: 'json_parse_error',
            message: err instanceof Error ? err.message : String(err),
          },
        ],
        warnings: [],
        safetyCheckedByAst: false,
      };
    }
  }

  if (!isPlainObject(parsed)) {
    return {
      valid: false,
      errors: [{ path: '$', code: 'invalid_root', message: 'ルートは JSON オブジェクトである必要があります。' }],
      warnings: [],
      safetyCheckedByAst: false,
    };
  }

  if (parsed.version !== undefined && parsed.version !== 1 && parsed.version !== 2) {
    errors.push({
      path: '$.version',
      code: 'invalid_version',
      message: `未対応の version です: ${String(parsed.version)} (1 または 2 を指定)`,
    });
  }

  if (!Array.isArray(parsed.entities)) {
    errors.push({
      path: '$.entities',
      code: 'missing_entities',
      message: 'entities 配列が必要です。',
    });
    return { valid: false, errors, warnings, safetyCheckedByAst: false };
  }

  const seenIds = new Set<string>();
  const parentMap = new Map<string, string | null>();

  for (let i = 0; i < parsed.entities.length; i++) {
    const raw = parsed.entities[i];
    const base = `$.entities[${i}]`;
    if (!isPlainObject(raw)) {
      errors.push({ path: base, code: 'invalid_entity', message: 'Entity はオブジェクトである必要があります。' });
      continue;
    }

    const id = typeof raw.id === 'string' ? raw.id.trim() : '';
    let isDuplicate = false;
    if (!id) {
      errors.push({ path: `${base}.id`, code: 'missing_id', message: '空でない文字列 id が必要です。' });
    } else if (seenIds.has(id)) {
      isDuplicate = true;
      errors.push({ path: `${base}.id`, code: 'duplicate_id', message: `id が重複しています: "${id}"` });
    } else {
      seenIds.add(id);
    }

    if (typeof raw.name !== 'string' || raw.name.trim().length === 0) {
      errors.push({ path: `${base}.name`, code: 'missing_name', message: '空でない文字列 name が必要です。' });
    }
    if (typeof raw.tag !== 'string') {
      errors.push({ path: `${base}.tag`, code: 'invalid_tag', message: 'tag は文字列である必要があります。' });
    }

    if (raw.parentId !== undefined && raw.parentId !== null) {
      if (typeof raw.parentId !== 'string') {
        errors.push({ path: `${base}.parentId`, code: 'invalid_parent_id', message: 'parentId は文字列または null である必要があります。' });
      } else if (id && !isDuplicate) {
        parentMap.set(id, raw.parentId);
      }
    } else if (id && !isDuplicate) {
      parentMap.set(id, null);
    }

    // transform チェック（v2 形式）
    if (raw.transform !== undefined) {
      if (!isPlainObject(raw.transform)) {
        errors.push({ path: `${base}.transform`, code: 'invalid_transform', message: 'transform はオブジェクトである必要があります。' });
      } else {
        const numericFields = [
          'x', 'y', 'z',
          'rotationX', 'rotationY', 'rotationZ',
          'scaleX', 'scaleY', 'scaleZ',
          'width', 'height', 'depth',
        ];
        for (const f of numericFields) {
          const v = raw.transform[f];
          if (v !== undefined && !isFiniteNumber(v)) {
            errors.push({
              path: `${base}.transform.${f}`,
              code: 'invalid_number',
              message: `${f} は有限の数値である必要があります (${String(v)})`,
            });
          }
        }
        for (const dim of ['width', 'height', 'depth'] as const) {
          const v = raw.transform[dim];
          if (isFiniteNumber(v) && v <= 0) {
            errors.push({
              path: `${base}.transform.${dim}`,
              code: 'non_positive_dimension',
              message: `${dim} は 0 より大きい数値が必要です (${v})`,
            });
          }
        }
      }
    }

    // renderable チェック
    if (raw.renderable !== undefined) {
      if (!isPlainObject(raw.renderable)) {
        errors.push({ path: `${base}.renderable`, code: 'invalid_renderable', message: 'renderable はオブジェクトである必要があります。' });
      } else if (
        typeof raw.renderable.type !== 'string' ||
        !VALID_RENDERABLE_TYPES.has(raw.renderable.type as RenderableType)
      ) {
        errors.push({
          path: `${base}.renderable.type`,
          code: 'unknown_renderable_type',
          message: `未知の renderable.type です: "${String(raw.renderable.type)}"`,
        });
      }
    }

    if (
      raw.colliderShape !== undefined &&
      (typeof raw.colliderShape !== 'string' || !VALID_COLLIDER_SHAPES.has(raw.colliderShape))
    ) {
      errors.push({
        path: `${base}.colliderShape`,
        code: 'invalid_collider_shape',
        message: `未知の colliderShape です: "${String(raw.colliderShape)}"`,
      });
    }

    if (raw.friction !== undefined && (!isFiniteNumber(raw.friction) || raw.friction < 0)) {
      errors.push({
        path: `${base}.friction`,
        code: 'invalid_friction',
        message: 'friction は 0 以上の有限数値である必要があります。',
      });
    }
    if (
      raw.restitution !== undefined &&
      (!isFiniteNumber(raw.restitution) || raw.restitution < 0 || raw.restitution > 1)
    ) {
      errors.push({
        path: `${base}.restitution`,
        code: 'invalid_restitution',
        message: 'restitution は 0〜1 の有限数値である必要があります。',
      });
    }
    if (raw.gravityScale !== undefined && !isFiniteNumber(raw.gravityScale)) {
      errors.push({
        path: `${base}.gravityScale`,
        code: 'invalid_gravity_scale',
        message: 'gravityScale は有限数値である必要があります。',
      });
    }

    // components (Behavior) チェック
    if (raw.components !== undefined) {
      if (!isPlainObject(raw.components)) {
        errors.push({ path: `${base}.components`, code: 'invalid_components', message: 'components はオブジェクトである必要があります。' });
      } else {
        for (const [compKey, compData] of Object.entries(raw.components)) {
          const cPath = `${base}.components.${compKey}`;
          if (INTERNAL_COMPONENT_KEYS.has(compKey)) {
            continue;
          }
          const catalogItem = KNOWN_BEHAVIOR_MAP.get(compKey as keyof typeof KNOWN_BEHAVIOR_MAP & string as never);
          if (!catalogItem) {
            errors.push({
              path: cPath,
              code: 'unknown_behavior',
              message: `存在しない Behavior キーです: "${compKey}"`,
            });
            continue;
          }
          if (!isPlainObject(compData)) {
            errors.push({
              path: cPath,
              code: 'invalid_behavior_data',
              message: `Behavior "${compKey}" の設定はオブジェクトである必要があります。`,
            });
            continue;
          }

          // デフォルト設定に基づく基本型検証
          const defaults = catalogItem.createDefault() as Record<string, unknown>;
          for (const [field, defVal] of Object.entries(defaults)) {
            const actual = compData[field];
            if (actual === undefined) continue;
            if (typeof defVal === 'number' && !isFiniteNumber(actual)) {
              errors.push({
                path: `${cPath}.${field}`,
                code: 'invalid_field_type',
                message: `${compKey}.${field} は有限の数値である必要があります (${String(actual)})`,
              });
            } else if (typeof defVal === 'boolean' && typeof actual !== 'boolean') {
              errors.push({
                path: `${cPath}.${field}`,
                code: 'invalid_field_type',
                message: `${compKey}.${field} は boolean である必要があります`,
              });
            } else if (typeof defVal === 'string' && typeof actual !== 'string') {
              errors.push({
                path: `${cPath}.${field}`,
                code: 'invalid_field_type',
                message: `${compKey}.${field} は文字列である必要があります`,
              });
            } else if (Array.isArray(defVal) && !Array.isArray(actual)) {
              errors.push({
                path: `${cPath}.${field}`,
                code: 'invalid_field_type',
                message: `${compKey}.${field} は配列である必要があります`,
              });
            }
          }

          // script 専用チェック（Python 一本化 & AST 安全チェック）
          if (compKey === 'script') {
            if (compData.language !== undefined && compData.language !== 'python') {
              errors.push({
                path: `${cPath}.language`,
                code: 'unsupported_script_language',
                message: `Script 言語は "python" のみ対応しています（指定値: "${String(compData.language)}"）`,
              });
            }
            if (typeof compData.code === 'string' && checkSafety && compData.code.trim().length > 0) {
              const safety = validatePythonSafety(compData.code);
              if (!safety.checkedByAst) {
                safetyCheckedByAst = false;
                warnings.push({
                  path: `${cPath}.code`,
                  code: 'python_ast_unavailable',
                  message: 'Pyodide 未読込のため Python AST 安全検証をスキップしました。',
                });
              } else if (!safety.safe) {
                for (const issue of safety.issues) {
                  errors.push({
                    path: `${cPath}.code`,
                    code: issue.code,
                    message: issue.message,
                    line: issue.line,
                  });
                }
              }
            }
          }
        }
      }
    }
  }

  // parentId の存在チェック & 循環検出
  for (const [childId, parentId] of parentMap.entries()) {
    if (!parentId) continue;
    if (!seenIds.has(parentId)) {
      errors.push({
        path: `$.entities[id=${childId}].parentId`,
        code: 'missing_parent',
        message: `親 Entity "${parentId}" がシーン内に存在しません。`,
      });
      continue;
    }
    const visited = new Set<string>([childId]);
    let curr: string | null | undefined = parentId;
    while (curr) {
      if (visited.has(curr)) {
        errors.push({
          path: `$.entities[id=${childId}].parentId`,
          code: 'parent_cycle',
          message: `親子関係に循環参照があります ("${childId}" -> "${curr}")`,
        });
        break;
      }
      visited.add(curr);
      curr = parentMap.get(curr);
    }
  }

  // environment チェック
  if (parsed.environment !== undefined) {
    if (!isPlainObject(parsed.environment)) {
      errors.push({ path: '$.environment', code: 'invalid_environment', message: 'environment はオブジェクトである必要があります。' });
    } else {
      const env = parsed.environment;
      if (env.skyPreset !== undefined && !VALID_SKY_PRESETS.has(env.skyPreset as SkyPreset)) {
        errors.push({
          path: '$.environment.skyPreset',
          code: 'invalid_sky_preset',
          message: `未知の skyPreset です: "${String(env.skyPreset)}"`,
        });
      }
      if (
        env.bgmPreset !== undefined &&
        (typeof env.bgmPreset !== 'string' || !VALID_BGM_PRESETS.has(env.bgmPreset as BgmPreset))
      ) {
        errors.push({
          path: '$.environment.bgmPreset',
          code: 'invalid_bgm_preset',
          message: `未知の bgmPreset です: "${String(env.bgmPreset)}"`,
        });
      }
    }
  }

  // uiWidgets チェック
  if (parsed.uiWidgets !== undefined) {
    if (!Array.isArray(parsed.uiWidgets)) {
      errors.push({ path: '$.uiWidgets', code: 'invalid_ui_widgets', message: 'uiWidgets は配列である必要があります。' });
    } else {
      for (let i = 0; i < parsed.uiWidgets.length; i++) {
        const w = parsed.uiWidgets[i];
        const wPath = `$.uiWidgets[${i}]`;
        if (!isPlainObject(w)) {
          errors.push({ path: wPath, code: 'invalid_widget', message: 'UIWidget はオブジェクトである必要があります。' });
          continue;
        }
        if (typeof w.type !== 'string' || !VALID_WIDGET_TYPES.has(w.type as UIWidgetType)) {
          errors.push({
            path: `${wPath}.type`,
            code: 'unknown_widget_type',
            message: `未知の UIWidget type です: "${String(w.type)}"`,
          });
        }
        if (w.x !== undefined && !isFiniteNumber(w.x)) {
          errors.push({ path: `${wPath}.x`, code: 'invalid_number', message: 'x は有限数値である必要があります。' });
        }
        if (w.y !== undefined && !isFiniteNumber(w.y)) {
          errors.push({ path: `${wPath}.y`, code: 'invalid_number', message: 'y は有限数値である必要があります。' });
        }
        if (w.hotbarMode !== undefined && w.hotbarMode !== 'voxel' && w.hotbarMode !== 'build') {
          errors.push({
            path: `${wPath}.hotbarMode`,
            code: 'invalid_hotbar_mode',
            message: `hotbarMode は "voxel" または "build" である必要があります。`,
          });
        }
      }
    }
  }

  // variables チェック
  if (parsed.variables !== undefined) {
    if (!isPlainObject(parsed.variables)) {
      errors.push({ path: '$.variables', code: 'invalid_variables', message: 'variables はオブジェクトである必要があります。' });
    } else {
      for (const [k, v] of Object.entries(parsed.variables)) {
        if (!isVariableValue(v)) {
          errors.push({
            path: `$.variables.${k}`,
            code: 'invalid_variable_value',
            message: `変数 "${k}" は有限数値 / 文字列 / boolean のみ使用できます。`,
          });
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    safetyCheckedByAst,
  };
}

export interface SceneDiagnostic {
  severity: 'warning' | 'info';
  code: string;
  path: string;
  message: string;
  entityId?: string;
}

export interface SceneDiagnosticsResult extends SceneValidationResult {
  diagnostics: SceneDiagnostic[];
  stats: {
    entityCount: number;
    triggerCount: number;
    scriptCount: number;
    uiWidgetCount: number;
    playerCount: number;
  };
}

/**
 * スキーマ検証・Python AST 安全検証に加え、空間配置・トリガー・UI バインド等の
 * ゲームプレイ向け静的診断を実行する（AI の一発成功率＆自己修復用）。
 */
export function diagnoseScene(
  sceneOrJson: Scene | SceneJSON | unknown,
  options: ValidateSceneOptions = {}
): SceneDiagnosticsResult {
  const isSceneObj =
    typeof sceneOrJson === 'object' &&
    sceneOrJson !== null &&
    'toJSON' in sceneOrJson &&
    typeof (sceneOrJson as { toJSON?: unknown }).toJSON === 'function';
  const rawInput: unknown = isSceneObj
    ? (sceneOrJson as Scene).toJSON()
    : sceneOrJson;

  const base = validateSceneJSON(rawInput, options);
  const diagnostics: SceneDiagnostic[] = [];

  if (
    typeof rawInput !== 'object' ||
    rawInput === null ||
    !Array.isArray((rawInput as { entities?: unknown }).entities)
  ) {
    return {
      ...base,
      diagnostics,
      stats: {
        entityCount: 0,
        triggerCount: 0,
        scriptCount: 0,
        uiWidgetCount: 0,
        playerCount: 0,
      },
    };
  }

  const json = rawInput as SceneJSON;
  const entities = Array.isArray(json.entities) ? json.entities : [];
  const uiWidgets = Array.isArray(json.uiWidgets) ? json.uiWidgets : [];
  const vars = isPlainObject(json.variables) ? json.variables : {};

  let triggerCount = 0;
  let scriptCount = 0;
  let playerCount = 0;
  let hasSplineRoad = false;

  const solidBounds: Array<{
    id: string;
    name: string;
    type: string;
    x: number;
    y: number;
    z: number;
    hx: number;
    hy: number;
    hz: number;
  }> = [];

  const exactStaticKeys = new Map<string, { id: string; name: string }>();

  for (const e of entities) {
    if (!e || typeof e !== 'object' || !e.transform || !e.renderable) continue;
    const t = e.transform;
    const comps = isPlainObject(e.components) ? e.components : {};
    const tagLower = typeof e.tag === 'string' ? e.tag.trim().toLowerCase() : '';

    if (e.isTrigger) triggerCount++;
    if (comps.script) scriptCount++;
    if (tagLower === 'player' || comps.playerControl) playerCount++;
    if (e.renderable.type === 'splineRoad3d') hasSplineRoad = true;

    // 1. 座標外れ値チェック
    if (
      Math.abs(t.x) > 1000 ||
      Math.abs(t.y) > 1000 ||
      Math.abs(t.z) > 1000
    ) {
      diagnostics.push({
        severity: 'warning',
        code: 'out_of_bounds',
        path: `$.entities[id=${e.id}].transform`,
        entityId: e.id,
        message: `Entity "${e.name}" の座標が極端です (${round2(t.x)}, ${round2(t.y)}, ${round2(t.z)})`,
      });
    }

    // 2. Python 実行時エラーの残留チェック
    const scriptObj = comps.script as { lastError?: unknown } | undefined;
    if (scriptObj && typeof scriptObj.lastError === 'string' && scriptObj.lastError.trim()) {
      diagnostics.push({
        severity: 'warning',
        code: 'script_runtime_error',
        path: `$.entities[id=${e.id}].components.script.lastError`,
        entityId: e.id,
        message: `Entity "${e.name}" に前回実行時のスクリプトエラーがあります: ${scriptObj.lastError}`,
      });
    }

    // 3. 同一位置・同一サイズの静的ソリッド重複チェック
    const hx = (Math.abs(t.width * (t.scaleX ?? 1)) || 0.5) * 0.5;
    const hy = (Math.abs(t.height * (t.scaleY ?? 1)) || 0.5) * 0.5;
    const hz = (Math.abs(t.depth * (t.scaleZ ?? 1)) || 0.5) * 0.5;
    if (e.isStatic && !e.isTrigger && e.renderable.type !== 'empty' && e.renderable.type !== 'pointLight') {
      solidBounds.push({
        id: e.id,
        name: e.name,
        type: e.renderable.type,
        x: t.x,
        y: t.y,
        z: t.z,
        hx,
        hy,
        hz,
      });
      // 非表示の FX 待機用パーツ（例: *_SparkL / *_SparkR）は重複配置の誤検知から除外する
      if (e.renderable.visible !== false) {
        const dupKey = [
          e.renderable.type,
          Math.round(t.x * 20),
          Math.round(t.y * 20),
          Math.round(t.z * 20),
          Math.round(hx * 20),
          Math.round(hy * 20),
          Math.round(hz * 20),
        ].join(':');
        const prev = exactStaticKeys.get(dupKey);
        if (prev) {
          diagnostics.push({
            severity: 'warning',
            code: 'duplicate_solid_position',
            path: `$.entities[id=${e.id}].transform`,
            entityId: e.id,
            message: `"${e.name}" が "${prev.name}" (${prev.id}) とほぼ同一座標・サイズで重複しています。`,
          });
        } else {
          exactStaticKeys.set(dupKey, { id: e.id, name: e.name });
        }
      }
    }
  }

  // 4. プレイヤー未配置（情報）
  if (playerCount === 0 && entities.length > 0) {
    diagnostics.push({
      severity: 'info',
      code: 'missing_player',
      path: '$.entities',
      message: 'player タグまたは playerControl を持つ Entity がありません。',
    });
  }

  // 5. 浮遊ギミック／未接続トリガーチェック
  for (const e of entities) {
    if (!e || typeof e !== 'object' || !e.transform || !e.renderable) continue;
    const tagLower = typeof e.tag === 'string' ? e.tag.trim().toLowerCase() : '';
    const comps = isPlainObject(e.components) ? e.components : {};
    const t = e.transform;

    if (
      !hasSplineRoad &&
      (tagLower === 'coin' || tagLower === 'goal' || tagLower === 'jumppad' || tagLower === 'boostpad')
    ) {
      const entityBottom = t.y - Math.abs(t.height * (t.scaleY ?? 1)) * 0.5;
      let hasFloorBelow = false;
      for (const s of solidBounds) {
        if (s.id === e.id) continue;
        const withinXZ =
          Math.abs(t.x - s.x) <= s.hx + 1.0 && Math.abs(t.z - s.z) <= s.hz + 1.0;
        const floorTop = s.y + s.hy;
        const gap = entityBottom - floorTop;
        if (withinXZ && gap >= -0.8 && gap <= 4.0) {
          hasFloorBelow = true;
          break;
        }
      }
      if (!hasFloorBelow && solidBounds.length > 0) {
        diagnostics.push({
          severity: 'warning',
          code: 'floating_collectible',
          path: `$.entities[id=${e.id}].transform`,
          entityId: e.id,
          message: `"${e.name}" (tag=${e.tag}) の直下 4m 以内に床／足場が見つかりません。`,
        });
      }
    }

    if (
      e.isTrigger &&
      scriptCount === 0 &&
      (tagLower === 'coin' || tagLower === 'goal' || tagLower === 'jumppad' || tagLower === 'boostpad') &&
      !comps.collectible &&
      !comps.goal &&
      !comps.jumpPad &&
      !comps.triggerAction &&
      !comps.blueprint &&
      !comps.hazard
    ) {
      diagnostics.push({
        severity: 'warning',
        code: 'trigger_without_handler',
        path: `$.entities[id=${e.id}].components`,
        entityId: e.id,
        message: `トリガー "${e.name}" (tag=${e.tag}) に対応する Behavior または Script がありません。`,
      });
    }
  }

  // 6. UIWidget bindVariable 未初期化チェック
  for (let i = 0; i < uiWidgets.length; i++) {
    const w = uiWidgets[i];
    if (w && typeof w.bindVariable === 'string' && w.bindVariable.trim()) {
      const key = w.bindVariable.trim();
      if (!(key in vars)) {
        diagnostics.push({
          severity: 'info',
          code: 'unbound_ui_variable',
          path: `$.uiWidgets[${i}].bindVariable`,
          message: `UIWidget "${w.label || w.id}" が参照する変数 "${key}" は初期 variables に未定義です。`,
        });
      }
    }
  }

  return {
    ...base,
    diagnostics,
    stats: {
      entityCount: entities.length,
      triggerCount,
      scriptCount,
      uiWidgetCount: uiWidgets.length,
      playerCount,
    },
  };
}

export interface SceneEntitySummary {
  id: string;
  name: string;
  tag: string;
  pos: [number, number, number];
  size: [number, number, number];
  renderType: RenderableType;
  isStatic: boolean;
  isTrigger: boolean;
  parentId?: string;
  behaviors: string[];
  splinePointsCount?: number;
  scriptInfo?: {
    enabled: boolean;
    lines: number;
    lastError?: string;
  };
}

export interface SceneSummary {
  version: number;
  entityCount: number;
  countsByTag: Record<string, number>;
  entities: SceneEntitySummary[];
  uiWidgets: Array<{
    id: string;
    type: UIWidgetType;
    label: string;
    bindVariable?: string;
    hotbarMode?: 'voxel' | 'build';
  }>;
  variables: Record<string, VariableValue>;
  environment: {
    skyPreset: string;
    bgmPreset: string;
    fogEnabled: boolean;
  };
  prefabs: string[];
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * 外部 AI へ最小トークンで構造を伝える軽量サマリーを生成する（Data URL や長大座標配列は省略）。
 */
export function getSceneSummary(sceneOrJson: Scene | SceneJSON): SceneSummary {
  const json: SceneJSON =
    'toJSON' in sceneOrJson && typeof sceneOrJson.toJSON === 'function'
      ? sceneOrJson.toJSON()
      : (sceneOrJson as SceneJSON);

  const countsByTag: Record<string, number> = {};
  const entities: SceneEntitySummary[] = json.entities.map((e) => {
    countsByTag[e.tag] = (countsByTag[e.tag] ?? 0) + 1;
    const compKeys = Object.keys(e.components ?? {});
    const script = e.components?.script as
      | { enabled?: boolean; code?: string; lastError?: string }
      | undefined;

    const item: SceneEntitySummary = {
      id: e.id,
      name: e.name,
      tag: e.tag,
      pos: [round2(e.transform.x), round2(e.transform.y), round2(e.transform.z)],
      size: [round2(e.transform.width), round2(e.transform.height), round2(e.transform.depth)],
      renderType: e.renderable.type,
      isStatic: e.isStatic,
      isTrigger: e.isTrigger,
      behaviors: compKeys,
    };
    if (e.parentId) item.parentId = e.parentId;
    if (e.renderable.splineRoad?.controlPoints) {
      item.splinePointsCount = e.renderable.splineRoad.controlPoints.length;
    }
    if (script && typeof script.code === 'string') {
      item.scriptInfo = {
        enabled: script.enabled !== false,
        lines: script.code.split(/\r?\n/).length,
        ...(script.lastError ? { lastError: script.lastError } : {}),
      };
    }
    return item;
  });

  return {
    version: json.version,
    entityCount: entities.length,
    countsByTag,
    entities,
    uiWidgets: (json.uiWidgets ?? []).map((w) => ({
      id: w.id,
      type: w.type,
      label: w.label,
      ...(w.bindVariable ? { bindVariable: w.bindVariable } : {}),
      ...(w.hotbarMode ? { hotbarMode: w.hotbarMode } : {}),
    })),
    variables: { ...(json.variables ?? {}) },
    environment: {
      skyPreset: json.environment?.skyPreset ?? 'none',
      bgmPreset: json.environment?.bgmPreset ?? 'none',
      fogEnabled: Boolean(json.environment?.fogEnabled),
    },
    prefabs: (json.prefabs ?? []).map((p) => p.name),
  };
}

export interface AISpecAssetEntry {
  id: string;
  name: string;
  category: string;
  description: string;
}

/**
 * 現在の BEHAVIOR_CATALOG（Core / Genre Pack 分離済み）と Python 3.14 snake_case API から
 * 外部 AI 向けプロンプト仕様書をコード生成する（ドキュメント陳腐化防止）。
 * includePacks: ['core'] を渡すと AI が迷わない最小コア仕様書だけを生成できる。
 */
export function generateAISpecMarkdown(options?: {
  assets?: readonly AISpecAssetEntry[];
  includePacks?: readonly BehaviorPackId[];
}): string {
  const includedPacks = options?.includePacks ?? ALL_BEHAVIOR_PACKS;
  const formatRows = (items: typeof BEHAVIOR_CATALOG): string =>
    items
      .map((b) => {
        const def = b.createDefault() as Record<string, unknown>;
        const fieldSummary = Object.entries(def)
          .filter(([k]) => k !== 'code')
          .map(([k, v]) => {
            const t = Array.isArray(v) ? 'array' : typeof v;
            return `${k}:${t}`;
          })
          .join(', ');
        return `| \`${b.key}\` | ${b.minUIMode ?? 'standard'} | ${b.description} | \`${fieldSummary}\` |`;
      })
      .join('\n');

  const coreItems = includedPacks.includes('core') ? getBehaviorCatalogByPack('core') : [];
  const coreSection =
    coreItems.length > 0
      ? `## Core Behavior 一覧 (${coreItems.length} 種 — デフォルト推奨・汎用プリミティブ)
| key | minUIMode | 説明 | 主な設定フィールド |
|---|---|---|---|
${formatRows(coreItems)}\n`
      : '';

  const genrePackSections = includedPacks
    .filter((p) => p !== 'core')
    .map((pack) => {
      const items = getBehaviorCatalogByPack(pack);
      if (items.length === 0) return '';
      const meta = BEHAVIOR_PACK_META[pack];
      return `### ${meta.label} (${items.length} 種)
> ${meta.description}
| key | minUIMode | 説明 | 主な設定フィールド |
|---|---|---|---|
${formatRows(items)}\n`;
    })
    .filter(Boolean)
    .join('\n');

  const genreWrapper = genrePackSections
    ? `\n## ジャンル固有拡張パック（特定ジャンル制作時のみ使用）\n${genrePackSections}`
    : '';

  const assetSection =
    options?.assets && options.assets.length > 0
      ? `\n## 内蔵 AssetCatalog (${options.assets.length} 種)\n` +
        options.assets
          .map((a) => `- \`${a.id}\` (${a.category}): ${a.name} — ${a.description}`)
          .join('\n') +
        '\n'
      : '';

  return `# Clarity Engine — 外部 AI ゲーム生成仕様書（自動生成）

## 出力ルール
- ルートは \`SceneJSON\` (\`version: 2\`, \`entities: [...]\`)。
- \`renderable.type\`: ${Array.from(VALID_RENDERABLE_TYPES).map((t) => `\`${t}\``).join(' / ')}
- \`colliderShape\`: \`box\` / \`sphere\` / \`capsule\`（回転スロープ/壁は \`box\` + \`isStatic: true\`）
- \`uiWidgets[].type\`: \`button\` / \`label\` / \`bar\` / \`crosshair\` / \`hotbar\` (\`hotbarMode: "voxel" | "build"\`) / \`minimap\`
- \`environment.skyPreset\`: \`none\` / \`morning\` / \`day\` / \`sunset\` / \`night\`
- \`environment.bgmPreset\`: \`none\` / \`adventure\` / \`dungeon\` / \`chill\`
- すべての数値は有限値（\`NaN\` / \`Infinity\` 禁止）、\`width/height/depth > 0\`、\`id\` は一意。
- 迷ったらまず **Core Behavior**（汎用プリミティブ）＋ \`script\`（Python 3.14）で構築し、ジャンル固有パックは明示的に必要な場合のみ使用する。

${coreSection}${genreWrapper}${assetSection}
## スクリプト仕様（Python 3.14 / Pyodide 一本化・snake_case API）
- \`components.script\`: \`{ "enabled": true, "language": "python", "code": "..." }\`
- フック関数（必要なものだけ定義）:
  - \`def on_start(self, ctx, state):\`
  - \`def on_update(self, ctx, dt, collisions, state):\`
  - \`def on_collide(self, other, ctx, state):\`
- 公開 API（\`snake_case\` 統一）:
  - \`ctx.input.is_down(code)\` / \`is_any_down(codes)\` / \`was_pressed(code)\` / \`was_released(code)\`
  - \`ctx.scene.get(id)\` / \`find_by_tag(tag)\` / \`find_one_by_tag(tag)\` / \`add(entity)\` / \`remove(id)\`
  - \`ctx.get_variable(name)\` / \`set_variable(name, val)\` / \`get_hud()\` / \`set_hud(partial_dict)\`
  - \`ctx.get_camera_aim_ray()\` / \`ctx.raycast(origin, direction, options)\` / \`ctx.set_camera_pose(pose_dict)\`
  - \`ctx.sound.play_tone(...)\` / \`play_coin()\` / \`play_jump()\` / \`play_hit()\` / \`play_clear()\` / \`play_game_over()\`
  - \`ctx.particles.emit(options_dict)\` / \`print(...)\` / \`log(...)\`
  - \`from clarity import create_entity, apply_damage, SplinePath, basis_to_euler_xyz, State\`
- **安全制約（AST 静的検証でブロック）**:
  - 禁止 import: \`js\`, \`pyodide\`, \`os\`, \`sys\`, \`subprocess\`, \`socket\`, \`ctypes\`, \`urllib\`, \`http\`, \`importlib\`, \`builtins\`, \`io\`, \`pickle\` 等
  - 禁止呼出: \`eval\`, \`exec\`, \`compile\`, \`__import__\`, \`open\`, \`globals\`, \`locals\`, \`vars\`
  - 禁止属性: \`__globals__\`, \`__class__\`, \`__subclasses__\`, \`__builtins__\`, \`__dict__\`, \`__code__\` 等
`;
}
