import { beforeAll, describe, expect, it } from 'vitest';
import {
  tokenizeCode,
  tokenizePython,
  validateScriptDetailed,
  validateScriptSyntax,
} from '../../components/codeHighlight';
import { preloadPythonRuntime } from '../core/ScriptRuntime';

describe('CodeEditor Highlight & Syntax Validator (Python 3 / Pyodide)', () => {
  beforeAll(async () => {
    await preloadPythonRuntime();
  });

  it('tokenizes Python without losing characters and classifies keywords, decorators, strings, and numbers', () => {
    const sample = `# comment\n@dataclass\nclass Player:\n    name: str = f"hi {1}"\n    doc = """multi\nline"""\ndef on_update(self, ctx, dt, collisions, state):\n    speed = 12.5\n    flags = 0x10\n    if speed > 0 and True:\n        print("ok and not replaced")\n`;
    const tokens = tokenizePython(sample);

    expect(tokens.map((t) => t.text).join('')).toBe(sample);
    expect(tokenizeCode(sample)).toEqual(tokens);
    expect(tokens.some((t) => t.type === 'comment' && t.text === '# comment')).toBe(true);
    expect(tokens.some((t) => t.type === 'function' && t.text === '@dataclass')).toBe(true);
    expect(tokens.some((t) => t.type === 'keyword' && t.text === 'class')).toBe(true);
    expect(tokens.some((t) => t.type === 'keyword' && t.text === 'def')).toBe(true);
    expect(tokens.some((t) => t.type === 'keyword' && t.text === 'and')).toBe(true);
    expect(tokens.some((t) => t.type === 'builtin' && t.text === 'print')).toBe(true);
    expect(tokens.some((t) => t.type === 'builtin' && t.text === 'self')).toBe(true);
    expect(tokens.some((t) => t.type === 'string' && t.text === 'f"hi {1}"')).toBe(true);
    expect(tokens.some((t) => t.type === 'string' && t.text.startsWith('"""multi'))).toBe(true);
    expect(tokens.some((t) => t.type === 'number' && t.text === '12.5')).toBe(true);
    expect(tokens.some((t) => t.type === 'number' && t.text === '0x10')).toBe(true);
  });

  it('validates Python syntax with real CPython ast.parse and reports error line numbers', () => {
    expect(validateScriptSyntax('')).toBeNull();
    expect(
      validateScriptSyntax(`def on_update(self, ctx, dt, collisions, state):\n    self.vx = 5.0\n`)
    ).toBeNull();

    const badIndent = `def on_update(self):\nprint("missing indent")`;
    const detailed = validateScriptDetailed(badIndent);
    expect(detailed.error).toContain('IndentationError');
    expect(detailed.errorLine).toBe(2);

    const badSyntax = `def on_update(self):\n    x = (1 + 2\n`;
    const detailedSyntax = validateScriptDetailed(badSyntax);
    expect(detailedSyntax.error).toContain('SyntaxError');
    expect(detailedSyntax.errorLine).toBe(2);
  });
});
