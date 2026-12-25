import { expect, test } from '@playwright/test';

const TODAY = new Date('2026-12-25T09:00:00-05:00');

test('crear mi rutina desde cero: preguntas, razones y el primer día en Hoy', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.install({ time: TODAY });
  await page.goto('./');
  await page.getByRole('button', { name: 'Crear mi rutina' }).click();

  await page.getByRole('button', { name: /Ganar músculo/ }).click();
  await page.getByRole('button', { name: /Entre 6 meses y 2 años/ }).click();
  // Lunes, miércoles y viernes vienen marcados; se agrega el sábado.
  await page.getByRole('button', { name: 'Sábado' }).click();
  await expect(page.getByText('4 días por semana')).toBeVisible();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: '45 minutos' }).click();
  await page.getByRole('button', { name: /Casa con mancuernas/ }).click();
  await page.getByRole('button', { name: 'Ninguna aplica' }).click();
  await page.getByRole('button', { name: 'Rodilla' }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'No hago otro' }).click();
  await page.getByRole('radio', { name: 'Espalda' }).click();
  await page.getByRole('button', { name: 'Ver mi rutina' }).click();

  await expect(page.getByRole('heading', { name: /Ganar músculo: 4 días de torso y pierna/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Por qué es así' })).toBeVisible();
  await expect(page.getByText('La semana 8 es de descarga', { exact: true })).toBeVisible();
  await expect(page.getByText('Sentadilla búlgara')).toHaveCount(0);
  await page.getByRole('button', { name: 'Empezar con esta rutina' }).click();

  await expect(page.getByRole('navigation', { name: 'Navegación principal' })).toBeVisible();
  await page.goto('./#/ajustes');
  await expect(page.getByText('Creado por Loop con tus respuestas.')).toBeVisible();
  for (const p of ['#/plan', '#/progreso', '#/guia', '#/analisis', '#/']) {
    await page.goto(`./${p}`);
    await page.waitForTimeout(300);
    await expect(page.getByText('Algo falló')).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

test('una respuesta de salud pide hablar con un médico antes de empezar', async ({ page }) => {
  await page.clock.install({ time: TODAY });
  await page.goto('./');
  await page.getByRole('button', { name: 'Crear mi rutina' }).click();
  await page.getByRole('button', { name: /Estar en forma/ }).click();
  await page.getByRole('button', { name: /Empiezo o volví/ }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: '30 minutos' }).click();
  await page.getByRole('button', { name: /Sin equipo/ }).click();
  await page.getByLabel(/dolor en el pecho/).check();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Ninguna' }).click();
  await page.getByRole('button', { name: 'No hago otro' }).click();
  await page.getByRole('button', { name: 'Ver mi rutina' }).click();
  await expect(page.getByRole('alert')).toContainText('habla con un médico');
  const start = page.getByRole('button', { name: 'Empezar con esta rutina' });
  await expect(start).toBeDisabled();
  await page.getByLabel('Entiendo').check();
  await expect(start).toBeEnabled();
});
