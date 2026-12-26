import { execSync } from 'node:child_process';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const procEnv = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
const tempRoot = procEnv?.TEMP || procEnv?.TMP || procEnv?.TMPDIR;

function resolveBuildSha(): string {
  const ghSha = procEnv?.GITHUB_SHA?.trim();
  if (ghSha && ghSha.length >= 7) {
    return ghSha.slice(0, 7);
  }
  try {
    const gitSha = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
    if (gitSha) return gitSha;
  } catch {
    // ignore when git is unavailable
  }
  return 'dev';
}

const BUILD_SHA = resolveBuildSha();

/**
 * Clarity Studio / Clarity Player（Web アプリ / Tauri EXE 向け）の Vite ビルド設定。
 * npm ライブラリ用ビルド（vite.config.ts -> dist/）とは明確に分離している。
 * 肥大化対策として主要ライブラリ・旧チュートリアル群を manualChunks で分離する。
 */
export default defineConfig({
  base: './',
  plugins: [react()],
  define: {
    __CLARITY_BUILD_SHA__: JSON.stringify(BUILD_SHA),
  },
  ...(tempRoot ? { cacheDir: `${tempRoot}/clarity-engine-app-vite-cache` } : {}),
  build: {
    outDir: 'dist-app',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) {
            return 'three-vendor';
          }
          if (id.includes('node_modules/@dimforge/rapier3d')) {
            return 'rapier-vendor';
          }
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
            return 'react-vendor';
          }
          if (id.includes('node_modules/pyodide')) {
            return 'pyodide-vendor';
          }
          return undefined;
        },
      },
    },
  },
});
