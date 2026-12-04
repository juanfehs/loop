import { defineConfig, devices } from '@playwright/test';

/** E2E sobre el build de producción (vite preview), en un iPhone 13 emulado con WebKit. */
export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173/loop/',
    timezoneId: 'America/Bogota',
    locale: 'es-CO',
    serviceWorkers: 'allow',
    trace: 'retain-on-failure',
  },
  // WebKit en CI (Linux). En local se puede usar Chromium con E2E_BROWSER=chromium (WebKit en Windows es inestable).
  projects: [{ name: 'iphone-13', use: { ...devices['iPhone 13'], browserName: (process.env.E2E_BROWSER as 'webkit' | 'chromium' | undefined) ?? 'webkit' } }],
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173/loop/',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
