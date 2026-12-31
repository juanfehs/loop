import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { dismissOverlays, onboard, W5_MONDAY } from './helpers';

const PAGES = [
  '#/',
  '#/plan',
  '#/progreso',
  '#/progreso?tab=ejercicios',
  '#/progreso?tab=musculos',
  '#/progreso?tab=musculos&m=pecho',
  '#/progreso?tab=fuerza',
  '#/progreso?tab=cuerpo',
  '#/progreso?tab=recuperacion',
  '#/reloj',
  '#/guia',
  '#/guia/protocolos',
  '#/guia/sin-equipo',
  '#/guia/ejercicios',
  '#/guia/ejercicios/back_squat',
  '#/guia/deportes',
  '#/guia/deportes/Squash',
  '#/ajustes',
  ...['perfil', 'programa', 'gimnasio', 'comida', 'apariencia', 'datos'].map((x) => `#/ajustes/${x}`),
  '#/revision',
  '#/checkin',
  '#/fotos',
  '#/analisis',
  '#/analisis?ver=patrones',
  '#/analisis?ver=plan',
  // Crea una sesión sin equipo y abre el modo entreno.
  '#/entreno/sin-equipo/C',
];

test('axe: sin violaciones graves ni críticas en las pantallas principales', async ({ page }) => {
  await page.clock.install({ time: W5_MONDAY });
  // Sin transiciones: a mitad de un cambio de color el contraste no es el de verdad.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await onboard(page);
  await dismissOverlays(page);
  const problems: string[] = [];
  const audit = async (p: string) => {
    await page.waitForTimeout(400);
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    for (const v of r.violations.filter((x) => x.impact === 'serious' || x.impact === 'critical'))
      problems.push(
        `${p}: ${v.id} (${v.impact}) → ${v.nodes
          .map((n) => n.target.join(' '))
          .slice(0, 3)
          .join(' | ')}`,
      );
  };
  for (const p of PAGES) {
    await page.goto(`./${p}`);
    await page.waitForLoadState('networkidle');
    await audit(p);
  }
  // El entreno, una serie a la vez, y el descanso.
  await page.getByRole('button', { name: 'Empezar las series' }).click();
  await audit('serie');
  await page.getByRole('button', { name: 'Hecho' }).click();
  await audit('descanso');
  await page.getByRole('button', { name: 'Lista', exact: true }).click();
  await audit('lista');
  // Las hojas de Hoy, y todo otra vez en claro.
  for (const name of ['Ver todo', 'Registro rápido']) {
    await page.goto('./#/');
    await page.getByRole('button', { name }).click();
    await audit(name);
    await page.keyboard.press('Escape');
  }
  await page.evaluate(() => document.documentElement.classList.remove('dark'));
  for (const p of [
    '#/',
    '#/plan',
    '#/progreso',
    '#/progreso?tab=ejercicios',
    '#/guia/ejercicios/back_squat',
    '#/guia/deportes/Squash',
    '#/progreso?tab=musculos',
    '#/analisis',
    '#/analisis?ver=patrones',
    '#/entreno/sin-equipo/C',
  ]) {
    await page.goto(`./${p}`);
    await audit(`${p} (claro)`);
  }
  expect(problems, problems.join('\n')).toEqual([]);
});

test('el termo de 600 ml en 1 toque desde Hoy', async ({ page }) => {
  await page.clock.install({ time: W5_MONDAY });
  await onboard(page);
  await dismissOverlays(page);
  await page.getByRole('button', { name: /^Agua .*\+600 ml$/ }).click();
  await expect(page.getByRole('button', { name: /^Agua 0\.6 \// })).toBeVisible();
});

test('agua a la medida desde "Ver todo"', async ({ page }) => {
  await page.clock.install({ time: W5_MONDAY });
  await onboard(page);
  await dismissOverlays(page);
  await page.getByRole('button', { name: 'Ver todo' }).click();
  await page.getByRole('button', { name: /^Registrar agua/ }).click();
  await page.getByRole('button', { name: '+500', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: /^Agua 0\.5 \// })).toBeVisible();
});

test('describir un plato estima la proteína, sin pesar ni mostrar calorías', async ({ page }) => {
  await page.clock.install({ time: W5_MONDAY });
  await onboard(page);
  await dismissOverlays(page);
  await page.getByRole('button', { name: 'Registro rápido' }).click();
  await page.getByRole('button', { name: 'Comida', exact: true }).click();
  await page.getByLabel('¿Qué comiste?').fill('3 huevos con arepa y un vaso de leche');
  const est = page.getByRole('region', { name: 'Estimación del plato' });
  await expect(est).toContainText('Huevo');
  await expect(est).toContainText('Leche');
  await expect(est).not.toContainText('kcal');
  await page.getByRole('button', { name: 'Más Huevo' }).click();
  await expect(est).toContainText('3½ huevos');
  await page.getByRole('button', { name: /^Guardar · ≈ \d+ g/ }).click();
  await expect(page.getByText(/Guardado: ≈ \d+ g de proteína/)).toBeVisible();
  await expect(page.getByRole('button', { name: /^Corregir 3 huevos con arepa/ })).toBeVisible();
});

test('el análisis abre sin datos y dice qué le falta', async ({ page }) => {
  await page.clock.install({ time: W5_MONDAY });
  await onboard(page);
  await dismissOverlays(page);
  await page.getByRole('link', { name: 'Progreso', exact: true }).click();
  await page.getByRole('link', { name: 'Análisis', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Análisis', level: 1 })).toBeVisible();
  await expect(page.getByText('Lo que aún no puedo ver')).toBeVisible();
  await expect(page.getByText(/Comida: escribe lo que comes 4 días/)).toBeVisible();
});
