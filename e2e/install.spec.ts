import { expect, test } from '@playwright/test';
import { onboard } from './helpers';

const ANDROID =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

test.describe('en Android', () => {
  test.use({ userAgent: ANDROID, viewport: { width: 412, height: 839 } });

  test('sin aviso del navegador, explica los pasos', async ({ page }) => {
    await page.goto('./');
    await page.getByRole('button', { name: 'Cómo' }).click();
    const sheet = page.getByRole('dialog', { name: 'Instalar en Android' });
    await expect(sheet).toContainText('Agregar a la pantalla principal');
    await expect(sheet).not.toContainText('Safari');
  });

  test('cuando el navegador lo ofrece, se instala con un toque', async ({ page }) => {
    await page.goto('./');
    await page.getByRole('button', { name: 'Cómo' }).waitFor();
    await page.evaluate(() => {
      const e = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
        prompt: async () => void (document.title = 'pedido'),
        userChoice: Promise.resolve({ outcome: 'accepted' }),
      });
      window.dispatchEvent(e);
    });
    await page.getByRole('button', { name: 'Instalar', exact: true }).click();
    await expect.poll(() => page.title()).toBe('pedido');
    await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
    await expect(page.getByText('Instala Loop en tu pantalla de inicio')).toHaveCount(0);
  });
});

test.describe('dentro de Instagram', () => {
  test.use({ userAgent: `${ANDROID} Instagram 300.0.0.0 Android; wv)` });

  test('pide abrir el enlace en Chrome', async ({ page }) => {
    await page.goto('./');
    await page.getByRole('button', { name: 'Cómo' }).click();
    await expect(page.getByRole('dialog')).toContainText('dentro de otra app');
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Copiar enlace' })).toBeVisible();
  });
});

test('compartir envía solo el enlace, sin datos de la persona', async ({ page }) => {
  await onboard(page);
  await page.goto('./#/ajustes');
  await page.getByRole('link', { name: /Compartir Loop/ }).click();
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (d: ShareData) => void ((window as unknown as { shared: ShareData }).shared = d),
    });
  });
  await page.getByRole('button', { name: 'Enviar enlace' }).click();
  const shared = await page.evaluate(() => (window as unknown as { shared: ShareData }).shared);
  expect(Object.keys(shared).sort()).toEqual(['text', 'title', 'url']);
  expect(shared.url).toBe('https://juanfehs.github.io/loop/');
  const qr = page.getByRole('img', { name: /Código QR/ });
  await expect.poll(() => qr.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  await expect(page.getByText('Chrome')).toBeVisible();
  await page.getByRole('radio', { name: 'iPhone' }).click();
  await expect(page.getByText('Safari')).toBeVisible();
});
