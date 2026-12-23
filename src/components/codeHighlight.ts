import { validatePythonSyntax } from '../engine';

export type TokenType =
  | 'plain'
  | 'comment'
  | 'string'
  | 'keyword'
  | 'builtin'
  | 'function'
  | 'number'
  | 'operator';

export interface CodeToken {
  type: TokenType;
  text: string;
}

export const TOKEN_COLORS: Record<TokenType, string> = {
  comment: '#6a9955',
  string: '#ce9178',
  keyword: '#c586c0',
  builtin: '#4ec9b0',
  function: '#dcdcaa',
  number: '#b5cea8',
  operator: '#9cdcfe',
  plain: '#e2e8f0',
};

const PY_KEYWORDS = new Set([
  'False',
  'None',
  'True',
  'and',
  'as',
  'assert',
  'async',
  'await',
  'break',
  'case',
  'class',
  'continue',
  'def',
  'del',
  'elif',
  'else',
  'except',
  'finally',
  'for',
  'from',
  'global',
  'if',
  'import',
  'in',
  'is',
  'lambda',
  'match',
  'nonlocal',
  'not',
  'or',
  'pass',
  'raise',
  'return',
  'try',
  'while',
  'with',
  'yield',
]);

const PY_BUILTINS = new Set([
  'self',
  'ctx',
  'state',
  'dt',
  'collisions',
  'other',
  'print',
  'log',
  'warn',
  'error',
  'range',
  'len',
  'abs',
  'min',
  'max',
  'round',
  'int',
  'float',
  'str',
  'bool',
  'list',
  'dict',
  'set',
  'tuple',
  'sum',
  'any',
  'all',
  'sorted',
  'enumerate',
  'zip',
  'next',
  'isinstance',
  'getattr',
  'setattr',
  'hasattr',
  'create_entity',
  'apply_damage',
  'SplinePath',
  'basis_to_euler_xyz',
  'State',
  'Exception',
  'ValueError',
  'TypeError',
  'KeyError',
]);

function isIdentStart(ch: string): boolean {
  return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_';
}

function isIdentPart(ch: string): boolean {
  return isIdentStart(ch) || (ch >= '0' && ch <= '9');
}

function isDigit(ch: string): boolean {
  return ch >= '0' && ch <= '9';
}

function isHexDigit(ch: string): boolean {
  return isDigit(ch) || (ch >= 'a' && ch <= 'f') || (ch >= 'A' && ch <= 'F');
}

function pushToken(tokens: CodeToken[], type: TokenType, text: string): void {
  if (!text) return;
  const last = tokens[tokens.length - 1];
  if (last && last.type === type) {
    last.text += text;
  } else {
    tokens.push({ type, text });
  }
}

export function tokenizePython(code: string): CodeToken[] {
  const tokens: CodeToken[] = [];
  const len = code.length;
  let i = 0;

  while (i < len) {
    const ch = code[i];
    const next = i + 1 < len ? code[i + 1] : '';

    // Python # コメント
    if (ch === '#') {
      const start = i;
      while (i < len && code[i] !== '\n') i++;
      pushToken(tokens, 'comment', code.slice(start, i));
      continue;
    }

    // 文字列プレフィックス (f/r/b/u) + 文字列リテラル（""" / ''' / " / '）
    const isPrefixedStr =
      (ch === 'f' || ch === 'F' || ch === 'r' || ch === 'R' || ch === 'b' || ch === 'B' || ch === 'u' || ch === 'U') &&
      (next === '"' || next === "'");
    if (ch === "'" || ch === '"' || isPrefixedStr) {
      const start = i;
      if (isPrefixedStr) i++;
      const quote = code[i];
      const isTriple = code[i + 1] === quote && code[i + 2] === quote;
      if (isTriple) {
        i += 3;
        while (i < len && !(code[i] === quote && code[i + 1] === quote && code[i + 2] === quote)) {
          if (code[i] === '\\') i += 2;
          else i++;
        }
        if (i < len) i += 3;
      } else {
        i++;
        while (i < len) {
          if (code[i] === '\\') {
            i += 2;
            continue;
          }
          if (code[i] === quote) {
            i++;
            break;
          }
          if (code[i] === '\n') break;
          i++;
        }
      }
      pushToken(tokens, 'string', code.slice(start, i));
      continue;
    }

    // 数値リテラル
    if (isDigit(ch) || (ch === '.' && isDigit(next))) {
      const start = i;
      if (ch === '0' && (next === 'x' || next === 'X')) {
        i += 2;
        while (i < len && (isHexDigit(code[i]) || code[i] === '_')) i++;
      } else {
        while (i < len && (isDigit(code[i]) || code[i] === '_')) i++;
        if (i < len && code[i] === '.') {
          i++;
          while (i < len && (isDigit(code[i]) || code[i] === '_')) i++;
        }
      }
      pushToken(tokens, 'number', code.slice(start, i));
      continue;
    }

    // デコレータ (@dataclass 等)
    if (ch === '@' && isIdentStart(next)) {
      const start = i;
      i++;
      while (i < len && (isIdentPart(code[i]) || code[i] === '.')) i++;
      pushToken(tokens, 'function', code.slice(start, i));
      continue;
    }

    // 識別子
    if (isIdentStart(ch)) {
      const start = i;
      i++;
      while (i < len && isIdentPart(code[i])) i++;
      const word = code.slice(start, i);

      if (PY_KEYWORDS.has(word)) {
        pushToken(tokens, 'keyword', word);
      } else if (PY_BUILTINS.has(word)) {
        pushToken(tokens, 'builtin', word);
      } else {
        let j = i;
        while (j < len && (code[j] === ' ' || code[j] === '\t')) j++;
        pushToken(tokens, code[j] === '(' ? 'function' : 'plain', word);
      }
      continue;
    }

    // 演算子・記号
    if ('+-*/%=<>!&|^~'.includes(ch)) {
      const start = i;
      i++;
      while (i < len && '+-*/%=<>!&|^~'.includes(code[i])) {
        i++;
      }
      pushToken(tokens, 'operator', code.slice(start, i));
      continue;
    }

    pushToken(tokens, 'plain', ch);
    i++;
  }

  return tokens;
}

export function tokenizeCode(code: string): CodeToken[] {
  return tokenizePython(code);
}

export interface ScriptValidationResult {
  error: string | null;
  errorLine?: number;
}

export function validateScriptDetailed(code: string): ScriptValidationResult {
  if (!code.trim()) {
    return { error: null };
  }
  const res = validatePythonSyntax(code);
  if (res.valid) {
    return { error: null };
  }
  return {
    error: res.error ?? 'SyntaxError',
    errorLine: res.errorLine,
  };
}

export function validateScriptSyntax(code: string): string | null {
  return validateScriptDetailed(code).error;
}
