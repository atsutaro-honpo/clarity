import type { SceneJSON, SerializedEntityV2, VariableValue } from './Scene';
import type { UIWidget } from './UIWidget';

export interface TextDiffLine {
  kind: 'context' | 'add' | 'remove';
  text: string;
}

export interface TextDiffSummary {
  addedCount: number;
  removedCount: number;
  lines: TextDiffLine[];
  truncated: boolean;
}

export interface EntityDiffEntry {
  id: string;
  name: string;
  kind: 'added' | 'removed' | 'updated';
  changesJa: string[];
  codeDiff?: TextDiffSummary;
}

export interface SceneDiffReport {
  hasChanges: boolean;
  summaryJa: string;
  explanationsJa: string[];
  addedEntities: EntityDiffEntry[];
  removedEntities: EntityDiffEntry[];
  updatedEntities: EntityDiffEntry[];
  variableChangesJa: string[];
  widgetChangesJa: string[];
}

export interface BlankSlot {
  index: number;
  lineNumber: number;
  originalLine: string;
  hintJa: string;
  categoryJa: string;
}

export interface BlankGameChallenge {
  titleJa: string;
  sourceCode: string;
  blankedCode: string;
  blanks: BlankSlot[];
  instructionJa: string;
}

export interface BlankCheckResult {
  passed: boolean;
  solvedCount: number;
  totalCount: number;
  feedbackJa: string;
  slots: Array<{
    index: number;
    lineNumber: number;
    categoryJa: string;
    solved: boolean;
    hintJa: string;
  }>;
}

function fmtNum(v: unknown): string {
  const n = Number(v);
  if (!Number.isFinite(n)) return String(v);
  return String(Math.round(n * 100) / 100);
}

function fmtVec3(t?: { x?: number; y?: number; z?: number }): string {
  if (!t) return '(0, 0, 0)';
  return `(${fmtNum(t.x ?? 0)}, ${fmtNum(t.y ?? 0)}, ${fmtNum(t.z ?? 0)})`;
}

/**
 * 2 つのテキスト（主に Python スクリプト）の軽量行差分を生成する。
 */
export function diffTextLines(before: string, after: string, maxLines = 40): TextDiffSummary {
  const a = before.replace(/\r\n/g, '\n').split('\n');
  const b = after.replace(/\r\n/g, '\n').split('\n');

  let prefix = 0;
  while (prefix < a.length && prefix < b.length && a[prefix] === b[prefix]) {
    prefix++;
  }
  let suffix = 0;
  while (
    suffix < a.length - prefix &&
    suffix < b.length - prefix &&
    a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
  ) {
    suffix++;
  }

  const removed = a.slice(prefix, a.length - suffix);
  const added = b.slice(prefix, b.length - suffix);
  const lines: TextDiffLine[] = [];

  if (prefix > 0) {
    lines.push({ kind: 'context', text: a[prefix - 1] });
  }
  for (const r of removed) {
    lines.push({ kind: 'remove', text: r });
  }
  for (const add of added) {
    lines.push({ kind: 'add', text: add });
  }
  if (suffix > 0) {
    lines.push({ kind: 'context', text: a[a.length - suffix] });
  }

  const truncated = lines.length > maxLines;
  return {
    addedCount: added.length,
    removedCount: removed.length,
    lines: truncated ? lines.slice(0, maxLines) : lines,
    truncated,
  };
}

function getScriptCode(entity?: SerializedEntityV2): string | null {
  const script = entity?.components?.script as { code?: unknown } | undefined;
  return typeof script?.code === 'string' ? script.code : null;
}

/**
 * 2 つの SceneJSON を比較し、教育向け日本語解説付きの構造化 Diff を生成する。
 */
export function diffScenes(before: SceneJSON, after: SceneJSON): SceneDiffReport {
  const beforeMap = new Map((before.entities ?? []).map((e) => [e.id, e]));
  const afterMap = new Map((after.entities ?? []).map((e) => [e.id, e]));

  const addedEntities: EntityDiffEntry[] = [];
  const removedEntities: EntityDiffEntry[] = [];
  const updatedEntities: EntityDiffEntry[] = [];
  const explanationsJa: string[] = [];

  for (const [id, ent] of afterMap) {
    if (!beforeMap.has(id)) {
      const compNames = Object.keys(ent.components ?? {});
      const compNote = compNames.length > 0 ? ` / Behavior: ${compNames.join(', ')}` : '';
      const desc = `座標 ${fmtVec3(ent.transform)}・tag=${ent.tag}${compNote}`;
      addedEntities.push({ id, name: ent.name, kind: 'added', changesJa: [desc] });
      explanationsJa.push(`＋ Entity「${ent.name}」を追加しました（${desc}）`);
    }
  }

  for (const [id, ent] of beforeMap) {
    if (!afterMap.has(id)) {
      removedEntities.push({
        id,
        name: ent.name,
        kind: 'removed',
        changesJa: [`元の座標 ${fmtVec3(ent.transform)}・tag=${ent.tag}`],
      });
      explanationsJa.push(`－ Entity「${ent.name}」を削除しました`);
    }
  }

  for (const [id, afterEnt] of afterMap) {
    const beforeEnt = beforeMap.get(id);
    if (!beforeEnt) continue;

    const changesJa: string[] = [];
    let codeDiff: TextDiffSummary | undefined;

    if (beforeEnt.name !== afterEnt.name) {
      changesJa.push(`名前: 「${beforeEnt.name}」→「${afterEnt.name}」`);
    }
    if (beforeEnt.tag !== afterEnt.tag) {
      changesJa.push(`タグ: ${beforeEnt.tag} → ${afterEnt.tag}`);
    }
    if (
      beforeEnt.transform.x !== afterEnt.transform.x ||
      beforeEnt.transform.y !== afterEnt.transform.y ||
      beforeEnt.transform.z !== afterEnt.transform.z
    ) {
      changesJa.push(`位置: ${fmtVec3(beforeEnt.transform)} → ${fmtVec3(afterEnt.transform)}`);
    }
    if (
      beforeEnt.transform.width !== afterEnt.transform.width ||
      beforeEnt.transform.height !== afterEnt.transform.height ||
      beforeEnt.transform.depth !== afterEnt.transform.depth
    ) {
      changesJa.push(
        `サイズ: (${fmtNum(beforeEnt.transform.width)}×${fmtNum(beforeEnt.transform.height)}×${fmtNum(beforeEnt.transform.depth)}) → (${fmtNum(afterEnt.transform.width)}×${fmtNum(afterEnt.transform.height)}×${fmtNum(afterEnt.transform.depth)})`
      );
    }
    if (
      beforeEnt.transform.rotationX !== afterEnt.transform.rotationX ||
      beforeEnt.transform.rotationY !== afterEnt.transform.rotationY ||
      beforeEnt.transform.rotationZ !== afterEnt.transform.rotationZ
    ) {
      changesJa.push('回転角度を変更');
    }
    if (beforeEnt.renderable?.color !== afterEnt.renderable?.color) {
      changesJa.push(
        `色: ${beforeEnt.renderable?.color ?? '-'} → ${afterEnt.renderable?.color ?? '-'}`
      );
    }
    if (beforeEnt.renderable?.visible !== afterEnt.renderable?.visible) {
      changesJa.push(
        `表示: ${beforeEnt.renderable?.visible === false ? '非表示' : '表示'} → ${afterEnt.renderable?.visible === false ? '非表示' : '表示'}`
      );
    }

    const beforeComps = beforeEnt.components ?? {};
    const afterComps = afterEnt.components ?? {};
    const compKeys = new Set([...Object.keys(beforeComps), ...Object.keys(afterComps)]);
    for (const key of compKeys) {
      const bVal = beforeComps[key];
      const aVal = afterComps[key];
      if (key === 'script') {
        const bCode = getScriptCode(beforeEnt) ?? '';
        const aCode = getScriptCode(afterEnt) ?? '';
        if (bVal === undefined && aVal !== undefined) {
          codeDiff = diffTextLines('', aCode);
          changesJa.push(`Python スクリプトを追加（+${codeDiff.addedCount} 行）`);
        } else if (bVal !== undefined && aVal === undefined) {
          codeDiff = diffTextLines(bCode, '');
          changesJa.push(`Python スクリプトを削除（-${codeDiff.removedCount} 行）`);
        } else if (bCode !== aCode) {
          codeDiff = diffTextLines(bCode, aCode);
          changesJa.push(
            `Python スクリプトを更新（+${codeDiff.addedCount} / -${codeDiff.removedCount} 行）`
          );
        }
        continue;
      }
      if (bVal === undefined && aVal !== undefined) {
        changesJa.push(`Behavior「${key}」を追加`);
      } else if (bVal !== undefined && aVal === undefined) {
        changesJa.push(`Behavior「${key}」を削除`);
      } else if (JSON.stringify(bVal) !== JSON.stringify(aVal)) {
        changesJa.push(`Behavior「${key}」の設定を変更`);
      }
    }

    if (changesJa.length > 0) {
      updatedEntities.push({
        id,
        name: afterEnt.name,
        kind: 'updated',
        changesJa,
        ...(codeDiff ? { codeDiff } : {}),
      });
      explanationsJa.push(`✎ 「${afterEnt.name}」を更新: ${changesJa.join(' / ')}`);
    }
  }

  const variableChangesJa: string[] = [];
  const beforeVars: Record<string, VariableValue> = before.variables ?? {};
  const afterVars: Record<string, VariableValue> = after.variables ?? {};
  const varKeys = new Set([...Object.keys(beforeVars), ...Object.keys(afterVars)]);
  for (const key of varKeys) {
    if (!(key in beforeVars)) {
      const msg = `変数「${key}」を追加（=${String(afterVars[key])}）`;
      variableChangesJa.push(msg);
      explanationsJa.push(`＋ ${msg}`);
    } else if (!(key in afterVars)) {
      const msg = `変数「${key}」を削除`;
      variableChangesJa.push(msg);
      explanationsJa.push(`－ ${msg}`);
    } else if (beforeVars[key] !== afterVars[key]) {
      const msg = `変数「${key}」: ${String(beforeVars[key])} → ${String(afterVars[key])}`;
      variableChangesJa.push(msg);
      explanationsJa.push(`✎ ${msg}`);
    }
  }

  const widgetChangesJa: string[] = [];
  const beforeWidgets = new Map<string, UIWidget>((before.uiWidgets ?? []).map((w) => [w.id, w]));
  const afterWidgets = new Map<string, UIWidget>((after.uiWidgets ?? []).map((w) => [w.id, w]));
  for (const [id, w] of afterWidgets) {
    if (!beforeWidgets.has(id)) {
      const msg = `UI「${w.label || w.type}」(${w.type}) を追加`;
      widgetChangesJa.push(msg);
      explanationsJa.push(`＋ ${msg}`);
    } else if (JSON.stringify(beforeWidgets.get(id)) !== JSON.stringify(w)) {
      const msg = `UI「${w.label || w.type}」(${w.type}) を更新`;
      widgetChangesJa.push(msg);
      explanationsJa.push(`✎ ${msg}`);
    }
  }
  for (const [id, w] of beforeWidgets) {
    if (!afterWidgets.has(id)) {
      const msg = `UI「${w.label || w.type}」(${w.type}) を削除`;
      widgetChangesJa.push(msg);
      explanationsJa.push(`－ ${msg}`);
    }
  }

  const hasChanges =
    addedEntities.length > 0 ||
    removedEntities.length > 0 ||
    updatedEntities.length > 0 ||
    variableChangesJa.length > 0 ||
    widgetChangesJa.length > 0;

  const summaryJa = hasChanges
    ? `+${addedEntities.length} 追加 / -${removedEntities.length} 削除 / ${updatedEntities.length} 更新 / 変数 ${variableChangesJa.length} / UI ${widgetChangesJa.length}`
    : '差分なし';

  return {
    hasChanges,
    summaryJa,
    explanationsJa,
    addedEntities,
    removedEntities,
    updatedEntities,
    variableChangesJa,
    widgetChangesJa,
  };
}

interface BlankCandidateRule {
  priority: number;
  categoryJa: string;
  hintJa: string;
  pattern: RegExp;
}

const BLANK_RULES: readonly BlankCandidateRule[] = [
  {
    priority: 100,
    categoryJa: 'ダメージ処理 (apply_damage)',
    hintJa: 'apply_damage(target, amount, team, ctx) を呼び出して体力を減らします。',
    pattern: /\bapply_damage\s*\(/,
  },
  {
    priority: 95,
    categoryJa: '光線判定 (raycast)',
    hintJa: 'ctx.raycast(origin, direction, options) で前方のオブジェクトを検出します。',
    pattern: /\bctx\.raycast\s*\(/,
  },
  {
    priority: 90,
    categoryJa: 'ジャンプ / 垂直速度 (self.vy)',
    hintJa: 'self.vy に上向き速度を代入してジャンプや反発を作ります。',
    pattern: /\bself\.vy\s*([+\-*]?=)/,
  },
  {
    priority: 85,
    categoryJa: 'ゲーム変数更新 (set_variable)',
    hintJa: 'ctx.set_variable("名前", 値) でスコアや資材を更新します。',
    pattern: /\bctx\.set_variable\s*\(/,
  },
  {
    priority: 80,
    categoryJa: '位置移動 (self.transform)',
    hintJa: 'self.transform.x / y / z に dt を掛けた変化量を足して移動します。',
    pattern: /\bself\.transform\.(x|y|z|rotationY)\s*([+\-]?=)/,
  },
  {
    priority: 75,
    categoryJa: '水平速度 (self.vx / vz)',
    hintJa: 'self.vx や self.vz に速度を代入してキャラクターを動かします。',
    pattern: /\bself\.(vx|vz)\s*([+\-*]?=)/,
  },
  {
    priority: 65,
    categoryJa: 'サウンド再生 (ctx.sound)',
    hintJa: 'ctx.sound.play_...() または play_tone(...) で効果音を鳴らします。',
    pattern: /\bctx\.sound\./,
  },
];

/**
 * 既存の Python スクリプト（AI 生成コードやサンプルコード）から、
 * 学習効果が高い 1〜3 行を自動抽出して「穴あきゲーム課題」を生成する。
 */
export function createBlankChallenge(
  code: string,
  maxBlanks = 2
): BlankGameChallenge | null {
  const normalized = code.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const limit = Math.max(1, Math.min(3, Math.floor(maxBlanks)));

  const scored: Array<{
    idx: number;
    lineNumber: number;
    raw: string;
    trimmed: string;
    rule: BlankCandidateRule;
  }> = [];

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const trimmed = raw.trim();
    if (
      !trimmed ||
      trimmed.startsWith('#') ||
      trimmed.startsWith('def ') ||
      trimmed.startsWith('class ') ||
      trimmed.startsWith('import ') ||
      trimmed.startsWith('from ') ||
      trimmed === 'pass'
    ) {
      continue;
    }
    const matched = BLANK_RULES.find((r) => r.pattern.test(trimmed));
    if (matched) {
      scored.push({ idx: i, lineNumber: i + 1, raw, trimmed, rule: matched });
    }
  }

  if (scored.length === 0) return null;

  // 優先度が高く、できれば別カテゴリの行を最大 limit 個選ぶ
  scored.sort((a, b) => b.rule.priority - a.rule.priority || a.idx - b.idx);
  const picked: typeof scored = [];
  const usedCats = new Set<string>();
  for (const item of scored) {
    if (picked.length >= limit) break;
    if (!usedCats.has(item.rule.categoryJa)) {
      picked.push(item);
      usedCats.add(item.rule.categoryJa);
    }
  }
  for (const item of scored) {
    if (picked.length >= limit) break;
    if (!picked.some((p) => p.idx === item.idx)) {
      picked.push(item);
    }
  }
  picked.sort((a, b) => a.idx - b.idx);

  const blankedLines = [...lines];
  const blanks: BlankSlot[] = [];

  picked.forEach((item, order) => {
    const slotIndex = order + 1;
    const indent = item.raw.match(/^\s*/)?.[0] ?? '';
    const isInsideBlock = lines[item.idx - 1]?.trimEnd().endsWith(':') ?? false;
    blankedLines[item.idx] = isInsideBlock
      ? `${indent}pass  # TODO(穴埋め ${slotIndex}): ${item.rule.categoryJa} — ${item.rule.hintJa}`
      : `${indent}# TODO(穴埋め ${slotIndex}): ${item.rule.categoryJa} — ${item.rule.hintJa}`;
    blanks.push({
      index: slotIndex,
      lineNumber: item.lineNumber,
      originalLine: item.trimmed,
      hintJa: item.rule.hintJa,
      categoryJa: item.rule.categoryJa,
    });
  });

  return {
    titleJa: `穴あきゲーム課題（全 ${blanks.length} 箇所）`,
    sourceCode: normalized,
    blankedCode: blankedLines.join('\n'),
    blanks,
    instructionJa:
      'TODO(穴埋め) のコメント行を正しい Python 1 行に書き換えて、ゲーム処理を完成させましょう！',
  };
}

function normalizePyLine(line: string): string {
  return line
    .trim()
    .replace(/\s+/g, '')
    .replace(/'/g, '"');
}

/**
 * ユーザーの編集コードに、穴あき課題の解答行が正しく埋められたかを採点する。
 */
export function evaluateBlankChallenge(
  challenge: BlankGameChallenge,
  userCode: string
): BlankCheckResult {
  const userLines = new Set(
    userCode
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((line) => line.replace(/#.*$/, ''))
      .map(normalizePyLine)
      .filter(Boolean)
  );

  const slots = challenge.blanks.map((b) => {
    const expected = normalizePyLine(b.originalLine.replace(/#.*$/, ''));
    const solved = expected.length > 0 && userLines.has(expected);
    return {
      index: b.index,
      lineNumber: b.lineNumber,
      categoryJa: b.categoryJa,
      solved,
      hintJa: b.hintJa,
    };
  });

  const solvedCount = slots.filter((s) => s.solved).length;
  const totalCount = slots.length;
  const passed = totalCount > 0 && solvedCount === totalCount;

  const feedbackJa = passed
    ? `🎉 全 ${totalCount} 箇所クリア！コードの意味を理解して埋められました。`
    : `あと ${totalCount - solvedCount} 箇所です（${solvedCount} / ${totalCount} 完了）。ヒントを確認してみましょう。`;

  return { passed, solvedCount, totalCount, feedbackJa, slots };
}

/**
 * 外部 AI（Antigravity / Claude 等）に「90%完成＋最後の 1〜3 行だけ穴あき教材」を作らせる定型プロンプト。
 */
export function generateBlankChallengePrompt(theme: string): string {
  const safeTheme = theme.trim() || '3D 射撃場';
  return [
    `Clarity Engine MCP を使って「${safeTheme}」の穴あきゲーム教材を作ってください。`,
    'ルール:',
    '1. ステージ・照明・カメラ・UIWidget・敵/的などの土台は 90% 完成させてください。',
    '2. 学習の核になる Python 処理（例: apply_damage / ctx.raycast / self.vy / ctx.set_variable）の 1〜3 行だけを `# TODO(穴埋め N): ヒント` に置き換えてください。',
    '3. 変更完了後、配置した Entity の役割と、穴埋めすると何が起きるかを初心者向けに日本語で説明してください。',
  ].join('\n');
}
