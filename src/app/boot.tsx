import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { start } from './start';

/** Se carga cuando el idioma ya está listo: los textos de cada archivo se leen al abrirlo. */
export function boot() {
  void start(
    createRoot(document.getElementById('root')!),
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
