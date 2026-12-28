import type { BehaviorPackId } from './behaviors/types';
import {
  CHARACTER_PRESETS,
  normalizeCharacterAppearance,
  type CharacterAppearance,
} from './CharacterModel';
import type { SceneJSON, SerializedEntityV2 } from './Scene';
import {
  generateAISpecMarkdown,
  type AISpecAssetEntry,
  type AISpecWorldPresetEntry,
  type SceneDiagnosticsResult,
  type SceneSummary,
} from './sceneSchema';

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
    }
  | {
      kind: 'batch';
      ops: Array<Record<string, unknown>>;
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
  visuals?: Record<string, unknown>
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

  const { visuals: _ignoredVisuals, ...restScene } = rawScene;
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

  if (Array.isArray(parsed.ops)) {
    const ops: Array<Record<string, unknown>> = [];
    for (let i = 0; i < parsed.ops.length; i++) {
      const item = parsed.ops[i];
      if (!isPlainObject(item)) {
        return { ok: false, error: `ops[${i}] はオブジェクトである必要があります。` };
      }
      ops.push(item);
    }
    return { ok: true, payload: { kind: 'batch', ops } };
  }

  const visuals = isPlainObject(parsed.visuals) ? parsed.visuals : undefined;

  if (isPlainObject(parsed.scene)) {
    return normalizeScenePayload(parsed.scene, visuals);
  }

  if (Array.isArray(parsed.entities)) {
    return normalizeScenePayload(parsed, visuals);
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

    if (op === 'update' || op === 'update_entity' || op === 'set_script' || op === 'set_entity_script') {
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
}

/**
 * ブラウザから ChatGPT / Claude / Gemini / Antigravity へ 1 クリックで貼り付けられる
 * Clarity Engine 向けゲーム制作プロンプトを生成する。
 */
export function buildWebAIBuilderPrompt(options: WebAIBuilderPromptOptions): string {
  const goal = options.goalJa.trim() || '草原にコインとジャンプ台と恐竜の敵がある 3D アクションゲーム';
  const spec = generateAISpecMarkdown({
    includePacks: options.includePacks,
    ...(options.includeAssets && options.assets ? { assets: options.assets } : {}),
    ...(options.worldPresets ? { worldPresets: options.worldPresets } : {}),
  });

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
- 必ず **\`{ "ops": [...] }\`（MCP apply_batch 互換の差分パッチ形式）だけ** を **1 つの \`\`\`json コードブロック** で出力してください。説明文や完全な SceneJSON は出力しないでください。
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
      ? `現在のシーンを改造するため、\`{ "ops": [...] }\`（MCP apply_batch 互換形式）**または** 更新後の \`SceneJSON (version: 2)\` を **1 つの \`\`\`json コードブロックだけ** で出力してください。説明文は不要です。`
      : `新規ゲームとして **\`SceneJSON (version: 2)\`** を **1 つの \`\`\`json コードブロックだけ** で出力してください。説明文は不要です。`;

  const currentContext =
    options.mode === 'remix' && options.currentSummary
      ? `\n## 現在のシーン要約 (SceneSummary)\n\`\`\`json\n${JSON.stringify(options.currentSummary, null, 2)}\n\`\`\`\n`
      : '';

  return `あなたは Clarity Engine（Web 3D ゲームエンジン / Python 3.14 Pyodide 対応）の熟練ゲーム開発 AI です。
以下のリクエストをそのまま遊べる品質で実装し、${formatInstruction}

## 作りたいゲーム / 改造内容
${goal}

## 品質チェックポイント
- プレイヤーは \`characterPreset\`（例: \`"heroic_knight"\`, \`"street_runner"\`, \`"trex"\`, \`"kaiju_neon"\`, \`"sheep_white"\`）＋ \`playerControl\` または \`script\` で操作可能にする。
- すべての \`width / height / depth > 0\`、地面・足場・コイン・ゴールがめり込んだり浮いたりしない座標にする。
- \`components.script\` を書く場合は Python 3.14（\`snake_case\` API・禁止 import なし・\`ctx.get_hud().get("phase")\` のように dict アクセスを使用）にする。
- \`environment.skyPreset\` / \`bgmPreset\` / \`tag: "water"\` / \`tag: "terrain"\` を活用して見栄えよく仕上げる。
${currentContext}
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
  scopedViolations?: readonly ScopedBatchViolation[];
  scopedTargetIds?: readonly string[];
  allowSpawn?: boolean;
  currentSummary?: SceneSummary;
}

/**
 * 検証エラー・空間診断警告・Python 実行時エラー・スコープ違反から、AI へそのまま貼って
 * 1 ターンで自己修復させるための修正依頼プロンプトを生成する。
 */
export function buildAISelfRepairPrompt(options: AISelfRepairPromptOptions): string {
  const isScoped = Boolean(options.scopedTargetIds && options.scopedTargetIds.length > 0);
  const lines: string[] = [
    isScoped
      ? `以下のエラー・スコープ違反を修正し、対象 ID（${options.scopedTargetIds!.map((id) => `\`${id}\``).join(', ')}）だけを変更する \`{ "ops": [...] }\` を **1 つの \`\`\`json コードブロックだけ** で出力してください。`
      : '以下の Clarity Engine シーン検証 / 実行エラーを修正した完全な `SceneJSON (version: 2)`（または `{ "ops": [...] }`）を **1 つの ```json コードブロックだけ** で出力してください。',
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
    lines.push('\n## Python 実行時エラー');
    for (const se of options.scriptErrors) {
      lines.push(`- **${se.entityName}**: \`${se.error}\``);
      if (se.teacherAdvice) {
        lines.push(`  - 原因: ${se.teacherAdvice.summaryJa}`);
        lines.push(`  - 修正ヒント: ${se.teacherAdvice.fixHintJa}`);
      }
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
