import type { SceneDiagnosticsResult, ScopedBatchViolation } from '../engine';

export type AIByokProvider = 'gemini' | 'openai' | 'anthropic' | 'openai_compatible';

export interface AIByokConfig {
  provider: AIByokProvider;
  model: string;
  apiKey: string;
  customBaseUrl: string;
  maxRepairAttempts: number;
}

export interface AIByokProviderMeta {
  id: AIByokProvider;
  label: string;
  shortLabel: string;
  defaultModel: string;
  suggestedModels: readonly string[];
  requiresKey: boolean;
  defaultBaseUrl?: string;
  keyPlaceholder: string;
}

export const AI_BYOK_PROVIDERS: Readonly<Record<AIByokProvider, AIByokProviderMeta>> = {
  gemini: {
    id: 'gemini',
    label: 'Google Gemini',
    shortLabel: 'Gemini',
    defaultModel: 'gemini-2.5-flash',
    suggestedModels: ['gemini-2.5-flash', 'gemini-2.5-pro'],
    requiresKey: true,
    keyPlaceholder: 'AIza...',
  },
  openai: {
    id: 'openai',
    label: 'OpenAI',
    shortLabel: 'OpenAI',
    defaultModel: 'gpt-4o-mini',
    suggestedModels: ['gpt-4o-mini', 'gpt-4o', 'o4-mini'],
    requiresKey: true,
    keyPlaceholder: 'sk-...',
  },
  anthropic: {
    id: 'anthropic',
    label: 'Anthropic Claude',
    shortLabel: 'Claude',
    defaultModel: 'claude-sonnet-4-20250514',
    suggestedModels: ['claude-sonnet-4-20250514', 'claude-3-5-haiku-20241022'],
    requiresKey: true,
    keyPlaceholder: 'sk-ant-...',
  },
  openai_compatible: {
    id: 'openai_compatible',
    label: 'OpenAI 互換 (Ollama 等)',
    shortLabel: 'Ollama / 互換',
    defaultModel: 'qwen2.5-coder:14b',
    suggestedModels: ['qwen2.5-coder:14b', 'llama3.2', 'gpt-4o-mini'],
    requiresKey: false,
    defaultBaseUrl: 'http://127.0.0.1:11434/v1/chat/completions',
    keyPlaceholder: '任意（ローカル Ollama は空欄可）',
  },
};

export const AI_BYOK_PROVIDER_ORDER: readonly AIByokProvider[] = [
  'gemini',
  'openai',
  'anthropic',
  'openai_compatible',
];

export const BYOK_PREFS_STORAGE_KEY = 'clarity_ai_byok_prefs_v1';
export const BYOK_KEY_STORAGE_KEY = 'clarity_ai_byok_key_v1';

interface PersistedByokPrefs {
  provider: AIByokProvider;
  model: string;
  customBaseUrl: string;
  maxRepairAttempts: number;
}

function isValidProvider(val: unknown): val is AIByokProvider {
  return (
    val === 'gemini' ||
    val === 'openai' ||
    val === 'anthropic' ||
    val === 'openai_compatible'
  );
}

function clampRepairAttempts(val: unknown): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return 2;
  return Math.max(0, Math.min(3, Math.round(num)));
}

export function createDefaultByokConfig(provider: AIByokProvider = 'gemini'): AIByokConfig {
  const meta = AI_BYOK_PROVIDERS[provider];
  return {
    provider,
    model: meta.defaultModel,
    apiKey: '',
    customBaseUrl: meta.defaultBaseUrl ?? '',
    maxRepairAttempts: 2,
  };
}

/**
 * localStorage から非機密設定のみ、sessionStorage から API キーを読み込む。
 * SSR / プライベートブラウジング等でのストレージ例外を安全に吸収する。
 */
export function loadByokConfig(): AIByokConfig {
  const defaults = createDefaultByokConfig('gemini');
  let provider: AIByokProvider = defaults.provider;
  let model = defaults.model;
  let customBaseUrl = defaults.customBaseUrl;
  let maxRepairAttempts = defaults.maxRepairAttempts;
  let apiKey = '';

  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(BYOK_PREFS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedByokPrefs>;
        if (isValidProvider(parsed.provider)) {
          provider = parsed.provider;
        }
        const meta = AI_BYOK_PROVIDERS[provider];
        model =
          typeof parsed.model === 'string' && parsed.model.trim()
            ? parsed.model.trim()
            : meta.defaultModel;
        customBaseUrl =
          typeof parsed.customBaseUrl === 'string'
            ? parsed.customBaseUrl.trim()
            : (meta.defaultBaseUrl ?? '');
        maxRepairAttempts = clampRepairAttempts(parsed.maxRepairAttempts);
      }
    }
  } catch {
    // ignore storage errors
  }

  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      apiKey = window.sessionStorage.getItem(BYOK_KEY_STORAGE_KEY) ?? '';
    }
  } catch {
    // ignore storage errors
  }

  return { provider, model, apiKey, customBaseUrl, maxRepairAttempts };
}

/**
 * 非機密設定は localStorage、API キーはタブ内限定の sessionStorage のみに保存する。
 */
export function saveByokConfig(config: AIByokConfig): void {
  const prefs: PersistedByokPrefs = {
    provider: config.provider,
    model: config.model.trim() || AI_BYOK_PROVIDERS[config.provider].defaultModel,
    customBaseUrl: config.customBaseUrl.trim(),
    maxRepairAttempts: clampRepairAttempts(config.maxRepairAttempts),
  };

  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(BYOK_PREFS_STORAGE_KEY, JSON.stringify(prefs));
    }
  } catch {
    // ignore storage errors
  }

  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      if (config.apiKey) {
        window.sessionStorage.setItem(BYOK_KEY_STORAGE_KEY, config.apiKey);
      } else {
        window.sessionStorage.removeItem(BYOK_KEY_STORAGE_KEY);
      }
    }
  } catch {
    // ignore storage errors
  }
}

export function clearByokApiKey(): void {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.removeItem(BYOK_KEY_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function isByokReady(config: AIByokConfig): boolean {
  const meta = AI_BYOK_PROVIDERS[config.provider];
  if (meta.requiresKey && !config.apiKey.trim()) {
    return false;
  }
  if (!config.model.trim()) {
    return false;
  }
  if (config.provider === 'openai_compatible') {
    const endpoint = config.customBaseUrl.trim() || meta.defaultBaseUrl || '';
    if (!endpoint) return false;
  }
  return true;
}

function formatHttpError(providerLabel: string, status: number, bodyText: string): string {
  const snippet = bodyText.trim().slice(0, 180);
  if (status === 401 || status === 403) {
    return `${providerLabel} 認証エラー (${status}): API キーまたは権限を確認してください。利用できない場合はコピー＆貼り付けモードへ切替できます。`;
  }
  if (status === 429) {
    return `${providerLabel} レート制限 (429): しばらく待って再試行するか、モデル変更・コピー＆貼り付けモードをご利用ください。`;
  }
  if (status >= 500) {
    return `${providerLabel} サーバーエラー (${status}): 一時障害の可能性があります。再試行またはコピー＆貼り付けモードをご利用ください。${snippet ? ` (${snippet})` : ''}`;
  }
  return `${providerLabel} API エラー (${status}): ${snippet || 'リクエストが拒否されました。'}（コピー＆貼り付けモードも利用可能です）`;
}

function isAbortError(err: unknown): boolean {
  return (
    (err instanceof DOMException && err.name === 'AbortError') ||
    (err instanceof Error && err.name === 'AbortError')
  );
}

function extractOpenAIText(json: unknown): string {
  if (!json || typeof json !== 'object') return '';
  const choices = (json as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || choices.length === 0) return '';
  const first = choices[0] as { message?: { content?: unknown } };
  const content = first?.message?.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) =>
        part && typeof part === 'object' && typeof (part as { text?: unknown }).text === 'string'
          ? (part as { text: string }).text
          : ''
      )
      .join('\n');
  }
  return '';
}

function extractGeminiText(json: unknown): string {
  if (!json || typeof json !== 'object') return '';
  const candidates = (json as { candidates?: unknown }).candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) return '';
  const first = candidates[0] as { content?: { parts?: unknown } };
  const parts = first?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts
    .map((p) =>
      p && typeof p === 'object' && typeof (p as { text?: unknown }).text === 'string'
        ? (p as { text: string }).text
        : ''
    )
    .join('\n');
}

function extractAnthropicText(json: unknown): string {
  if (!json || typeof json !== 'object') return '';
  const content = (json as { content?: unknown }).content;
  if (!Array.isArray(content)) return '';
  return content
    .map((b) =>
      b &&
      typeof b === 'object' &&
      (b as { type?: unknown }).type === 'text' &&
      typeof (b as { text?: unknown }).text === 'string'
        ? (b as { text: string }).text
        : ''
    )
    .join('\n');
}

/**
 * ブラウザから直接各 AI プロバイダ（Gemini / OpenAI / Anthropic / OpenAI 互換）を呼び出す。
 */
export async function callByokProvider(
  config: AIByokConfig,
  prompt: string,
  opts?: { signal?: AbortSignal; fetchImpl?: typeof fetch }
): Promise<string> {
  const fetchFn = opts?.fetchImpl ?? (typeof fetch === 'function' ? fetch : null);
  if (!fetchFn) {
    throw new Error('この環境では fetch が利用できません。コピー＆貼り付けモードをご利用ください。');
  }

  const meta = AI_BYOK_PROVIDERS[config.provider];
  const model = config.model.trim() || meta.defaultModel;
  const apiKey = config.apiKey.trim();

  if (meta.requiresKey && !apiKey) {
    throw new Error(`${meta.label} の API キーを入力してください。`);
  }

  let url: string;
  let headers: Record<string, string> = { 'Content-Type': 'application/json' };
  let body: Record<string, unknown>;

  if (config.provider === 'gemini') {
    url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    body = {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.3 },
    };
  } else if (config.provider === 'openai' || config.provider === 'openai_compatible') {
    url =
      config.provider === 'openai'
        ? 'https://api.openai.com/v1/chat/completions'
        : config.customBaseUrl.trim() || meta.defaultBaseUrl || '';
    if (!url) {
      throw new Error('OpenAI 互換エンドポイント URL を入力してください。');
    }
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }
    body = {
      model,
      temperature: 0.3,
      messages: [{ role: 'user', content: prompt }],
    };
  } else {
    url = 'https://api.anthropic.com/v1/messages';
    headers = {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    };
    body = {
      model,
      max_tokens: 8192,
      temperature: 0.3,
      messages: [{ role: 'user', content: prompt }],
    };
  }

  let res: Response;
  try {
    res = await fetchFn(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: opts?.signal,
    });
  } catch (err) {
    if (isAbortError(err)) {
      throw err;
    }
    if (err instanceof TypeError) {
      throw new Error(
        `${meta.label} への通信に失敗しました（CORS 制限・ネットワーク障害・ローカルサーバー未起動など）。設定を確認するか、コピー＆貼り付けモードをご利用ください。`,
        { cause: err }
      );
    }
    throw new Error(
      `${meta.label} 呼び出しエラー: ${err instanceof Error ? err.message : String(err)}（コピー＆貼り付けモードも利用可能です）`,
      { cause: err }
    );
  }

  if (!res.ok) {
    let errText: string;
    try {
      errText = await res.text();
    } catch {
      errText = '';
    }
    throw new Error(formatHttpError(meta.label, res.status, errText));
  }

  const json: unknown = await res.json();
  let text: string;
  if (config.provider === 'gemini') {
    text = extractGeminiText(json);
  } else if (config.provider === 'anthropic') {
    text = extractAnthropicText(json);
  } else {
    text = extractOpenAIText(json);
  }

  if (!text.trim()) {
    throw new Error(
      `${meta.label} から空の応答が返りました。モデル名やプロンプトを確認してください（コピー＆貼り付けモードも利用可能です）。`
    );
  }
  return text;
}

export type ByokValidationOutcome<TPayload> =
  | {
      ok: true;
      payload: TPayload;
      diagnostics?: SceneDiagnosticsResult;
    }
  | {
      ok: false;
      error: string;
      repairPrompt: string;
      diagnostics?: SceneDiagnosticsResult;
      scopedViolations?: ScopedBatchViolation[];
    };

export interface ByokAttemptRecord {
  attempt: number;
  ok: boolean;
  error?: string;
}

export interface RunByokGenerateResult<TPayload> {
  ok: boolean;
  rawText: string;
  payload?: TPayload;
  diagnostics?: SceneDiagnosticsResult;
  scopedViolations?: ScopedBatchViolation[];
  error?: string;
  attempts: number;
  history: ByokAttemptRecord[];
}

export interface RunByokGenerateParams<TPayload> {
  config: AIByokConfig;
  initialPrompt: string;
  validateCandidate: (rawText: string) => Promise<ByokValidationOutcome<TPayload>>;
  onProgress?: (status: string, attempt: number, maxAttempts: number) => void;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}

/**
 * BYOK 直接生成を実行し、検証失敗時には修復プロンプトを再投入する自動自己修復ループを回す。
 */
export async function runByokGenerateWithSelfRepair<TPayload>(
  params: RunByokGenerateParams<TPayload>
): Promise<RunByokGenerateResult<TPayload>> {
  const { config, initialPrompt, validateCandidate, onProgress, signal, fetchImpl } = params;
  const maxRepairs = clampRepairAttempts(config.maxRepairAttempts);
  const maxAttempts = 1 + maxRepairs;
  const history: ByokAttemptRecord[] = [];

  let currentPrompt = initialPrompt;
  let lastRawText = '';
  let lastError = '生成に失敗しました。';
  let lastDiagnostics: SceneDiagnosticsResult | undefined;
  let lastScopedViolations: ScopedBatchViolation[] | undefined;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    onProgress?.(
      attempt === 1
        ? `🤖 ${AI_BYOK_PROVIDERS[config.provider].shortLabel} へ生成リクエスト送信中 (1/${maxAttempts})...`
        : `🩹 エラーを検出したため自動修復リクエスト送信中 (${attempt}/${maxAttempts})...`,
      attempt,
      maxAttempts
    );

    let rawText: string;
    try {
      rawText = await callByokProvider(config, currentPrompt, { signal, fetchImpl });
    } catch (err) {
      if (isAbortError(err)) {
        throw err;
      }
      const msg = err instanceof Error ? err.message : String(err);
      history.push({ attempt, ok: false, error: msg });
      return {
        ok: false,
        rawText: lastRawText,
        diagnostics: lastDiagnostics,
        scopedViolations: lastScopedViolations,
        error: msg,
        attempts: attempt,
        history,
      };
    }

    lastRawText = rawText;
    onProgress?.(
      `🔍 応答を検証中（Pyodide AST 安全ゲート） (${attempt}/${maxAttempts})...`,
      attempt,
      maxAttempts
    );

    const outcome = await validateCandidate(rawText);
    if (outcome.ok) {
      history.push({ attempt, ok: true });
      return {
        ok: true,
        rawText,
        payload: outcome.payload,
        diagnostics: outcome.diagnostics,
        attempts: attempt,
        history,
      };
    }

    lastError = outcome.error;
    lastDiagnostics = outcome.diagnostics;
    lastScopedViolations = outcome.scopedViolations;
    history.push({ attempt, ok: false, error: outcome.error });

    if (attempt < maxAttempts) {
      const compactPrev =
        rawText.length > 4000 ? `${rawText.slice(0, 4000)}\n...(truncated)` : rawText;
      currentPrompt = `${outcome.repairPrompt}\n\n## 前回の出力（エラー原因: ${outcome.error}）\n${compactPrev}`;
    }
  }

  return {
    ok: false,
    rawText: lastRawText,
    diagnostics: lastDiagnostics,
    scopedViolations: lastScopedViolations,
    error: `自動修復を ${maxAttempts} 回試行しましたが解消できませんでした: ${lastError}`,
    attempts: maxAttempts,
    history,
  };
}
