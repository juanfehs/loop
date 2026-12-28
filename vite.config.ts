/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { i18nPlugin, lookupIn } from './scripts/i18n-babel.mjs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

const english = JSON.parse(readFileSync(new URL('./src/i18n/en.json', import.meta.url), 'utf8')) as Record<
  string,
  string
>;
const runtime = fileURLToPath(new URL('./src/i18n/t.ts', import.meta.url));

export default defineConfig({
  base: '/loop/',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    react({ babel: { plugins: [[i18nPlugin, { lookup: lookupIn(english), runtime }]] } }),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['programa_plantilla.json', 'icons/*.png', 'icons/*.svg'],
      manifest: false,
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2,png,svg,json,webmanifest,bin}'],
        // La interfaz está en español: los alfabetos que no usa no se guardan en el teléfono.
        globIgnores: ['**/inter-{cyrillic,greek,vietnamese}*', 'capturas/**'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      },
    }),
  ],
  build: { target: 'es2020', sourcemap: false },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'supabase/tests/**/*.test.ts'],
    setupFiles: ['./vitest.setup.ts'],
    env: { TZ: 'America/Bogota' },
  },
});
