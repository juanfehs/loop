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
  await expect(sheet.getByText(/Rondas/)).toHaveCount(0);
  await sheet.getByLabel('Juegos ganados').fill('3');
  await sheet.getByLabel('Juegos perdidos').fill('1');
  await sheet.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(card(page, 'Squash').getByText('60 min · RPE 7 · 3-1')).toBeVisible();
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

test('una sesión de cualquier deporte: se elige al anotarla y cada uno pide lo suyo', async ({ page }) => {
  await page.clock.install({ time: TUESDAY });
  await onboard(page);
  await dismissOverlays(page);
  const sheet = page.getByRole('dialog');
  // Desde el +, sin haberlo agregado antes en Perfil.
  await page.goto('./#/');
  await page.getByRole('button', { name: 'Registro rápido' }).click();
  await sheet.getByRole('button', { name: 'Deporte', exact: true }).click();
  await sheet.getByRole('button', { name: 'Squash', exact: true }).click();
  await expect(sheet.getByLabel('Juegos ganados')).toBeVisible();
  await expect(sheet.getByText(/Rondas|sparring/)).toHaveCount(0);
  // Se cambia de deporte sin salir.
  await sheet.getByRole('button', { name: /Cambiar/ }).click();
  await sheet.getByRole('button', { name: 'Kickboxing', exact: true }).click();
  await expect(sheet.getByLabel('Rondas (opcional)')).toBeVisible();
  await expect(sheet.getByLabel('Juegos ganados')).toHaveCount(0);
  await sheet.getByRole('button', { name: /Cambiar/ }).click();
  await sheet.getByRole('button', { name: 'Correr', exact: true }).click();
  await sheet.getByRole('button', { name: '30 min' }).click();
  await sheet.getByLabel('Distancia (opcional)').fill('5');
  await expect(sheet.getByText('6:00 min/km')).toBeVisible();
  await sheet.getByRole('button', { name: '6', exact: true }).click();
  await sheet.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(card(page, 'Correr').getByText('30 min · RPE 6 · 5 km')).toBeVisible();

  // Desde Hoy, uno escrito a mano. Quedan los tres en la lista.
  await page.getByRole('button', { name: 'Registrar otro deporte' }).click();
  await sheet.getByLabel('Escribe otro deporte').fill('Escalada');
  await sheet.getByRole('button', { name: 'Elegir' }).click();
  await sheet.getByRole('button', { name: '5', exact: true }).click();
  await sheet.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(card(page, 'Escalada').getByText('60 min · RPE 5')).toBeVisible();

  // Anotado con el deporte que no era: se corrige sin perder nada.
  await card(page, 'Escalada').getByRole('button', { name: 'Corregir' }).click();
  await sheet.getByLabel('Deporte de este registro').selectOption('Kickboxing');
  await sheet.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(card(page, 'Kickboxing').getByText('60 min · RPE 5')).toBeVisible();
  await expect(card(page, 'Escalada')).toHaveCount(0);
});

test('el deporte cuenta en Músculos: carga hoy y va aparte de las series', async ({ page }) => {
  await page.clock.install({ time: TUESDAY });
  await onboard(page);
  await dismissOverlays(page);
  await page.goto('./#/');
  await page.getByRole('button', { name: 'Registrar otro deporte' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('button', { name: 'Squash', exact: true }).click();
  await sheet.getByRole('button', { name: '7', exact: true }).click();
  await sheet.getByRole('button', { name: 'Guardar', exact: true }).click();
  await card(page, 'Squash')
    .getByRole('link', { name: /Cargó sobre todo cuádriceps/ })
    .click();
  // Llega a Recuperación.
  const list = page.getByRole('region', { name: 'Por músculo' });
  await expect(page.getByRole('radio', { name: 'Recuperación' })).toBeChecked();
  await expect(list.getByRole('button', { name: /Cuádriceps\s+Cargado · hoy, squash/ })).toBeVisible();
  await expect(list.getByRole('button', { name: /Pecho\s+Fresco/ })).toBeVisible();
  await page.getByRole('radio', { name: 'Series', exact: true }).click();
  await page.getByRole('radio', { name: 'Esta semana' }).click();
  const quads = list.getByRole('button', { name: /Cuádriceps/ });
  await expect(quads).toContainText('0 + 4');
  await page.getByRole('button', { name: 'Deporte', exact: true }).click();
  await expect(quads).not.toContainText('+');
  await quads.click();
  await expect(sheet.getByText('Deporte que lo carga')).toBeVisible();
  await expect(sheet.getByText('60 min')).toBeVisible();
});

test('cada deporte y ejercicio dice qué músculos trabaja y de dónde sale', async ({ page }) => {
  await onboard(page);
  await dismissOverlays(page);
  await page.goto('./#/guia');
  await page.getByRole('link', { name: /Deportes y músculos/ }).click();
  await page.getByRole('link', { name: /^Fútbol/ }).click();
  const impact = page.getByRole('region', { name: 'Impacto por músculo' });
  await expect(impact.getByText('Isquiotibiales')).toBeVisible();
  await expect(impact.getByRole('link', { name: 'Fransson et al., 2018' })).toHaveAttribute(
    'href',
    /^https:\/\/consensus\.app\/papers\//,
  );
  await page.goto('./#/guia/deportes/Baile');
  await expect(impact.getByText(/Criterio de Loop/)).toBeVisible();
  await page.goto('./#/guia/deportes/Ajedrez');
  await expect(page.getByText(/no conoce este deporte/)).toBeVisible();
  await page.goto('./#/guia/ejercicios/deadlift');
  await expect(impact.getByRole('listitem').first()).toContainText(/Espalda\s*Alto/);
  await expect(page.getByText('Músculos (para el conteo de volumen)')).toBeVisible();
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
