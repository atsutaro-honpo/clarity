/**
 * dist-app/index.html に任意の ProjectJSON を <script id="blocka-project" type="application/json">
 * として安全に注入し、Tauri 向け Play 専用ビルド用ディレクトリを整えるスクリプト。
 *
 * 使い方:
 *   node scripts/build-player-app.mjs --project path/to/game.json --title "My Game"
 */
import fs from 'node:fs';
import path from 'node:path';

function parseArgs(argv) {
  const opts = {
    project: '',
    title: 'Clarity Game',
    html: path.resolve('dist-app', 'index.html'),
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--project' && argv[i + 1]) {
      opts.project = argv[++i];
    } else if (a === '--title' && argv[i + 1]) {
      opts.title = argv[++i];
    } else if (a === '--html' && argv[i + 1]) {
      opts.html = path.resolve(argv[++i]);
    }
  }
  return opts;
}

const opts = parseArgs(process.argv.slice(2));
if (!opts.project) {
  console.error('Error: --project <path-to-project.json> is required.');
  process.exit(1);
}

const projectPath = path.resolve(opts.project);
if (!fs.existsSync(projectPath)) {
  console.error(`Error: project JSON not found: ${projectPath}`);
  process.exit(1);
}
if (!fs.existsSync(opts.html)) {
  console.error(`Error: built HTML not found: ${opts.html} (run "npm run build:app" first)`);
  process.exit(1);
}

const rawJson = fs.readFileSync(projectPath, 'utf8');
let parsed;
try {
  parsed = JSON.parse(rawJson);
} catch (err) {
  console.error(`Error: invalid JSON in ${projectPath}: ${err.message}`);
  process.exit(1);
}

// </script> 抜け出し防止の XSS エスケープ
const safeJson = JSON.stringify(parsed).replace(/</g, '\\u003c');
const safeTitle = String(opts.title).replace(/[<>&"]/g, '');

let html = fs.readFileSync(opts.html, 'utf8');

// 既存の埋め込みタグがあれば置換、なければ </body> 直前へ挿入
const tag = `<script id="blocka-project" type="application/json">${safeJson}</script>`;
const existingTagRe = /<script\s+id="blocka-project"\s+type="application\/json">[\s\S]*?<\/script>/i;
if (existingTagRe.test(html)) {
  html = html.replace(existingTagRe, () => tag);
} else if (html.includes('</body>')) {
  html = html.replace('</body>', `  ${tag}\n  </body>`);
} else {
  html += `\n${tag}\n`;
}

if (/<title>[\s\S]*?<\/title>/i.test(html)) {
  html = html.replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${safeTitle} - Powered by Clarity Engine</title>`);
}

fs.writeFileSync(opts.html, html, 'utf8');
console.log(`Injected "${safeTitle}" (${safeJson.length} bytes) into ${opts.html}`);
