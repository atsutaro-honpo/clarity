import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const procEnv = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
const tempRoot = procEnv?.TEMP || procEnv?.TMP || procEnv?.TMPDIR;

export default defineConfig({
  plugins: [react()],
  // OneDrive 配下の node_modules/.vite は同期ロックで EPERM になることがあるため一時ディレクトリを使用
  ...(tempRoot ? { cacheDir: `${tempRoot}/blocka-game-engine-vite-cache` } : {}),
  build: {
    lib: {
      entry: 'src/engine/index.ts',
      name: 'BlockaGameEngine',
      formats: ['es', 'cjs'],
      fileName: (format) => (format === 'es' ? 'index.mjs' : 'index.cjs'),
    },
    rollupOptions: {
      external: ['three', /^three\/.*/, '@dimforge/rapier3d-compat', 'pyodide', /^pyodide\/.*/],
    },
  },
});
