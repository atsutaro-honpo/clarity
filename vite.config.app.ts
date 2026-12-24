import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const procEnv = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
const tempRoot = procEnv?.TEMP || procEnv?.TMP || procEnv?.TMPDIR;

/**
 * Clarity Studio / Clarity Player（Web アプリ / Tauri EXE 向け）の Vite ビルド設定。
 * npm ライブラリ用ビルド（vite.config.ts -> dist/）とは明確に分離している。
 * 肥大化対策として主要ライブラリ・旧チュートリアル群を manualChunks で分離する。
 */
export default defineConfig({
  base: './',
  plugins: [react()],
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
          if (id.includes('/src/games/TutorialScenes') || id.includes('/src/games/KartSampleGame')) {
            return 'legacy-samples';
          }
          return undefined;
        },
      },
    },
  },
});
