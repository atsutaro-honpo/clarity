import {
  formatBlueprintForBuilderPrompt,
  formatGenreGoldenGuideMarkdown,
  type AIGameBlueprint,
} from './aiArchitect';
import {
  parsePlaytestPlan,
  type PlayAssertionResult,
  type PlaytestPlan,
} from './aiPlayAssertions';
import { applyScriptPatches } from './aiScriptPatch';
import type { BehaviorPackId } from './behaviors/types';
import {
  CHARACTER_PRESETS,
  normalizeCharacterAppearance,
  type CharacterAppearance,
} from './CharacterModel';
import {
  createEntity,
  type CreateEntityOptions,
  type EntityComponentData,
} from './Entity';
import {
  Scene,
  type SceneJSON,
  type SerializedEntityV2,
  type VariableValue,
  type WorldEnvironment,
} from './Scene';
import {
  generateAISpecMarkdown,
  type AISpecAssetEntry,
  type AISpecWorldPresetEntry,
  type SceneDiagnosticsResult,
  type SceneSummary,
} from './sceneSchema';
import { generateTerrainScatterPoints } from './Terrain';
import { createUIWidget, type CreateUIWidgetOptions } from './UIWidget';

const CHARACTER_PRESET_MAP = new Map(CHARACTER_PRESETS.map((p) => [p.id, p]));

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

/**
 * Entity オブジェクトに指定された `characterPreset` ショートカットや
 * 部分的な `renderable.character` 指定を正規化・展開する。
 */
export function resolveCharacterPresetOnEntity(
  raw: Record<string, unknown>
): { entity?: Record<string, unknown>; error?: string } {
  const explicitPreset = raw.characterPreset;
  const rawRenderable = isPlainObject(raw.renderable) ? raw.renderable : undefined;
  const rawCharacter =
    rawRenderable && isPlainObject(rawRenderable.character) ? rawRenderable.character : undefined;

  const hasExplicit = explicitPreset !== undefined;
  const inferredPresetId =
    !hasExplicit &&
    rawRenderable?.type === 'character3d' &&
    typeof rawCharacter?.presetId === 'string' &&
    rawCharacter.presetId.trim().length > 0
      ? rawCharacter.presetId.trim()
      : undefined;

  if (!hasExplicit && !inferredPresetId) {
    return { entity: raw };
  }

  let presetId = '';
  if (hasExplicit) {
    if (typeof explicitPreset !== 'string' || !explicitPreset.trim()) {
      return { error: 'characterPreset は空でない文字列で指定してください。' };
    }
    presetId = explicitPreset.trim();
  } else if (inferredPresetId) {
    presetId = inferredPresetId;
  }

  const preset = CHARACTER_PRESET_MAP.get(presetId);
  if (!preset) {
    if (hasExplicit) {
      const ids = CHARACTER_PRESETS.map((p) => p.id).join(', ');
      return {
        error: `未知の characterPreset です: "${presetId}"（利用可能: ${ids}）`,
      };
    }
    return { entity: raw };
  }

  const mergedCharacter: CharacterAppearance = normalizeCharacterAppearance({
    ...preset.appearance,
    ...(rawCharacter as Partial<CharacterAppearance> | undefined),
    presetId: preset.id,
  });

  const { characterPreset: _dropped, ...restEntity } = raw;
  const nextRenderable: Record<string, unknown> = {
    ...(rawRenderable ?? {}),
    type: 'character3d',
    color:
      typeof rawRenderable?.color === 'string' && rawRenderable.color.trim()
        ? rawRenderable.color
        : mergedCharacter.shirtColor,
    character: mergedCharacter,
  };

  return {
    entity: {
      ...restEntity,
      renderable: nextRenderable,
    },
  };
}

/**
 * update_entity の patch に指定された `characterPreset` や部分的な `renderable.character` を解決する。
 */
export function resolveCharacterPresetOnPatch(
  patch: Record<string, unknown>,
  currentCharacter?: Partial<CharacterAppearance>
): { patch?: Record<string, unknown>; error?: string } {
  const explicitPreset = patch.characterPreset;
  const rawRenderable = isPlainObject(patch.renderable) ? patch.renderable : undefined;
  const rawCharacter =
    rawRenderable && isPlainObject(rawRenderable.character) ? rawRenderable.character : undefined;

  if (explicitPreset === undefined && !rawCharacter) {
    return { patch };
  }

  const { characterPreset: _dropped, ...restPatch } = patch;
  let baseAppearance: Partial<CharacterAppearance> = currentCharacter ?? {};

  if (explicitPreset !== undefined) {
    if (typeof explicitPreset !== 'string' || !explicitPreset.trim()) {
      return { error: 'characterPreset は空でない文字列で指定してください。' };
    }
    const preset = CHARACTER_PRESET_MAP.get(explicitPreset.trim());
    if (!preset) {
      const ids = CHARACTER_PRESETS.map((p) => p.id).join(', ');
      return {
        error: `未知の characterPreset です: "${explicitPreset}"（利用可能: ${ids}）`,
      };
    }
    baseAppearance = preset.appearance;
  } else if (typeof rawCharacter?.presetId === 'string') {
    const preset = CHARACTER_PRESET_MAP.get(rawCharacter.presetId.trim());
    if (preset && rawCharacter.presetId.trim() !== currentCharacter?.presetId) {
      baseAppearance = preset.appearance;
    }
  }

  const mergedCharacter = normalizeCharacterAppearance({
    ...baseAppearance,
    ...(rawCharacter as Partial<CharacterAppearance> | undefined),
  });

  return {
    patch: {
      ...restPatch,
      renderable: {
        ...(rawRenderable ?? {}),
        type: 'character3d',
        ...(typeof rawRenderable?.color === 'string' && rawRenderable.color.trim()
          ? {}
          : { color: mergedCharacter.shirtColor }),
        character: mergedCharacter,
      },
    },
  };
}

export type ParsedAIPayload =
  | {
      kind: 'scene';
      scene: SceneJSON;
      visuals?: Record<string, unknown>;
      playtestPlan?: PlaytestPlan;
    }
  | {
      kind: 'batch';
      ops: Array<Record<string, unknown>>;
      playtestPlan?: PlaytestPlan;
    };

function tryParseJsonObject(candidate: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(candidate);
    return isPlainObject(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function normalizeScenePayload(
  rawScene: Record<string, unknown>,
  visuals?: Record<string, unknown>,
  playtestPlan?: PlaytestPlan
): { ok: true; payload: ParsedAIPayload } | { ok: false; error: string } {
  const entities = rawScene.entities;
  if (!Array.isArray(entities)) {
    return { ok: false, error: 'SceneJSON には entities 配列が必要です。' };
  }

  const normalizedEntities: unknown[] = [];
  for (let i = 0; i < entities.length; i++) {
    const ent = entities[i];
    if (!isPlainObject(ent)) {
      normalizedEntities.push(ent);
      continue;
    }
    const resolved = resolveCharacterPresetOnEntity(ent);
    if (!resolved.entity) {
      return { ok: false, error: `entities[${i}]: ${resolved.error ?? '不正な characterPreset です'}` };
    }
    normalizedEntities.push(resolved.entity);
  }

  const { visuals: _ignoredVisuals, playtestPlan: _ignoredPlan, ...restScene } = rawScene;
  const sceneObj = {
    version: rawScene.version === undefined ? 2 : rawScene.version,
    ...restScene,
    entities: normalizedEntities,
  } as unknown as SceneJSON;

  return {
    ok: true,
    payload: {
      kind: 'scene',
      scene: sceneObj,
      ...(visuals ? { visuals } : {}),
      ...(playtestPlan ? { playtestPlan } : {}),
    },
  };
}

/**
 * 外部 AI の回答テキスト（生の JSON または Markdown の ```json コードブロック）から
 * SceneJSON (version: 2) または `{ "ops": [...] }` バッチ操作を安全に抽出する。
 */
export function extractAIJsonPayload(
  rawText: string
): { ok: true; payload: ParsedAIPayload } | { ok: false; error: string } {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { ok: false, error: 'AI の出力 JSON または Markdown 回答を貼り付けてください。' };
  }

  let parsed: Record<string, unknown> | null = tryParseJsonObject(trimmed);

  if (!parsed) {
    const jsonBlocks: string[] = [];
    const otherBlocks: string[] = [];
    const fenceRe = /```([a-zA-Z0-9_-]*)\s*\r?\n([\s\S]*?)```/g;
    let match: RegExpExecArray | null;
    while ((match = fenceRe.exec(trimmed)) !== null) {
      const lang = match[1].toLowerCase();
      const body = match[2].trim();
      if (!body) continue;
      if (lang === 'json' || lang === 'jsonc') {
        jsonBlocks.push(body);
      } else {
        otherBlocks.push(body);
      }
    }
    for (const candidate of [...jsonBlocks, ...otherBlocks]) {
      parsed = tryParseJsonObject(candidate);
      if (parsed) break;
    }
  }

  if (!parsed) {
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      parsed = tryParseJsonObject(trimmed.slice(firstBrace, lastBrace + 1));
    }
  }

  if (!parsed) {
    return {
      ok: false,
      error: '有効な JSON オブジェクトが見つかりませんでした。```json ... ``` で囲まれた回答を貼り付けてください。',
    };
  }

  const parsedPlanRes = parsePlaytestPlan(parsed.playtestPlan);
  const playtestPlan = parsedPlanRes.plan;

  if (Array.isArray(parsed.ops)) {
    const ops: Array<Record<string, unknown>> = [];
    for (let i = 0; i < parsed.ops.length; i++) {
      const item = parsed.ops[i];
      if (!isPlainObject(item)) {
        return { ok: false, error: `ops[${i}] はオブジェクトである必要があります。` };
      }
      ops.push(item);
    }
    return {
      ok: true,
      payload: {
        kind: 'batch',
        ops,
        ...(playtestPlan ? { playtestPlan } : {}),
      },
    };
  }

  const visuals = isPlainObject(parsed.visuals) ? parsed.visuals : undefined;

  if (isPlainObject(parsed.scene)) {
    return normalizeScenePayload(parsed.scene, visuals, playtestPlan);
  }

  if (Array.isArray(parsed.entities)) {
    return normalizeScenePayload(parsed, visuals, playtestPlan);
  }

  return {
    ok: false,
    error: '未対応の JSON 形式です。`{ "version": 2, "entities": [...] }` または `{ "ops": [...] }` を指定してください。',
  };
}

export interface ScopedBatchViolation {
  index: number;
  op: string;
  targetId?: string;
  reason: string;
}

export interface ScopedBatchValidationOptions {
  /** 変更を許可する Entity ID のリスト */
  allowedEntityIds: readonly string[];
  /** true のとき spawn_entities / scatter_on_terrain による新規 Entity 追加も許可 */
  allowSpawn?: boolean;
  /** true のとき delete_entity を許可（ただし allowedEntityIds 内に限る） */
  allowDelete?: boolean;
  /** true のとき set_environment / set_variables / set_ui_widget も許可 */
  allowGlobals?: boolean;
}

export interface ScopedBatchValidationResult {
  allowed: boolean;
  violations: ScopedBatchViolation[];
  touchedEntityIds: string[];
}

/**
 * 選択エンティティ限定リミックス用ガード。
 * AI が返した `{ "ops": [...] }` が指定 ID の範囲外やシーン全体破壊操作を含まないか検証する。
 */
export function validateScopedBatchOps(
  ops: ReadonlyArray<Record<string, unknown>>,
  options: ScopedBatchValidationOptions
): ScopedBatchValidationResult {
  const allowedSet = new Set(
    options.allowedEntityIds
      .map((id) => (typeof id === 'string' ? id.trim() : ''))
      .filter((id) => id.length > 0)
  );
  const violations: ScopedBatchViolation[] = [];
  const touched = new Set<string>();

  if (ops.length === 0) {
    violations.push({
      index: 0,
      op: '',
      reason: 'ops 配列が空です。1 件以上のパッチ操作を指定してください。',
    });
    return { allowed: false, violations, touchedEntityIds: [] };
  }

  for (let i = 0; i < ops.length; i++) {
    const entry = ops[i];
    const op = typeof entry?.op === 'string' ? entry.op.trim() : '';

    if (!op) {
      violations.push({ index: i, op: '', reason: 'op フィールドが未指定です。' });
      continue;
    }

    if (
      op === 'update' ||
      op === 'update_entity' ||
      op === 'set_script' ||
      op === 'set_entity_script' ||
      op === 'patch_script' ||
      op === 'patch_entity_script'
    ) {
      const id = typeof entry.id === 'string' ? entry.id.trim() : '';
      if (!id) {
        violations.push({
          index: i,
          op,
          reason: `${op} に対象 id が指定されていません。`,
        });
        continue;
      }
      if (!allowedSet.has(id)) {
        violations.push({
          index: i,
          op,
          targetId: id,
          reason: `選択範囲外の Entity "${id}" を変更しようとしています（許可対象: ${Array.from(allowedSet).join(', ') || 'なし'}）。`,
        });
        continue;
      }
      touched.add(id);
      continue;
    }

    if (op === 'spawn' || op === 'spawn_entities' || op === 'scatter_on_terrain') {
      if (!options.allowSpawn) {
        violations.push({
          index: i,
          op,
          reason: `「新規エンティティ追加を許可」が OFF のため ${op} はブロックされました。`,
        });
      }
      continue;
    }

    if (op === 'delete' || op === 'delete_entity') {
      if (!options.allowDelete) {
        violations.push({
          index: i,
          op,
          reason: '選択エンティティ限定モードでは delete / delete_entity は禁止されています。',
        });
        continue;
      }
      const ids: string[] = [];
      if (typeof entry.id === 'string' && entry.id.trim()) ids.push(entry.id.trim());
      if (Array.isArray(entry.ids)) {
        for (const rawId of entry.ids) {
          if (typeof rawId === 'string' && rawId.trim()) ids.push(rawId.trim());
        }
      }
      const outOfScope = ids.filter((id) => !allowedSet.has(id));
      if (ids.length === 0 || outOfScope.length > 0) {
        violations.push({
          index: i,
          op,
          targetId: outOfScope[0],
          reason:
            ids.length === 0
              ? 'delete の対象 id が未指定です。'
              : `選択範囲外の Entity "${outOfScope.join(', ')}" を削除しようとしています。`,
        });
      } else {
        for (const id of ids) touched.add(id);
      }
      continue;
    }

    if (
      op === 'set_environment' ||
      op === 'set_variables' ||
      op === 'set_ui' ||
      op === 'set_ui_widget' ||
      op === 'delete_ui' ||
      op === 'delete_ui_widget'
    ) {
      if (!options.allowGlobals) {
        violations.push({
          index: i,
          op,
          reason: `シーン全体に影響する操作 "${op}" は選択エンティティ限定モードでは許可されていません。`,
        });
      }
      continue;
    }

    violations.push({
      index: i,
      op,
      reason: `シーン全体を変更する操作 "${op}" は選択エンティティ限定モードでは使用できません。`,
    });
  }

  return {
    allowed: violations.length === 0,
    violations,
    touchedEntityIds: Array.from(touched),
  };
}

export interface WebAIBuilderPromptOptions {
  goalJa: string;
  mode: 'new' | 'remix' | 'scoped_remix';
  includePacks: readonly BehaviorPackId[];
  includeAssets?: boolean;
  assets?: readonly AISpecAssetEntry[];
  worldPresets?: readonly AISpecWorldPresetEntry[];
  currentSummary?: SceneSummary;
  /** scoped_remix モード時の対象エンティティ完全定義（選択エンティティ＋任意で子パーツ） */
  targetEntities?: readonly SerializedEntityV2[];
  /** scoped_remix モードで spawn / spawn_entities を許可するか */
  allowSpawn?: boolean;
  /**
   * 改造モード（remix / scoped_remix）で関係する仕様だけを抜粋・圧縮してトークンを削減するか。
   * 既定: remix / scoped_remix では true、new では false。
   */
  compactSpec?: boolean;
  /** 出力を JSON オブジェクトのみ（コードフェンス不要）に最適化するか（BYOK JSON 強制時） */
  jsonOnlyOutput?: boolean;
  /** 2段階生成（Architect → Builder）で作成した設計ブループリント */
  blueprint?: AIGameBlueprint | null;
  /** 新規作成時にジャンル別の黄金テンプレート指針を自動挿入するか（既定 true） */
  includeGenreGuide?: boolean;
}

function selectRelevantRemixSections(
  goal: string,
  mode: 'remix' | 'scoped_remix',
  targetEntities: readonly SerializedEntityV2[] = [],
  allowSpawn = false
): Array<'format' | 'behaviors' | 'characters' | 'environment' | 'assets' | 'python'> {
  const lower = goal.toLowerCase();
  const sections: Array<'format' | 'behaviors' | 'characters' | 'environment' | 'assets' | 'python'> = [
    'format',
  ];

  const mentionsScript =
    /python|script|スクリプト|浮遊|回転|攻撃|弾|ボス|スコア|hp|タイマー|操作|動き|演出|条件|トリガー|重力|ジャンプ|強く|弱く|速く/.test(
      lower
    ) || targetEntities.some((e) => Boolean(e.components?.script));
  const mentionsCharacter =
    /キャラ|character|見た目|外観|恐竜|trex|騎士|ナイト|動物|羊|猫|怪獣|プリセット|ヒーロー|モデル|敵/.test(
      lower
    ) || targetEntities.some((e) => e.renderable?.type === 'character3d');
  const mentionsEnv =
    /空|夕焼|夜|朝|霧|fog|bgm|音楽|曲|水|海|地形|環境|色|マテリアル|光|ブルーム|暗|明る/.test(
      lower
    );
  const mentionsAssets = /アセット|建物|木|家|車|カート|宝箱|配置|増や|追加|生成|spawn/.test(lower);

  if (mode === 'remix' || allowSpawn || /behavior|パトロール|追跡|ジャンプ台|コイン|ゴール|移動|速度|hp|敵/.test(lower)) {
    sections.push('behaviors');
  }
  if (mentionsCharacter || mode === 'remix') {
    sections.push('characters');
  }
  if (mentionsEnv || mode === 'remix') {
    sections.push('environment');
  }
  if (mentionsAssets || (mode === 'scoped_remix' && allowSpawn)) {
    sections.push('assets');
  }
  if (mentionsScript || mode === 'remix') {
    sections.push('python');
  }
  return sections;
}

/**
 * ブラウザから ChatGPT / Claude / Gemini / Antigravity / BYOK API へ渡す
 * Clarity Engine 向けゲーム制作プロンプトを生成する。
 */
export function buildWebAIBuilderPrompt(options: WebAIBuilderPromptOptions): string {
  const goal = options.goalJa.trim() || '草原にコインとジャンプ台と恐竜の敵がある 3D アクションゲーム';
  const useCompact =
    options.compactSpec !== undefined
      ? options.compactSpec
      : options.mode === 'remix' || options.mode === 'scoped_remix';

  const sections =
    useCompact && (options.mode === 'remix' || options.mode === 'scoped_remix')
      ? selectRelevantRemixSections(goal, options.mode, options.targetEntities, options.allowSpawn)
      : undefined;

  const spec = generateAISpecMarkdown({
    includePacks: options.includePacks,
    compact: useCompact,
    ...(sections ? { sections } : {}),
    ...(options.includeAssets && options.assets ? { assets: options.assets } : {}),
    ...(!useCompact && options.worldPresets ? { worldPresets: options.worldPresets } : {}),
  });

  const jsonOutputSuffix = options.jsonOnlyOutput
    ? '説明文や Markdown 記号を含めず、**有効な JSON オブジェクトのみ** を出力してください。'
    : '**1 つの ```json コードブロックだけ** で出力してください。説明文は不要です。';

  if (options.mode === 'scoped_remix') {
    const targets = options.targetEntities ?? [];
    const allowedIds = targets.map((e) => e.id);
    const allowedOpsText = options.allowSpawn
      ? '`update` / `set_script`（対象 ID のみ）および必要に応じて `spawn`'
      : '`update` および `set_script`（対象 ID のみ）';

    const targetContext =
      targets.length > 0
        ? `\n## 改修対象エンティティ（厳密スコープ: ${allowedIds.map((id) => `\`${id}\``).join(', ')}）\n\`\`\`json\n${JSON.stringify(targets, null, 2)}\n\`\`\`\n`
        : '';

    const summaryContext = options.currentSummary
      ? `\n## 周辺シーン要約（参照専用・これら他エンティティは変更禁止）\n\`\`\`json\n${JSON.stringify(options.currentSummary, null, 2)}\n\`\`\`\n`
      : '';

    return `あなたは Clarity Engine（Web 3D ゲームエンジン / Python 3.14 Pyodide 対応）の熟練ゲーム開発 AI です。
既存シーンを壊さずに **選択エンティティ限定の部分リミックス** を行ってください。

## 出力形式（厳守）
- 必ず **\`{ "ops": [...] }\`（MCP apply_batch 互換の差分パッチ形式）だけ** を ${jsonOutputSuffix}
- 許可される操作: ${allowedOpsText}
- 許可される変更対象 ID: ${allowedIds.length > 0 ? allowedIds.map((id) => `\`${id}\``).join(', ') : '（選択中エンティティ）'}
- \`clear\` / \`delete\` / \`load_world_preset\` / 他エンティティ ID の変更は禁止です（適用前にスコープガードでブロックされます）。

## 改修リクエスト
${goal}

## 品質チェックポイント
- 既存エンティティの座標・サイズ・他コンポーネントを不用意に壊さず、必要な差分だけを \`{"op":"update","id":"...","patch":{...}}\` または \`{"op":"set_script","id":"...","code":"..."}\` で記述する。
- \`components.script\` を書く場合は Python 3.14（\`snake_case\` API・禁止 import なし・\`ctx.get_hud().get("phase")\` のように dict アクセスを使用）にする。
- 見た目をキャラプリセットに変更する場合は \`patch.characterPreset\`（例: \`"heroic_knight"\`, \`"trex"\`, \`"kaiju_neon"\`）も利用可能。
${targetContext}${summaryContext}
---

${spec}`;
  }

  const formatInstruction =
    options.mode === 'remix'
      ? `現在のシーンを改造するため、\`{ "ops": [...] }\`（MCP apply_batch 互換形式・推奨）**または** 更新後の \`SceneJSON (version: 2)\` を ${jsonOutputSuffix}`
      : `新規ゲームとして **\`SceneJSON (version: 2)\`** を ${jsonOutputSuffix}`;

  const currentContext =
    options.mode === 'remix' && options.currentSummary
      ? `\n## 現在のシーン要約 (SceneSummary)\n\`\`\`json\n${JSON.stringify(options.currentSummary, null, 2)}\n\`\`\`\n`
      : '';

  const genreGuideSection =
    options.mode === 'new' && options.includeGenreGuide !== false
      ? `\n${formatGenreGoldenGuideMarkdown(goal)}\n`
      : '';

  const blueprintSection = options.blueprint
    ? `\n${formatBlueprintForBuilderPrompt(options.blueprint)}\n`
    : '';

  return `あなたは Clarity Engine（Web 3D ゲームエンジン / Python 3.14 Pyodide 対応）の熟練ゲーム開発 AI です。
以下のリクエストをそのまま遊べる品質で実装し、${formatInstruction}

## 作りたいゲーム / 改造内容
${goal}

## 品質チェックポイント
- プレイヤーは \`characterPreset\`（例: \`"heroic_knight"\`, \`"time_hero"\`, \`"odyssey_plumber"\`, \`"trex"\`, \`"kaiju_neon"\`）＋ \`playerControl\` または \`script\` で操作可能にする。
- すべての \`width / height / depth > 0\`、地面・足場・コイン・ゴールがめり込んだり浮いたりしない座標にする。
- \`components.script\` を書く場合は Python 3.14（\`snake_case\` API・禁止 import なし・\`ctx.get_hud().get("phase")\` のように dict アクセスを使用）にする。
- \`environment.skyPreset\` / \`bgmPreset\` / \`tag: "water"\` / \`tag: "terrain"\` や共通 VFX プリセット（\`slash_arc\` / \`shockwave_ring\` / \`story_beacon\` / \`aura_pillar\`）を活用して見栄えよく仕上げる。
- 物語性とやりこみのために、開幕・クライマックスの \`ctx.show_dialogue(..., mode="comms")\`、達成時の \`ctx.unlock_achievement(...)\`、クリア時の \`ctx.set_result(...)\`（S/A/B/C ランク評価）を積極的に組み込む。
- 任意でトップレベルに \`playtestPlan\`（\`{"frames":90,"inputs":[{"key":"KeyW","startFrame":10,"endFrame":70}],"assertions":[{"label":"移動","target":"entity.player.distanceMoved","op":">","expected":0.5},{"target":"scriptErrors","op":"==","expected":0}]}\`）を含めると、生成直後のヘッドレス自動プレイで合格条件（Goal Contract）を自動採点できます。
${genreGuideSection}${blueprintSection}${currentContext}
---

${spec}`;
}

export interface AISelfRepairPromptOptions {
  diagnostics?: SceneDiagnosticsResult;
  scriptErrors?: ReadonlyArray<{
    entityName: string;
    error: string;
    teacherAdvice?: { summaryJa: string; fixHintJa: string } | null;
  }>;
  runtimeIssues?: ReadonlyArray<{
    severity: 'error' | 'warning';
    code: string;
    message: string;
  }>;
  assertionResults?: readonly PlayAssertionResult[];
  autoFixSummary?: string;
  scopedViolations?: readonly ScopedBatchViolation[];
  scopedTargetIds?: readonly string[];
  allowSpawn?: boolean;
  currentSummary?: SceneSummary;
}

/**
 * 検証エラー・空間診断警告・Python 実行時エラー・自動プレイ検証失敗・スコープ違反から、
 * AI へそのまま渡して 1 ターンで自己修復させるための修正依頼プロンプトを生成する。
 */
export function buildAISelfRepairPrompt(options: AISelfRepairPromptOptions): string {
  const isScoped = Boolean(options.scopedTargetIds && options.scopedTargetIds.length > 0);
  const lines: string[] = [
    isScoped
      ? `以下のエラー・スコープ違反を修正し、対象 ID（${options.scopedTargetIds!.map((id) => `\`${id}\``).join(', ')}）だけを変更する \`{ "ops": [...] }\` を **有効な JSON オブジェクトだけ** で出力してください。`
      : '以下の Clarity Engine シーン検証 / 実動作テストエラーを修正した完全な `SceneJSON (version: 2)`（または `{ "ops": [...] }`）を **有効な JSON オブジェクトだけ** で出力してください。',
  ];

  if (options.scopedViolations && options.scopedViolations.length > 0) {
    lines.push('\n## 選択エンティティ限定スコープ違反（必須修正）');
    for (const v of options.scopedViolations) {
      lines.push(`- \`ops[${v.index}]\` (${v.op || 'unknown'}${v.targetId ? ` -> ${v.targetId}` : ''}): ${v.reason}`);
    }
    if (isScoped) {
      lines.push(
        `- 許可された操作: \`update_entity\` / \`set_entity_script\`（対象 ID: ${options.scopedTargetIds!.join(', ')} のみ）${options.allowSpawn ? ' および `spawn_entities`' : ''}`
      );
    }
  }

  const diag = options.diagnostics;
  if (diag && diag.errors.length > 0) {
    lines.push('\n## スキーマ / Python AST 安全エラー（必須修正）');
    for (const err of diag.errors) {
      lines.push(`- \`${err.path}\` [${err.code}]${err.line ? ` (L${err.line})` : ''}: ${err.message}`);
    }
  }
  if (diag && (diag.warnings.length > 0 || diag.diagnostics.length > 0)) {
    lines.push('\n## 空間 / ゲームプレイ診断の警告・提案');
    for (const w of diag.warnings) {
      lines.push(`- \`${w.path}\` [${w.code}]: ${w.message}`);
    }
    for (const d of diag.diagnostics) {
      lines.push(`- [${d.severity}] \`${d.path}\` (${d.code}): ${d.message}`);
    }
  }
  if (options.scriptErrors && options.scriptErrors.length > 0) {
    lines.push('\n## Python 実行時エラー（実動作プレイテストで検出・必須修正）');
    for (const se of options.scriptErrors) {
      lines.push(`- **${se.entityName}**: \`${se.error}\``);
      if (se.teacherAdvice) {
        lines.push(`  - 原因: ${se.teacherAdvice.summaryJa}`);
        lines.push(`  - 修正ヒント: ${se.teacherAdvice.fixHintJa}`);
      }
    }
  }
  if (options.runtimeIssues && options.runtimeIssues.length > 0) {
    const nonScriptIssues = options.runtimeIssues.filter((i) => i.code !== 'script_runtime_error');
    if (nonScriptIssues.length > 0) {
      lines.push('\n## 自動プレイテストで検出された実行時問題（必須修正）');
      for (const issue of nonScriptIssues) {
        lines.push(`- [${issue.severity}] (${issue.code}): ${issue.message}`);
      }
    }
  }
  if (options.autoFixSummary) {
    lines.push('\n## 既に決定論的オートフィクサーで自動修正済みの項目（再導入禁止）');
    lines.push(options.autoFixSummary);
  }
  if (options.assertionResults && options.assertionResults.some((a) => !a.passed)) {
    lines.push('\n## Goal Contract（合格条件）不合格項目（必須修正）');
    for (const ar of options.assertionResults.filter((a) => !a.passed)) {
      lines.push(`- ❌ ${ar.message}`);
    }
  }
  if (options.currentSummary) {
    lines.push('\n## 現在のシーン要約 (SceneSummary)');
    lines.push('```json');
    lines.push(JSON.stringify(options.currentSummary, null, 2));
    lines.push('```');
  }

  return lines.join('\n');
}

export interface PreviewBatchOpsOptions {
  resolveAsset?: (assetId: string, x: number, y: number, z: number) => CreateEntityOptions[] | null;
}

/**
 * 実際のシーンを破壊せずに `{ "ops": [...] }` をスクラッチ Scene へ仮適用し、
 * 適用前プレビュー Diff や事前 AST 検証用の SceneJSON を生成する。
 */
export function previewBatchOpsOnScene(
  baseScene: SceneJSON,
  ops: ReadonlyArray<Record<string, unknown>>,
  options: PreviewBatchOpsOptions = {}
): { ok: true; previewScene: SceneJSON } | { ok: false; error: string } {
  const tmp = new Scene();
  try {
    tmp.fromJSON(structuredClone(baseScene));
  } catch (err) {
    return {
      ok: false,
      error: `ベースシーンの読込に失敗しました: ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  const removeWithChildren = (rootId: string, includeChildren: boolean): boolean => {
    if (!tmp.has(rootId)) return false;
    if (includeChildren) {
      const stack = [rootId];
      const toRemove: string[] = [];
      const seen = new Set<string>();
      while (stack.length > 0) {
        const cur = stack.pop()!;
        if (seen.has(cur) || !tmp.has(cur)) continue;
        seen.add(cur);
        toRemove.push(cur);
        for (const child of tmp.getChildren(cur)) {
          if (!seen.has(child.id)) stack.push(child.id);
        }
      }
      for (const rid of toRemove) {
        tmp.remove(rid);
      }
      return true;
    }
    return tmp.remove(rootId);
  };

  for (let i = 0; i < ops.length; i++) {
    const entry = ops[i];
    if (!isPlainObject(entry)) {
      return { ok: false, error: `ops[${i}] はオブジェクトで指定してください。` };
    }
    const op = typeof entry.op === 'string' ? entry.op.trim() : '';
    if (!op) {
      return { ok: false, error: `ops[${i}].op が未指定です。` };
    }

    switch (op) {
      case 'clear':
      case 'clear_scene': {
        for (const ent of tmp.getAll()) {
          tmp.remove(ent.id);
        }
        if (entry.all === true) {
          for (const w of tmp.getUIWidgets()) {
            tmp.removeUIWidget(w.id);
          }
          for (const key of Object.keys(tmp.getVariables())) {
            tmp.deleteVariable(key);
          }
        }
        break;
      }

      case 'spawn':
      case 'spawn_entities': {
        let toSpawn: CreateEntityOptions[] = [];
        if (typeof entry.assetId === 'string' && entry.assetId.trim()) {
          if (!options.resolveAsset) {
            return { ok: false, error: `ops[${i}]: AssetCatalog リゾルバが未設定です。` };
          }
          const x = Number.isFinite(Number(entry.x)) ? Number(entry.x) : 0;
          const y = Number.isFinite(Number(entry.y)) ? Number(entry.y) : 0;
          const z = Number.isFinite(Number(entry.z)) ? Number(entry.z) : 0;
          const resolved = options.resolveAsset(entry.assetId.trim(), x, y, z);
          if (!resolved || resolved.length === 0) {
            return { ok: false, error: `ops[${i}]: 未知の assetId です: "${entry.assetId}"` };
          }
          toSpawn = resolved;
        } else if (Array.isArray(entry.entities)) {
          for (let j = 0; j < entry.entities.length; j++) {
            const rawEnt = entry.entities[j];
            if (!isPlainObject(rawEnt)) {
              return { ok: false, error: `ops[${i}].entities[${j}] はオブジェクトで指定してください。` };
            }
            const resolved = resolveCharacterPresetOnEntity(rawEnt);
            if (!resolved.entity) {
              return {
                ok: false,
                error: `ops[${i}].entities[${j}]: ${resolved.error ?? '不正な characterPreset です'}`,
              };
            }
            toSpawn.push(resolved.entity as CreateEntityOptions);
          }
        } else {
          return { ok: false, error: `ops[${i}]: assetId または entities 配列を指定してください。` };
        }
        for (const item of toSpawn) {
          tmp.add(createEntity(structuredClone(item)));
        }
        break;
      }

      case 'update':
      case 'update_entity': {
        const id = typeof entry.id === 'string' ? entry.id.trim() : '';
        const existing = id ? tmp.get(id) : undefined;
        if (!existing) {
          return { ok: false, error: `ops[${i}]: 対象 Entity が見つかりません: "${id}"` };
        }
        if (!isPlainObject(entry.patch)) {
          return { ok: false, error: `ops[${i}]: patch オブジェクトを指定してください。` };
        }
        const resolvedPatch = resolveCharacterPresetOnPatch(
          entry.patch,
          existing.renderable.character
        );
        if (!resolvedPatch.patch) {
          return { ok: false, error: `ops[${i}]: ${resolvedPatch.error ?? '不正な patch です。'}` };
        }
        const patch = resolvedPatch.patch;
        if (typeof patch.name === 'string') existing.name = patch.name;
        if (typeof patch.tag === 'string') existing.tag = patch.tag;
        if (typeof patch.isStatic === 'boolean') existing.isStatic = patch.isStatic;
        if (typeof patch.isTrigger === 'boolean') existing.isTrigger = patch.isTrigger;
        if (typeof patch.gravityScale === 'number' && Number.isFinite(patch.gravityScale)) {
          existing.gravityScale = patch.gravityScale;
        }
        if (isPlainObject(patch.transform)) {
          Object.assign(existing.transform, patch.transform);
        }
        if (isPlainObject(patch.renderable)) {
          Object.assign(existing.renderable, patch.renderable);
        }
        if (isPlainObject(patch.components)) {
          for (const [ck, cv] of Object.entries(patch.components)) {
            if (cv === null || cv === undefined) {
              delete existing.components[ck];
            } else {
              existing.components[ck] = structuredClone(cv) as EntityComponentData;
            }
          }
        }
        break;
      }

      case 'delete':
      case 'delete_entity': {
        const ids: string[] = [];
        if (typeof entry.id === 'string' && entry.id.trim()) ids.push(entry.id.trim());
        if (Array.isArray(entry.ids)) {
          for (const rawId of entry.ids) {
            if (typeof rawId === 'string' && rawId.trim()) ids.push(rawId.trim());
          }
        }
        const uniqueIds = Array.from(new Set(ids));
        if (uniqueIds.length === 0) {
          return { ok: false, error: `ops[${i}]: 削除する id または ids を指定してください。` };
        }
        let deleted = 0;
        for (const rid of uniqueIds) {
          if (removeWithChildren(rid, Boolean(entry.includeChildren))) deleted++;
        }
        if (deleted === 0) {
          return { ok: false, error: `ops[${i}]: 対象 Entity が見つかりません: ${uniqueIds.join(', ')}` };
        }
        break;
      }

      case 'set_script':
      case 'set_entity_script': {
        const id = typeof entry.id === 'string' ? entry.id.trim() : '';
        const existing = id ? tmp.get(id) : undefined;
        if (!existing) {
          return { ok: false, error: `ops[${i}]: 対象 Entity が見つかりません: "${id}"` };
        }
        if (typeof entry.code !== 'string') {
          return { ok: false, error: `ops[${i}]: code (Python 文字列) を指定してください。` };
        }
        existing.components.script = {
          enabled: entry.enabled !== false,
          language: 'python',
          code: entry.code,
        };
        break;
      }

      case 'patch_script':
      case 'patch_entity_script': {
        const id = typeof entry.id === 'string' ? entry.id.trim() : '';
        const existing = id ? tmp.get(id) : undefined;
        if (!existing) {
          return { ok: false, error: `ops[${i}]: 対象 Entity が見つかりません: "${id}"` };
        }
        const existingScript = existing.components.script as
          | { enabled?: unknown; code?: unknown }
          | undefined;
        const originalCode =
          typeof existingScript?.code === 'string' ? existingScript.code : '';
        const patchRes = applyScriptPatches(originalCode, entry.edits);
        if (!patchRes.ok) {
          return {
            ok: false,
            error: `ops[${i}]: スクリプトパッチ適用失敗: ${patchRes.error}`,
          };
        }
        existing.components.script = {
          enabled:
            entry.enabled !== undefined
              ? Boolean(entry.enabled)
              : existingScript?.enabled !== false,
          language: 'python',
          code: patchRes.code,
        };
        break;
      }

      case 'set_variables': {
        if (isPlainObject(entry.variables)) {
          for (const [k, v] of Object.entries(entry.variables)) {
            const key = k.trim();
            if (!key) continue;
            if (v === null) {
              tmp.deleteVariable(key);
            } else if (
              typeof v === 'string' ||
              typeof v === 'boolean' ||
              (typeof v === 'number' && Number.isFinite(v))
            ) {
              tmp.setVariable(key, v as VariableValue);
            }
          }
        }
        if (Array.isArray(entry.deleteKeys)) {
          for (const rawKey of entry.deleteKeys) {
            if (typeof rawKey === 'string' && rawKey.trim()) {
              tmp.deleteVariable(rawKey.trim());
            }
          }
        }
        break;
      }

      case 'set_ui':
      case 'set_ui_widget': {
        if (!isPlainObject(entry.widget)) {
          return { ok: false, error: `ops[${i}]: widget オブジェクトを指定してください。` };
        }
        const rawWidget = entry.widget as CreateUIWidgetOptions;
        const existingWidget =
          typeof rawWidget.id === 'string' && rawWidget.id
            ? tmp.getUIWidgets().find((w) => w.id === rawWidget.id)
            : undefined;
        if (existingWidget) {
          tmp.updateUIWidget(existingWidget.id, rawWidget);
        } else {
          tmp.addUIWidget(createUIWidget(rawWidget));
        }
        break;
      }

      case 'delete_ui':
      case 'delete_ui_widget': {
        const id = typeof entry.id === 'string' ? entry.id.trim() : '';
        if (!id || !tmp.removeUIWidget(id)) {
          return { ok: false, error: `ops[${i}]: 対象 UIWidget が見つかりません: "${id}"` };
        }
        break;
      }

      case 'set_environment': {
        if (isPlainObject(entry.environment)) {
          tmp.setEnvironment(entry.environment as Partial<WorldEnvironment>);
        }
        break;
      }

      case 'scatter_on_terrain': {
        const terrainId =
          typeof entry.terrainId === 'string' && entry.terrainId.trim()
            ? entry.terrainId.trim()
            : undefined;
        const allEntities = tmp.getAll();
        const terrain = terrainId
          ? allEntities.find((e) => e.id === terrainId && e.renderable.type === 'terrain3d')
          : allEntities.find((e) => e.renderable.type === 'terrain3d');
        if (!terrain) {
          return {
            ok: false,
            error: `ops[${i}]: シーン内に terrain3d Entity が見つかりません。`,
          };
        }
        const assetId =
          typeof entry.assetId === 'string' && entry.assetId.trim() ? entry.assetId.trim() : '';
        const rawTemplate = isPlainObject(entry.entityTemplate) ? entry.entityTemplate : null;
        if (!assetId && !rawTemplate) {
          return {
            ok: false,
            error: `ops[${i}]: assetId または entityTemplate を指定してください。`,
          };
        }
        if (assetId && !options.resolveAsset) {
          return { ok: false, error: `ops[${i}]: AssetCatalog リゾルバが未設定です。` };
        }
        const count =
          typeof entry.count === 'number' && Number.isFinite(entry.count)
            ? Math.max(1, Math.min(200, Math.round(entry.count)))
            : 25;
        const yOffset =
          typeof entry.yOffset === 'number' && Number.isFinite(entry.yOffset) ? entry.yOffset : -0.15;
        const scaleRangeRaw = Array.isArray(entry.scaleRange) ? entry.scaleRange : undefined;
        const scaleRange: [number, number] | undefined =
          scaleRangeRaw &&
          scaleRangeRaw.length >= 2 &&
          typeof scaleRangeRaw[0] === 'number' &&
          typeof scaleRangeRaw[1] === 'number'
            ? [scaleRangeRaw[0], scaleRangeRaw[1]]
            : undefined;
        const points = generateTerrainScatterPoints(terrain, {
          count,
          seed: typeof entry.seed === 'number' && Number.isFinite(entry.seed) ? entry.seed : undefined,
          minRadiusFromCenter:
            typeof entry.minRadiusFromCenter === 'number' && Number.isFinite(entry.minRadiusFromCenter)
              ? entry.minRadiusFromCenter
              : undefined,
          maxRadius:
            typeof entry.maxRadius === 'number' && Number.isFinite(entry.maxRadius)
              ? entry.maxRadius
              : undefined,
          minSpacing:
            typeof entry.minSpacing === 'number' && Number.isFinite(entry.minSpacing)
              ? entry.minSpacing
              : undefined,
          maxSlopeDeg:
            typeof entry.maxSlopeDeg === 'number' && Number.isFinite(entry.maxSlopeDeg)
              ? entry.maxSlopeDeg
              : undefined,
          minLocalHeight:
            typeof entry.minLocalHeight === 'number' && Number.isFinite(entry.minLocalHeight)
              ? entry.minLocalHeight
              : undefined,
          maxLocalHeight:
            typeof entry.maxLocalHeight === 'number' && Number.isFinite(entry.maxLocalHeight)
              ? entry.maxLocalHeight
              : undefined,
          scaleRange,
        });
        for (let p = 0; p < points.length; p++) {
          const pt = points[p];
          if (assetId && options.resolveAsset) {
            const built = options.resolveAsset(assetId, pt.x, pt.y + yOffset, pt.z);
            if (!built || built.length === 0) {
              return { ok: false, error: `ops[${i}]: 未知の assetId です: "${assetId}"` };
            }
            for (const item of built) {
              tmp.add(createEntity(structuredClone(item)));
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
              name: `${tpl.name ?? 'Scattered'}_${p + 1}`,
              transform: {
                ...baseTransform,
                x: pt.x,
                y: pt.y + h * sc * 0.5 + yOffset,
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
                error: `ops[${i}].entityTemplate: ${resolved.error ?? '不正な characterPreset です'}`,
              };
            }
            tmp.add(createEntity(resolved.entity as CreateEntityOptions));
          }
        }
        break;
      }

      default:
        return { ok: false, error: `ops[${i}].op が不正です: "${op}"` };
    }
  }

  return { ok: true, previewScene: tmp.toJSON() };
}
