import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BYOK_KEY_STORAGE_KEY,
  BYOK_PREFS_STORAGE_KEY,
  callByokProvider,
  clearByokApiKey,
  isByokReady,
  loadByokConfig,
  runByokGenerateWithSelfRepair,
  saveByokConfig,
  type AIByokConfig,
} from '../../utils/aiByokClient';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

describe('AIByokClient', () => {
  const originalWindow = globalThis.window;

  afterEach(() => {
    if (originalWindow === undefined) {
      // @ts-expect-error restore missing window in node test env
      delete globalThis.window;
    } else {
      globalThis.window = originalWindow;
    }
    vi.restoreAllMocks();
  });

  it('calls Gemini, OpenAI, Anthropic, and OpenAI-compatible endpoints with expected headers and parsing', async () => {
    // 1. Gemini
    const geminiFetch = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      expect(String(url)).toContain(
        'generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=gem-key'
      );
      expect(init?.method).toBe('POST');
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: '{"version":2,"entities":[]}' }] } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });
    const gemText = await callByokProvider(
      {
        provider: 'gemini',
        model: 'gemini-2.5-flash',
        apiKey: 'gem-key',
        customBaseUrl: '',
        maxRepairAttempts: 2,
      },
      'build game',
      { fetchImpl: geminiFetch as unknown as typeof fetch }
    );
    expect(gemText).toBe('{"version":2,"entities":[]}');

    // 2. OpenAI
    const openaiFetch = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      expect(String(url)).toBe('https://api.openai.com/v1/chat/completions');
      const headers = init?.headers as Record<string, string>;
      expect(headers.Authorization).toBe('Bearer oai-key');
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: '```json\n{"ops":[]}\n```' } }],
        }),
        { status: 200 }
      );
    });
    const oaiText = await callByokProvider(
      {
        provider: 'openai',
        model: 'gpt-4o-mini',
        apiKey: 'oai-key',
        customBaseUrl: '',
        maxRepairAttempts: 2,
      },
      'remix',
      { fetchImpl: openaiFetch as unknown as typeof fetch }
    );
    expect(oaiText).toContain('"ops"');

    // 3. Anthropic (with direct browser access header)
    const anthFetch = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      expect(String(url)).toBe('https://api.anthropic.com/v1/messages');
      const headers = init?.headers as Record<string, string>;
      expect(headers['x-api-key']).toBe('sk-ant-test');
      expect(headers['anthropic-version']).toBe('2023-06-01');
      expect(headers['anthropic-dangerous-direct-browser-access']).toBe('true');
      return new Response(
        JSON.stringify({
          content: [{ type: 'text', text: 'anthropic ok' }],
        }),
        { status: 200 }
      );
    });
    const anthText = await callByokProvider(
      {
        provider: 'anthropic',
        model: 'claude-sonnet-4-20250514',
        apiKey: 'sk-ant-test',
        customBaseUrl: '',
        maxRepairAttempts: 1,
      },
      'hello',
      { fetchImpl: anthFetch as unknown as typeof fetch }
    );
    expect(anthText).toBe('anthropic ok');

    // 4. OpenAI-compatible (Ollama without API key omits Authorization header)
    const ollamaFetch = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      expect(String(url)).toBe('http://127.0.0.1:11434/v1/chat/completions');
      const headers = init?.headers as Record<string, string>;
      expect(headers.Authorization).toBeUndefined();
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: 'ollama ok' } }],
        }),
        { status: 200 }
      );
    });
    const ollamaText = await callByokProvider(
      {
        provider: 'openai_compatible',
        model: 'qwen2.5-coder:14b',
        apiKey: '',
        customBaseUrl: 'http://127.0.0.1:11434/v1/chat/completions',
        maxRepairAttempts: 2,
      },
      'hi',
      { fetchImpl: ollamaFetch as unknown as typeof fetch }
    );
    expect(ollamaText).toBe('ollama ok');
  });

  it('runs a 2-attempt self-repair loop feeding repairPrompt back into the next request', async () => {
    const promptsSent: string[] = [];
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as {
        messages: Array<{ content: string }>;
      };
      promptsSent.push(body.messages[0].content);
      const reply = promptsSent.length === 1 ? 'broken json' : '{"ops":[{"op":"clear"}]}';
      return new Response(
        JSON.stringify({ choices: [{ message: { content: reply } }] }),
        { status: 200 }
      );
    });

    const result = await runByokGenerateWithSelfRepair<{ ops: unknown[] }>({
      config: {
        provider: 'openai',
        model: 'gpt-4o-mini',
        apiKey: 'sk-test',
        customBaseUrl: '',
        maxRepairAttempts: 2,
      },
      initialPrompt: 'INITIAL_PROMPT',
      fetchImpl: fetchMock as unknown as typeof fetch,
      validateCandidate: async (rawText) => {
        if (rawText === 'broken json') {
          return {
            ok: false,
            error: 'JSON parse failed',
            repairPrompt: 'REPAIR_INSTRUCTIONS_XYZ',
          };
        }
        return { ok: true, payload: { ops: [{ op: 'clear' }] } };
      },
    });

    expect(result.ok).toBe(true);
    expect(result.attempts).toBe(2);
    expect(result.history).toEqual([
      { attempt: 1, ok: false, error: 'JSON parse failed' },
      { attempt: 2, ok: true },
    ]);
    expect(promptsSent[0]).toBe('INITIAL_PROMPT');
    expect(promptsSent[1]).toContain('REPAIR_INSTRUCTIONS_XYZ');
    expect(promptsSent[1]).toContain('JSON parse failed');
  });

  it('reports exhausted retries, HTTP 401/429 errors, and CORS TypeError with copy/paste fallback guidance', async () => {
    const baseCfg: AIByokConfig = {
      provider: 'openai',
      model: 'gpt-4o-mini',
      apiKey: 'sk-test',
      customBaseUrl: '',
      maxRepairAttempts: 1,
    };

    const alwaysBad = vi.fn(async () =>
      new Response(JSON.stringify({ choices: [{ message: { content: 'still bad' } }] }), {
        status: 200,
      })
    );
    const exhausted = await runByokGenerateWithSelfRepair({
      config: baseCfg,
      initialPrompt: 'p',
      fetchImpl: alwaysBad as unknown as typeof fetch,
      validateCandidate: async () => ({
        ok: false,
        error: 'still invalid',
        repairPrompt: 'fix it',
      }),
    });
    expect(exhausted.ok).toBe(false);
    expect(exhausted.attempts).toBe(2);
    expect(exhausted.error).toContain('2 回試行');

    const err401 = vi.fn(async () => new Response('unauthorized', { status: 401 }));
    await expect(
      callByokProvider(baseCfg, 'p', { fetchImpl: err401 as unknown as typeof fetch })
    ).rejects.toThrow(/401.*コピー＆貼り付けモード/);

    const err429 = vi.fn(async () => new Response('rate limit', { status: 429 }));
    await expect(
      callByokProvider(baseCfg, 'p', { fetchImpl: err429 as unknown as typeof fetch })
    ).rejects.toThrow(/429.*コピー＆貼り付けモード/);

    const errCors = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    await expect(
      callByokProvider(baseCfg, 'p', { fetchImpl: errCors as unknown as typeof fetch })
    ).rejects.toThrow(/CORS.*コピー＆貼り付けモード/);
  });

  it('stores API keys exclusively in sessionStorage and never writes them to localStorage', () => {
    const localStorage = createMemoryStorage();
    const sessionStorage = createMemoryStorage();
    globalThis.window = { localStorage, sessionStorage } as unknown as Window & typeof globalThis;

    const secretKey = 'sk-super-secret-do-not-persist';
    saveByokConfig({
      provider: 'anthropic',
      model: 'claude-sonnet-4-20250514',
      apiKey: secretKey,
      customBaseUrl: '',
      maxRepairAttempts: 3,
    });

    const prefsRaw = localStorage.getItem(BYOK_PREFS_STORAGE_KEY) ?? '';
    expect(prefsRaw).not.toContain(secretKey);
    expect(localStorage.getItem(BYOK_KEY_STORAGE_KEY)).toBeNull();
    expect(sessionStorage.getItem(BYOK_KEY_STORAGE_KEY)).toBe(secretKey);

    const loaded = loadByokConfig();
    expect(loaded.provider).toBe('anthropic');
    expect(loaded.apiKey).toBe(secretKey);
    expect(loaded.maxRepairAttempts).toBe(3);
    expect(isByokReady(loaded)).toBe(true);

    clearByokApiKey();
    expect(sessionStorage.getItem(BYOK_KEY_STORAGE_KEY)).toBeNull();
    expect(isByokReady(loadByokConfig())).toBe(false);
    expect(
      isByokReady({
        provider: 'openai_compatible',
        model: 'qwen2.5-coder:14b',
        apiKey: '',
        customBaseUrl: 'http://127.0.0.1:11434/v1/chat/completions',
        maxRepairAttempts: 2,
      })
    ).toBe(true);
  });
});
