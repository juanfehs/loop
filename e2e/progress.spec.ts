import { expect, test, type Page } from '@playwright/test';
import {
  dismissOverlays,
  importExampleHistory,
  logPlannedSets,
  onboard,
  showList,
  W5_MONDAY,
} from './helpers';

const MUSCLES = [
  'Cuádriceps',
  'Isquiotibiales',
  'Glúteos',
  'Pecho',
  'Espalda',
  'Hombros',
  'Bíceps',
  'Tríceps',
  'Pantorrillas',
  'Core',
  'Aductores',
];

/** Datos de demostración: 6 semanas de entrenos con sus cargas. */
async function demo(page: Page) {
  await page.goto('./#/ajustes/datos');
  await page.getByRole('button', { name: 'Cargar datos de demostración' }).click();
  await page.getByRole('button', { name: 'Cargar de todas formas' }).click();
  await expect(page.getByRole('button', { name: 'Borrar datos de demostración' })).toBeVisible();
}

const sheets = (page: Page) => page.getByRole('dialog');
const list = (page: Page) => page.getByRole('region', { name: 'Por músculo' });

test('Músculos: se abre cada uno, atrás cierra la ficha y la lista sigue donde estaba', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.install({ time: W5_MONDAY });
  await onboard(page);
  await demo(page);
  await page.goto('./#/progreso');
  await page.getByRole('link', { name: 'Músculos', exact: true }).click();
  for (const m of MUSCLES) {
    await list(page)
      .getByRole('button', { name: new RegExp(`^${m}`) })
      .click();
    await expect(page.getByRole('dialog', { name: m })).toBeVisible();
    const y = await page.evaluate(() => scrollY);
    // En el iPhone, atrás es deslizar desde el borde: antes sacaba de Músculos.
    await page.goBack();
    await expect(sheets(page)).toHaveCount(0);
    await expect(page).toHaveURL(/tab=musculos$/);
    expect(await page.evaluate(() => scrollY)).toBe(y);
  }
  expect(errors).toEqual([]);
});

test('Músculos: se pasa de uno a otro y al ejercicio sin perder el lugar', async ({ page }) => {
  await page.clock.install({ time: W5_MONDAY });
  await onboard(page);
  await demo(page);
  await page.goto('./#/progreso?tab=musculos');
  const names = await list(page).getByRole('listitem').getByRole('button').allInnerTexts();
  const [first, second] = names.map((t) => t.split('\n')[0]);
  await list(page).getByRole('button').first().click();
  await page.getByRole('button', { name: 'Músculo siguiente' }).click();
  await expect(page.getByRole('dialog', { name: second })).toBeVisible();
  await page.getByRole('button', { name: 'Músculo anterior' }).click();
  const muscle = page.getByRole('dialog', { name: first });
  await expect(muscle).toBeVisible();
  // El ejercicio se abre encima; Escape cierra solo ese, y otro Escape, el músculo.
  const row = muscle.getByRole('listitem').getByRole('button').first();
  await row.click();
  await expect(sheets(page)).toHaveCount(2);
  await expect(sheets(page).last().getByText('Entreno por entreno')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheets(page)).toHaveCount(1);
  await expect(muscle).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheets(page)).toHaveCount(0);
  await expect(page).toHaveURL(/tab=musculos$/);
});

test('Músculos: solo con el ciclo 1 estimado explica el vacío, en vez de decir 0 en todo', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-12-27T09:00:00-05:00') });
  await onboard(page);
  await dismissOverlays(page);
  await importExampleHistory(page);
  await page.goto('./#/ajustes/programa');
  await page
    .getByRole('button', { name: /^(Agregar|Importar).*ciclo 1/i })
    .first()
    .click();
  await expect(page.getByText(/Ciclo 1 importado: \d+ sesiones/)).toBeVisible();
  await page.goto('./#/progreso?tab=musculos');
  const map = page.getByRole('region', { name: 'Tus músculos' });
  await expect(map.getByText('Sin series en 4 semanas')).toBeVisible();
  await expect(map.getByText(/Lo estimado del ciclo 1 no cuenta aquí/)).toBeVisible();
  await list(page)
    .getByRole('button', { name: /^Espalda/ })
    .click();
  const back = page.getByRole('dialog', { name: 'Espalda' });
  await expect(back.getByText('Sin series en 8 semanas')).toBeVisible();
  await expect(back.getByText(/Tu plan le da .* series por semana/)).toBeVisible();
  await expect(back.getByText('0 + 0 por semana')).toHaveCount(0);
});

test('Ejercicios: todos juntos, se buscan, se filtran y se abren', async ({ page }) => {
  await page.clock.install({ time: W5_MONDAY });
  await onboard(page);
  await demo(page);
  await page.goto('./#/progreso');
  const glance = page.getByRole('region', { name: 'Tus ejercicios' });
  await glance.getByRole('link', { name: /^Ver los \d+ ejercicios/ }).click();
  await expect(page.getByRole('heading', { name: 'Ejercicios', level: 1 })).toBeVisible();
  const rows = page.getByRole('button', { name: /hace \d+ días|ayer|hoy/ });
  await expect(rows.first()).toBeVisible();
  const total = await rows.count();
  expect(total).toBeGreaterThan(10);
  await page.getByRole('button', { name: 'Pecho', exact: true }).click();
  expect(await rows.count()).toBeLessThan(total);
  await page.getByRole('searchbox', { name: 'Buscar ejercicio' }).fill('press banca');
  await expect(rows).toHaveCount(1);
  await rows.first().click();
  const card = page.getByRole('dialog', { name: 'Press banca' });
  await expect(card.getByText('1RM estimado').first()).toBeVisible();
  await expect(card.getByText(/kg × \d/).first()).toBeVisible();
  await page.goBack();
  // La búsqueda sigue ahí.
  await expect(rows).toHaveCount(1);
});

test('una hoja se cierra arrastrándola hacia abajo, y un toque corto no la cierra', async ({ page }) => {
  await page.clock.install({ time: W5_MONDAY });
  await onboard(page);
  await dismissOverlays(page);
  await page.getByRole('button', { name: 'Registro rápido' }).click();
  const title = page.getByRole('heading', { name: 'Registrar' });
  await expect(title).toBeVisible();
  await page.waitForTimeout(500);
  const pull = async (dy: number) => {
    const b = (await title.boundingBox())!;
    await page.mouse.move(b.x + 20, b.y + 8);
    await page.mouse.down();
    await page.mouse.move(b.x + 20, b.y + 8 + dy, { steps: 12 });
    await page.waitForTimeout(250); // sin impulso: cuenta la distancia
    await page.mouse.up();
  };
  await pull(40);
  await page.waitForTimeout(400);
  await expect(title).toBeVisible();
  await pull(180);
  await expect(sheets(page)).toHaveCount(0);
});

test('Músculos: si el teléfono suelta el 3D, el cuerpo se vuelve a dibujar', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { gls: WebGL2RenderingContext[] };
    w.gls = [];
    const get = HTMLCanvasElement.prototype.getContext as (...a: unknown[]) => unknown;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...a: unknown[]) {
      const c = get.apply(this, a) as WebGL2RenderingContext | null;
      if (a[0] === 'webgl2' && c && !w.gls.includes(c)) w.gls.push(c);
      return c;
    } as typeof HTMLCanvasElement.prototype.getContext;
  });
  await page.clock.install({ time: W5_MONDAY });
  await onboard(page);
  await demo(page);
  await page.goto('./#/progreso?tab=musculos');
  const count = () => page.evaluate(() => (window as unknown as { gls: unknown[] }).gls.length);
  await expect.poll(count).toBe(1);
  await page.evaluate(() =>
    (window as unknown as { gls: WebGL2RenderingContext[] }).gls[0]
      .getExtension('WEBGL_lose_context')
      ?.loseContext(),
  );
  await list(page).getByRole('button').first().click();
  await expect(sheets(page)).toBeVisible();
  await expect.poll(count).toBe(2);
  // La figura de la ficha tiene píxeles de color.
  await expect
    .poll(() =>
      page.evaluate(() => {
        const c = document.querySelector<HTMLCanvasElement>('[role=dialog] canvas');
        if (!c?.width) return 0;
        const d = document.createElement('canvas');
        d.width = c.width;
        d.height = c.height;
        const x = d.getContext('2d')!;
        x.drawImage(c, 0, 0);
        return x.getImageData(0, 0, c.width, c.height).data.filter((v, i) => i % 4 === 3 && v > 0).length;
      }),
    )
    .toBeGreaterThan(500);
});

test('el resumen dice qué fue mejor que la última vez, y abre su ejercicio desde Récords', async ({
  page,
}) => {
  await page.clock.install({ time: W5_MONDAY });
  await onboard(page);
  await demo(page);
  await page.goto('./#/');
  await page.getByRole('link', { name: /^Empezar Día A/ }).click();
  await showList(page);
  await logPlannedSets(page);
  await page.getByRole('button', { name: 'Terminar sesión' }).click();
  await page
    .getByRole('group', { name: 'RPE de la sesión' })
    .getByRole('button', { name: '8', exact: true })
    .click();
  await page.getByRole('button', { name: 'Guardar y ver resumen' }).click();
  await expect(
    page
      .getByRole('region', { name: 'Contra la última vez' })
      .getByText(/última vez|entreno anterior/)
      .first(),
  ).toBeVisible();
  await expect(
    page
      .getByRole('region', { name: 'Lo que hiciste' })
      .getByText(/^(Más|Menos): /)
      .first(),
  ).toBeAttached();
  await page.goto('./#/progreso?tab=fuerza');
  await page.getByRole('button', { name: 'Press banca' }).last().click();
  await expect(page.getByRole('dialog', { name: 'Press banca' })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/tab=fuerza$/);
});

test('Ajustes por secciones: atrás vuelve a la lista y los enlaces viejos siguen sirviendo', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-12-27T09:00:00-05:00') });
  await onboard(page);
  await dismissOverlays(page);
  await page.goto('./#/');
  await page.getByRole('link', { name: 'Ajustes' }).click();
  for (const name of [
    'Perfil',
    'Tu programa',
    'Gimnasio',
    'Comida',
    'Apariencia y sonido',
    'Datos y copias',
  ]) {
    await page.getByRole('link', { name: new RegExp(`^${name}`) }).click();
    await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
    await page.getByRole('button', { name: 'Volver', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Ajustes', level: 1 })).toBeVisible();
  }
  await page.goto('./#/ajustes#exportar');
  await expect(page.getByText('Exportar e importar')).toBeVisible();
  // Sin el ciclo 1 importado, su enlace quedaba en blanco.
  await page.goto('./#/plan/ciclo1');
  await expect(page.getByRole('heading', { name: 'Plan', level: 1 })).toBeVisible();
});

test('antes de empezar, Plan enseña la primera semana', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-27T09:00:00-05:00') });
  await onboard(page);
  await dismissOverlays(page);
  await page.goto('./#/plan');
  const first = page.getByRole('list', { name: 'Tu primera semana' });
  await expect(first.getByRole('link')).toHaveCount(3);
  await first.getByRole('link').first().click();
  await expect(page.getByRole('heading', { name: /S1 · Día A/ })).toBeVisible();
});
