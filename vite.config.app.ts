import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const procEnv = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
const tempRoot = procEnv?.TEMP || procEnv?.TMP || procEnv?.TMPDIR;

/**
 * Clarity Studio / Clarity Player（Web アプリ / Tauri EXE 向け）の Vite ビルド設定。
 * npm ライブラリ用ビルド（vite.config.ts -> dist/）とは明確に分離している。
 */
export default defineConfig({
  base: './',
  plugins: [react()],
  ...(tempRoot ? { cacheDir: `${tempRoot}/clarity-engine-app-vite-cache` } : {}),
  build: {
    outDir: 'dist-app',
    emptyOutDir: true,
  },
});
