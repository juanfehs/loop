import { defineConfig, devices } from '@playwright/test';

/**
 * E2E sobre el build de producción (vite preview) con WebKit.
 * El build de pruebas se hace con VITE_SIM=1 para poder simular el iPhone 17 Pro (?sim=iphone17pro);
 * el build que se publica se vuelve a generar sin esa variable (ver .github/workflows/deploy.yml).
 */
const cloudChrome = process.env.CLAUDE_CODE_REMOTE === 'true' ? process.env.CHROME_PATH : undefined;
const browserName =
  (process.env.E2E_BROWSER as 'webkit' | 'chromium' | undefined) ?? (cloudChrome ? 'chromium' : 'webkit');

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
    // En Claude Code en la nube se usa el Chrome ya instalado: allí no se descargan los de Playwright.
    launchOptions: cloudChrome && browserName === 'chromium' ? { executablePath: cloudChrome } : {},
  },
  // WebKit en CI (Linux). En local se puede usar Chromium con E2E_BROWSER=chromium (WebKit en Windows es inestable).
  projects: [
    {
      name: 'iphone-13',
      testIgnore: /iphone17pro/,
      use: { ...devices['iPhone 13'], browserName },
    },
    {
      name: 'iPhone 17 Pro',
      testMatch: /iphone17pro/,
      use: {
        browserName,
        viewport: { width: 402, height: 874 },
        screen: { width: 402, height: 874 },
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true,
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1',
      },
    },
  ],
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173/loop/',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: { VITE_SIM: '1' },
  },
});
