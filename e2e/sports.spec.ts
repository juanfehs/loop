import { expect, test, type Page } from '@playwright/test';
import { dismissOverlays, onboard } from './helpers';

const TUESDAY = new Date('2027-02-16T07:00:00-05:00');
const card = (page: Page, name: string) => page.getByRole('region', { name, exact: true });

test('kickboxing y squash: cada uno con sus días, su registro y su nombre', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.install({ time: TUESDAY });
  await onboard(page);
  await dismissOverlays(page);
  await page.goto('./#/ajustes/perfil');
  const mine = page.locator('section', { has: page.getByRole('heading', { name: 'Tus deportes' }) });
  await mine.getByRole('button', { name: 'Agregar un deporte' }).click();
  await mine.getByRole('button', { name: 'Squash', exact: true }).click();
  await expect(mine.getByRole('listitem')).toHaveText([/Kickboxing/, /Squash/]);

  // El jueves pasa a ser de squash.
  await page.goto('./#/ajustes/programa');
  await page.getByRole('combobox', { name: 'Jueves' }).selectOption({ label: 'Squash' });
  await page.getByRole('button', { name: 'Guardar semana' }).click();

  // Hoy, martes, toca kickboxing; también se juega squash.
  await page.goto('./#/');
  await expect(card(page, 'Kickboxing').getByText('Hoy toca')).toBeVisible();
  await page.getByRole('button', { name: 'Registrar squash' }).click();
  const sheet = page.getByRole('dialog', { name: 'Squash' });
  await expect(sheet.getByText('Hubo sparring')).toHaveCount(0);
  await sheet.getByRole('button', { name: '7', exact: true }).click();
  await sheet.getByLabel('Juegos (opcional)').fill('5');
  await sheet.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(card(page, 'Squash').getByText('60 min · RPE 7')).toBeVisible();
  // El kickboxing sigue pendiente y se anota aparte.
  await card(page, 'Kickboxing').getByRole('button', { name: 'Registrar clase' }).click();
  const kick = page.getByRole('dialog', { name: 'Clase de kickboxing' });
  await kick.getByRole('button', { name: '8', exact: true }).click();
  await kick.getByRole('button', { name: 'Guardar clase' }).click();
  await expect(card(page, 'Kickboxing').getByText('60 min · RPE 8')).toBeVisible();
  await expect(card(page, 'Squash').getByText('60 min · RPE 7')).toBeVisible();

  await page.clock.setFixedTime(new Date('2027-02-18T07:00:00-05:00'));
  await page.reload();
  await expect(card(page, 'Squash').getByText('Hoy toca')).toBeVisible();
  // Quitar el squash no borra lo anotado.
  await page.goto('./#/ajustes/perfil');
  await mine.getByRole('button', { name: 'Quitar squash' }).click();
  await expect(mine.getByRole('listitem')).toHaveCount(1);
  await page.goto('./#/');
  await card(page, 'Kickboxing').getByRole('button', { name: 'Registrar clase' }).click();
  await expect(kick.getByText(/60 min · RPE 7/)).toBeVisible();
  expect(errors).toEqual([]);
});

test('la opinión sale por el menú de compartir, solo con la versión y el teléfono', async ({ page }) => {
  await page.addInitScript(() => {
    Object.assign(navigator, {
      share: async (d: ShareData) => {
        (window as unknown as { sent: string }).sent = d.text!;
      },
    });
  });
  await onboard(page);
  await dismissOverlays(page);
  await page.goto('./#/ajustes');
  const box = page.locator('section', { has: page.getByRole('heading', { name: 'Tu opinión' }) });
  await expect(box.getByRole('button', { name: 'Enviar' })).toBeDisabled();
  await box.getByRole('textbox').fill('Me gustó el cuerpo en 3D');
  await box.getByRole('button', { name: 'Enviar' }).click();
  await expect(page.getByText('Gracias por contarlo')).toBeVisible();
  const sent = await page.evaluate(() => (window as unknown as { sent: string }).sent);
  expect(sent).toMatch(
    /^Mi opinión de Loop:\nMe gustó el cuerpo en 3D\n\n— Loop v[\d.]+ · (iPhone|Android|computador)$/,
  );
  await expect(box.getByRole('textbox')).toHaveValue('');
});
