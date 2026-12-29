import { BGM_PRESET_IDS, type BgmPreset } from '../audio/SoundManager';
import {
  ALL_BEHAVIOR_PACKS,
  BEHAVIOR_CATALOG,
  BEHAVIOR_PACK_META,
  getBehaviorCatalogByPack,
} from './behaviors/catalog';
import type { BehaviorPackId } from './behaviors/types';
import {
  CHARACTER_PRESETS,
  type CharacterProportions,
} from './CharacterModel';
import type { RenderableType } from './Entity';
import type { Scene, SceneJSON, SkyPreset, VariableValue } from './Scene';
import {
  diagnosePythonApiUsage,
  validatePythonSafety,
  type PythonApiDiagnosticResult,
  type PythonSafetyResult,
} from './ScriptRuntime';
import { analyzePythonScriptsBatchAsync } from './script/PythonWorkerClient';
import {
  TERRAIN_BIOMES,
  isTerrainBiome,
  normalizeTerrainConfig,
  sampleTerrainLocalHeight,
  type TerrainBiome,
} from './Terrain';
import type { UIWidgetType } from './UIWidget';
import {
  VISUAL_PRESET_CATALOG,
  isVisualPresetId,
} from '../renderer/VisualPresetRegistry';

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
  /** WebWorker 等で事前計算済みの Python AST 結果（コード文字列 → safety / apiDiag） */
  precomputedPython?: ReadonlyMap<
    string,
    { safety: PythonSafetyResult; apiDiag: PythonApiDiagnosticResult }
  >;
}

export interface AISpecWorldPresetEntry {
  key: string;
  label: string;
  description: string;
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
  'terrain3d',
  'voxelWorld',
  'model3d',
  'pointLight',
  'character3d',
  'empty',
]);

export const VALID_CHARACTER_PROPORTIONS = new Set<CharacterProportions>([
  'blocky',
  'heroic',
  'chibi',
  'anime',
  'beast',
  'animal',
]);
export const VALID_CHARACTER_FACE_STYLES = new Set([
  'smile',
  'determined',
  'cute',
  'anime_sparkle',
  'anime_pout',
  'surprised',
  'angry',
  'sad',
  'visor',
  'cyclops',
  'cat',
  'skull',
]);
export const VALID_CHARACTER_HAT_STYLES = new Set([
  'none',
  'halo',
  'cap',
  'back_cap',
  'helmet',
  'crown',
  'ears',
  'antenna',
  'wizard',
  'hero_cap',
]);
export const VALID_CHARACTER_ACCESSORIES = new Set([
  'none',
  'cape',
  'hero_cape_sword',
  'royal_scarf',
  'backpack',
  'sword',
  'sword_shield',
  'wings',
]);
const KNOWN_CHARACTER_PRESET_IDS = new Set(CHARACTER_PRESETS.map((p) => p.id));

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
const VALID_BGM_PRESETS = new Set<BgmPreset>(BGM_PRESET_IDS);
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
      } else {
        if (
          raw.renderable.visualPreset !== undefined &&
          raw.renderable.visualPreset !== '' &&
          !isVisualPresetId(raw.renderable.visualPreset)
        ) {
          errors.push({
            path: `${base}.renderable.visualPreset`,
            code: 'unknown_visual_preset',
            message: `未知の renderable.visualPreset です: "${String(raw.renderable.visualPreset)}"`,
          });
        }
        if (raw.renderable.character !== undefined) {
          if (!isPlainObject(raw.renderable.character)) {
            errors.push({
              path: `${base}.renderable.character`,
              code: 'invalid_character',
              message: 'renderable.character はオブジェクトである必要があります。',
            });
          } else {
            const ch = raw.renderable.character;
            if (
              ch.presetId !== undefined &&
              typeof ch.presetId === 'string' &&
              ch.presetId.trim() &&
              !KNOWN_CHARACTER_PRESET_IDS.has(ch.presetId)
            ) {
              warnings.push({
                path: `${base}.renderable.character.presetId`,
                code: 'unknown_character_preset',
                message: `未知の character presetId です: "${ch.presetId}"`,
              });
            }
            if (
              ch.proportions !== undefined &&
              (typeof ch.proportions !== 'string' ||
                !VALID_CHARACTER_PROPORTIONS.has(ch.proportions as CharacterProportions))
            ) {
              errors.push({
                path: `${base}.renderable.character.proportions`,
                code: 'invalid_character_field',
                message: `character.proportions は ${Array.from(VALID_CHARACTER_PROPORTIONS).join(' / ')} のいずれかである必要があります。`,
              });
            }
            if (
              ch.faceStyle !== undefined &&
              (typeof ch.faceStyle !== 'string' || !VALID_CHARACTER_FACE_STYLES.has(ch.faceStyle))
            ) {
              errors.push({
                path: `${base}.renderable.character.faceStyle`,
                code: 'invalid_character_field',
                message: `character.faceStyle は ${Array.from(VALID_CHARACTER_FACE_STYLES).join(' / ')} のいずれかである必要があります。`,
              });
            }
            if (
              ch.hatStyle !== undefined &&
              (typeof ch.hatStyle !== 'string' || !VALID_CHARACTER_HAT_STYLES.has(ch.hatStyle))
            ) {
              errors.push({
                path: `${base}.renderable.character.hatStyle`,
                code: 'invalid_character_field',
                message: `character.hatStyle は ${Array.from(VALID_CHARACTER_HAT_STYLES).join(' / ')} のいずれかである必要があります。`,
              });
            }
            if (
              ch.accessory !== undefined &&
              (typeof ch.accessory !== 'string' || !VALID_CHARACTER_ACCESSORIES.has(ch.accessory))
            ) {
              errors.push({
                path: `${base}.renderable.character.accessory`,
                code: 'invalid_character_field',
                message: `character.accessory は ${Array.from(VALID_CHARACTER_ACCESSORIES).join(' / ')} のいずれかである必要があります。`,
              });
            }
            if (ch.celShading !== undefined && typeof ch.celShading !== 'boolean') {
              errors.push({
                path: `${base}.renderable.character.celShading`,
                code: 'invalid_character_field',
                message: 'character.celShading は boolean である必要があります。',
              });
            }
            for (const scaleField of ['headScale', 'bodyWidth', 'limbLength'] as const) {
              const sv = ch[scaleField];
              if (sv !== undefined && (!isFiniteNumber(sv) || sv <= 0)) {
                errors.push({
                  path: `${base}.renderable.character.${scaleField}`,
                  code: 'invalid_character_field',
                  message: `character.${scaleField} は 0 より大きい有限数値である必要があります (${String(sv)})`,
                });
              }
            }
          }
        }
        if (raw.renderable.celShading !== undefined && typeof raw.renderable.celShading !== 'boolean') {
          errors.push({
            path: `${base}.renderable.celShading`,
            code: 'invalid_character_field',
            message: 'renderable.celShading は boolean である必要があります。',
          });
        }
        if (raw.renderable.type === 'splineRoad3d' && raw.renderable.splineRoad !== undefined) {
          const sr = raw.renderable.splineRoad;
          if (!isPlainObject(sr) || !Array.isArray(sr.controlPoints) || sr.controlPoints.length < 2) {
            errors.push({
              path: `${base}.renderable.splineRoad`,
              code: 'invalid_spline_road',
              message: 'splineRoad.controlPoints は 2 点以上の配列である必要があります。',
            });
          } else {
            for (let pi = 0; pi < sr.controlPoints.length; pi++) {
              const pt = sr.controlPoints[pi];
              if (
                !isPlainObject(pt) ||
                !isFiniteNumber(pt.x) ||
                !isFiniteNumber(pt.y) ||
                !isFiniteNumber(pt.z)
              ) {
                errors.push({
                  path: `${base}.renderable.splineRoad.controlPoints[${pi}]`,
                  code: 'invalid_spline_road',
                  message: `制御点 [${pi}] には有限の x / y / z が必要です。`,
                });
              }
            }
          }
        }
        if (raw.renderable.type === 'terrain3d' && raw.renderable.terrain !== undefined) {
          const tr = raw.renderable.terrain;
          if (!isPlainObject(tr)) {
            errors.push({
              path: `${base}.renderable.terrain`,
              code: 'invalid_terrain',
              message: 'renderable.terrain はオブジェクトである必要があります。',
            });
          } else {
            if (tr.seed !== undefined && !isFiniteNumber(tr.seed)) {
              errors.push({
                path: `${base}.renderable.terrain.seed`,
                code: 'invalid_terrain',
                message: 'terrain.seed は有限数値である必要があります。',
              });
            }
            if (tr.width !== undefined && (!isFiniteNumber(tr.width) || tr.width <= 0)) {
              errors.push({
                path: `${base}.renderable.terrain.width`,
                code: 'invalid_terrain',
                message: 'terrain.width は 0 より大きい有限数値である必要があります。',
              });
            }
            if (tr.depth !== undefined && (!isFiniteNumber(tr.depth) || tr.depth <= 0)) {
              errors.push({
                path: `${base}.renderable.terrain.depth`,
                code: 'invalid_terrain',
                message: 'terrain.depth は 0 より大きい有限数値である必要があります。',
              });
            }
            if (tr.heightScale !== undefined && (!isFiniteNumber(tr.heightScale) || tr.heightScale < 0)) {
              errors.push({
                path: `${base}.renderable.terrain.heightScale`,
                code: 'invalid_terrain',
                message: 'terrain.heightScale は 0 以上の有限数値である必要があります。',
              });
            }
            if (tr.biome !== undefined && !isTerrainBiome(tr.biome)) {
              errors.push({
                path: `${base}.renderable.terrain.biome`,
                code: 'invalid_terrain',
                message: `未知の terrain.biome です: "${String(tr.biome)}" (${TERRAIN_BIOMES.join(' / ')})`,
              });
            }
          }
        }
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
              const safety =
                options.precomputedPython?.get(compData.code)?.safety ??
                validatePythonSafety(compData.code);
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
      for (const envNumField of ['fogNear', 'fogFar', 'ambientIntensity'] as const) {
        if (env[envNumField] !== undefined && !isFiniteNumber(env[envNumField])) {
          errors.push({
            path: `$.environment.${envNumField}`,
            code: 'invalid_environment_number',
            message: `environment.${envNumField} は有限数値である必要があります。`,
          });
        }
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
        if (
          w.minimapMode !== undefined &&
          w.minimapMode !== 'auto' &&
          w.minimapMode !== 'overview' &&
          w.minimapMode !== 'radar'
        ) {
          errors.push({
            path: `${wPath}.minimapMode`,
            code: 'invalid_minimap_mode',
            message: `minimapMode は "auto" / "overview" / "radar" のいずれかである必要があります。`,
          });
        }
        if (w.radarRange !== undefined && (!isFiniteNumber(w.radarRange) || w.radarRange <= 0)) {
          errors.push({
            path: `${wPath}.radarRange`,
            code: 'invalid_radar_range',
            message: `radarRange は 0 より大きい有限数値である必要があります。`,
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
    if (e.renderable.type === 'splineRoad3d' || e.renderable.type === 'terrain3d') {
      hasSplineRoad = true;
    }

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

  // 7. Python スクリプトの API 誤用・シーン横断参照の静的診断
  const BUILTIN_RUNTIME_VARIABLES = new Set([
    'build_mode',
    'hitmarker_at',
    'player_hp',
    'player_shield',
    'wood',
    'stone',
    'metal',
    'alive_count',
    'elim_count',
    'storm_status',
    'royale_banner',
    'weapon_hud',
  ]);
  const entityIdSet = new Set<string>(
    entities
      .filter((e): e is SceneJSON['entities'][number] => Boolean(e && typeof e.id === 'string'))
      .map((e) => e.id)
  );
  const dynamicCreatedIds = new Set<string>();
  const scriptSetVars = new Set<string>();
  const scriptAnalyses: Array<{
    entityId: string;
    entityName: string;
    result: ReturnType<typeof diagnosePythonApiUsage>;
  }> = [];

  for (const e of entities) {
    if (!e || typeof e !== 'object' || !isPlainObject(e.components)) continue;
    const scriptObj = e.components.script as { enabled?: unknown; code?: unknown } | undefined;
    if (!scriptObj || scriptObj.enabled === false || typeof scriptObj.code !== 'string' || !scriptObj.code.trim()) {
      continue;
    }
    const apiDiag =
      options.precomputedPython?.get(scriptObj.code)?.apiDiag ??
      diagnosePythonApiUsage(scriptObj.code);
    if (!apiDiag.checkedByAst) continue;
    for (const cid of apiDiag.createdEntityIds) dynamicCreatedIds.add(cid);
    for (const vname of apiDiag.setVariables) scriptSetVars.add(vname);
    scriptAnalyses.push({ entityId: e.id, entityName: e.name, result: apiDiag });
  }

  for (const { entityId, entityName, result } of scriptAnalyses) {
    for (const issue of result.issues) {
      const lineSuffix = issue.line ? ` (line ${issue.line})` : '';
      diagnostics.push({
        severity: 'warning',
        code: issue.code,
        path: `$.entities[id=${entityId}].components.script.code`,
        entityId,
        message: `Entity "${entityName}"${lineSuffix}: ${issue.message}`,
      });
    }

    const reportedIds = new Set<string>();
    for (const ref of result.sceneGetIds) {
      if (!entityIdSet.has(ref.id) && !dynamicCreatedIds.has(ref.id) && !reportedIds.has(ref.id)) {
        reportedIds.add(ref.id);
        const lineSuffix = ref.line ? ` (line ${ref.line})` : '';
        diagnostics.push({
          severity: 'warning',
          code: 'python_unknown_entity_id',
          path: `$.entities[id=${entityId}].components.script.code`,
          entityId,
          message: `Entity "${entityName}"${lineSuffix}: ctx.scene.get("${ref.id}") の対象 ID "${ref.id}" がシーン内に見つかりません。`,
        });
      }
    }

    const reportedVars = new Set<string>();
    for (const vref of result.getVariables) {
      if (
        !(vref.name in vars) &&
        !scriptSetVars.has(vref.name) &&
        !BUILTIN_RUNTIME_VARIABLES.has(vref.name) &&
        !reportedVars.has(vref.name)
      ) {
        reportedVars.add(vref.name);
        const lineSuffix = vref.line ? ` (line ${vref.line})` : '';
        diagnostics.push({
          severity: 'info',
          code: 'python_unknown_variable',
          path: `$.entities[id=${entityId}].components.script.code`,
          entityId,
          message: `Entity "${entityName}"${lineSuffix}: ctx.get_variable("${vref.name}") が参照する変数 "${vref.name}" は初期 variables にも set_variable にも未定義です。`,
        });
      }
    }
  }

  // 8. terrain3d 地表めり込み・浮遊チェック（他ソリッド足場上は除外）
  const terrainEntries = entities
    .filter((e) => e?.renderable?.type === 'terrain3d' && e.renderable.terrain && e.transform)
    .map((e) => ({
      id: e.id,
      x: e.transform.x,
      y: e.transform.y,
      z: e.transform.z,
      cfg: normalizeTerrainConfig(e.renderable.terrain!),
    }));

  if (terrainEntries.length > 0) {
    const GROUNDED_CHECK_TAGS = new Set([
      'player',
      'enemy',
      'coin',
      'goal',
      'npc',
      'animal',
      'jumppad',
      'boostpad',
    ]);
    for (const e of entities) {
      if (!e || !e.transform || !e.renderable) continue;
      if (e.renderable.type === 'terrain3d' || e.renderable.type === 'empty' || e.renderable.type === 'pointLight') continue;
      if (e.renderable.visible === false || e.parentId) continue;
      const tagLower = typeof e.tag === 'string' ? e.tag.trim().toLowerCase() : '';
      if (tagLower === 'water' || tagLower === 'terrain' || tagLower === 'ground') continue;
      const comps = isPlainObject(e.components) ? e.components : {};
      const isFlyPlayer = Boolean((comps.playerControl as { flyMode?: unknown } | undefined)?.flyMode);
      const t = e.transform;
      const hy = (Math.abs(t.height * (t.scaleY ?? 1)) || 0.5) * 0.5;
      const entityBottom = t.y - hy;

      // 別のソリッド構造物（橋・台座・建築物等）の上に乗っている場合はスキップ
      let supportedBySolid = false;
      for (const s of solidBounds) {
        if (s.id === e.id || s.type === 'terrain3d') continue;
        const withinXZ = Math.abs(t.x - s.x) <= s.hx + 0.6 && Math.abs(t.z - s.z) <= s.hz + 0.6;
        const floorTop = s.y + s.hy;
        const gap = entityBottom - floorTop;
        if (withinXZ && gap >= -0.6 && gap <= 3.5) {
          supportedBySolid = true;
          break;
        }
      }
      if (supportedBySolid) continue;

      for (const ter of terrainEntries) {
        const lx = t.x - ter.x;
        const lz = t.z - ter.z;
        if (Math.abs(lx) > ter.cfg.width * 0.5 || Math.abs(lz) > ter.cfg.depth * 0.5) continue;
        const surfaceY = ter.y + sampleTerrainLocalHeight(ter.cfg, lx, lz);
        const clearance = entityBottom - surfaceY;
        const embedLimit = -Math.max(1.5, hy * 0.9);
        if (clearance < embedLimit) {
          diagnostics.push({
            severity: 'warning',
            code: 'terrain_embedded',
            path: `$.entities[id=${e.id}].transform`,
            entityId: e.id,
            message: `"${e.name}" の足元 (y=${round2(entityBottom)}) が terrain3d 地表 (y=${round2(surfaceY)}) の下に約 ${round2(-clearance)}m めり込んでいます。sample_terrain_height で地表 Y を取得して配置してください。`,
          });
        } else if (GROUNDED_CHECK_TAGS.has(tagLower) && !isFlyPlayer && clearance > 5.0) {
          diagnostics.push({
            severity: 'warning',
            code: 'terrain_floating',
            path: `$.entities[id=${e.id}].transform`,
            entityId: e.id,
            message: `"${e.name}" (tag=${e.tag}) が terrain3d 地表 (y=${round2(surfaceY)}) から ${round2(clearance)}m 上空に浮いています。`,
          });
        }
        break;
      }
    }
  }

  // 9. プラットフォーム到達可能性チェック（単純な段差コースでゴールがジャンプ不能な高さにある場合を検出）
  const hasJumpPadOrMover = entities.some((e) => {
    if (!e || !isPlainObject(e.components)) return false;
    return Boolean(e.components.jumpPad || e.components.patrol || e.components.pathFollower);
  });
  if (!hasSplineRoad && terrainEntries.length === 0 && !hasJumpPadOrMover && solidBounds.length > 0) {
    const playerEntity = entities.find(
      (e) =>
        e &&
        isPlainObject(e.components) &&
        isPlainObject(e.components.playerControl) &&
        !(e.components.playerControl as { flyMode?: unknown }).flyMode &&
        !e.components.script
    );
    const goalEntities = entities.filter(
      (e) =>
        e &&
        ((typeof e.tag === 'string' && e.tag.trim().toLowerCase() === 'goal') ||
          (isPlainObject(e.components) && Boolean(e.components.goal)))
    );
    if (playerEntity && playerEntity.transform && goalEntities.length > 0) {
      const pc = (playerEntity.components as Record<string, Record<string, unknown>>).playerControl;
      const jumpForce = typeof pc.jumpForce === 'number' && Number.isFinite(pc.jumpForce) ? pc.jumpForce : 10;
      const gScale =
        typeof playerEntity.gravityScale === 'number' && Number.isFinite(playerEntity.gravityScale)
          ? Math.max(0.1, playerEntity.gravityScale)
          : 1;
      const maxJumpHeight = (jumpForce * jumpForce) / (2 * 24 * gScale);
      const stepAllowance = maxJumpHeight + 0.65;

      // プレイヤー初期位置の足元床（または最寄りの下方床）を起点に、ステップ到達可能なソリッド集合を BFS で求める
      const pT = playerEntity.transform;
      const pHy = (Math.abs(pT.height * (pT.scaleY ?? 1)) || 1) * 0.5;
      const pBottom = pT.y - pHy;
      const startIndices: number[] = [];
      for (let i = 0; i < solidBounds.length; i++) {
        const s = solidBounds[i];
        const withinXZ = Math.abs(pT.x - s.x) <= s.hx + 1.5 && Math.abs(pT.z - s.z) <= s.hz + 1.5;
        if (withinXZ && pBottom >= s.y + s.hy - 1.5) {
          startIndices.push(i);
        }
      }
      if (startIndices.length > 0) {
        const visited = new Set<number>(startIndices);
        const queue = [...startIndices];
        while (queue.length > 0) {
          const curIdx = queue.shift()!;
          const curTop = solidBounds[curIdx].y + solidBounds[curIdx].hy;
          for (let j = 0; j < solidBounds.length; j++) {
            if (visited.has(j)) continue;
            const nextTop = solidBounds[j].y + solidBounds[j].hy;
            if (nextTop <= curTop + stepAllowance) {
              visited.add(j);
              queue.push(j);
            }
          }
        }
        let maxReachableTop = -Infinity;
        for (const idx of visited) {
          const top = solidBounds[idx].y + solidBounds[idx].hy;
          if (top > maxReachableTop) maxReachableTop = top;
        }
        const playerReachTop = maxReachableTop + maxJumpHeight + pHy * 2 + 0.5;
        for (const g of goalEntities) {
          if (!g.transform) continue;
          const gHy = (Math.abs(g.transform.height * (g.transform.scaleY ?? 1)) || 0.5) * 0.5;
          const gBottom = g.transform.y - gHy;
          if (gBottom > playerReachTop) {
            diagnostics.push({
              severity: 'warning',
              code: 'unreachable_goal',
              path: `$.entities[id=${g.id}].transform`,
              entityId: g.id,
              message: `ゴール "${g.name}" の高さ (y=${round2(gBottom)}) はプレイヤーの最大ジャンプ到達高度 (約 ${round2(playerReachTop)}m, jumpForce=${round2(jumpForce)}) を超えています。中間足場または jumpPad を追加してください。`,
            });
          }
        }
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

/**
 * Pyodide WebWorker（対応環境）で Python AST 安全検証・API 誤用診断を一括オフロード実行する
 * 非同期版 diagnoseScene。UI スレッドをブロックせず AI 生成シーンを検証できる。
 */
export async function diagnoseSceneAsync(
  sceneOrJson: Scene | SceneJSON | unknown,
  options: ValidateSceneOptions & { timeoutMs?: number } = {}
): Promise<SceneDiagnosticsResult> {
  const isSceneObj =
    typeof sceneOrJson === 'object' &&
    sceneOrJson !== null &&
    'toJSON' in sceneOrJson &&
    typeof (sceneOrJson as { toJSON?: unknown }).toJSON === 'function';
  const rawInput: unknown = isSceneObj
    ? (sceneOrJson as Scene).toJSON()
    : sceneOrJson;

  const checkSafety = options.checkPythonSafety !== false;
  const uniqueCodes = new Set<string>();
  if (
    checkSafety &&
    typeof rawInput === 'object' &&
    rawInput !== null &&
    Array.isArray((rawInput as { entities?: unknown }).entities)
  ) {
    const ents = (rawInput as { entities: unknown[] }).entities;
    for (const ent of ents) {
      if (!ent || typeof ent !== 'object') continue;
      const comps = (ent as { components?: unknown }).components;
      if (!isPlainObject(comps)) continue;
      const script = comps.script as { code?: unknown } | undefined;
      if (script && typeof script.code === 'string' && script.code.trim().length > 0) {
        uniqueCodes.add(script.code);
      }
    }
  }

  let precomputedPython:
    | Map<string, { safety: PythonSafetyResult; apiDiag: PythonApiDiagnosticResult }>
    | undefined;

  if (uniqueCodes.size > 0) {
    const items = Array.from(uniqueCodes).map((code, idx) => ({ key: String(idx), code }));
    const analyzed = await analyzePythonScriptsBatchAsync(items, {
      timeoutMs: options.timeoutMs,
    });
    precomputedPython = new Map();
    for (let i = 0; i < items.length; i++) {
      const entry = analyzed[i];
      if (entry) {
        precomputedPython.set(items[i].code, {
          safety: entry.safety,
          apiDiag: entry.apiDiag,
        });
      }
    }
  }

  return diagnoseScene(rawInput, {
    ...options,
    ...(precomputedPython ? { precomputedPython } : {}),
  });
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
  characterPreset?: string;
  characterProportions?: CharacterProportions;
  splinePointsCount?: number;
  terrainSummary?: {
    biome: TerrainBiome;
    width: number;
    depth: number;
    heightScale: number;
    seed: number;
  };
  visualPreset?: string;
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
    if (e.renderable.type === 'character3d' && e.renderable.character) {
      if (e.renderable.character.presetId) {
        item.characterPreset = e.renderable.character.presetId;
      }
      if (e.renderable.character.proportions) {
        item.characterProportions = e.renderable.character.proportions;
      }
    }
    if (e.renderable.visualPreset) {
      item.visualPreset = e.renderable.visualPreset;
    }
    if (e.renderable.splineRoad?.controlPoints) {
      item.splinePointsCount = e.renderable.splineRoad.controlPoints.length;
    }
    if (e.renderable.type === 'terrain3d') {
      const tn = normalizeTerrainConfig(e.renderable.terrain);
      item.terrainSummary = {
        biome: tn.biome,
        width: tn.width,
        depth: tn.depth,
        heightScale: tn.heightScale,
        seed: tn.seed,
      };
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

export const DEFAULT_WORLD_PRESET_ENTRIES: readonly AISpecWorldPresetEntry[] = [
  { key: 'plains', label: '広大な平原', description: '200×200 の草原・丘・小道・木々・あずまや' },
  { key: 'mountains_lake', label: '山脈と湖', description: '雪冠の山々・中央の湖・木製桟橋と針葉樹' },
  { key: 'ocean_islands', label: '海と島々', description: '220×220 海原・砂浜付き4島・木橋・灯台' },
  { key: 'river_valley', label: '川と渓谷', description: '渓谷の川・滝・両岸草原・2本の橋' },
  { key: 'desert_oasis', label: '砂漠とオアシス', description: '200×200 砂丘・ピラミッド・オアシス・ヤシ' },
  { key: 'cityscape', label: '街並み', description: '十字道路・噴水公園・発光窓ビル・街灯' },
  { key: 'open_world_highlands', label: '広大ハイランド', description: '360×360 terrain3d 丘陵・中央拠点・地形スナップ森と岩・丘ビーコン' },
  { key: 'open_world_alpine', label: '雪冠アルプス', description: '420×420 terrain3d 雪冠アルプス山脈・麓の針葉樹林・山小屋と高山湖' },
  { key: 'open_world_archipelago', label: '大洋の島マップ', description: '400×400 terrain3d 隆起島・リアル海原・砂浜ヤシ・山頂灯台' },
];

export type AISpecSection =
  | 'format'
  | 'behaviors'
  | 'characters'
  | 'environment'
  | 'assets'
  | 'python';

export interface GenerateAISpecOptions {
  assets?: readonly AISpecAssetEntry[];
  worldPresets?: readonly AISpecWorldPresetEntry[];
  includePacks?: readonly BehaviorPackId[];
  /** true のとき表やサンプルを圧縮し、トークン数を大幅に削減した軽量仕様書を出力する */
  compact?: boolean;
  /** 出力するセクションを限定する（省略時は全セクション） */
  sections?: readonly AISpecSection[];
}

/**
 * 現在の BEHAVIOR_CATALOG（Core / Genre Pack 分離済み）・CHARACTER_PRESETS・
 * 環境/シェーダー仕様・Python 3.14 snake_case API から外部 AI 向けプロンプト仕様書をコード生成する。
 * includePacks: ['core'] や compact / sections を渡すとトークン数を最小化できる。
 */
export function generateAISpecMarkdown(options?: GenerateAISpecOptions): string {
  const includedPacks = options?.includePacks ?? ALL_BEHAVIOR_PACKS;
  const compact = options?.compact === true;
  const activeSections = new Set<AISpecSection>(
    options?.sections && options.sections.length > 0
      ? options.sections
      : ['format', 'behaviors', 'characters', 'environment', 'assets', 'python']
  );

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
        if (compact) {
          return `- \`${b.key}\`: ${b.description} (${fieldSummary})`;
        }
        return `| \`${b.key}\` | ${b.minUIMode ?? 'standard'} | ${b.description} | \`${fieldSummary}\` |`;
      })
      .join('\n');

  let behaviorBlock = '';
  if (activeSections.has('behaviors')) {
    const coreItems = includedPacks.includes('core') ? getBehaviorCatalogByPack('core') : [];
    const coreSection =
      coreItems.length > 0
        ? compact
          ? `## Core Behavior (${coreItems.length} 種)\n${formatRows(coreItems)}\n`
          : `## Core Behavior 一覧 (${coreItems.length} 種 — デフォルト推奨・汎用プリミティブ)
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
        return compact
          ? `### ${meta.label}\n${formatRows(items)}\n`
          : `### ${meta.label} (${items.length} 種)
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
    behaviorBlock = `${coreSection}${genreWrapper}`;
  }

  let characterSection = '';
  if (activeSections.has('characters')) {
    if (compact) {
      const presetIds = CHARACTER_PRESETS.map((p) => `\`${p.id}\`(${p.label})`).join(', ');
      characterSection = `
## Character Preset (\`characterPreset\` ショートカット)
- 利用可能 ID: ${presetIds}
- \`proportions\`: ${Array.from(VALID_CHARACTER_PROPORTIONS).join(' / ')}
`;
    } else {
      const characterRows = CHARACTER_PRESETS.map(
        (p) =>
          `| \`${p.id}\` | \`${p.appearance.proportions ?? 'blocky'}\` | ${p.emoji} ${p.label} | ${p.description} |`
      ).join('\n');

      characterSection = `
## Character Studio (\`character3d\`) 仕様 (${CHARACTER_PRESETS.length} プリセット)
- **ショートカット**: Entity（または \`spawn_entities\` / \`update_entity\` / Web AI JSON）に \`"characterPreset": "trex"\` を指定すると、\`renderable.type = "character3d"\` と全外観が自動展開されます。\`renderable.character\` の一部だけ書けば部分上書きマージされます。
- \`proportions\`: ${Array.from(VALID_CHARACTER_PROPORTIONS).map((v) => `\`${v}\``).join(' / ')}
- \`faceStyle\`: ${Array.from(VALID_CHARACTER_FACE_STYLES).map((v) => `\`${v}\``).join(' / ')}
- \`hatStyle\`: ${Array.from(VALID_CHARACTER_HAT_STYLES).map((v) => `\`${v}\``).join(' / ')}
- \`accessory\`: ${Array.from(VALID_CHARACTER_ACCESSORIES).map((v) => `\`${v}\``).join(' / ')}
- \`headScale\` / \`bodyWidth\` / \`limbLength\`: 正の有限数値（既定 \`1.0\`）
- MCP \`list_character_presets\` で \`proportions\` / キーワード絞り込みが可能。

| presetId | proportions | 名前 | 特徴 |
|---|---|---|---|
${characterRows}
`;
    }
  }

  const skyPresetPipe = Array.from(VALID_SKY_PRESETS).join('|');
  const skyPresetSlash = Array.from(VALID_SKY_PRESETS).map((v) => `\`${v}\``).join(' / ');
  const bgmPresetPipe = BGM_PRESET_IDS.join('|');
  const bgmPresetSlash = BGM_PRESET_IDS.map((v) => `\`${v}\``).join(' / ');

  let environmentSection = '';
  if (activeSections.has('environment')) {
    if (compact) {
      environmentSection = `
## 環境・描画（抜粋）
- \`environment\`: \`skyPreset\` (\`${skyPresetPipe}\`), \`bgmPreset\` (\`${bgmPresetPipe}\`), \`fogEnabled\`, \`fogColor\`, \`ambientIntensity\` (0〜5)
- \`renderable\` PBR: \`color\`, \`roundness\` (0〜0.5), \`roughness\`, \`metalness\`, \`emissive\`, \`emissiveIntensity\`, \`opacity\`, \`visualPreset\` (例: \`racing_kart\`, \`palm_tree\`, \`treasure_chest\`, \`crystal_cluster\`, \`relic_pedestal\`, \`stylized_pine\`, \`slash_arc\`, \`shockwave_ring\`, \`story_beacon\`, \`aura_pillar\`), \`visualAccent\`
`;
    } else {
      const worldPresetList =
        options?.worldPresets && options.worldPresets.length > 0
          ? options.worldPresets
          : DEFAULT_WORLD_PRESET_ENTRIES;
      const worldPresetLines = worldPresetList
        .map((w) => `- \`${w.key}\`: ${w.label} — ${w.description}`)
        .join('\n');

      environmentSection = `
## 環境・描画シェーダー・ワールドプリセット仕様
- \`environment\` フィールド: \`backgroundColor\`, \`skyPreset\` (\`${skyPresetPipe}\`), \`bgmPreset\` (\`${bgmPresetPipe}\`), \`fogEnabled\`, \`fogColor\`, \`fogNear\`, \`fogFar\`, \`ambientIntensity\` (0〜5)
- MCP \`set_environment\` の任意 \`visuals\` フィールド: \`bloomEnabled\`, \`realisticWater\`, \`realisticEnvironment\`, \`cloudScale\` (0〜3), \`sunGlowScale\` (0〜3), \`waveScale\` (0〜3), \`fresnelScale\` (0〜3)
- **SurfaceTextures 自動質感**: \`box3d\` / \`cylinder3d\` / \`sphere3d\` / \`cone3d\` に \`tag: "terrain" | "ground" | "nature" | "building" | "road"\` を付けると、名前（\`snow\`, \`sand\`, \`rock\`, \`wood\`, \`road\` 等）または色から \`grass\` / \`sand\` / \`rock\` / \`wood\` / \`asphalt\` / \`snow\` のプロシージャル材質が自動適用されます。
- **WaterShader 水面・滝シェーダー**: \`tag: "water"\` の \`box3d\` / \`cylinder3d\` は反射・波紋付きのリアル水面に自動変換されます（縦長または名前に \`waterfall\` を含むと滝モード）。
- **主な \`renderable\` PBR・形状フィールド**: \`roundness\` (0〜0.5), \`roughness\`, \`metalness\`, \`emissive\`, \`emissiveIntensity\`, \`opacity\`, \`blockPreset\`, \`visualPreset\` (${VISUAL_PRESET_CATALOG.length}種・MCP \`list_visual_presets\` 参照), \`visualAccent\`, \`splineRoad\` (\`controlPoints\` 2点以上 / \`guardrailStyle: "none" | "wood"\`), \`terrain\` (\`terrain3d\` 用), \`modelUrl\` (glTF/GLB)
- **高品質 3D ビジュアルプリセット (\`renderable.visualPreset\`)**: 任意の \`box3d\` 等に \`visualPreset\`（例: \`"racing_kart"\`, \`"palm_tree"\`, \`"coastal_villa"\`, \`"sailboat"\`, \`"rainbow_itembox"\`, \`"battle_bus"\`, \`"loot_llama"\`, \`"treasure_chest"\`, \`"slurp_barrel"\`, \`"stylized_pine"\`, \`"crystal_cluster"\`, \`"relic_pedestal"\`, \`"slash_arc"\` (剣閃アーク), \`"shockwave_ring"\` (衝撃波リング), \`"story_beacon"\` (クエスト誘導光柱), \`"aura_pillar"\` (覚醒オーラ柱)）と \`visualAccent\` を付けるだけで、複数パーツ構成の PBR プロシージャル 3D モデルが描画・アニメ化されます。
- **広大ハイトマップ地形 (\`terrain3d\`)**: オープンワールドや起伏のある山・丘・渓谷・砂丘・島を **1 個の軽量 Entity**（\`isStatic: true\`, \`tag: "ground"\`）で表現できます。\`renderable.terrain\`: \`{ seed: 42, width: 240, depth: 240, heightScale: 18, frequency: 0.012, octaves: 4, segments: 96, biome: "${TERRAIN_BIOMES.join('|')}", flatCenterRadius: 18, seaLevel: -2 }\`。中央 \`flatCenterRadius\` 範囲は \`y = entity.transform.y\` に自動平坦化されるため、プレイヤーや拠点を安全に配置でき、斜面歩行・レイキャスト・Rapier 物理にも完全対応します。
- **ワールドプリセット**（MCP \`load_world_preset\`、\`timeOfDay\`: \`morning | day | sunset | night\`）:
${worldPresetLines}

## マルチステージ（Level）管理
- MCP \`manage_levels\`: \`action\` = \`"list" | "add" | "switch" | "rename" | "delete"\`（\`switch\` 時は \`carryVariables: true\` で変数引継ぎ可）。
- Python からは \`ctx.load_level(name_or_id)\` でステージ遷移可能。
`;
    }
  }

  const assetSection =
    activeSections.has('assets') && options?.assets && options.assets.length > 0
      ? compact
        ? `\n## 内蔵 AssetCatalog ID (${options.assets.length} 種)\n${options.assets.map((a) => `\`${a.id}\``).join(', ')}\n`
        : `\n## 内蔵 AssetCatalog (${options.assets.length} 種)\n` +
          options.assets
            .map((a) => `- \`${a.id}\` (${a.category}): ${a.name} — ${a.description}`)
            .join('\n') +
          '\n'
      : '';

  const formatSection = activeSections.has('format')
    ? compact
      ? `# Clarity Engine — 軽量仕様抜粋
- ルート形式: \`SceneJSON\` (\`version: 2, entities: [...]\`) または差分バッチ \`{ "ops": [...] }\`
- 対応 \`op\`: \`clear\` / \`set_environment\` / \`set_variables\` / \`spawn\` / \`scatter_on_terrain\` / \`update\` / \`delete\` / \`set_script\` / \`set_ui\` / \`delete_ui\`
- \`renderable.type\`: ${Array.from(VALID_RENDERABLE_TYPES).join(' / ')}
- 制約: 全数値は有限値、\`width/height/depth > 0\`、\`id\` は一意。
`
      : `# Clarity Engine — 外部 AI ゲーム生成仕様書（自動生成）

## 出力フォーマット・ルール
- ルートは \`SceneJSON\`（\`version: 2\`, \`entities: [...]\`）またはバッチ操作 \`{ "ops": [...] }\`（MCP \`apply_batch\` 互換、Web AI スタジオにもそのまま貼り付け可）。
- \`renderable.type\`: ${Array.from(VALID_RENDERABLE_TYPES).map((t) => `\`${t}\``).join(' / ')}
- \`colliderShape\`: \`box\` / \`sphere\` / \`capsule\`（回転スロープ/壁は \`box\` + \`isStatic: true\`）
- \`uiWidgets[].type\`: \`button\` / \`label\` / \`bar\` / \`crosshair\` / \`hotbar\` (\`hotbarMode: "voxel" | "build"\`) / \`minimap\`
- \`environment.skyPreset\`: ${skyPresetSlash}
- \`environment.bgmPreset\`: ${bgmPresetSlash}
- すべての数値は有限値（\`NaN\` / \`Infinity\` 禁止）、\`width/height/depth > 0\`、\`id\` は一意。
- **\`id\` 明示ルール**: 後続の \`set_script\` / \`update\` / \`parentId\` / \`trackEntityIds\` から参照する Entity は、\`spawn\` 時に必ず \`"id": "player_1"\` のように明示 \`id\` を付けてください（省略すると自動 UUID になります）。
- 迷ったらまず **Core Behavior**（汎用プリミティブ）＋ \`script\`（Python 3.14）で構築し、ジャンル固有パックは明示的に必要な場合のみ使用する。

## 最小動作例（SceneJSON / apply_batch）
\`\`\`json
{
  "version": 2,
  "environment": { "skyPreset": "day", "bgmPreset": "adventure", "fogEnabled": false, "ambientIntensity": 1.0 },
  "variables": { "coins": 0 },
  "uiWidgets": [
    { "id": "ui_coins", "type": "label", "label": "Coins", "bindVariable": "coins", "x": 16, "y": 16 }
  ],
  "entities": [
    {
      "id": "ground_1", "name": "Ground", "tag": "terrain", "isStatic": true,
      "transform": { "x": 0, "y": -0.5, "z": 0, "width": 30, "height": 1, "depth": 30 },
      "renderable": { "type": "box3d", "color": "#4ade80" }
    },
    {
      "id": "player_1", "name": "Hero", "tag": "player", "isStatic": false, "characterPreset": "heroic_knight",
      "transform": { "x": 0, "y": 1.2, "z": 0, "width": 1, "height": 1.8, "depth": 1 },
      "components": { "playerControl": { "mode": "3d", "moveSpeed": 7, "jumpForce": 10 } }
    }
  ]
}
\`\`\`
- **MCP \`apply_batch\` 記法（最大 50 操作・1 Undo・失敗時自動ロールバック）**:
  - 対応 \`op\`: \`clear\` / \`set_environment\` / \`set_variables\` / \`spawn\` / \`scatter_on_terrain\` / \`update\` / \`delete\` / \`set_script\` / \`set_ui\` / \`delete_ui\`
  - 例: \`{ "ops": [{ "op": "clear", "all": true }, { "op": "set_variables", "variables": { "coins": 0 } }, { "op": "spawn", "entities": [{ "id": "hero", "name": "Hero", "tag": "player", "characterPreset": "heroic_knight", "transform": { "x": 0, "y": 1.2, "z": 0, "width": 1, "height": 1.8, "depth": 1 } }] }, { "op": "set_script", "id": "hero", "code": "def on_start(self, ctx, state):\\n    ctx.set_variable(\\"coins\\", 0)\\n" }, { "op": "set_ui", "widget": { "id": "ui_coins", "type": "label", "label": "Coins", "bindVariable": "coins", "x": 16, "y": 16 } }] }\`
- **長時間プレイ検証のコツ**: \`play_and_inspect\` は 1 回あたり最大 180 フレーム（3 秒）。続きを検証したいときは \`stopAfter: false\` で連続実行し、\`capture_viewport\` 確認後に \`stop_play\` で Edit モードへ戻します。
- **自動合否判定（Goal Contract）**: \`play_and_inspect\` に \`assertions: [{ target: "score", op: ">=", expected: 100 }, { target: "entity.hero.y", op: ">", expected: -5 }, { target: "collision.player:coin", op: "==", expected: true }, { target: "scriptErrors", op: "==", expected: 0 }]\` を渡すと、\`assertionsPassed\` と項目別合否が自動返却されます。
`
    : '';

  const pythonSection = activeSections.has('python')
    ? compact
      ? `
## Python 3.14 API 抜粋 (snake_case)
- フック: \`def on_start(self, ctx, state):\` / \`def on_update(self, ctx, dt, collisions, state):\` / \`def on_collide(self, other, ctx, state):\`
- 属性アクセス: \`self.transform.x/y/z/rotationY\`, \`self.vx/vy/vz\`, \`self.grounded\`, \`ctx.scene.get(id)\` / \`find_by_tag(tag)\` / \`remove(id)\`
- dict 戻り値注意: \`ctx.get_hud().get("phase")\`, \`ctx.set_hud({"score": 10, "phase": "clear"})\`, \`ctx.get_variable(k)\`, \`ctx.set_variable(k, v)\`
- 入力/演出: \`ctx.input.is_down(code)\` / \`was_pressed(code)\`, \`ctx.sound.play_coin()/play_jump()/play_hit()/play_clear()\`, \`ctx.particles.emit({...})\`
- 物語/実績/ランク: \`ctx.show_dialogue([{"speaker":"案内","text":"開始!","portrait":"✨","mood":"determined"}], mode="comms")\`, \`ctx.unlock_achievement({"id":"a1","title":"初達成","icon":"🏆"})\`, \`ctx.set_result({"gameId":"my_game","outcome":"clear","rank":"S","score":1200})\`
- 禁止: \`os/sys/js/pyodide/urllib/http/open/eval/exec/__class__\` 等の危険 API（AST 検証でブロック）
`
      : `
## スクリプト仕様（Python 3.14 / Pyodide 一本化・snake_case API）
- \`components.script\`: \`{ "enabled": true, "language": "python", "code": "..." }\`
- フック関数（必要なものだけ定義）:
  - \`def on_start(self, ctx, state):\`
  - \`def on_update(self, ctx, dt, collisions, state):\`
  - \`def on_collide(self, other, ctx, state):\`（接触判定は \`collisions\` 走査より \`on_collide\` を推奨）
- 公開 API と戻り値型（**dict か属性アクセスかに注意**）:
  - \`self\` / \`other\` / \`ctx.scene.get(id)\`: 属性アクセス（\`self.id\`, \`self.tag\`, \`self.transform.x/y/z\`, \`self.transform.rotationY\`, \`self.vx/vy/vz\`, \`self.grounded\`）
  - \`ctx.input.is_down(code)\` / \`is_any_down(codes)\` / \`was_pressed(code)\` / \`was_released(code)\` → \`bool\`
  - \`ctx.scene.get(id)\` / \`find_by_tag(tag)\` / \`find_one_by_tag(tag)\` / \`add(entity)\` / \`remove(id)\`
  - \`ctx.get_variable(name)\` / \`set_variable(name, val)\` / \`load_level(name_or_id)\`
  - \`ctx.get_hud()\` → **\`dict\`**（\`ctx.get_hud().get("phase")\` のようにキー参照。\`ctx.get_hud().phase\` はエラー！） / \`ctx.set_hud({"score": 100, "phase": "clear"})\`
  - \`ctx.get_camera_aim_ray()\` → **\`dict | None\`**（\`ray["origin"]\`, \`ray["direction"]\`）
  - \`ctx.raycast(origin, direction, options)\` → **\`State | None\`**（属性アクセス: \`hit.entity\`, \`hit.point.x\`, \`hit.normal.y\`, \`hit.distance\`）
  - \`ctx.get_terrain_height(x, z, terrain_id=None)\` → **\`float | None\`**（\`terrain3d\` 上の正確な地表 Y 座標を取得）
  - \`collisions\`（\`on_update\` 引数）→ CollisionEvent 配列（\`ev.entityA\`, \`ev.entityB\`, \`ev.isTrigger\`）
  - \`ctx.set_camera_pose(pose_dict)\` / \`ctx.particles.emit(options_dict)\` / \`print(...)\` / \`log(...)\`
  - **物語会話・実績・リザルトランク（共通 UI 連動）**:
    - \`ctx.show_dialogue([{"speaker": "姫", "text": "気をつけて！", "portrait": "👑", "accentColor": "#facc15", "mood": "determined", "duration": 4.0}], mode="comms", dialogue_id="intro")\`（\`mode\`: \`"comms"\` ライブ通信 / \`"modal"\` 中央会話、\`mood\`: \`neutral|happy|angry|surprised|sad|determined\`） / \`ctx.clear_dialogue()\`
    - \`ctx.unlock_achievement({"id": "first_win", "title": "初勝利", "description": "クリア達成", "icon": "🏆"}, "game_id")\`
    - \`ctx.set_result({"gameId": "my_game", "title": "VICTORY!", "outcome": "clear", "rank": "S", "score": 1500, "timeSeconds": 45.2, "stats": [{"label": "KO", "value": 20}], "unlockedReward": "黄金マント称号"})\`（クリア画面に S/A/B/C メダル＆localStorage 永続保存）
  - \`ctx.sound.play_tone(...)\` / \`play_coin()\` / \`play_jump()\` / \`play_hit()\` / \`play_clear()\` / \`play_game_over()\`
  - \`from clarity import create_entity, apply_damage, SplinePath, basis_to_euler_xyz, State\`
- 正答スニペット例:
\`\`\`python
def on_start(self, ctx, state):
    state.score = 0
    ctx.set_variable("coins", 0)

def on_update(self, ctx, dt, collisions, state):
    if ctx.get_hud().get("phase") != "playing":
        return
    if ctx.input.was_pressed("KeyF"):
        ray = ctx.get_camera_aim_ray()
        if ray:
            hit = ctx.raycast(ray["origin"], ray["direction"], {"maxDistance": 40, "excludeId": self.id})
            if hit and hit.entity.tag == "enemy":
                apply_damage(hit.entity, 25, "player", ctx)

def on_collide(self, other, ctx, state):
    if other.tag == "coin":
        ctx.scene.remove(other.id)
        state.score += 1
        ctx.set_variable("coins", state.score)
        ctx.sound.play_coin()
\`\`\`
- **安全制約（AST 静的検証でブロック）**:
  - 禁止 import: \`js\`, \`pyodide\`, \`os\`, \`sys\`, \`subprocess\`, \`socket\`, \`ctypes\`, \`urllib\`, \`http\`, \`importlib\`, \`builtins\`, \`io\`, \`pickle\` 等
  - 禁止呼出: \`eval\`, \`exec\`, \`compile\`, \`__import__\`, \`open\`, \`globals\`, \`locals\`, \`vars\`
  - 禁止属性: \`__globals__\`, \`__class__\`, \`__subclasses__\`, \`__builtins__\`, \`__dict__\`, \`__code__\` 等
`
    : '';

  return `${formatSection}
${behaviorBlock}${characterSection}${environmentSection}${assetSection}${pythonSection}`;
}
