import { expect, test } from '@playwright/test';

/** Regresión: con fecha de inicio futura (pretemporada) Hoy fallaba al leer los ajustes. */
const TODAY = new Date('2026-12-04T09:00:00-05:00');

for (const [nombre, inicio, espera] of [
  ['pretemporada (inicio el próximo lunes)', '2026-12-07', /Tu programa empieza en 3 días/],
  ['ciclo en curso', '2026-11-02', /Semana 5/],
  ['inicio en un día que no es lunes', '2026-12-10', /Tu programa empieza en 3 días/],
  ['ciclo ya terminado', '2026-01-05', /Bloque terminado/],
] as const) {
  test(`onboarding con mis datos: ${nombre}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.clock.install({ time: TODAY });
    await page.goto('./');
    await page.getByRole('button', { name: 'Usar el programa de ejemplo de 16 semanas' }).click();
    await page.getByLabel('Tu nombre (opcional)').fill('Ana');
    await page.getByLabel('Fecha de inicio (lunes)').fill(inicio);
    await page.getByLabel('Estatura').fill('170');
    await page.getByLabel('Peso hoy').fill('68,5');
    await page.getByLabel('Meta').fill('70');
    await page.getByRole('button', { name: 'Empezar' }).click();
    await expect(page.getByText(espera).first()).toBeVisible();
    await expect(page.getByText('Algo falló')).toHaveCount(0);
    for (const p of [
      '#/plan',
      '#/progreso',
      '#/guia',
      '#/ajustes',
      '#/revision',
      '#/checkin',
      '#/fotos',
      '#/',
    ]) {
      await page.goto(`./${p}`);
      await page.waitForTimeout(300);
      await expect(page.getByText('Algo falló')).toHaveCount(0);
    }
    expect(errors).toEqual([]);
  });
}
