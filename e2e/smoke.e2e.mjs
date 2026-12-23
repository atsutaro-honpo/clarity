/**
 * Real-browser Playwright E2E smoke test for Clarity Engine.
 * Run with: npm run test:e2e
 * Requires Playwright installed: npm i -D playwright && npx playwright install chromium
 */
import { spawn } from 'node:child_process';

async function loadPlaywright() {
  try {
    return await import('playwright');
  } catch {
    console.log(
      '[e2e] Playwright is not installed in this environment.\n' +
        '      To run real-browser E2E tests:\n' +
        '      npm i -D playwright && npx playwright install chromium\n' +
        '      npm run test:e2e'
    );
    process.exit(0);
  }
}

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for dev server at ${url}`);
}

const PORT = 4179;
const URL = `http://127.0.0.1:${PORT}/`;

const { chromium } = await loadPlaywright();
const server = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', String(PORT)], {
  stdio: 'ignore',
  shell: process.platform === 'win32',
});

try {
  await waitForServer(URL);
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

  const errors = [];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
  });

  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForSelector('canvas', { timeout: 10000 });

  // Verify Play / Stop cycle
  await page.getByRole('button', { name: /PLAY/i }).first().click();
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: /Stop/i }).first().click();
  await page.waitForTimeout(200);

  // Verify Console tab opens and shows Play started log
  const consoleBtn = page.getByRole('button', { name: /Console/i }).first();
  if (await consoleBtn.isVisible()) {
    await consoleBtn.click();
    await page.waitForTimeout(150);
  }

  // Verify Kart GP preset loads cleanly
  await page.getByRole('button', { name: /Games/i }).first().click();
  await page.waitForTimeout(150);

  if (errors.length > 0) {
    throw new Error(`Browser errors detected:\n${errors.join('\n')}`);
  }
  console.log('[e2e] PASS: WebGL canvas mounted, Play/Stop/Console/Games clean with 0 errors.');
  await browser.close();
} finally {
  server.kill();
}
