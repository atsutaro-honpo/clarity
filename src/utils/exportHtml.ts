/**
 * 単一ソース（src/engine/ の実ランタイム）方式でスタンドアロン HTML5 ゲームファイルを生成するオプション。
 */
export interface StandaloneHtmlOptions {
  /** 本番 Player バンドル URL（例: './assets/player.js' / CDN URL）。指定時は外部 module として読み込む。 */
  playerBundleUrl?: string;
  /** 同一 HTML 内に埋め込む単一ソース Player JS コード。指定時は外部サーバー不要で動作する。 */
  inlineEngineJs?: string;
  /** Pyodide (CPython 3.14 Wasm) アセット配置ディレクトリ URL（既定: './pyodide/'）。 */
  pyodideIndexURL?: string;
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * 現在の ProjectJSON を `<script id="blocka-project" type="application/json">` に埋め込んだ、
 * 単一ソース（Web Editor / #play=gz... 共有URL / Tauri EXE 共通）の HTML ファイルを生成する。
 *
 * - `inlineEngineJs` 指定時: 同一 HTML 内に実エンジンバンドルを埋め込んで単体起動する。
 * - `playerBundleUrl` 指定時: 指定 URL の Clarity Player（`src/App.tsx` 等）が
 *   `#blocka-project` を自動検出し、Play 専用フルスクリーンモードで起動する。
 * - 未指定時: 重複した簡易エンジンを持たず、`#blocka-project` 埋め込み済みの
 *   ポータブル HTML パッケージ（JSON 抽出ボタン・起動案内付き）として出力する。
 */
export function buildStandaloneGameHtml(
  projectJsonText: string,
  title = 'Clarity Game',
  options: StandaloneHtmlOptions = {}
): string {
  // </script> 抜け出し防止のため安全にエスケープ
  const safeJson = projectJsonText.replace(/</g, '\\u003c');
  const safeTitle = title.replace(/[<>&"]/g, '');
  const pyodideIndexURL = options.pyodideIndexURL ?? './pyodide/';
  const safeConfig = JSON.stringify({
    mode: 'play-only',
    title: safeTitle,
    pyodideIndexURL,
  }).replace(/</g, '\\u003c');

  const safeInlineJs = options.inlineEngineJs
    ? options.inlineEngineJs.replace(/<\/script/gi, '<\\/script')
    : null;
  const safeBundleUrl = options.playerBundleUrl
    ? escapeHtmlAttr(options.playerBundleUrl)
    : null;

  const hasRuntimeBundle = Boolean(safeInlineJs || safeBundleUrl);

  const loaderMarkup = safeInlineJs
    ? `  <script type="module">\n${safeInlineJs}\n  </script>`
    : safeBundleUrl
      ? `  <script type="module" src="${safeBundleUrl}"></script>`
      : `  <script type="module">
    const el = document.getElementById('blocka-project');
    const summaryEl = document.getElementById('cp-summary');
    const downloadBtn = document.getElementById('cp-download-json');
    try {
      const rawText = el?.textContent ?? '{}';
      const parsed = JSON.parse(rawText);
      const isProject = parsed && parsed.format === 'blocka-project' && Array.isArray(parsed.levels);
      const levelCount = isProject ? parsed.levels.length : 1;
      const entityCount = isProject
        ? parsed.levels.reduce((sum, lvl) => sum + ((lvl.scene && Array.isArray(lvl.scene.entities)) ? lvl.scene.entities.length : 0), 0)
        : (Array.isArray(parsed.entities) ? parsed.entities.length : 0);
      if (summaryEl) {
        summaryEl.textContent = '収録データ: ' + levelCount + ' ステージ / ' + entityCount + ' エンティティ（Clarity Project JSON 埋め込み済み）';
      }
      if (downloadBtn) {
        downloadBtn.addEventListener('click', () => {
          const blob = new Blob([rawText], { type: 'application/json;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'clarity-project.json';
          a.click();
          URL.revokeObjectURL(url);
        });
      }
    } catch (err) {
      if (summaryEl) {
        summaryEl.textContent = 'プロジェクトデータの解析に失敗しました: ' + String(err);
      }
    }
  </script>`;

  const fallbackMarkup = hasRuntimeBundle
    ? ''
    : `  <main id="clarity-player-fallback">
    <div class="card">
      <div class="badge">Clarity Engine · Single-Source Package</div>
      <h1>${safeTitle}</h1>
      <p id="cp-summary">プロジェクトデータを読み込み中...</p>
      <p class="desc">
        この HTML は旧来の簡易エンジンを持たず、Web エディタ / <code>#play=gz...</code> 共有 URL / Tauri EXE と同一の
        <strong>Clarity Engine 実ランタイム</strong>（Pyodide Python 3.14・Rapier3D・全 23 種 Behavior・シェーダー対応）で再生する単一ソース形式です。
      </p>
      <ul>
        <li>ブラウザですぐに遊ぶ: エディタの <strong>Share Play URL</strong> をご利用ください。</li>
        <li>EXE として配布する: <code>docs/TAURI_PACKAGING.md</code> の手順で Clarity Player にこのファイルを注入します。</li>
      </ul>
      <div class="actions">
        <button id="cp-download-json" type="button">埋め込み JSON を保存 (.json)</button>
      </div>
    </div>
  </main>\n`;

  const fallbackStyles = hasRuntimeBundle
    ? ''
    : `
    #clarity-player-fallback { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; padding: 24px; background: radial-gradient(circle at top, #172554 0%, #0f1117 65%); }
    #clarity-player-fallback .card { max-width: 560px; width: 100%; background: rgba(15, 23, 42, 0.92); border: 1px solid rgba(56, 189, 248, 0.35); border-radius: 14px; padding: 28px; box-shadow: 0 20px 50px rgba(0, 0, 0, 0.45); }
    #clarity-player-fallback .badge { display: inline-block; font-size: 11px; font-weight: 700; color: #38bdf8; background: rgba(56, 189, 248, 0.14); border: 1px solid rgba(56, 189, 248, 0.35); border-radius: 999px; padding: 4px 10px; margin-bottom: 12px; }
    #clarity-player-fallback h1 { margin: 0 0 10px; font-size: 24px; }
    #clarity-player-fallback p { margin: 0 0 12px; font-size: 14px; line-height: 1.6; color: #cbd5e1; }
    #clarity-player-fallback .desc { color: #94a3b8; font-size: 13px; }
    #clarity-player-fallback ul { margin: 0 0 18px; padding-left: 20px; color: #cbd5e1; font-size: 13px; line-height: 1.6; }
    #clarity-player-fallback code { background: #1e293b; color: #7dd3fc; padding: 1px 5px; border-radius: 4px; font-size: 12px; }
    #clarity-player-fallback .actions { display: flex; gap: 10px; }
    #clarity-player-fallback button { padding: 9px 18px; border-radius: 8px; border: 1px solid #38bdf8; background: #0284c7; color: #fff; font-size: 13px; font-weight: 700; cursor: pointer; }`;

  return `<!doctype html>
<html lang="ja">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle} - Powered by Clarity Engine</title>
  <style>
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #0f1117; color: #f8fafc; font-family: system-ui, -apple-system, sans-serif; }
    #root { width: 100%; height: 100%; }${fallbackStyles}
  </style>
</head>
<body>
  <div id="root"></div>
${fallbackMarkup}  <script id="blocka-project" type="application/json">${safeJson}</script>
  <script>window.__CLARITY_PLAYER_CONFIG__ = ${safeConfig};</script>
${loaderMarkup}
</body>
</html>`;
}

export function downloadStandaloneGameHtml(
  projectJsonText: string,
  filename = 'clarity-game.html',
  options?: StandaloneHtmlOptions
): void {
  const html = buildStandaloneGameHtml(projectJsonText, filename.replace(/\.html$/i, ''), options);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
