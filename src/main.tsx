import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import {
  isPythonWorkerPlayModeEnabled,
  preloadPythonWorker,
  registerPythonWorkerFactory,
  type PythonWorkerLike,
} from './engine';

if (typeof Worker !== 'undefined') {
  registerPythonWorkerFactory(
    () =>
      new Worker(new URL('./workers/pyodide.worker.ts', import.meta.url), {
        type: 'module',
      }) as unknown as PythonWorkerLike
  );
  if (isPythonWorkerPlayModeEnabled()) {
    window.setTimeout(() => {
      void preloadPythonWorker().catch(() => {});
    }, 1200);
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
