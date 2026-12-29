import type {
  RuntimePlaytestResult,
  SceneDiagnosticsResult,
  ScopedBatchViolation,
} from '../engine';

export type AIByokProvider = 'gemini' | 'openai' | 'anthropic' | 'openai_compatible';

export interface AIByokConfig {
  provider: AIByokProvider;
  model: string;
  apiKey: string;
  customBaseUrl: string;
  maxRepairAttempts: number;
  /** モデル側で JSON 出力を強制する（Gemini responseMimeType / OpenAI response_format / Claude system）。既定 true */
  enforceJson?: boolean;
  /** 生成直後に裏で 60〜180 フレーム自動プレイ検証して不合格なら自己修復する。既定 true */
  enableRuntimePlaytest?: boolean;
  /** 自動プレイ検証フレーム数（60〜180、既定 90） */
  playtestFrames?: number;
  /** 生成中の応答をストリーミング受信して文字数・進捗をリアルタイム表示する。既定 true */
  enableStreaming?: boolean;
  /** シーン反映後にビューポートのスクリーンショットを AI 視覚チェック＆自動修復する。既定 true */
  enableVisualInspect?: boolean;
  /** 新規作成時に 2 段階生成（設計ブループリント → 構築）を使う。既定 true */
  enableTwoStageArchitect?: boolean;
}

export interface AIByokMessage {
  role: 'user' | 'assistant';
  content: string;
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
  enforceJson?: boolean;
  enableRuntimePlaytest?: boolean;
  playtestFrames?: number;
  enableStreaming?: boolean;
  enableVisualInspect?: boolean;
  enableTwoStageArchitect?: boolean;
}

const JSON_ONLY_SYSTEM_PROMPT =
  'You are a Clarity Engine game generator. Respond ONLY with a single valid JSON object. Do not include explanatory text or markdown code fences.';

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

export function clampPlaytestFrames(val: unknown): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return 90;
  return Math.max(60, Math.min(180, Math.round(num)));
}

/**
 * OpenAI o1 / o3 / o4 / gpt-5 系などの推論モデルは temperature 指定を拒否するため判定する。
 */
export function isReasoningModel(model: string): boolean {
  const m = model.trim().toLowerCase();
  return /^(o[134](-|$)|gpt-5)/.test(m);
}

export function createDefaultByokConfig(provider: AIByokProvider = 'gemini'): AIByokConfig {
  const meta = AI_BYOK_PROVIDERS[provider];
  return {
    provider,
    model: meta.defaultModel,
    apiKey: '',
    customBaseUrl: meta.defaultBaseUrl ?? '',
    maxRepairAttempts: 2,
    enforceJson: true,
    enableRuntimePlaytest: true,
    playtestFrames: 90,
    enableStreaming: true,
    enableVisualInspect: true,
    enableTwoStageArchitect: true,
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
  let enforceJson = defaults.enforceJson ?? true;
  let enableRuntimePlaytest = defaults.enableRuntimePlaytest ?? true;
  let playtestFrames = defaults.playtestFrames ?? 90;
  let enableStreaming = defaults.enableStreaming ?? true;
  let enableVisualInspect = defaults.enableVisualInspect ?? true;
  let enableTwoStageArchitect = defaults.enableTwoStageArchitect ?? true;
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
        if (typeof parsed.enforceJson === 'boolean') {
          enforceJson = parsed.enforceJson;
        }
        if (typeof parsed.enableRuntimePlaytest === 'boolean') {
          enableRuntimePlaytest = parsed.enableRuntimePlaytest;
        }
        if (parsed.playtestFrames !== undefined) {
          playtestFrames = clampPlaytestFrames(parsed.playtestFrames);
        }
        if (typeof parsed.enableStreaming === 'boolean') {
          enableStreaming = parsed.enableStreaming;
        }
        if (typeof parsed.enableVisualInspect === 'boolean') {
          enableVisualInspect = parsed.enableVisualInspect;
        }
        if (typeof parsed.enableTwoStageArchitect === 'boolean') {
          enableTwoStageArchitect = parsed.enableTwoStageArchitect;
        }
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

  return {
    provider,
    model,
    apiKey,
    customBaseUrl,
    maxRepairAttempts,
    enforceJson,
    enableRuntimePlaytest,
    playtestFrames,
    enableStreaming,
    enableVisualInspect,
    enableTwoStageArchitect,
  };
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
    enforceJson: config.enforceJson !== false,
    enableRuntimePlaytest: config.enableRuntimePlaytest !== false,
    playtestFrames: clampPlaytestFrames(config.playtestFrames),
    enableStreaming: config.enableStreaming !== false,
    enableVisualInspect: config.enableVisualInspect !== false,
    enableTwoStageArchitect: config.enableTwoStageArchitect !== false,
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

/**
 * 日本語（CJK）と英数字の混在プロンプトに対しておおよそのトークン数を見積もる。
 */
export function estimatePromptTokens(text: string): number {
  if (!text) return 0;
  let cjkCount = 0;
  let otherCount = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (
      (code >= 0x3000 && code <= 0x9fff) ||
      (code >= 0xf900 && code <= 0xfaff) ||
      (code >= 0xff00 && code <= 0xffef)
    ) {
      cjkCount++;
    } else {
      otherCount++;
    }
  }
  return Math.max(1, Math.ceil(cjkCount * 0.85 + otherCount * 0.27));
}

export interface ByokCostEstimate {
  inputTokens: number;
  estimatedOutputTokens: number;
  estimatedCostUsd: number;
  isLocalFree: boolean;
  summaryJa: string;
}

function getModelUsdPerMillion(
  provider: AIByokProvider,
  model: string
): { input: number; output: number; isLocalFree: boolean } {
  if (provider === 'openai_compatible') {
    return { input: 0, output: 0, isLocalFree: true };
  }
  const m = model.trim().toLowerCase();
  if (provider === 'gemini') {
    if (m.includes('pro')) return { input: 1.25, output: 10.0, isLocalFree: false };
    return { input: 0.3, output: 2.5, isLocalFree: false };
  }
  if (provider === 'openai') {
    if (m.includes('4o-mini')) return { input: 0.15, output: 0.6, isLocalFree: false };
    if (m.includes('o4-mini') || m.includes('o3-mini')) return { input: 1.1, output: 4.4, isLocalFree: false };
    return { input: 2.5, output: 10.0, isLocalFree: false };
  }
  // anthropic
  if (m.includes('haiku')) return { input: 0.8, output: 4.0, isLocalFree: false };
  return { input: 3.0, output: 15.0, isLocalFree: false };
}

/**
 * 送信前にトークン数と概算コスト（USD）を算出してユーザーへ提示する。
 */
export function estimateByokPromptCost(
  config: Pick<AIByokConfig, 'provider' | 'model'>,
  promptText: string,
  estimatedOutputTokens = 1600
): ByokCostEstimate {
  const inputTokens = estimatePromptTokens(promptText);
  const rates = getModelUsdPerMillion(config.provider, config.model);
  const cost =
    (inputTokens / 1_000_000) * rates.input +
    (estimatedOutputTokens / 1_000_000) * rates.output;
  const rounded = Math.round(cost * 10000) / 10000;
  const summaryJa = rates.isLocalFree
    ? `約 ${inputTokens.toLocaleString()} トークン（ローカル実行: 無料）`
    : `約 ${inputTokens.toLocaleString()} トークン（概算 ~$${rounded < 0.0001 ? '0.0001' : rounded.toFixed(4)} / 回）`;
  return {
    inputTokens,
    estimatedOutputTokens,
    estimatedCostUsd: rounded,
    isLocalFree: rates.isLocalFree,
    summaryJa,
  };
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

export interface AIByokImageAttachment {
  /** `data:image/jpeg;base64,...` または `data:image/png;base64,...` 形式 */
  dataUrl: string;
  mimeType?: string;
}

export interface AIByokStreamStats {
  charsReceived: number;
  chunksReceived: number;
  elapsedMs: number;
  previewTail: string;
}

export type VisualInspectionCategory =
  | 'floating'
  | 'buried'
  | 'too_dark'
  | 'too_bright'
  | 'clipping'
  | 'framing'
  | 'other';

export interface VisualInspectionIssue {
  category: VisualInspectionCategory;
  severity: 'error' | 'warning';
  entityHint?: string;
  messageJa: string;
  suggestedFixJa: string;
}

export interface VisualInspectionResult {
  ok: boolean;
  score: number;
  summaryJa: string;
  issues: VisualInspectionIssue[];
  screenshotDataUrl: string;
  rawResponse?: string;
  providerLabel?: string;
}

export const VISUAL_CATEGORY_LABEL_JA: Readonly<Record<VisualInspectionCategory, string>> = {
  floating: '浮遊',
  buried: '埋没',
  too_dark: '暗すぎ',
  too_bright: '明るすぎ',
  clipping: 'めり込み',
  framing: '構図・カメラ',
  other: 'その他',
};

interface ParsedImageData {
  mimeType: string;
  base64: string;
  dataUrl: string;
}

function parseImageAttachment(att: AIByokImageAttachment): ParsedImageData | null {
  const raw = att.dataUrl?.trim() ?? '';
  if (!raw) return null;
  const match = raw.match(/^data:([^;]+);base64,(.+)$/i);
  if (match) {
    const mimeType = att.mimeType || match[1] || 'image/jpeg';
    const base64 = match[2];
    return { mimeType, base64, dataUrl: `data:${mimeType};base64,${base64}` };
  }
  const mimeType = att.mimeType || 'image/jpeg';
  return { mimeType, base64: raw, dataUrl: `data:${mimeType};base64,${raw}` };
}

function formatPreviewTail(text: string): string {
  const tail = text.slice(-180).replace(/\s+/g, ' ').trim();
  return text.length > 180 ? `...${tail}` : tail;
}

function extractStreamDelta(provider: AIByokProvider, json: unknown): string {
  if (!json || typeof json !== 'object') return '';
  if (provider === 'gemini') {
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
      .join('');
  }
  if (provider === 'anthropic') {
    const obj = json as {
      type?: unknown;
      delta?: { type?: unknown; text?: unknown };
      content_block?: { type?: unknown; text?: unknown };
    };
    if (obj.type === 'content_block_delta' && typeof obj.delta?.text === 'string') {
      return obj.delta.text;
    }
    if (
      obj.type === 'content_block_start' &&
      obj.content_block?.type === 'text' &&
      typeof obj.content_block.text === 'string'
    ) {
      return obj.content_block.text;
    }
    return '';
  }
  // OpenAI / OpenAI-compatible
  const choices = (json as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || choices.length === 0) return '';
  const first = choices[0] as {
    delta?: { content?: unknown };
    message?: { content?: unknown };
  };
  const content = first?.delta?.content ?? first?.message?.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) =>
        part && typeof part === 'object' && typeof (part as { text?: unknown }).text === 'string'
          ? (part as { text: string }).text
          : ''
      )
      .join('');
  }
  return '';
}

async function readProviderSseStream(
  provider: AIByokProvider,
  res: Response,
  onStreamDelta?: (delta: string, accumulated: string, stats: AIByokStreamStats) => void
): Promise<string> {
  const body = res.body;
  if (!body || typeof body.getReader !== 'function') {
    return '';
  }
  const reader = body.getReader();
  const decoder = new TextDecoder('utf-8');
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  let buffer = '';
  let accumulated = '';
  let chunksReceived = 0;

  const processDataLine = (rawLine: string): void => {
    const line = rawLine.trim();
    if (!line || !line.startsWith('data:')) return;
    const payload = line.slice(5).trim();
    if (!payload || payload === '[DONE]') return;
    try {
      const parsed: unknown = JSON.parse(payload);
      const delta = extractStreamDelta(provider, parsed);
      if (delta) {
        accumulated += delta;
        chunksReceived += 1;
        const elapsedMs = Math.max(
          1,
          Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0)
        );
        onStreamDelta?.(delta, accumulated, {
          charsReceived: accumulated.length,
          chunksReceived,
          elapsedMs,
          previewTail: formatPreviewTail(accumulated),
        });
      }
    } catch {
      // ignore non-JSON SSE comments / keep-alive chunks
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        processDataLine(line);
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) {
      for (const line of buffer.split(/\r?\n/)) {
        processDataLine(line);
      }
    }
  } finally {
    reader.releaseLock();
  }
  return accumulated;
}

export interface CallByokProviderOptions {
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  /** true のとき各プロバイダ固有の JSON 強制パラメータを付与（既定: config.enforceJson !== false） */
  enforceJson?: boolean;
  /** 応答トークン上限の上書き（接続テスト等で利用） */
  maxOutputTokens?: number;
  /** マルチターン会話履歴（最新ユーザー入力より前のやり取り） */
  history?: readonly AIByokMessage[];
  /** マルチモーダル画像添付（ビューポートスクリーンショット視覚チェック等） */
  images?: readonly AIByokImageAttachment[];
  /** true のとき SSE ストリーミング受信を行う */
  stream?: boolean;
  /** ストリーミング受信時の増分コールバック */
  onStreamDelta?: (delta: string, accumulated: string, stats: AIByokStreamStats) => void;
}

function buildProviderRequest(
  config: AIByokConfig,
  model: string,
  apiKey: string,
  prompt: string,
  opts: {
    enforceJson: boolean;
    maxOutputTokens?: number;
    history?: readonly AIByokMessage[];
    images?: readonly AIByokImageAttachment[];
    stream?: boolean;
    disableResponseFormat?: boolean;
  }
): { url: string; headers: Record<string, string>; body: Record<string, unknown> } {
  const meta = AI_BYOK_PROVIDERS[config.provider];
  const history = opts.history ?? [];
  const parsedImages = (opts.images ?? [])
    .map(parseImageAttachment)
    .filter((img): img is ParsedImageData => img !== null);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };

  if (config.provider === 'gemini') {
    const endpointAction = opts.stream ? 'streamGenerateContent?alt=sse&' : 'generateContent?';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:${endpointAction}key=${encodeURIComponent(apiKey)}`;
    const userParts: Array<Record<string, unknown>> = [{ text: prompt }];
    for (const img of parsedImages) {
      userParts.push({
        inlineData: {
          mimeType: img.mimeType,
          data: img.base64,
        },
      });
    }
    const contents = [
      ...history.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      })),
      { role: 'user', parts: userParts },
    ];
    const generationConfig: Record<string, unknown> = {
      temperature: 0.3,
    };
    if (opts.enforceJson) {
      generationConfig.responseMimeType = 'application/json';
    }
    if (typeof opts.maxOutputTokens === 'number' && opts.maxOutputTokens > 0) {
      generationConfig.maxOutputTokens = opts.maxOutputTokens;
    }
    const body: Record<string, unknown> = {
      contents,
      generationConfig,
    };
    if (opts.enforceJson) {
      body.systemInstruction = { parts: [{ text: JSON_ONLY_SYSTEM_PROMPT }] };
    }
    return { url, headers, body };
  }

  if (config.provider === 'openai' || config.provider === 'openai_compatible') {
    const url =
      config.provider === 'openai'
        ? 'https://api.openai.com/v1/chat/completions'
        : config.customBaseUrl.trim() || meta.defaultBaseUrl || '';
    if (!url) {
      throw new Error('OpenAI 互換エンドポイント URL を入力してください。');
    }
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }
    const messages: Array<{ role: string; content: string | Array<Record<string, unknown>> }> = [];
    if (opts.enforceJson) {
      messages.push({ role: 'system', content: JSON_ONLY_SYSTEM_PROMPT });
    }
    for (const m of history) {
      messages.push({ role: m.role, content: m.content });
    }
    if (parsedImages.length > 0) {
      messages.push({
        role: 'user',
        content: [
          { type: 'text', text: prompt },
          ...parsedImages.map((img) => ({
            type: 'image_url',
            image_url: { url: img.dataUrl, detail: 'low' },
          })),
        ],
      });
    } else {
      messages.push({ role: 'user', content: prompt });
    }

    const body: Record<string, unknown> = {
      model,
      messages,
    };
    if (!isReasoningModel(model)) {
      body.temperature = 0.3;
    }
    if (opts.enforceJson && !opts.disableResponseFormat) {
      body.response_format = { type: 'json_object' };
    }
    if (opts.stream) {
      body.stream = true;
    }
    if (typeof opts.maxOutputTokens === 'number' && opts.maxOutputTokens > 0) {
      if (isReasoningModel(model)) {
        body.max_completion_tokens = opts.maxOutputTokens;
      } else {
        body.max_tokens = opts.maxOutputTokens;
      }
    }
    return { url, headers, body };
  }

  // Anthropic Claude
  const url = 'https://api.anthropic.com/v1/messages';
  const anthHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-api-key': apiKey,
    'anthropic-version': '2023-06-01',
    'anthropic-dangerous-direct-browser-access': 'true',
  };
  const userMessage =
    parsedImages.length > 0
      ? {
          role: 'user',
          content: [
            ...parsedImages.map((img) => ({
              type: 'image',
              source: {
                type: 'base64',
                media_type: img.mimeType,
                data: img.base64,
              },
            })),
            { type: 'text', text: prompt },
          ],
        }
      : { role: 'user', content: prompt };
  const messages = [
    ...history.map((m) => ({ role: m.role, content: m.content })),
    userMessage,
  ];
  const body: Record<string, unknown> = {
    model,
    max_tokens: opts.maxOutputTokens ?? 8192,
    temperature: 0.3,
    messages,
  };
  if (opts.enforceJson) {
    body.system = JSON_ONLY_SYSTEM_PROMPT;
  }
  if (opts.stream) {
    body.stream = true;
  }
  return { url, headers: anthHeaders, body };
}

/**
 * ブラウザから直接各 AI プロバイダ（Gemini / OpenAI / Anthropic / OpenAI 互換）を呼び出す。
 * `stream: true` 時は SSE 増分チャンクを受信し、`images` 指定時はマルチモーダル視覚入力を送信する。
 */
export async function callByokProvider(
  config: AIByokConfig,
  prompt: string,
  opts?: CallByokProviderOptions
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

  const enforceJson = opts?.enforceJson ?? (config.enforceJson !== false);
  const wantStream = Boolean(opts?.stream);

  const executeFetch = async (disableResponseFormat = false): Promise<Response> => {
    const req = buildProviderRequest(config, model, apiKey, prompt, {
      enforceJson,
      maxOutputTokens: opts?.maxOutputTokens,
      history: opts?.history,
      images: opts?.images,
      stream: wantStream,
      disableResponseFormat,
    });
    try {
      return await fetchFn(req.url, {
        method: 'POST',
        headers: req.headers,
        body: JSON.stringify(req.body),
        signal: opts?.signal,
      });
    } catch (err) {
      if (isAbortError(err)) {
        throw err;
      }
      if (err instanceof TypeError) {
        const ollamaHint =
          config.provider === 'openai_compatible'
            ? '（ローカル Ollama の場合は `OLLAMA_ORIGINS=* ollama serve` で起動してください）'
            : '';
        throw new Error(
          `${meta.label} への通信に失敗しました（CORS 制限・ネットワーク障害・ローカルサーバー未起動など）${ollamaHint}。設定を確認するか、コピー＆貼り付けモードをご利用ください。`,
          { cause: err }
        );
      }
      throw new Error(
        `${meta.label} 呼び出しエラー: ${err instanceof Error ? err.message : String(err)}（コピー＆貼り付けモードも利用可能です）`,
        { cause: err }
      );
    }
  };

  let res = await executeFetch(false);

  // OpenAI 互換サーバーが response_format を未サポートの場合、自動で外して 1 回だけ再試行する
  if (!res.ok && config.provider === 'openai_compatible' && enforceJson && (res.status === 400 || res.status === 422)) {
    let errBody: string;
    try {
      errBody = await res.text();
    } catch {
      errBody = '';
    }
    if (/response_format|json_object/i.test(errBody)) {
      res = await executeFetch(true);
    } else {
      throw new Error(formatHttpError(meta.label, res.status, errBody));
    }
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

  let text: string;
  const contentType = (res.headers?.get?.('content-type') ?? '').toLowerCase();
  const isSseResponse =
    wantStream &&
    Boolean(res.body && typeof res.body.getReader === 'function') &&
    (contentType.includes('text/event-stream') || !contentType.includes('application/json'));

  if (isSseResponse) {
    text = await readProviderSseStream(config.provider, res, opts?.onStreamDelta);
  } else {
    const json: unknown = await res.json();
    if (config.provider === 'gemini') {
      text = extractGeminiText(json);
    } else if (config.provider === 'anthropic') {
      text = extractAnthropicText(json);
    } else {
      text = extractOpenAIText(json);
    }
    if (wantStream && text && opts?.onStreamDelta) {
      opts.onStreamDelta(text, text, {
        charsReceived: text.length,
        chunksReceived: 1,
        elapsedMs: 1,
        previewTail: formatPreviewTail(text),
      });
    }
  }

  if (!text.trim()) {
    throw new Error(
      `${meta.label} から空の応答が返りました。モデル名やプロンプトを確認してください（コピー＆貼り付けモードも利用可能です）。`
    );
  }
  return text;
}

export interface ByokConnectionTestResult {
  ok: boolean;
  latencyMs: number;
  message: string;
  corsHint?: string;
}

/**
 * 実際の API キー・エンドポイント・CORS・JSON 応答を軽量リクエストで実機疎通テストする。
 */
export async function testByokConnection(
  config: AIByokConfig,
  opts?: { signal?: AbortSignal; fetchImpl?: typeof fetch }
): Promise<ByokConnectionTestResult> {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const meta = AI_BYOK_PROVIDERS[config.provider];
  try {
    const raw = await callByokProvider(
      config,
      'Connectivity check. Reply ONLY with the JSON object {"ok":true}.',
      {
        signal: opts?.signal,
        fetchImpl: opts?.fetchImpl,
        enforceJson: config.enforceJson !== false,
        maxOutputTokens: 48,
      }
    );
    const latencyMs = Math.max(
      1,
      Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0)
    );
    return {
      ok: true,
      latencyMs,
      message: `✅ ${meta.shortLabel} (${config.model}) 接続成功！（${latencyMs}ms / 応答: ${raw.trim().slice(0, 48)}）`,
    };
  } catch (err) {
    const latencyMs = Math.max(
      1,
      Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0)
    );
    const message = err instanceof Error ? err.message : String(err);
    const corsHint =
      /CORS/i.test(message) && config.provider === 'openai_compatible'
        ? 'ヒント: ローカル Ollama はターミナルで `OLLAMA_ORIGINS=* ollama serve` を実行するとブラウザから接続できます。'
        : undefined;
    return {
      ok: false,
      latencyMs,
      message,
      ...(corsHint ? { corsHint } : {}),
    };
  }
}

export type ByokValidationOutcome<TPayload> =
  | {
      ok: true;
      payload: TPayload;
      diagnostics?: SceneDiagnosticsResult;
      playtest?: RuntimePlaytestResult;
    }
  | {
      ok: false;
      error: string;
      repairPrompt: string;
      diagnostics?: SceneDiagnosticsResult;
      scopedViolations?: ScopedBatchViolation[];
      playtest?: RuntimePlaytestResult;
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
  playtest?: RuntimePlaytestResult;
  error?: string;
  attempts: number;
  history: ByokAttemptRecord[];
}

export interface RunByokGenerateParams<TPayload> {
  config: AIByokConfig;
  initialPrompt: string;
  /** マルチターンチャット用の過去会話履歴（任意） */
  conversationHistory?: readonly AIByokMessage[];
  /** マルチモーダル画像添付（1 回目の生成・視覚修復時に送信） */
  images?: readonly AIByokImageAttachment[];
  validateCandidate: (rawText: string) => Promise<ByokValidationOutcome<TPayload>>;
  onProgress?: (status: string, attempt: number, maxAttempts: number) => void;
  onStreamProgress?: (stats: AIByokStreamStats, attempt: number, maxAttempts: number) => void;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}

/**
 * BYOK 直接生成を実行し、検証失敗（AST / スキーマ / 実動作プレイテスト）時には
 * 修復プロンプトを再投入する自動自己修復ループを回す。
 */
export async function runByokGenerateWithSelfRepair<TPayload>(
  params: RunByokGenerateParams<TPayload>
): Promise<RunByokGenerateResult<TPayload>> {
  const {
    config,
    initialPrompt,
    conversationHistory,
    images,
    validateCandidate,
    onProgress,
    onStreamProgress,
    signal,
    fetchImpl,
  } = params;
  const maxRepairs = clampRepairAttempts(config.maxRepairAttempts);
  const maxAttempts = 1 + maxRepairs;
  const history: ByokAttemptRecord[] = [];
  const useStream = Boolean(onStreamProgress) && config.enableStreaming !== false;

  let currentPrompt = initialPrompt;
  let lastRawText = '';
  let lastError = '生成に失敗しました。';
  let lastDiagnostics: SceneDiagnosticsResult | undefined;
  let lastScopedViolations: ScopedBatchViolation[] | undefined;
  let lastPlaytest: RuntimePlaytestResult | undefined;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    onProgress?.(
      attempt === 1
        ? `🤖 ${AI_BYOK_PROVIDERS[config.provider].shortLabel} へ生成リクエスト送信中${useStream ? '（ストリーミング）' : ''} (1/${maxAttempts})...`
        : `🩹 エラーを検出したため自動修復リクエスト送信中 (${attempt}/${maxAttempts})...`,
      attempt,
      maxAttempts
    );

    let rawText: string;
    try {
      rawText = await callByokProvider(config, currentPrompt, {
        signal,
        fetchImpl,
        enforceJson: config.enforceJson !== false,
        history: attempt === 1 ? conversationHistory : undefined,
        images: attempt === 1 ? images : undefined,
        stream: useStream,
        onStreamDelta: useStream
          ? (_delta, _acc, stats) => {
              onStreamProgress?.(stats, attempt, maxAttempts);
            }
          : undefined,
      });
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
        playtest: lastPlaytest,
        error: msg,
        attempts: attempt,
        history,
      };
    }

    lastRawText = rawText;
    const playtestLabel =
      config.enableRuntimePlaytest !== false
        ? `＋${clampPlaytestFrames(config.playtestFrames)}f実動作テスト`
        : '';
    onProgress?.(
      `🔍 応答を検証中（Pyodide AST 安全ゲート${playtestLabel}） (${attempt}/${maxAttempts})...`,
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
        playtest: outcome.playtest,
        attempts: attempt,
        history,
      };
    }

    lastError = outcome.error;
    lastDiagnostics = outcome.diagnostics;
    lastScopedViolations = outcome.scopedViolations;
    lastPlaytest = outcome.playtest;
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
    playtest: lastPlaytest,
    error: `自動修復を ${maxAttempts} 回試行しましたが解消できませんでした: ${lastError}`,
    attempts: maxAttempts,
    history,
  };
}

export interface BuildVisualInspectionPromptOptions {
  viewLabels?: readonly string[];
  diagnosticHints?: readonly string[];
}

/**
 * ビューポートのスクリーンショット（単一または複数アングル）をマルチモーダル AI に見せ、
 * 浮遊・埋没・暗すぎ・明るすぎ・めり込み・構図破綻を点検するプロンプトを生成する。
 */
export function buildVisualInspectionPrompt(
  sceneSummaryText: string,
  goalJa?: string,
  options: BuildVisualInspectionPromptOptions = {}
): string {
  const goalBlock = goalJa?.trim() ? `\n## 意図したゲーム内容\n${goalJa.trim()}\n` : '';
  const viewBlock =
    options.viewLabels && options.viewLabels.length > 1
      ? `\n## 添付スクリーンショット（順番通り）\n${options.viewLabels.map((l, i) => `- 画像${i + 1}: ${l}`).join('\n')}\n`
      : '';
  const diagBlock =
    options.diagnosticHints && options.diagnosticHints.length > 0
      ? `\n## 静的診断で注目している箇所（3D→2D 照合ヒント）\n${options.diagnosticHints.map((h) => `- ${h}`).join('\n')}\n`
      : '';
  return [
    'あなたは 3D ゲームエンジン（Clarity Engine）のビジュアル QA 審査員です。',
    '添付された 3D ビューポートのスクリーンショットと現在のシーン構成を確認し、見た目の明確な破綻がないか診断してください。',
    goalBlock,
    viewBlock,
    diagBlock,
    '## 点検項目（重要度順）',
    '1. floating: キャラクター・敵・建物・木・岩などが地面や足場から不自然に宙に浮いている（意図的な浮遊コインや空島は除く）。',
    '2. buried: プレイヤー・敵・建物・コインが地面や地形に半分以上埋まっている・沈んでいる。',
    '3. too_dark: 画面全体や主要オブジェクトが暗すぎて輪郭・足場が判別できない。',
    '4. too_bright: 白飛び・露出過多・発光過多で細部が潰れている。',
    '5. clipping: 大きなオブジェクト同士が不自然に重なり・めり込んでいる。',
    '6. framing: プレイヤーや主要ステージがカメラ外・障害物の裏に隠れて見えない。',
    '',
    '## 現在のシーン構成（参考）',
    sceneSummaryText.slice(0, 3200),
    '',
    '## 出力形式（JSON オブジェクトのみ・説明文やコードフェンス禁止）',
    '{',
    '  "ok": true または false,',
    '  "score": 0〜100 の整数,',
    '  "summaryJa": "見た目の総合評価を日本語で1〜2文",',
    '  "issues": [',
    '    {',
    '      "category": "floating" | "buried" | "too_dark" | "too_bright" | "clipping" | "framing" | "other",',
    '      "severity": "error" | "warning",',
    '      "entityHint": "問題のあるエンティティ名やID（分かれば）",',
    '      "messageJa": "どの見た目がどう破綻しているか",',
    '      "suggestedFixJa": "y座標・スケール・環境光/空プリセット等の具体的な修正案"',
    '    }',
    '  ]',
    '}',
    '',
    '判定ルール: 明確な破綻（severity: "error"）が 1 件以上あるか score < 65 の場合のみ ok: false にしてください。軽微な改善提案だけなら severity: "warning" かつ ok: true にしてください。',
  ].join('\n');
}

const VALID_VISUAL_CATEGORIES = new Set<VisualInspectionCategory>([
  'floating',
  'buried',
  'too_dark',
  'too_bright',
  'clipping',
  'framing',
  'other',
]);

function extractJsonObjectString(raw: string): string | null {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  return candidate.slice(start, end + 1);
}

export function parseVisualInspectionResponse(
  rawText: string,
  screenshotDataUrl: string,
  providerLabel?: string
): VisualInspectionResult {
  const jsonStr = extractJsonObjectString(rawText);
  if (!jsonStr) {
    return {
      ok: true,
      score: 75,
      summaryJa: '視覚診断の JSON 解析をスキップしました（応答形式が非標準）。',
      issues: [],
      screenshotDataUrl,
      rawResponse: rawText,
      providerLabel,
    };
  }
  try {
    const parsed = JSON.parse(jsonStr) as {
      ok?: unknown;
      score?: unknown;
      summaryJa?: unknown;
      issues?: unknown;
    };
    const rawScore = typeof parsed.score === 'number' && Number.isFinite(parsed.score)
      ? Math.max(0, Math.min(100, Math.round(parsed.score)))
      : 80;
    const rawIssues = Array.isArray(parsed.issues) ? parsed.issues : [];
    const issues: VisualInspectionIssue[] = [];
    for (const item of rawIssues) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const catRaw = typeof obj.category === 'string' ? obj.category.trim() : 'other';
      const category: VisualInspectionCategory = VALID_VISUAL_CATEGORIES.has(
        catRaw as VisualInspectionCategory
      )
        ? (catRaw as VisualInspectionCategory)
        : 'other';
      const severity: 'error' | 'warning' = obj.severity === 'error' ? 'error' : 'warning';
      const messageJa =
        typeof obj.messageJa === 'string' && obj.messageJa.trim()
          ? obj.messageJa.trim()
          : '見た目の調整が必要です。';
      const suggestedFixJa =
        typeof obj.suggestedFixJa === 'string' && obj.suggestedFixJa.trim()
          ? obj.suggestedFixJa.trim()
          : '位置(y)やライト・サイズを調整してください。';
      const entityHint =
        typeof obj.entityHint === 'string' && obj.entityHint.trim()
          ? obj.entityHint.trim()
          : undefined;
      issues.push({
        category,
        severity,
        ...(entityHint ? { entityHint } : {}),
        messageJa,
        suggestedFixJa,
      });
    }
    const hasError = issues.some((i) => i.severity === 'error');
    const ok = hasError
      ? false
      : typeof parsed.ok === 'boolean'
        ? parsed.ok
        : rawScore >= 65;
    const summaryJa =
      typeof parsed.summaryJa === 'string' && parsed.summaryJa.trim()
        ? parsed.summaryJa.trim()
        : ok
          ? `視覚チェック合格（${rawScore}点）`
          : `見た目の破綻を ${issues.length} 件検出（${rawScore}点）`;
    return {
      ok,
      score: rawScore,
      summaryJa,
      issues,
      screenshotDataUrl,
      rawResponse: rawText,
      providerLabel,
    };
  } catch {
    return {
      ok: true,
      score: 75,
      summaryJa: '視覚診断の JSON 解析に失敗したため現状を維持しました。',
      issues: [],
      screenshotDataUrl,
      rawResponse: rawText,
      providerLabel,
    };
  }
}

export interface InspectViewportScreenshotParams {
  config: AIByokConfig;
  screenshotDataUrl: string;
  additionalScreenshots?: ReadonlyArray<{ label: string; dataUrl: string }>;
  diagnosticHints?: readonly string[];
  sceneSummary: string;
  goalJa?: string;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}

/**
 * ビューポート画像（メイン＋任意マルチアングル）をマルチモーダル AI（Gemini / OpenAI / Claude / 互換）へ送り、
 * 見た目の破綻（浮遊・埋没・暗すぎ・白飛び・めり込み・構図）を検査する。
 */
export async function inspectViewportScreenshotWithByok(
  params: InspectViewportScreenshotParams
): Promise<VisualInspectionResult> {
  const {
    config,
    screenshotDataUrl,
    additionalScreenshots,
    diagnosticHints,
    sceneSummary,
    goalJa,
    signal,
    fetchImpl,
  } = params;
  const extra = (additionalScreenshots ?? []).filter((s) => Boolean(s.dataUrl));
  const viewLabels =
    extra.length > 0
      ? ['メイン視点（現在カメラ）', ...extra.map((s) => s.label)]
      : undefined;
  const prompt = buildVisualInspectionPrompt(sceneSummary, goalJa, {
    viewLabels,
    diagnosticHints,
  });
  const meta = AI_BYOK_PROVIDERS[config.provider];
  const raw = await callByokProvider(config, prompt, {
    signal,
    fetchImpl,
    enforceJson: config.enforceJson !== false,
    maxOutputTokens: 900,
    images: [
      { dataUrl: screenshotDataUrl },
      ...extra.map((s) => ({ dataUrl: s.dataUrl })),
    ],
    stream: false,
  });
  return parseVisualInspectionResponse(raw, screenshotDataUrl, `${meta.shortLabel} / ${config.model}`);
}

/**
 * 視覚チェックで検出された見た目の破綻を直すためのバッチパッチ修復プロンプトを生成する。
 * Clarity Engine 実スキーマ（transform / environment.skyPreset / ambientIntensity 等）に完全準拠。
 */
export function buildVisualRepairPrompt(
  inspection: VisualInspectionResult,
  currentSummary: string,
  goalJa?: string,
  diagnosticHints?: readonly string[]
): string {
  const issueLines = inspection.issues.map((issue, i) => {
    const label = VISUAL_CATEGORY_LABEL_JA[issue.category] ?? issue.category;
    const hint = issue.entityHint ? ` [対象: ${issue.entityHint}]` : '';
    return `${i + 1}. (${issue.severity.toUpperCase()} / ${label})${hint} ${issue.messageJa}\n   → 修正方針: ${issue.suggestedFixJa}`;
  });

  return [
    '添付の 3D ビューポートスクリーンショットを視覚チェックした結果、以下の見た目の破綻が検出されました。',
    '既存のゲームロジックや Python スクリプトを壊さずに、見た目（transform 座標/サイズ・環境光/空プリセットなど）を修復する差分パッチ `{ "ops": [...] }` の JSON オブジェクトのみを出力してください。',
    goalJa?.trim() ? `\n## 元のゲーム目標\n${goalJa.trim()}` : '',
    diagnosticHints && diagnosticHints.length > 0
      ? `\n## 静的診断・対象座標ヒント\n${diagnosticHints.map((h) => `- ${h}`).join('\n')}`
      : '',
    `\n## 視覚チェック結果（スコア: ${inspection.score}/100）\n${inspection.summaryJa}`,
    issueLines.length > 0 ? `\n## 修復すべき視覚エラー一覧\n${issueLines.join('\n')}` : '',
    '\n## 使える主な修復 op（厳密なキー名）',
    '- `{ "op": "update_entity", "id": "<entityId>", "patch": { "transform": { "x": 0, "y": 1, "z": 0, "scaleX": 1, "scaleY": 1, "scaleZ": 1, "rotationY": 0 } } }`',
    '- `{ "op": "set_environment", "environment": { "skyPreset": "none" | "morning" | "day" | "sunset" | "night", "ambientIntensity": 1.1, "fogEnabled": true, "fogNear": 40, "fogFar": 220 } }`',
    '\n## 現在のシーン構成',
    currentSummary.slice(0, 4000),
    '\n説明文やコードフェンスは出力せず、有効な `{ "ops": [...] }` JSON オブジェクトのみを返してください。',
  ]
    .filter(Boolean)
    .join('\n');
}
