import { CHARACTER_PRESETS } from './CharacterModel';
import {
  Scene,
  type SceneJSON,
  type SerializedEntityV2,
} from './Scene';
import { sampleTerrainHeight } from './Terrain';
import {
  VISUAL_PRESET_CATALOG,
  isVisualPresetId,
} from '../renderer/VisualPresetRegistry';

export type AutoFixRuleCode =
  | 'python_camelcase_hook'
  | 'python_camelcase_api'
  | 'invalid_transform_number'
  | 'invalid_scale_or_size'
  | 'floor_missing_is_static'
  | 'terrain_buried_y_snap'
  | 'terrain_floating_y_snap'
  | 'character_preset_fuzzy_match'
  | 'visual_preset_fuzzy_match';

export interface AutoFixChange {
  rule: AutoFixRuleCode;
  entityId?: string;
  entityName?: string;
  path: string;
  summaryJa: string;
  before?: string | number | boolean;
  after?: string | number | boolean;
}

export interface AutoFixOptions {
  /** Python camelCase hook / API 名の自動 snake_case 化（既定 true） */
  fixPythonApi?: boolean;
  /** 床系オブジェクトの isStatic: true 漏れを補正（既定 true） */
  fixStaticFloors?: boolean;
  /** terrain3d 地表より大きく下へめり込んだ Entity を引き上げ（既定 true） */
  fixTerrainBuried?: boolean;
  /** terrain3d 地表から大きく浮いた非静的キャラ/オブジェクトを接地（既定 false・意図的空中配置の保護） */
  snapFloating?: boolean;
  /** 編集距離 2 以下かつ一意に近い characterPreset / visualPreset を自動置換（既定 true） */
  fixPresetTypos?: boolean;
  /** NaN/Infinity および 0 以下のサイズ・スケールを補正（既定 true） */
  fixInvalidTransforms?: boolean;
}

export interface AutoFixResult {
  scene: SceneJSON;
  fixed: boolean;
  changes: AutoFixChange[];
  unfixedHints: string[];
  summaryJa: string;
}

export interface PythonCodeFixChange {
  rule: 'python_camelcase_hook' | 'python_camelcase_api';
  from: string;
  to: string;
  count: number;
}

export interface PythonCodeFixResult {
  code: string;
  changed: boolean;
  changes: PythonCodeFixChange[];
}

// pythonBootstrap.ts の _CAMELCASE_* 辞書と対応する単一テーブル
export const PYTHON_CAMELCASE_HOOK_MAP: Readonly<Record<string, string>> = {
  onStart: 'on_start',
  onUpdate: 'on_update',
  onCollide: 'on_collide',
};

export const PYTHON_CAMELCASE_CTX_METHOD_MAP: Readonly<Record<string, string>> = {
  setVariable: 'set_variable',
  getVariable: 'get_variable',
  setHud: 'set_hud',
  getHud: 'get_hud',
  loadLevel: 'load_level',
  getTerrainHeight: 'get_terrain_height',
  setCameraPose: 'set_camera_pose',
  setCameraTarget: 'set_camera_target',
  shakeCamera: 'shake_camera',
  getCameraAimRay: 'get_camera_aim_ray',
  getCameraYaw: 'get_camera_yaw',
};

export const PYTHON_CAMELCASE_SUB_METHOD_MAP: Readonly<
  Record<string, Readonly<Record<string, string>>>
> = {
  input: {
    isDown: 'is_down',
    isAnyDown: 'is_any_down',
    wasPressed: 'was_pressed',
    wasReleased: 'was_released',
    getAxis: 'get_axis',
  },
  scene: {
    findByTag: 'find_by_tag',
    findOneByTag: 'find_one_by_tag',
    getAll: 'get_all',
    findByComponent: 'find_by_component',
  },
  sound: {
    playCoin: 'play_coin',
    playJump: 'play_jump',
    playHit: 'play_hit',
    playClear: 'play_clear',
    playGameOver: 'play_game_over',
    playTone: 'play_tone',
    playSpatialTone: 'play_spatial_tone',
    setBgmTempo: 'set_bgm_tempo',
    getBgmTempo: 'get_bgm_tempo',
    setMasterVolume: 'set_master_volume',
  },
};

export const PYTHON_CAMELCASE_GLOBAL_FUNC_MAP: Readonly<Record<string, string>> = {
  applyDamage: 'apply_damage',
  createEntity: 'create_entity',
  basisToEulerXYZ: 'basis_to_euler_xyz',
};

/**
 * Python ソースをコメント・文字列リテラル外のコード片とリテラル/コメントに分割する。
 * 文字列内やコメント内の単語を誤置換しないための軽量レキサー。
 */
function splitPythonCodeSegments(code: string): Array<{ isCode: boolean; text: string }> {
  const segments: Array<{ isCode: boolean; text: string }> = [];
  let buf = '';
  let i = 0;
  const n = code.length;

  const flush = (isCode: boolean) => {
    if (buf.length > 0) {
      segments.push({ isCode, text: buf });
      buf = '';
    }
  };

  while (i < n) {
    const ch = code[i];

    // コメント (# ... \n)
    if (ch === '#') {
      flush(true);
      let j = i;
      while (j < n && code[j] !== '\n') j++;
      segments.push({ isCode: false, text: code.slice(i, j) });
      i = j;
      continue;
    }

    // 文字列リテラル（3重クォート対応）
    if (ch === '"' || ch === "'") {
      flush(true);
      const isTriple = code[i + 1] === ch && code[i + 2] === ch;
      const quote = isTriple ? ch.repeat(3) : ch;
      let j = i + quote.length;
      while (j < n) {
        if (!isTriple && code[j] === '\\') {
          j += 2;
          continue;
        }
        if (isTriple && code[j] === '\\') {
          j += 2;
          continue;
        }
        if (isTriple && code.startsWith(quote, j)) {
          j += 3;
          break;
        }
        if (!isTriple && (code[j] === ch || code[j] === '\n')) {
          if (code[j] === ch) j++;
          break;
        }
        j++;
      }
      segments.push({ isCode: false, text: code.slice(i, j) });
      i = j;
      continue;
    }

    buf += ch;
    i++;
  }

  flush(true);
  return segments;
}

/**
 * Python スクリプト中の旧 camelCase フック名・Clarity API 名を
 * コメント・文字列リテラルを保護しつつ安全に snake_case へ自動修正する。
 */
export function autoFixPythonApiCode(code: string): PythonCodeFixResult {
  if (!code || !code.trim()) {
    return { code, changed: false, changes: [] };
  }

  const counts = new Map<string, PythonCodeFixChange>();
  const bump = (
    rule: 'python_camelcase_hook' | 'python_camelcase_api',
    from: string,
    to: string
  ) => {
    const key = `${rule}:${from}->${to}`;
    const prev = counts.get(key);
    if (prev) {
      prev.count++;
    } else {
      counts.set(key, { rule, from, to, count: 1 });
    }
  };

  const segments = splitPythonCodeSegments(code);
  const hookNames = Object.keys(PYTHON_CAMELCASE_HOOK_MAP).join('|');
  const ctxMethodNames = Object.keys(PYTHON_CAMELCASE_CTX_METHOD_MAP).join('|');
  const globalFuncNames = Object.keys(PYTHON_CAMELCASE_GLOBAL_FUNC_MAP).join('|');

  const hookRe = new RegExp(`\\b(def\\s+)(${hookNames})(\\s*\\()`, 'g');
  const ctxMethodRe = new RegExp(`\\b(ctx\\s*\\.\\s*)(${ctxMethodNames})(\\s*\\()`, 'g');
  const globalFuncRe = new RegExp(`(?<![.\\w])(${globalFuncNames})(\\s*\\()`, 'g');
  const subMethodPatterns = Object.entries(PYTHON_CAMELCASE_SUB_METHOD_MAP).map(
    ([sub, map]) => ({
      sub,
      map,
      re: new RegExp(
        `\\b(ctx\\s*\\.\\s*${sub}\\s*\\.\\s*)(${Object.keys(map).join('|')})(\\s*\\()`,
        'g'
      ),
    })
  );

  const rebuilt = segments
    .map((seg) => {
      if (!seg.isCode) return seg.text;
      let text = seg.text;

      text = text.replace(hookRe, (_m, prefix: string, name: string, suffix: string) => {
        const next = PYTHON_CAMELCASE_HOOK_MAP[name];
        if (!next) return _m;
        bump('python_camelcase_hook', `def ${name}(`, `def ${next}(`);
        return `${prefix}${next}${suffix}`;
      });

      text = text.replace(ctxMethodRe, (_m, prefix: string, name: string, suffix: string) => {
        const next = PYTHON_CAMELCASE_CTX_METHOD_MAP[name];
        if (!next) return _m;
        bump('python_camelcase_api', `ctx.${name}()`, `ctx.${next}()`);
        return `${prefix}${next}${suffix}`;
      });

      for (const { sub, map, re } of subMethodPatterns) {
        text = text.replace(re, (_m, prefix: string, name: string, suffix: string) => {
          const next = map[name];
          if (!next) return _m;
          bump('python_camelcase_api', `ctx.${sub}.${name}()`, `ctx.${sub}.${next}()`);
          return `${prefix}${next}${suffix}`;
        });
      }

      text = text.replace(globalFuncRe, (_m, name: string, suffix: string) => {
        const next = PYTHON_CAMELCASE_GLOBAL_FUNC_MAP[name];
        if (!next) return _m;
        bump('python_camelcase_api', `${name}()`, `${next}()`);
        return `${next}${suffix}`;
      });

      return text;
    })
    .join('');

  const changes = Array.from(counts.values());
  return {
    code: rebuilt,
    changed: rebuilt !== code,
    changes,
  };
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = new Array(n + 1);
  for (let j = 0; j <= n; j++) dp[j] = j;
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

function findFuzzyPresetMatch(
  unknownId: string,
  candidates: readonly string[],
  maxDistance = 2
): { uniqueMatch?: string; suggestions: string[] } {
  const norm = unknownId.trim().toLowerCase();
  if (!norm) return { suggestions: [] };

  const exactCaseInsensitive = candidates.find((c) => c.toLowerCase() === norm);
  if (exactCaseInsensitive) {
    return { uniqueMatch: exactCaseInsensitive, suggestions: [exactCaseInsensitive] };
  }

  const scored = candidates
    .map((id) => ({ id, dist: levenshtein(norm, id.toLowerCase()) }))
    .filter((entry) => entry.dist <= maxDistance + 1)
    .sort((a, b) => a.dist - b.dist || a.id.localeCompare(b.id));

  if (scored.length === 0) return { suggestions: [] };

  const best = scored[0];
  const second = scored[1];
  const effectiveMax = norm.length <= 4 ? 1 : maxDistance;
  const isUnique =
    best.dist <= effectiveMax && (!second || second.dist > best.dist);

  return {
    uniqueMatch: isUnique ? best.id : undefined,
    suggestions: scored.slice(0, 3).map((s) => s.id),
  };
}

const KNOWN_CHARACTER_PRESET_IDS = CHARACTER_PRESETS.map((p) => p.id);
const KNOWN_CHARACTER_PRESET_SET = new Set(KNOWN_CHARACTER_PRESET_IDS);
const KNOWN_VISUAL_PRESET_IDS = VISUAL_PRESET_CATALOG.map((p) => p.id);

const FLOOR_NAME_OR_TAG_RE = /(?:^|[\s_-])(ground|floor|baseplate|terrain_base|road|stage_floor)(?:$|[\s_-])|(床|地面|フロア|大地)/i;
const SKY_OR_FLOATING_RE = /(?:^|[\s_-])(sky|cloud|floating|air|platform|coin|gem|star|orb|moon|sun|bird|plane|ship|bus|drone|ui)(?:$|[\s_-])|(空|雲|浮遊|飛行|コイン|星)/i;

function isFloorCandidate(ent: SerializedEntityV2): boolean {
  if (ent.isStatic === true) return false;
  if (ent.isTrigger === true) return false;
  if (ent.renderable.type === 'terrain3d' || ent.renderable.type === 'character3d' || ent.renderable.type === 'empty' || ent.renderable.type === 'pointLight') {
    return false;
  }
  const comps = ent.components ?? {};
  if (
    comps.playerControl ||
    comps.chase ||
    comps.patrol ||
    comps.collectible ||
    comps.projectile ||
    comps.pathFollower
  ) {
    return false;
  }
  const t = ent.transform;
  const sx = t.scaleX ?? 1;
  const sy = t.scaleY ?? 1;
  const sz = t.scaleZ ?? 1;
  const effW = t.width * sx;
  const effH = t.height * sy;
  const effD = t.depth * sz;
  if (Math.min(effW, effD) < 4 || effH > 2.5) return false;

  const label = `${ent.tag} ${ent.name}`;
  return FLOOR_NAME_OR_TAG_RE.test(label);
}

function getEffectiveHeight(ent: SerializedEntityV2): number {
  const sy = ent.transform.scaleY ?? 1;
  return Math.max(0.05, ent.transform.height * sy);
}

function shouldSnapOnTerrain(ent: SerializedEntityV2): boolean {
  if (ent.parentId) return false;
  if (ent.renderable.type === 'terrain3d' || ent.renderable.type === 'empty' || ent.renderable.type === 'pointLight' || ent.renderable.type === 'splineRoad3d') {
    return false;
  }
  const tagLower = (ent.tag ?? '').toLowerCase();
  if (tagLower === 'water' || tagLower === 'ui' || tagLower === 'sky' || tagLower === 'terrain') {
    return false;
  }
  if (SKY_OR_FLOATING_RE.test(`${ent.tag} ${ent.name}`)) {
    return false;
  }
  return true;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/**
 * LLM を呼ばずに 0ms で安全に直せる定型エラー（Python camelCase API、
 * 無効な Transform 数値、床の isStatic 漏れ、terrain3d めり込み、
 * プリセット名の軽微なタイプミス）を決定論的に自動修復する。
 */
export function autoFixSceneIssues(
  sceneOrJson: Scene | SceneJSON,
  options: AutoFixOptions = {}
): AutoFixResult {
  const fixPythonApi = options.fixPythonApi !== false;
  const fixStaticFloors = options.fixStaticFloors !== false;
  const fixTerrainBuried = options.fixTerrainBuried !== false;
  const snapFloating = options.snapFloating === true;
  const fixPresetTypos = options.fixPresetTypos !== false;
  const fixInvalidTransforms = options.fixInvalidTransforms !== false;

  const baseJson: SceneJSON =
    sceneOrJson instanceof Scene ? sceneOrJson.toJSON() : structuredClone(sceneOrJson);
  const changes: AutoFixChange[] = [];
  const unfixedHints: string[] = [];

  // terrain3d 参照用一時 Scene
  let terrainEntity: ReturnType<Scene['getAll']>[number] | undefined;
  if (fixTerrainBuried || snapFloating) {
    try {
      const tempScene = new Scene();
      tempScene.fromJSON(baseJson);
      terrainEntity = tempScene.getAll().find((e) => e.renderable.type === 'terrain3d');
    } catch {
      terrainEntity = undefined;
    }
  }

  for (let i = 0; i < baseJson.entities.length; i++) {
    const ent = baseJson.entities[i];
    const entityPath = `$.entities[${i}]`;

    // 1. 無効な Transform 数値（NaN / Infinity / 0 以下サイズ・スケール）
    if (fixInvalidTransforms && ent.transform) {
      const t = ent.transform;
      const coordKeys: Array<'x' | 'y' | 'z' | 'rotationX' | 'rotationY' | 'rotationZ'> = [
        'x',
        'y',
        'z',
        'rotationX',
        'rotationY',
        'rotationZ',
      ];
      for (const k of coordKeys) {
        const v = t[k];
        if (v !== undefined && (typeof v !== 'number' || !Number.isFinite(v))) {
          changes.push({
            rule: 'invalid_transform_number',
            entityId: ent.id,
            entityName: ent.name,
            path: `${entityPath}.transform.${k}`,
            summaryJa: `${ent.name}: transform.${k} の非有限値を 0 に補正`,
            before: String(v),
            after: 0,
          });
          t[k] = 0;
        }
      }

      const sizeKeys: Array<'width' | 'height' | 'depth'> = ['width', 'height', 'depth'];
      for (const k of sizeKeys) {
        const v = t[k];
        if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) {
          const fallback = 1;
          changes.push({
            rule: 'invalid_scale_or_size',
            entityId: ent.id,
            entityName: ent.name,
            path: `${entityPath}.transform.${k}`,
            summaryJa: `${ent.name}: transform.${k} (${String(v)}) を ${fallback} に補正`,
            before: typeof v === 'number' && Number.isFinite(v) ? v : String(v),
            after: fallback,
          });
          t[k] = fallback;
        }
      }

      const scaleKeys: Array<'scaleX' | 'scaleY' | 'scaleZ'> = ['scaleX', 'scaleY', 'scaleZ'];
      for (const k of scaleKeys) {
        const v = t[k];
        if (v !== undefined && (typeof v !== 'number' || !Number.isFinite(v) || v <= 0)) {
          changes.push({
            rule: 'invalid_scale_or_size',
            entityId: ent.id,
            entityName: ent.name,
            path: `${entityPath}.transform.${k}`,
            summaryJa: `${ent.name}: transform.${k} (${String(v)}) を 1 に補正`,
            before: typeof v === 'number' && Number.isFinite(v) ? v : String(v),
            after: 1,
          });
          t[k] = 1;
        }
      }
    }

    // 2. Python スクリプトの camelCase → snake_case 自動修正
    if (fixPythonApi && ent.components?.script) {
      const sc = ent.components.script as { enabled?: unknown; code?: unknown };
      if (sc && typeof sc.code === 'string' && sc.code.trim()) {
        const fixedPy = autoFixPythonApiCode(sc.code);
        if (fixedPy.changed) {
          sc.code = fixedPy.code;
          for (const ch of fixedPy.changes) {
            changes.push({
              rule: ch.rule,
              entityId: ent.id,
              entityName: ent.name,
              path: `${entityPath}.components.script.code`,
              summaryJa: `${ent.name}: Python "${ch.from}" → "${ch.to}" (${ch.count}箇所)`,
              before: ch.from,
              after: ch.to,
            });
          }
        }
      }
    }

    // 3. 床オブジェクトの isStatic: true 漏れ
    if (fixStaticFloors && isFloorCandidate(ent)) {
      ent.isStatic = true;
      changes.push({
        rule: 'floor_missing_is_static',
        entityId: ent.id,
        entityName: ent.name,
        path: `${entityPath}.isStatic`,
        summaryJa: `${ent.name}: 床オブジェクトのため isStatic: true を設定`,
        before: false,
        after: true,
      });
    }

    // 4. プリセット名の軽微なタイプミス補正（一意に近い候補のみ自動置換）
    if (fixPresetTypos && ent.renderable) {
      const presetId = ent.renderable.character?.presetId;
      if (typeof presetId === 'string' && presetId.trim() && !KNOWN_CHARACTER_PRESET_SET.has(presetId)) {
        const match = findFuzzyPresetMatch(presetId, KNOWN_CHARACTER_PRESET_IDS, 2);
        if (match.uniqueMatch) {
          ent.renderable.character!.presetId = match.uniqueMatch;
          changes.push({
            rule: 'character_preset_fuzzy_match',
            entityId: ent.id,
            entityName: ent.name,
            path: `${entityPath}.renderable.character.presetId`,
            summaryJa: `${ent.name}: character.presetId "${presetId}" → "${match.uniqueMatch}"`,
            before: presetId,
            after: match.uniqueMatch,
          });
        } else if (match.suggestions.length > 0) {
          unfixedHints.push(
            `${ent.name}: 未知の character.presetId "${presetId}"（候補: ${match.suggestions.join(', ')}）`
          );
        }
      }

      const vp = ent.renderable.visualPreset;
      if (typeof vp === 'string' && vp.trim() && !isVisualPresetId(vp)) {
        const match = findFuzzyPresetMatch(vp, KNOWN_VISUAL_PRESET_IDS, 2);
        if (match.uniqueMatch) {
          ent.renderable.visualPreset = match.uniqueMatch as typeof ent.renderable.visualPreset;
          changes.push({
            rule: 'visual_preset_fuzzy_match',
            entityId: ent.id,
            entityName: ent.name,
            path: `${entityPath}.renderable.visualPreset`,
            summaryJa: `${ent.name}: visualPreset "${vp}" → "${match.uniqueMatch}"`,
            before: vp,
            after: match.uniqueMatch,
          });
        } else if (match.suggestions.length > 0) {
          unfixedHints.push(
            `${ent.name}: 未知の visualPreset "${vp}"（候補: ${match.suggestions.join(', ')}）`
          );
        }
      }
    }

    // 5. terrain3d めり込み（および任意オプションで浮遊）の Y 座標スナップ補正
    if (terrainEntity && shouldSnapOnTerrain(ent)) {
      const groundY = sampleTerrainHeight(terrainEntity, ent.transform.x, ent.transform.z);
      if (groundY === null) continue;
      const effH = getEffectiveHeight(ent);
      const bottomY = ent.transform.y - effH * 0.5;
      const diff = bottomY - groundY;

      if (fixTerrainBuried && diff < -Math.max(0.6, effH * 0.4)) {
        const targetY = round3(groundY + effH * 0.5);
        changes.push({
          rule: 'terrain_buried_y_snap',
          entityId: ent.id,
          entityName: ent.name,
          path: `${entityPath}.transform.y`,
          summaryJa: `${ent.name}: 地形めり込み（底面 ${round3(bottomY)} < 地表 ${round3(groundY)}）を y=${targetY} へ引き上げ`,
          before: round3(ent.transform.y),
          after: targetY,
        });
        ent.transform.y = targetY;
      } else if (snapFloating && ent.isStatic !== true && diff > 2.0) {
        const targetY = round3(groundY + effH * 0.5);
        changes.push({
          rule: 'terrain_floating_y_snap',
          entityId: ent.id,
          entityName: ent.name,
          path: `${entityPath}.transform.y`,
          summaryJa: `${ent.name}: 地形から浮遊（底面 ${round3(bottomY)} > 地表 ${round3(groundY)}）を y=${targetY} へ接地`,
          before: round3(ent.transform.y),
          after: targetY,
        });
        ent.transform.y = targetY;
      }
    }
  }

  const fixed = changes.length > 0;
  const summaryJa = fixed
    ? `🛠️ 自動修復 ${changes.length}件適用（LLM 不要）`
    : '自動修復が必要な定型問題はありませんでした';

  return {
    scene: baseJson,
    fixed,
    changes,
    unfixedHints,
    summaryJa,
  };
}
