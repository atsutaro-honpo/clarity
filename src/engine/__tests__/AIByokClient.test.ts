import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BYOK_KEY_STORAGE_KEY,
  BYOK_PREFS_STORAGE_KEY,
  buildVisualRepairPrompt,
  callByokProvider,
  clearByokApiKey,
  estimateByokPromptCost,
  estimatePromptTokens,
  inspectViewportScreenshotWithByok,
  isByokReady,
  isReasoningModel,
  loadByokConfig,
  parseVisualInspectionResponse,
  runByokGenerateWithSelfRepair,
  saveByokConfig,
  testByokConnection,
  type AIByokConfig,
  type AIByokStreamStats,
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

  it('calls Gemini, OpenAI, Anthropic, and OpenAI-compatible endpoints with JSON enforcement and expected headers', async () => {
    // 1. Gemini (responseMimeType: application/json + systemInstruction)
    const geminiFetch = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      expect(String(url)).toContain(
        'generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=gem-key'
      );
      expect(init?.method).toBe('POST');
      const body = JSON.parse(String(init?.body)) as {
        generationConfig?: { responseMimeType?: string };
        systemInstruction?: { parts?: Array<{ text?: string }> };
      };
      expect(body.generationConfig?.responseMimeType).toBe('application/json');
      expect(body.systemInstruction?.parts?.[0]?.text).toContain('JSON');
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

    // 2. OpenAI (response_format: { type: 'json_object' } + system message)
    const openaiFetch = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      expect(String(url)).toBe('https://api.openai.com/v1/chat/completions');
      const headers = init?.headers as Record<string, string>;
      expect(headers.Authorization).toBe('Bearer oai-key');
      const body = JSON.parse(String(init?.body)) as {
        response_format?: { type?: string };
        messages: Array<{ role: string; content: string }>;
      };
      expect(body.response_format?.type).toBe('json_object');
      expect(body.messages[0]?.role).toBe('system');
      expect(body.messages[1]?.role).toBe('user');
      expect(body.messages[1]?.content).toBe('remix');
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

    // 3. Anthropic (with direct browser access header + JSON system prompt)
    const anthFetch = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      expect(String(url)).toBe('https://api.anthropic.com/v1/messages');
      const headers = init?.headers as Record<string, string>;
      expect(headers['x-api-key']).toBe('sk-ant-test');
      expect(headers['anthropic-version']).toBe('2023-06-01');
      expect(headers['anthropic-dangerous-direct-browser-access']).toBe('true');
      const body = JSON.parse(String(init?.body)) as { system?: string };
      expect(body.system).toContain('JSON');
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

  it('omits temperature and uses max_completion_tokens for OpenAI reasoning models (o1/o3/o4/gpt-5)', async () => {
    expect(isReasoningModel('o4-mini')).toBe(true);
    expect(isReasoningModel('o3-mini')).toBe(true);
    expect(isReasoningModel('o1-preview')).toBe(true);
    expect(isReasoningModel('gpt-5-mini')).toBe(true);
    expect(isReasoningModel('gpt-4o-mini')).toBe(false);

    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      expect(body.temperature).toBeUndefined();
      expect(body.max_tokens).toBeUndefined();
      expect(body.max_completion_tokens).toBe(2048);
      expect(body.response_format).toEqual({ type: 'json_object' });
      return new Response(
        JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] }),
        { status: 200 }
      );
    });

    const out = await callByokProvider(
      {
        provider: 'openai',
        model: 'o4-mini',
        apiKey: 'sk-test',
        customBaseUrl: '',
        maxRepairAttempts: 1,
      },
      'plan game',
      { maxOutputTokens: 2048, fetchImpl: fetchMock as unknown as typeof fetch }
    );
    expect(out).toBe('{"ok":true}');
  });

  it('retries openai_compatible without response_format when endpoint rejects response_format with HTTP 400', async () => {
    const bodies: Array<Record<string, unknown>> = [];
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      bodies.push(body);
      if (bodies.length === 1) {
        return new Response(
          JSON.stringify({ error: { message: 'Unsupported parameter: response_format' } }),
          { status: 400 }
        );
      }
      return new Response(
        JSON.stringify({ choices: [{ message: { content: '{"fallback":true}' } }] }),
        { status: 200 }
      );
    });

    const out = await callByokProvider(
      {
        provider: 'openai_compatible',
        model: 'local-llama',
        apiKey: '',
        customBaseUrl: 'http://127.0.0.1:1234/v1/chat/completions',
        maxRepairAttempts: 1,
        enforceJson: true,
      },
      'build',
      { fetchImpl: fetchMock as unknown as typeof fetch }
    );

    expect(out).toBe('{"fallback":true}');
    expect(bodies).toHaveLength(2);
    expect(bodies[0]?.response_format).toEqual({ type: 'json_object' });
    expect(bodies[1]?.response_format).toBeUndefined();
  });

  it('passes multi-turn conversationHistory to OpenAI and Gemini requests', async () => {
    const history = [
      { role: 'user' as const, content: '草原にコインを置いて' },
      { role: 'assistant' as const, content: 'コインを3個追加しました。' },
    ];

    // OpenAI
    let oaiMessages: Array<{ role: string; content: string }> = [];
    const oaiFetch = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as {
        messages: Array<{ role: string; content: string }>;
      };
      oaiMessages = body.messages;
      return new Response(
        JSON.stringify({ choices: [{ message: { content: '{"ops":[]}' } }] }),
        { status: 200 }
      );
    });
    await callByokProvider(
      {
        provider: 'openai',
        model: 'gpt-4o-mini',
        apiKey: 'sk-test',
        customBaseUrl: '',
        maxRepairAttempts: 1,
      },
      '敵も追加して',
      { history, fetchImpl: oaiFetch as unknown as typeof fetch }
    );
    expect(oaiMessages.map((m) => m.role)).toEqual(['system', 'user', 'assistant', 'user']);
    expect(oaiMessages[3]?.content).toBe('敵も追加して');

    // Gemini (assistant -> model)
    let gemContents: Array<{ role: string; parts: Array<{ text: string }> }> = [];
    const gemFetch = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as {
        contents: Array<{ role: string; parts: Array<{ text: string }> }>;
      };
      gemContents = body.contents;
      return new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"ops":[]}' }] } }] }),
        { status: 200 }
      );
    });
    await callByokProvider(
      {
        provider: 'gemini',
        model: 'gemini-2.5-flash',
        apiKey: 'gem-key',
        customBaseUrl: '',
        maxRepairAttempts: 1,
      },
      '敵も追加して',
      { history, fetchImpl: gemFetch as unknown as typeof fetch }
    );
    expect(gemContents.map((c) => c.role)).toEqual(['user', 'model', 'user']);
    expect(gemContents[2]?.parts[0]?.text).toBe('敵も追加して');
  });

  it('runs a 2-attempt self-repair loop feeding repairPrompt back into the next request', async () => {
    const userPromptsSent: string[] = [];
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as {
        messages: Array<{ role: string; content: string }>;
      };
      const lastUser = [...body.messages].reverse().find((m) => m.role === 'user');
      userPromptsSent.push(lastUser?.content ?? '');
      const reply = userPromptsSent.length === 1 ? 'broken json' : '{"ops":[{"op":"clear"}]}';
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
    expect(userPromptsSent[0]).toBe('INITIAL_PROMPT');
    expect(userPromptsSent[1]).toContain('REPAIR_INSTRUCTIONS_XYZ');
    expect(userPromptsSent[1]).toContain('JSON parse failed');
  });

  it('tests live BYOK connectivity and returns Ollama CORS hints on local fetch failure', async () => {
    const okFetch = vi.fn(async () =>
      new Response(JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] }), {
        status: 200,
      })
    );
    const okRes = await testByokConnection(
      {
        provider: 'openai',
        model: 'gpt-4o-mini',
        apiKey: 'sk-ok',
        customBaseUrl: '',
        maxRepairAttempts: 1,
      },
      { fetchImpl: okFetch as unknown as typeof fetch }
    );
    expect(okRes.ok).toBe(true);
    expect(okRes.latencyMs).toBeGreaterThanOrEqual(0);
    expect(okRes.message).toContain('接続成功');

    const corsFetch = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    const failRes = await testByokConnection(
      {
        provider: 'openai_compatible',
        model: 'qwen2.5-coder:14b',
        apiKey: '',
        customBaseUrl: 'http://127.0.0.1:11434/v1/chat/completions',
        maxRepairAttempts: 1,
      },
      { fetchImpl: corsFetch as unknown as typeof fetch }
    );
    expect(failRes.ok).toBe(false);
    expect(failRes.corsHint).toContain('OLLAMA_ORIGINS=*');
  });

  it('estimates prompt tokens and USD costs accurately for cloud vs local models', () => {
    const asciiTokens = estimatePromptTokens('hello world '.repeat(100));
    const jaTokens = estimatePromptTokens('勇者が森を走るゲームを作って'.repeat(100));
    expect(asciiTokens).toBeGreaterThan(200);
    expect(jaTokens).toBeGreaterThan(500);

    const cloudCost = estimateByokPromptCost(
      {
        provider: 'gemini',
        model: 'gemini-2.5-flash',
      },
      'ゲームを作って'.repeat(500)
    );
    expect(cloudCost.isLocalFree).toBe(false);
    expect(cloudCost.inputTokens).toBeGreaterThan(1000);
    expect(cloudCost.estimatedCostUsd).toBeGreaterThan(0);
    expect(cloudCost.summaryJa).toContain('$');

    const localCost = estimateByokPromptCost(
      {
        provider: 'openai_compatible',
        model: 'qwen2.5-coder:14b',
      },
      'ゲームを作って'.repeat(500)
    );
    expect(localCost.isLocalFree).toBe(true);
    expect(localCost.estimatedCostUsd).toBe(0);
    expect(localCost.summaryJa).toContain('無料');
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

  it('stores API keys exclusively in sessionStorage and persists non-secret prefs safely in localStorage', () => {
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
      enforceJson: false,
      enableRuntimePlaytest: true,
      playtestFrames: 120,
      enableStreaming: false,
      enableVisualInspect: false,
    });

    const prefsRaw = localStorage.getItem(BYOK_PREFS_STORAGE_KEY) ?? '';
    expect(prefsRaw).not.toContain(secretKey);
    expect(localStorage.getItem(BYOK_KEY_STORAGE_KEY)).toBeNull();
    expect(sessionStorage.getItem(BYOK_KEY_STORAGE_KEY)).toBe(secretKey);

    const loaded = loadByokConfig();
    expect(loaded.provider).toBe('anthropic');
    expect(loaded.apiKey).toBe(secretKey);
    expect(loaded.maxRepairAttempts).toBe(3);
    expect(loaded.enforceJson).toBe(false);
    expect(loaded.enableRuntimePlaytest).toBe(true);
    expect(loaded.playtestFrames).toBe(120);
    expect(loaded.enableStreaming).toBe(false);
    expect(loaded.enableVisualInspect).toBe(false);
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

  it('streams SSE chunks incrementally for Gemini, OpenAI, and Anthropic and reports live stats', async () => {
    const encoder = new TextEncoder();
    const makeSseResponse = (chunks: string[]) =>
      new Response(
        new ReadableStream({
          start(controller) {
            for (const c of chunks) {
              controller.enqueue(encoder.encode(c));
            }
            controller.close();
          },
        }),
        { status: 200, headers: { 'Content-Type': 'text/event-stream; charset=utf-8' } }
      );

    // 1. Gemini SSE
    const gemStats: AIByokStreamStats[] = [];
    const gemFetch = vi.fn(async (url: RequestInfo | URL) => {
      expect(String(url)).toContain(':streamGenerateContent?alt=sse&key=gem-key');
      return makeSseResponse([
        'data: {"candidates":[{"content":{"parts":[{"text":"{\\"version\\":2,"}]}}]}\n\n',
        'data: {"candidates":[{"content":{"parts":[{"text":"\\"entities\\":[]}"}]}}]}\n\n',
      ]);
    });
    const gemOut = await callByokProvider(
      {
        provider: 'gemini',
        model: 'gemini-2.5-flash',
        apiKey: 'gem-key',
        customBaseUrl: '',
        maxRepairAttempts: 1,
      },
      'stream game',
      {
        stream: true,
        onStreamDelta: (_d, _acc, stats) => gemStats.push(stats),
        fetchImpl: gemFetch as unknown as typeof fetch,
      }
    );
    expect(gemOut).toBe('{"version":2,"entities":[]}');
    expect(gemStats).toHaveLength(2);
    expect(gemStats[1]?.charsReceived).toBe(gemOut.length);

    // 2. OpenAI SSE
    const oaiStats: AIByokStreamStats[] = [];
    const oaiFetch = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { stream?: boolean };
      expect(body.stream).toBe(true);
      return makeSseResponse([
        'data: {"choices":[{"delta":{"content":"{\\"ops\\":"}}]}\n\n',
        'data: {"choices":[{"delta":{"content":"[]}"}}]}\n\n',
        'data: [DONE]\n\n',
      ]);
    });
    const oaiOut = await callByokProvider(
      {
        provider: 'openai',
        model: 'gpt-4o-mini',
        apiKey: 'sk-test',
        customBaseUrl: '',
        maxRepairAttempts: 1,
      },
      'stream patch',
      {
        stream: true,
        onStreamDelta: (_d, _acc, stats) => oaiStats.push(stats),
        fetchImpl: oaiFetch as unknown as typeof fetch,
      }
    );
    expect(oaiOut).toBe('{"ops":[]}');
    expect(oaiStats).toHaveLength(2);

    // 3. Anthropic SSE
    const anthFetch = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { stream?: boolean };
      expect(body.stream).toBe(true);
      return makeSseResponse([
        'event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"{\\"ok\\":"}}\n\n',
        'event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"true}"}}\n\n',
      ]);
    });
    const anthOut = await callByokProvider(
      {
        provider: 'anthropic',
        model: 'claude-sonnet-4-20250514',
        apiKey: 'sk-ant',
        customBaseUrl: '',
        maxRepairAttempts: 1,
      },
      'stream claude',
      {
        stream: true,
        fetchImpl: anthFetch as unknown as typeof fetch,
      }
    );
    expect(anthOut).toBe('{"ok":true}');
  });

  it('attaches viewport screenshot images for Gemini, OpenAI, and Anthropic and builds visual repair prompts', async () => {
    const fakeShot = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==';

    // Gemini inlineData + Visual Inspection parsing
    const gemFetch = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as {
        contents: Array<{ parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> }>;
      };
      const parts = body.contents[0]?.parts ?? [];
      expect(parts[1]?.inlineData).toEqual({
        mimeType: 'image/jpeg',
        data: '/9j/4AAQSkZJRgABAQ==',
      });
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      ok: false,
                      score: 48,
                      summaryJa: '恐竜が地面から浮いており、全体が暗すぎます。',
                      issues: [
                        {
                          category: 'floating',
                          severity: 'error',
                          entityHint: 'trex_1',
                          messageJa: '恐竜が地面より 3m 浮いています。',
                          suggestedFixJa: 'trex_1 の position.y を 0.9 に下げてください。',
                        },
                        {
                          category: 'too_dark',
                          severity: 'error',
                          messageJa: '環境光が弱くステージが暗すぎます。',
                          suggestedFixJa: 'directionalIntensity を 1.2 に上げてください。',
                        },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });

    const inspection = await inspectViewportScreenshotWithByok({
      config: {
        provider: 'gemini',
        model: 'gemini-2.5-flash',
        apiKey: 'gem-key',
        customBaseUrl: '',
        maxRepairAttempts: 2,
      },
      screenshotDataUrl: fakeShot,
      sceneSummary: 'entities: player, trex_1(y=4)',
      goalJa: '夕焼けの恐竜ゲーム',
      fetchImpl: gemFetch as unknown as typeof fetch,
    });
    expect(inspection.ok).toBe(false);
    expect(inspection.score).toBe(48);
    expect(inspection.issues).toHaveLength(2);
    expect(inspection.issues[0]?.category).toBe('floating');
    expect(inspection.issues[1]?.category).toBe('too_dark');

    const repairPrompt = buildVisualRepairPrompt(
      inspection,
      'entities: player, trex_1(y=4)',
      '夕焼けの恐竜ゲーム'
    );
    expect(repairPrompt).toContain('浮遊');
    expect(repairPrompt).toContain('暗すぎ');
    expect(repairPrompt).toContain('trex_1');
    expect(repairPrompt).toContain('"ops"');

    // OpenAI multimodal image_url format
    const oaiFetch = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as {
        messages: Array<{ role: string; content: unknown }>;
      };
      const userMsg = body.messages.find((m) => m.role === 'user');
      expect(Array.isArray(userMsg?.content)).toBe(true);
      const arr = userMsg?.content as Array<{ type: string; image_url?: { url: string } }>;
      expect(arr[1]?.type).toBe('image_url');
      expect(arr[1]?.image_url?.url).toBe(fakeShot);
      return new Response(
        JSON.stringify({ choices: [{ message: { content: '{"ok":true,"score":92,"summaryJa":"良好","issues":[]}' } }] }),
        { status: 200 }
      );
    });
    const oaiInsp = await inspectViewportScreenshotWithByok({
      config: {
        provider: 'openai',
        model: 'gpt-4o-mini',
        apiKey: 'sk-test',
        customBaseUrl: '',
        maxRepairAttempts: 1,
      },
      screenshotDataUrl: fakeShot,
      sceneSummary: 'entities: player',
      fetchImpl: oaiFetch as unknown as typeof fetch,
    });
    expect(oaiInsp.ok).toBe(true);
    expect(oaiInsp.score).toBe(92);

    // Anthropic multimodal base64 image block
    const anthFetch = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as {
        messages: Array<{ role: string; content: Array<{ type: string; source?: { media_type: string; data: string } }> }>;
      };
      const firstBlock = body.messages[0]?.content[0];
      expect(firstBlock?.type).toBe('image');
      expect(firstBlock?.source?.media_type).toBe('image/jpeg');
      expect(firstBlock?.source?.data).toBe('/9j/4AAQSkZJRgABAQ==');
      return new Response(
        JSON.stringify({ content: [{ type: 'text', text: '{"ok":true,"score":90,"summaryJa":"鮮明","issues":[]}' }] }),
        { status: 200 }
      );
    });
    const anthInsp = await inspectViewportScreenshotWithByok({
      config: {
        provider: 'anthropic',
        model: 'claude-sonnet-4-20250514',
        apiKey: 'sk-ant',
        customBaseUrl: '',
        maxRepairAttempts: 1,
      },
      screenshotDataUrl: fakeShot,
      sceneSummary: 'entities: player',
      fetchImpl: anthFetch as unknown as typeof fetch,
    });
    expect(anthInsp.ok).toBe(true);

    // Graceful fallback when response is non-JSON
    const fallback = parseVisualInspectionResponse('looks good!', fakeShot);
    expect(fallback.ok).toBe(true);
    expect(fallback.issues).toEqual([]);
  });

  it('sends multi-angle screenshots and diagnostic hints and emits valid repair ops schema', async () => {
    const fakeMain = 'data:image/jpeg;base64,/9j/MAIN==';
    const fakeOverview = 'data:image/jpeg;base64,/9j/OVER==';

    const oaiFetch = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as {
        messages: Array<{ role: string; content: Array<{ type: string; text?: string; image_url?: { url: string } }> }>;
      };
      const parts = body.messages[1].content;
      const images = parts.filter((p) => p.type === 'image_url');
      expect(images).toHaveLength(2);
      expect(images[0].image_url?.url).toBe(fakeMain);
      expect(images[1].image_url?.url).toBe(fakeOverview);
      expect(parts[0].text).toContain('斜め俯瞰');
      expect(parts[0].text).toContain('[terrain_embedded] hero_1');
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content:
                  '{"ok":false,"score":45,"summaryJa":"埋没あり","issues":[{"category":"buried","severity":"error","entityHint":"hero_1","messageJa":"足が埋まっている","suggestedFixJa":"yを1.0上げる"}]}',
              },
            },
          ],
        }),
        { status: 200 }
      );
    });

    const insp = await inspectViewportScreenshotWithByok({
      config: {
        provider: 'openai',
        model: 'gpt-4o-mini',
        apiKey: 'sk-test',
        customBaseUrl: '',
        maxRepairAttempts: 1,
      },
      screenshotDataUrl: fakeMain,
      additionalScreenshots: [{ label: '斜め俯瞰（Overview）', dataUrl: fakeOverview }],
      diagnosticHints: ['[terrain_embedded] hero_1 (pos=[0, -1, 0])'],
      sceneSummary: 'entities: hero_1',
      fetchImpl: oaiFetch as unknown as typeof fetch,
    });
    expect(insp.ok).toBe(false);

    const repair = buildVisualRepairPrompt(
      insp,
      'entities: hero_1',
      '草原アクション',
      ['[terrain_embedded] hero_1 (pos=[0, -1, 0])']
    );
    expect(repair).toContain('"transform"');
    expect(repair).toContain('"skyPreset"');
    expect(repair).toContain('"ambientIntensity"');
    expect(repair).toContain('[terrain_embedded] hero_1');
    expect(repair).not.toContain('set_sky_preset');
    expect(repair).not.toContain('ambientColor');
  });
});
