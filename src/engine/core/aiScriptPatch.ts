export interface ScriptSearchReplaceEdit {
  search: string;
  replace: string;
  replaceAll?: boolean;
}

export interface ScriptLineRangeEdit {
  /** 1-indexed inclusive start line */
  startLine: number;
  /** 1-indexed inclusive end line */
  endLine: number;
  replace: string;
}

export type ScriptPatchEdit = ScriptSearchReplaceEdit | ScriptLineRangeEdit;

export interface ScriptPatchDiffSummary {
  beforeLines: number;
  afterLines: number;
  addedLines: number;
  removedLines: number;
  preview: string;
}

export type ApplyScriptPatchesResult =
  | {
      ok: true;
      code: string;
      appliedEdits: number;
      diffSummary: ScriptPatchDiffSummary;
    }
  | {
      ok: false;
      error: string;
      failedIndex: number;
    };

function isLineRangeEdit(edit: ScriptPatchEdit): edit is ScriptLineRangeEdit {
  return 'startLine' in edit || 'endLine' in edit;
}

function normalizeNewlines(text: string): string {
  return text.replace(/\r\n/g, '\n');
}

function findClosestLineNumber(code: string, snippet: string): number | null {
  const firstLine = snippet.split('\n').map((l) => l.trim()).find((l) => l.length > 0);
  if (!firstLine) return null;
  const lines = code.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].includes(firstLine)) {
      return i + 1;
    }
  }
  return null;
}

function computeDiffSummary(before: string, after: string): ScriptPatchDiffSummary {
  const beforeArr = before.split('\n');
  const afterArr = after.split('\n');

  let prefix = 0;
  while (
    prefix < beforeArr.length &&
    prefix < afterArr.length &&
    beforeArr[prefix] === afterArr[prefix]
  ) {
    prefix++;
  }

  let suffix = 0;
  while (
    suffix < beforeArr.length - prefix &&
    suffix < afterArr.length - prefix &&
    beforeArr[beforeArr.length - 1 - suffix] === afterArr[afterArr.length - 1 - suffix]
  ) {
    suffix++;
  }

  const removedSlice = beforeArr.slice(prefix, beforeArr.length - suffix);
  const addedSlice = afterArr.slice(prefix, afterArr.length - suffix);

  const previewLines: string[] = [];
  if (removedSlice.length > 0 || addedSlice.length > 0) {
    previewLines.push(`@@ -${prefix + 1},${removedSlice.length} +${prefix + 1},${addedSlice.length} @@`);
    for (const line of removedSlice.slice(0, 12)) {
      previewLines.push(`- ${line}`);
    }
    if (removedSlice.length > 12) {
      previewLines.push(`- ... (${removedSlice.length - 12} more removed lines)`);
    }
    for (const line of addedSlice.slice(0, 12)) {
      previewLines.push(`+ ${line}`);
    }
    if (addedSlice.length > 12) {
      previewLines.push(`+ ... (${addedSlice.length - 12} more added lines)`);
    }
  }

  return {
    beforeLines: beforeArr.length,
    afterLines: afterArr.length,
    addedLines: addedSlice.length,
    removedLines: removedSlice.length,
    preview: previewLines.join('\n'),
  };
}

/**
 * Python スクリプトに対し、検索置換（search/replace）または行範囲置換（startLine/endLine/replace）
 * の差分パッチを原子的に順次適用する。1 件でも失敗した場合は一切変更せずエラーを返す。
 */
export function applyScriptPatches(
  originalCode: string,
  rawEdits: unknown
): ApplyScriptPatchesResult {
  if (!Array.isArray(rawEdits) || rawEdits.length === 0) {
    return {
      ok: false,
      error: 'edits には 1 件以上のパッチ操作配列を指定してください。',
      failedIndex: 0,
    };
  }
  if (rawEdits.length > 20) {
    return {
      ok: false,
      error: 'edits は一度に最大 20 件までです。',
      failedIndex: 0,
    };
  }

  const normalizedOriginal = normalizeNewlines(originalCode);
  let working = normalizedOriginal;

  for (let i = 0; i < rawEdits.length; i++) {
    const entry = rawEdits[i];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      return {
        ok: false,
        error: `edits[${i}] はオブジェクトで指定してください。`,
        failedIndex: i,
      };
    }

    const edit = entry as ScriptPatchEdit;
    if (typeof edit.replace !== 'string') {
      return {
        ok: false,
        error: `edits[${i}].replace は文字列で指定してください。`,
        failedIndex: i,
      };
    }
    const replaceText = normalizeNewlines(edit.replace);

    if (isLineRangeEdit(edit)) {
      const start = Number(edit.startLine);
      const end = Number(edit.endLine);
      const lines = working.split('\n');
      if (
        !Number.isInteger(start) ||
        !Number.isInteger(end) ||
        start < 1 ||
        end < start ||
        end > lines.length
      ) {
        return {
          ok: false,
          error: `edits[${i}]: 行範囲 [${String(edit.startLine)}..${String(edit.endLine)}] が不正です（現在の行数: 1..${lines.length}）。`,
          failedIndex: i,
        };
      }
      const nextLines = [
        ...lines.slice(0, start - 1),
        ...(replaceText === '' ? [] : replaceText.split('\n')),
        ...lines.slice(end),
      ];
      working = nextLines.join('\n');
      continue;
    }

    const searchRaw = (edit as ScriptSearchReplaceEdit).search;
    if (typeof searchRaw !== 'string' || searchRaw.length === 0) {
      return {
        ok: false,
        error: `edits[${i}]: search（空でない文字列）または startLine/endLine を指定してください。`,
        failedIndex: i,
      };
    }
    const searchText = normalizeNewlines(searchRaw);
    const replaceAll = Boolean((edit as ScriptSearchReplaceEdit).replaceAll);

    const firstIdx = working.indexOf(searchText);
    if (firstIdx === -1) {
      const hintLine = findClosestLineNumber(working, searchText);
      const hint = hintLine ? `（類似テキストが L${hintLine} 付近にあります）` : '';
      return {
        ok: false,
        error: `edits[${i}]: search 文字列が見つかりませんでした${hint}。`,
        failedIndex: i,
      };
    }

    if (replaceAll) {
      working = working.split(searchText).join(replaceText);
    } else {
      const secondIdx = working.indexOf(searchText, firstIdx + searchText.length);
      if (secondIdx !== -1) {
        return {
          ok: false,
          error: `edits[${i}]: search 文字列が複数箇所に一致しました。前後の行を含めて一意にするか replaceAll: true を指定してください。`,
          failedIndex: i,
        };
      }
      working =
        working.slice(0, firstIdx) +
        replaceText +
        working.slice(firstIdx + searchText.length);
    }
  }

  return {
    ok: true,
    code: working,
    appliedEdits: rawEdits.length,
    diffSummary: computeDiffSummary(normalizedOriginal, working),
  };
}
