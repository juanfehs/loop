import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import './index.css';
import { App } from './app/App';
import { listenInstall } from './app/install';
import { initSim } from './app/sim';
import { start } from './app/start';

initSim();
listenInstall();

void start(
  createRoot(document.getElementById('root')!),
  <StrictMode>
    <App />
  </StrictMode>,
);
