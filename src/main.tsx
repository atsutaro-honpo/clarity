import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { CLARITY_BUILD_SHA } from './utils/buildInfo';

document.documentElement.dataset.clarityBuild = CLARITY_BUILD_SHA;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
