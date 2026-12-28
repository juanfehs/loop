import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { logPlannedSets, onboard, showList, W5_MONDAY } from './helpers';

/** Ancho y alto de un JPEG, y si trae EXIF (ahí va la ubicación de una foto). */
function jpeg(path: string) {
  const b = readFileSync(path);
  let i = 2;
  let exif = false;
  while (i < b.length) {
    const kind = b[i + 1];
    if (kind === 0xe1) exif = true;
    if (kind >= 0xc0 && kind <= 0xc2) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7), exif };
    i += 2 + b.readUInt16BE(i + 2);
  }
  throw new Error('no es un JPEG');
}

const pixels = (page: Page) =>
  page.locator('canvas[data-ready]').evaluate((c: HTMLCanvasElement) => c.toDataURL('image/jpeg', 0.4));

test('compartir un entreno en historias: plantillas, foto propia y qué mostrar', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.install({ time: W5_MONDAY });
  await onboard(page);
  await page.goto('./#/entreno/hacer/5/A');
  await showList(page);
  await logPlannedSets(page);
  await page.getByRole('button', { name: 'Terminar sesión' }).click();
  await page
    .getByRole('group', { name: 'RPE de la sesión' })
    .getByRole('button', { name: '7', exact: true })
    .click();
  await page.getByRole('button', { name: 'Guardar y ver resumen' }).click();
  await page.getByRole('link', { name: 'Compartir en historias' }).click();

  const preview = page.getByRole('img', { name: /^Vista previa/ });
  await expect(page.locator('canvas[data-ready]')).toBeVisible();
  await expect(preview).toHaveAccessibleName(/Levantados/);
  await page.getByRole('button', { name: 'Kilos' }).click();
  await expect(preview).not.toHaveAccessibleName(/Levantados/);

  // Una foto hecha aquí mismo; la plantilla pasa a mostrarla.
  const photo = await page.evaluate(() => {
    const c = Object.assign(document.createElement('canvas'), { width: 1600, height: 900 });
    const g = c.getContext('2d')!;
    const s = g.createLinearGradient(0, 0, 1600, 0);
    s.addColorStop(0, '#d33');
    s.addColorStop(1, '#33d');
    g.fillStyle = s;
    g.fillRect(0, 0, 1600, 900);
    return c.toDataURL('image/jpeg').split(',')[1];
  });
  await page.getByLabel('Foto para la historia').setInputFiles({
    name: 'foto.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from(photo, 'base64'),
  });
  await expect(page.getByRole('radio', { name: 'Foto', exact: true })).toHaveAttribute(
    'aria-checked',
    'true',
  );

  // Con el dedo se mueve.
  await preview.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const before = await pixels(page);
  const box = (await preview.boundingBox())!;
  await page.mouse.move(box.x + 60, box.y + 250);
  await page.mouse.down();
  await page.mouse.move(box.x + 160, box.y + 250, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => (await pixels(page)) !== before).toBe(true);

  await page.getByRole('radio', { name: 'Marco' }).click();
  await page.getByLabel('Una frase (opcional)').fill('Un día más');
  await expect(preview).toHaveAccessibleName(/Un día más/);

  // Donde no hay menú de compartir, se descarga: 1080 × 1920 y sin datos de la foto.
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }),
  );
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Compartir', exact: true }).click();
  expect(jpeg(await (await download).path())).toEqual({ w: 1080, h: 1920, exif: false });

  // Cerrar el menú de compartir no descarga nada.
  let saved = 0;
  page.on('download', () => saved++);
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
    Object.defineProperty(navigator, 'share', {
      value: async () => {
        throw new DOMException('cerrado', 'AbortError');
      },
      configurable: true,
    });
  });
  await page.getByRole('button', { name: 'Compartir', exact: true }).click();
  await page.waitForTimeout(400);
  expect(saved).toBe(0);

  // El sticker: PNG sin fondo, y se copia para pegarlo en la historia.
  await page.getByRole('radio', { name: 'Sticker' }).click();
  await expect(page.getByRole('button', { name: 'Quitar foto' })).toHaveCount(0);
  const corner = () =>
    page
      .locator('canvas[data-ready]')
      .evaluate((c: HTMLCanvasElement) => [c.getContext('2d')!.getImageData(3, 3, 1, 1).data[3], c.height]);
  await expect.poll(async () => (await corner())[0]).toBe(0);
  const tall = (await corner())[1];
  await page.getByRole('button', { name: 'Músculos', exact: true }).click();
  await expect.poll(async () => (await corner())[1]).toBeLessThan(tall);
  await page.evaluate(() => {
    const w = window as unknown as { copied?: string[] };
    Object.defineProperty(navigator, 'clipboard', {
      value: { write: async (x: ClipboardItem[]) => void (w.copied = [...x[0].types]) },
      configurable: true,
    });
  });
  await page.getByRole('button', { name: 'Copiar' }).click();
  await expect(page.getByText('Sticker copiado. Pégalo en tu historia.')).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { copied?: string[] }).copied)).toEqual([
    'image/png',
  ]);

  await page.getByRole('radio', { name: 'Foto', exact: true }).click();
  await page.getByRole('button', { name: 'Quitar foto' }).click();
  await expect(page.getByRole('radio', { name: 'Músculos' })).toHaveAttribute('aria-checked', 'true');
  expect(errors).toEqual([]);
});

test('la historia de un entreno que no existe no falla', async ({ page }) => {
  await onboard(page);
  await page.goto('./#/historia/999');
  await expect(page.getByRole('heading', { name: 'Aquí no hay un entreno terminado' })).toBeVisible();
});
