#!/usr/bin/env node
/**
 * Clarity Engine — 実 AI モデル品質ベンチマーク CLI
 *
 * 固定プロンプト群（e2e/evals/live-prompts.json）を実際の AI モデルへ送信し、
 * 合格率・初回合格率・平均自動修復回数・応答時間・推定コスト（USD）を比較計測する。
 *
 * 事前準備:
 *   npm run build
 *
 * 実行例:
 *   # API 呼び出しなしのドライラン（プロンプト見積り・コスト試算の確認）
 *   npm run benchmark:ai -- --dry-run
 *
 *   # 環境変数のキーに応じて自動検出したモデルを比較実行
 *   GEMINI_API_KEY=... OPENAI_API_KEY=... npm run benchmark:ai
 *
 *   # 明示的にモデル比較 & JSON レポート保存
 *   GEMINI_API_KEY=... ANTHROPIC_API_KEY=... npm run benchmark:ai -- \
 *     --models gemini:gemini-2.5-flash,anthropic:claude-sonnet-4-20250514 \
 *     --max-repairs 2 --playtest-frames 90 --out benchmark-report.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import {
  autoFixSceneIssues,
  buildAISelfRepairPrompt,
  buildWebAIBuilderPrompt,
  diagnoseSceneAsync,
  extractAIJsonPayload,
  preloadPythonRuntime,
  verifySceneRuntimePlaytest,
} from '../dist/index.mjs';

const JSON_ONLY_SYSTEM_PROMPT =
  'You are a Clarity Engine game generator. Respond ONLY with a single valid JSON object. Do not include explanatory text or markdown code fences.';

function printHelp() {
  console.log(`Clarity Engine — 実 AI モデル品質ベンチマーク CLI

使い方:
  npm run benchmark:ai -- [options]

オプション:
  --models <list>         比較モデルをカンマ区切り指定 (例: gemini:gemini-2.5-flash,openai:gpt-4o-mini,anthropic:claude-sonnet-4-20250514)
  --prompts <path>        固定プロンプト定義 JSON パス (既定: e2e/evals/live-prompts.json)
  --case <id>             特定ケース ID のみ実行
  --max-repairs <0-3>     最大自動修復回数 (既定: 2)
  --playtest-frames <n>   自動プレイ検証フレーム数 60〜180 (既定: 90)
  --dry-run               API を呼ばずにプロンプト構築・トークン/コスト見積りのみ検証
  --json                  JSON 形式で標準出力へ結果を表示
  --out <path>            JSON レポートを指定パスへ保存
  --help                  このヘルプを表示

環境変数（自動検出 & 認証に使用）:
  GEMINI_API_KEY          Google Gemini API キー
  OPENAI_API_KEY          OpenAI API キー
  ANTHROPIC_API_KEY       Anthropic Claude API キー
  OLLAMA_BASE_URL         OpenAI 互換エンドポイント URL (例: http://127.0.0.1:11434/v1/chat/completions)
  OLLAMA_MODEL            OpenAI 互換モデル名 (既定: qwen2.5-coder:14b)
  OLLAMA_API_KEY          OpenAI 互換 API キー（任意）
`);
}

function parseArgs(argv) {
  const opts = {
    models: null,
    promptsPath: 'e2e/evals/live-prompts.json',
    caseId: null,
    maxRepairs: 2,
    playtestFrames: 90,
    dryRun: false,
    json: false,
    outPath: null,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') {
      opts.help = true;
    } else if (a === '--models' && argv[i + 1]) {
      opts.models = argv[++i];
    } else if (a === '--prompts' && argv[i + 1]) {
      opts.promptsPath = argv[++i];
    } else if (a === '--case' && argv[i + 1]) {
      opts.caseId = argv[++i];
    } else if (a === '--max-repairs' && argv[i + 1]) {
      opts.maxRepairs = Math.max(0, Math.min(3, Math.round(Number(argv[++i]))));
    } else if (a === '--playtest-frames' && argv[i + 1]) {
      opts.playtestFrames = Math.max(60, Math.min(180, Math.round(Number(argv[++i]))));
    } else if (a === '--dry-run') {
      opts.dryRun = true;
    } else if (a === '--json') {
      opts.json = true;
    } else if (a === '--out' && argv[i + 1]) {
      opts.outPath = argv[++i];
    }
  }
  return opts;
}

function estimateTokens(text) {
  if (!text) return 0;
  let cjk = 0;
  let other = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if ((c >= 0x3000 && c <= 0x9fff) || (c >= 0xf900 && c <= 0xfaff) || (c >= 0xff00 && c <= 0xffef)) {
      cjk++;
    } else {
      other++;
    }
  }
  return Math.max(1, Math.ceil(cjk * 0.85 + other * 0.27));
}

function getModelUsdPerMillion(provider, model) {
  if (provider === 'openai_compatible') {
    return { input: 0, output: 0 };
  }
  const m = String(model).trim().toLowerCase();
  if (provider === 'gemini') {
    if (m.includes('pro')) return { input: 1.25, output: 10.0 };
    return { input: 0.3, output: 2.5 };
  }
  if (provider === 'openai') {
    if (m.includes('4o-mini')) return { input: 0.15, output: 0.6 };
    if (m.includes('o4-mini') || m.includes('o3-mini')) return { input: 1.1, output: 4.4 };
    return { input: 2.5, output: 10.0 };
  }
  if (m.includes('haiku')) return { input: 0.8, output: 4.0 };
  return { input: 3.0, output: 15.0 };
}

function computeCostUsd(provider, model, inputTokens, outputTokens) {
  const rates = getModelUsdPerMillion(provider, model);
  return (inputTokens / 1_000_000) * rates.input + (outputTokens / 1_000_000) * rates.output;
}

function isReasoningModel(model) {
  return /^(o[134](-|$)|gpt-5)/.test(String(model).trim().toLowerCase());
}

function resolveModelTargets(modelsArg, dryRun) {
  const targets = [];
  if (modelsArg) {
    for (const rawEntry of modelsArg.split(',')) {
      const entry = rawEntry.trim();
      if (!entry) continue;
      const idx = entry.indexOf(':');
      if (idx === -1) {
        throw new Error(`Invalid model spec "${entry}". Use "<provider>:<model>", e.g. gemini:gemini-2.5-flash`);
      }
      const provider = entry.slice(0, idx).trim();
      const model = entry.slice(idx + 1).trim();
      if (!['gemini', 'openai', 'anthropic', 'openai_compatible'].includes(provider)) {
        throw new Error(`Unsupported provider "${provider}" in "${entry}"`);
      }
      targets.push(attachCredentials({ provider, model }));
    }
    return targets;
  }

  if (process.env.GEMINI_API_KEY) {
    targets.push(attachCredentials({ provider: 'gemini', model: process.env.GEMINI_MODEL || 'gemini-2.5-flash' }));
  }
  if (process.env.OPENAI_API_KEY) {
    targets.push(attachCredentials({ provider: 'openai', model: process.env.OPENAI_MODEL || 'gpt-4o-mini' }));
  }
  if (process.env.ANTHROPIC_API_KEY) {
    targets.push(
      attachCredentials({
        provider: 'anthropic',
        model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-20250514',
      })
    );
  }
  if (process.env.OLLAMA_BASE_URL) {
    targets.push(
      attachCredentials({
        provider: 'openai_compatible',
        model: process.env.OLLAMA_MODEL || 'qwen2.5-coder:14b',
      })
    );
  }

  if (targets.length === 0 && dryRun) {
    return [
      { provider: 'gemini', model: 'gemini-2.5-flash', apiKey: '', baseUrl: '' },
      { provider: 'openai', model: 'gpt-4o-mini', apiKey: '', baseUrl: '' },
      { provider: 'anthropic', model: 'claude-sonnet-4-20250514', apiKey: '', baseUrl: '' },
    ];
  }
  return targets;
}

function attachCredentials(target) {
  if (target.provider === 'gemini') {
    return { ...target, apiKey: process.env.GEMINI_API_KEY || '', baseUrl: '' };
  }
  if (target.provider === 'openai') {
    return { ...target, apiKey: process.env.OPENAI_API_KEY || '', baseUrl: '' };
  }
  if (target.provider === 'anthropic') {
    return { ...target, apiKey: process.env.ANTHROPIC_API_KEY || '', baseUrl: '' };
  }
  return {
    ...target,
    apiKey: process.env.OLLAMA_API_KEY || '',
    baseUrl: process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434/v1/chat/completions',
  };
}

async function callLiveModel(target, prompt) {
  const t0 = performance.now();
  let url = '';
  let headers = { 'Content-Type': 'application/json' };
  let body = {};

  if (target.provider === 'gemini') {
    if (!target.apiKey) throw new Error('GEMINI_API_KEY が未設定です');
    url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(target.model)}:generateContent?key=${encodeURIComponent(target.apiKey)}`;
    body = {
      systemInstruction: { parts: [{ text: JSON_ONLY_SYSTEM_PROMPT }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.3,
        responseMimeType: 'application/json',
      },
    };
  } else if (target.provider === 'openai' || target.provider === 'openai_compatible') {
    if (target.provider === 'openai' && !target.apiKey) {
      throw new Error('OPENAI_API_KEY が未設定です');
    }
    url =
      target.provider === 'openai'
        ? 'https://api.openai.com/v1/chat/completions'
        : target.baseUrl || 'http://127.0.0.1:11434/v1/chat/completions';
    if (target.apiKey) {
      headers.Authorization = `Bearer ${target.apiKey}`;
    }
    body = {
      model: target.model,
      messages: [
        { role: 'system', content: JSON_ONLY_SYSTEM_PROMPT },
        { role: 'user', content: prompt },
      ],
      response_format: { type: 'json_object' },
      ...(!isReasoningModel(target.model) ? { temperature: 0.3 } : {}),
    };
  } else {
    if (!target.apiKey) throw new Error('ANTHROPIC_API_KEY が未設定です');
    url = 'https://api.anthropic.com/v1/messages';
    headers = {
      'Content-Type': 'application/json',
      'x-api-key': target.apiKey,
      'anthropic-version': '2023-06-01',
    };
    body = {
      model: target.model,
      max_tokens: 8192,
      temperature: 0.3,
      system: JSON_ONLY_SYSTEM_PROMPT,
      messages: [{ role: 'user', content: prompt }],
    };
  }

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  const latencyMs = Math.round(performance.now() - t0);
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status}: ${errText.slice(0, 220)}`);
  }

  const json = await res.json();
  let text = '';
  let inputTokens = estimateTokens(prompt);
  let outputTokens = 0;

  if (target.provider === 'gemini') {
    const parts = json?.candidates?.[0]?.content?.parts;
    if (Array.isArray(parts)) {
      text = parts.map((p) => (typeof p?.text === 'string' ? p.text : '')).join('\n');
    }
    if (typeof json?.usageMetadata?.promptTokenCount === 'number') {
      inputTokens = json.usageMetadata.promptTokenCount;
    }
    if (typeof json?.usageMetadata?.candidatesTokenCount === 'number') {
      outputTokens = json.usageMetadata.candidatesTokenCount;
    }
  } else if (target.provider === 'anthropic') {
    if (Array.isArray(json?.content)) {
      text = json.content
        .map((b) => (b?.type === 'text' && typeof b?.text === 'string' ? b.text : ''))
        .join('\n');
    }
    if (typeof json?.usage?.input_tokens === 'number') {
      inputTokens = json.usage.input_tokens;
    }
    if (typeof json?.usage?.output_tokens === 'number') {
      outputTokens = json.usage.output_tokens;
    }
  } else {
    const content = json?.choices?.[0]?.message?.content;
    text = typeof content === 'string' ? content : '';
    if (typeof json?.usage?.prompt_tokens === 'number') {
      inputTokens = json.usage.prompt_tokens;
    }
    if (typeof json?.usage?.completion_tokens === 'number') {
      outputTokens = json.usage.completion_tokens;
    }
  }

  if (outputTokens <= 0) {
    outputTokens = estimateTokens(text);
  }
  return { text, latencyMs, inputTokens, outputTokens };
}

function checkPromptCriteria(scene, criteria) {
  const failures = [];
  const entities = Array.isArray(scene?.entities) ? scene.entities : [];
  if (criteria.minEntities && entities.length < criteria.minEntities) {
    failures.push(`エンティティ数不足 (${entities.length} < ${criteria.minEntities})`);
  }
  if (criteria.requirePlayer) {
    const hasPlayer = entities.some((e) => e.tag === 'player' || e.components?.playerControl);
    if (!hasPlayer) failures.push('player エンティティが見つかりません');
  }
  if (criteria.requireGoal) {
    const hasGoal = entities.some((e) => e.tag === 'goal' || e.components?.goal);
    if (!hasGoal) failures.push('goal エンティティが見つかりません');
  }
  if (criteria.requireTerrain) {
    const hasTerrain = entities.some((e) => e.renderable?.type === 'terrain3d');
    if (!hasTerrain) failures.push('terrain3d エンティティが見つかりません');
  }
  if (criteria.requirePython) {
    const hasScript = entities.some(
      (e) => e.components?.script?.enabled !== false && typeof e.components?.script?.code === 'string' && e.components.script.code.trim().length > 0
    );
    if (!hasScript) failures.push('Python スクリプト付きエンティティが見つかりません');
  }
  return failures;
}

async function runCaseForModel(target, promptCase, opts) {
  const initialPrompt = buildWebAIBuilderPrompt({
    goalJa: promptCase.promptJa,
    mode: 'new',
    includePacks: promptCase.packs || ['core'],
    jsonOnlyOutput: true,
  });

  if (opts.dryRun) {
    const estIn = estimateTokens(initialPrompt);
    const estOut = 2200;
    const estCost = computeCostUsd(target.provider, target.model, estIn, estOut);
    return {
      caseId: promptCase.id,
      title: promptCase.title,
      passed: true,
      dryRun: true,
      attempts: 0,
      repairs: 0,
      latencyMs: 0,
      inputTokens: estIn,
      outputTokens: estOut,
      estimatedCostUsd: Math.round(estCost * 100000) / 100000,
    };
  }

  const maxAttempts = 1 + opts.maxRepairs;
  let currentPrompt = initialPrompt;
  let totalLatencyMs = 0;
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let lastError = '';

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    let response;
    try {
      response = await callLiveModel(target, currentPrompt);
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      return {
        caseId: promptCase.id,
        title: promptCase.title,
        passed: false,
        attempts: attempt,
        repairs: attempt - 1,
        latencyMs: totalLatencyMs,
        inputTokens: totalInputTokens,
        outputTokens: totalOutputTokens,
        estimatedCostUsd:
          Math.round(
            computeCostUsd(target.provider, target.model, totalInputTokens, totalOutputTokens) *
              100000
          ) / 100000,
        error: lastError,
      };
    }

    totalLatencyMs += response.latencyMs;
    totalInputTokens += response.inputTokens;
    totalOutputTokens += response.outputTokens;

    const extracted = extractAIJsonPayload(response.text);
    if (!extracted.ok || extracted.payload.kind !== 'scene') {
      lastError = extracted.ok ? 'SceneJSON ではなくバッチ形式で返却されました' : extracted.error;
      if (attempt < maxAttempts) {
        currentPrompt = `${initialPrompt}\n\n前回の出力エラー: ${lastError}\n有効な SceneJSON (version: 2) の JSON オブジェクトのみを出力してください。`;
      }
      continue;
    }

    const rawScene = extracted.payload.scene;
    const autoFix = autoFixSceneIssues(rawScene);
    const scene = autoFix.scene;
    const autoFixCount = autoFix.changes.length;
    const diag = await diagnoseSceneAsync(scene, { checkPythonSafety: true });
    if (!diag.valid) {
      lastError = `静的/AST検証エラー ${diag.errors.length} 件 (${diag.errors[0]?.message ?? ''})`;
      if (attempt < maxAttempts) {
        currentPrompt = `${buildAISelfRepairPrompt({ diagnostics: diag })}\n\n前回出力抜粋:\n${response.text.slice(0, 3500)}`;
      }
      continue;
    }

    const criteriaFailures = checkPromptCriteria(scene, promptCase.criteria || {});
    if (criteriaFailures.length > 0) {
      lastError = `要件未達: ${criteriaFailures.join(' / ')}`;
      if (attempt < maxAttempts) {
        currentPrompt = `${initialPrompt}\n\n以下の要件が不足しています。必ず満たす完全な SceneJSON (version: 2) を返してください:\n- ${criteriaFailures.join('\n- ')}`;
      }
      continue;
    }

    const playtest = await verifySceneRuntimePlaytest(scene, {
      frames: opts.playtestFrames,
      playtestPlan: extracted.payload.playtestPlan,
    });
    if (!playtest.ok) {
      lastError = playtest.summaryJa;
      if (attempt < maxAttempts) {
        currentPrompt = `${buildAISelfRepairPrompt({
          diagnostics: diag,
          scriptErrors: playtest.scriptErrors,
          runtimeIssues: playtest.issues,
        })}\n\n前回出力抜粋:\n${response.text.slice(0, 3500)}`;
      }
      continue;
    }

    return {
      caseId: promptCase.id,
      title: promptCase.title,
      passed: true,
      attempts: attempt,
      repairs: attempt - 1,
      autoFixesApplied: autoFixCount,
      latencyMs: totalLatencyMs,
      inputTokens: totalInputTokens,
      outputTokens: totalOutputTokens,
      estimatedCostUsd:
        Math.round(
          computeCostUsd(target.provider, target.model, totalInputTokens, totalOutputTokens) *
            100000
        ) / 100000,
      entityCount: scene.entities.length,
      playtestFrames: playtest.framesRun,
    };
  }

  return {
    caseId: promptCase.id,
    title: promptCase.title,
    passed: false,
    attempts: maxAttempts,
    repairs: maxAttempts - 1,
    latencyMs: totalLatencyMs,
    inputTokens: totalInputTokens,
    outputTokens: totalOutputTokens,
    estimatedCostUsd:
      Math.round(
        computeCostUsd(target.provider, target.model, totalInputTokens, totalOutputTokens) * 100000
      ) / 100000,
    error: lastError,
  };
}

function summarizeModel(target, caseResults, dryRun) {
  const total = caseResults.length;
  const passed = caseResults.filter((r) => r.passed).length;
  const firstTryPassed = caseResults.filter((r) => r.passed && r.attempts === 1).length;
  const totalRepairs = caseResults.reduce((s, r) => s + r.repairs, 0);
  const totalAutoFixes = caseResults.reduce((s, r) => s + (r.autoFixesApplied ?? 0), 0);
  const totalLatencyMs = caseResults.reduce((s, r) => s + r.latencyMs, 0);
  const totalInputTokens = caseResults.reduce((s, r) => s + r.inputTokens, 0);
  const totalOutputTokens = caseResults.reduce((s, r) => s + r.outputTokens, 0);
  const totalCostUsd = caseResults.reduce((s, r) => s + r.estimatedCostUsd, 0);

  return {
    id: `${target.provider}:${target.model}`,
    provider: target.provider,
    model: target.model,
    dryRun,
    totalCases: total,
    passedCases: passed,
    passRate: total > 0 ? Math.round((passed / total) * 1000) / 10 : 0,
    firstTryPassRate: total > 0 ? Math.round((firstTryPassed / total) * 1000) / 10 : 0,
    avgRepairs: total > 0 ? Math.round((totalRepairs / total) * 100) / 100 : 0,
    totalAutoFixes,
    avgLatencyMs: total > 0 ? Math.round(totalLatencyMs / total) : 0,
    totalInputTokens,
    totalOutputTokens,
    estimatedCostUsd: Math.round(totalCostUsd * 100000) / 100000,
    avgCostPerCaseUsd: total > 0 ? Math.round((totalCostUsd / total) * 100000) / 100000 : 0,
    cases: caseResults,
  };
}

function pad(str, width) {
  const s = String(str);
  return s.length >= width ? s : s + ' '.repeat(width - s.length);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    process.exit(0);
  }

  const fullPromptsPath = path.resolve(process.cwd(), opts.promptsPath);
  const suite = JSON.parse(fs.readFileSync(fullPromptsPath, 'utf8'));
  let cases = Array.isArray(suite.cases) ? suite.cases : [];
  if (opts.caseId) {
    cases = cases.filter((c) => c.id === opts.caseId);
    if (cases.length === 0) {
      console.error(`[Clarity Live Benchmark] Case not found: "${opts.caseId}"`);
      process.exit(2);
    }
  }

  const targets = resolveModelTargets(opts.models, opts.dryRun);
  if (targets.length === 0) {
    console.error(
      '[Clarity Live Benchmark] 実行対象モデルが見つかりません。GEMINI_API_KEY / OPENAI_API_KEY / ANTHROPIC_API_KEY / OLLAMA_BASE_URL を設定するか、--dry-run で見積り確認を行ってください。'
    );
    process.exit(2);
  }

  if (!opts.dryRun) {
    await preloadPythonRuntime();
  }

  const startedAt = new Date().toISOString();
  const modelSummaries = [];

  for (const target of targets) {
    const results = [];
    for (const promptCase of cases) {
      if (!opts.json) {
        const modeTag = opts.dryRun ? '[DRY-RUN]' : '[LIVE]';
        console.log(
          `${modeTag} ${target.provider}:${target.model} -> ${promptCase.id} (${promptCase.title})...`
        );
      }
      const res = await runCaseForModel(target, promptCase, opts);
      results.push(res);
    }
    modelSummaries.push(summarizeModel(target, results, opts.dryRun));
  }

  const report = {
    suiteName: suite.suiteName || 'Clarity Real-Model AI Quality Benchmark',
    startedAt,
    completedAt: new Date().toISOString(),
    dryRun: opts.dryRun,
    maxRepairs: opts.maxRepairs,
    playtestFrames: opts.playtestFrames,
    caseCount: cases.length,
    models: modelSummaries,
  };

  if (opts.outPath) {
    const outFull = path.resolve(process.cwd(), opts.outPath);
    fs.mkdirSync(path.dirname(outFull), { recursive: true });
    fs.writeFileSync(outFull, JSON.stringify(report, null, 2), 'utf8');
  }

  if (opts.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log('');
    console.log(
      `=== ${report.suiteName} (${opts.dryRun ? 'DRY-RUN 見積り' : `${opts.playtestFrames}f 実動作テスト / 最大修復 ${opts.maxRepairs} 回`}) ===`
    );
    console.log(
      [
        pad('Model', 34),
        pad('Pass%', 9),
        pad('1stTry%', 9),
        pad('AvgRepair', 10),
        pad('AutoFix', 8),
        pad('AvgMs', 9),
        pad('EstCost(USD)', 13),
      ].join(' | ')
    );
    console.log('-'.repeat(109));
    for (const m of modelSummaries) {
      console.log(
        [
          pad(m.id, 34),
          pad(opts.dryRun ? 'dry-run' : `${m.passRate}%`, 9),
          pad(opts.dryRun ? '-' : `${m.firstTryPassRate}%`, 9),
          pad(opts.dryRun ? '-' : String(m.avgRepairs), 10),
          pad(opts.dryRun ? '-' : String(m.totalAutoFixes), 8),
          pad(opts.dryRun ? '-' : `${m.avgLatencyMs}ms`, 9),
          pad(`$${m.estimatedCostUsd.toFixed(4)}`, 13),
        ].join(' | ')
      );
    }
    if (!opts.dryRun) {
      for (const m of modelSummaries) {
        const failed = m.cases.filter((c) => !c.passed);
        if (failed.length > 0) {
          console.log(`\n  [${m.id}] 不合格詳細:`);
          for (const f of failed) {
            console.log(`    - ${f.caseId}: ${f.error}`);
          }
        }
      }
    }
    if (opts.outPath) {
      console.log(`\nレポート保存先: ${opts.outPath}`);
    }
  }
}

main().catch((err) => {
  console.error('[Clarity Live Benchmark] Fatal error:', err);
  process.exit(1);
});
