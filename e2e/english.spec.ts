import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const dictionary = JSON.parse(readFileSync('src/i18n/en.json', 'utf8')) as Record<string, string>;
const english = new Set(Object.values(dictionary).map((t) => t.trim()));
/** Un texto que en el diccionario está en español. */
const known = new Set(
  Object.keys(dictionary)
    .map((t) => t.trim())
    .filter((t) => !t.includes('§') && !english.has(t)),
);

/**
 * La app en inglés, con un teléfono en inglés: se recorre entera y no debe quedar nada en español,
 * ni a la vista ni para el lector de pantalla.
 */
test.use({ locale: 'en-US' });

const SPANISH =
  /[áéíóúñ¿¡«»]|\/lado|\d (?:hechas|series|sem)\b|kg\/sem|(?:^|[^\p{L}\d.#/-])(?:de|la|el|los|las|con|para|por|una?|tus?|que|sin|del|al|se|es|son|ya|lo|sobre|más|entre|desde|hasta|cada|hoy|ayer|serie|semana|sesi[oó]n|peso|carga|barra|hech[ao]s?|empieza|m[aá]quina|agua|comida)(?![\p{L}\d-])/iu;
/** Nombres propios y el español del selector de idioma. */
const NAMES =
  /Español|Idioma|Almojábana|Buñuelo|Patacón|Maeo|França|López|et al\.|jiu jitsu|bandeja paisa|viudo de bocachico|sancocho|ajiaco/gi;

async function leftovers(page: Page) {
  const texts = await page.evaluate(() => {
    const out = new Set<string>();
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode())
      if (!n.parentElement?.closest('script,style') && n.textContent?.trim()) out.add(n.textContent.trim());
    for (const el of document.querySelectorAll('[aria-label],[placeholder],[alt],[title]'))
      for (const a of ['aria-label', 'placeholder', 'alt', 'title']) {
        const v = el.getAttribute(a)?.trim();
        if (v) out.add(v);
      }
    return [...out];
  });
  return texts.filter((t) => known.has(t) || SPANISH.test(t.replace(NAMES, '')));
}

async function onboard(page: Page) {
  await page.clock.install({ time: new Date('2027-01-18T09:00:00-05:00') });
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Welcome to Loop' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
}

const found: string[] = [];
async function check(page: Page, where: string) {
  for (const t of await leftovers(page)) found.push(`${where}: ${t}`);
}

test.beforeEach(() => {
  found.length = 0;
});

test('la app completa, con el programa de ejemplo', async ({ page }) => {
  test.setTimeout(90_000);
  await onboard(page);
  await check(page, 'welcome');
  await page.getByRole('button', { name: /sample program/ }).click();
  await check(page, 'example');
  await page.locator('input[type=date]').first().fill('2027-01-18');
  await page.getByLabel('Height').fill('180');
  await page.getByLabel('Weight today').fill('80');
  await page.getByLabel('Back squat, kg').fill('100');
  await page.getByLabel('Back squat, reps').fill('5');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.getByRole('navigation')).toBeVisible();
  const routes = [
    '/',
    '/checkin',
    '/plan',
    '/plan/s/2027-01-18',
    '/plan/sesion/1/A',
    '/progreso',
    '/progreso?tab=fuerza',
    '/progreso?tab=musculos',
    '/progreso?tab=cuerpo',
    '/progreso?tab=ejercicios',
    '/progreso?tab=nutricion',
    '/progreso?tab=recuperacion',
    '/progreso?tab=volumen',
    '/analisis',
    '/revision',
    '/fotos',
    '/reloj',
    '/guia',
    '/guia/ejercicios',
    '/guia/ejercicios/back_squat',
    '/guia/ejercicios/se_pushup',
    '/guia/deportes',
    '/guia/deportes/Squash',
    '/guia/deportes/Dance',
    '/ajustes',
    '/ajustes/perfil',
    '/ajustes/programa',
    '/ajustes/gimnasio',
    '/ajustes/comida',
    '/ajustes/apariencia',
    '/ajustes/datos',
    '/ajustes/compartir',
    '/guia/tu-rutina',
    '/guia/como-usar',
    '/guia/perfil',
    '/guia/macrociclo',
    '/guia/sin-equipo',
    '/guia/nutricion',
    '/guia/lesiones-escalas',
    '/guia/instalar',
    ...[
      'agua',
      'peso',
      'comida',
      'sueno',
      'grasa',
      'cintura',
      'brazo',
      'creatina',
      'kickboxing',
      'deporte',
    ].map((x) => `/registro/${x}`),
    '/entreno/hacer/1/A',
  ];
  for (const r of routes) {
    await page.goto(`./#${r}`);
    await page.waitForTimeout(350);
    await check(page, r);
    // Las explicaciones de cada pantalla.
    for (const info of await page.locator('button.inline-flex.h-11.w-11.text-muted').all()) {
      await info.click({ timeout: 1000 }).catch(() => undefined);
      await page.waitForTimeout(250);
      await check(page, `${r} (info)`);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(250);
    }
  }
  expect(found).toEqual([]);
});

test('un entreno y su resumen', async ({ page }) => {
  test.setTimeout(90_000);
  await onboard(page);
  await page.getByRole('button', { name: /sample program/ }).click();
  await page.locator('input[type=date]').first().fill('2027-01-18');
  await page.getByLabel('Height').fill('180');
  await page.getByLabel('Weight today').fill('80');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.getByRole('navigation')).toBeVisible();
  await page.goto('./#/entreno/hacer/1/A');
  await page.getByRole('button', { name: 'Start the sets' }).click();
  await check(page, 'set');
  await page.getByRole('button', { name: 'More options' }).first().click();
  await check(page, 'options');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await page.waitForTimeout(500);
  await check(page, 'rest');
  await page.getByRole('button', { name: 'List', exact: true }).click();
  await check(page, 'list');
  const planned = page.getByRole('button', { name: /as planned$/ });
  for (let n = await planned.count(); n > 0; n--) {
    await planned.first().dispatchEvent('click');
    await page.waitForTimeout(40);
  }
  await page.getByRole('button', { name: 'Finish workout' }).click();
  await check(page, 'finish');
  await page.getByRole('button', { name: '7', exact: true }).last().click();
  await page.getByRole('button', { name: /Save and see/ }).click();
  await expect(page.getByRole('link', { name: 'Share to stories' })).toBeVisible();
  await check(page, 'summary');
  await page.getByRole('link', { name: 'Share to stories' }).click();
  await page.waitForTimeout(800);
  await check(page, 'story');
  for (const style of ['Muscles', 'Photo', 'Frame', 'Sticker'])
    await expect(page.getByRole('radio', { name: style, exact: true })).toBeVisible();
  for (const r of [
    '/',
    '/progreso?tab=fuerza',
    '/progreso?tab=musculos',
    '/analisis',
    '/revision',
    '/plan',
  ]) {
    await page.goto(`./#${r}`);
    await page.waitForTimeout(500);
    await check(page, `${r} (con datos)`);
  }
  expect(found).toEqual([]);
});

test('crear una rutina, de principio a fin', async ({ page }) => {
  test.setTimeout(90_000);
  await onboard(page);
  await page.getByRole('button', { name: 'Create my routine' }).click();
  const save = page.getByRole('button', { name: /^(Use|Save|Start) .*routine/ });
  for (let step = 0; step < 25 && !(await save.isVisible()); step++) {
    await page.waitForTimeout(200);
    await check(page, `step ${step}`);
    const next = page.locator('main button.btn-primary').first();
    const choices = page.locator('main button[aria-pressed=false], main [role=radio][aria-checked=false]');
    if (await choices.count()) await choices.first().click();
    await page.waitForTimeout(200);
    if ((await next.isVisible()) && (await next.isEnabled())) await next.click();
  }
  await expect(save).toBeVisible();
  await check(page, 'routine');
  await save.click();
  await expect(page.getByRole('navigation')).toBeVisible();
  for (const r of [
    '/',
    '/plan',
    '/plan/s/2027-01-18',
    '/analisis',
    '/guia/tu-rutina',
    '/entreno/hacer/1/A',
  ]) {
    await page.goto(`./#${r}`);
    await page.waitForTimeout(500);
    await check(page, `${r} (rutina)`);
  }
  expect(found).toEqual([]);
});

test('cambiar de idioma no cambia los datos', async ({ page }) => {
  await onboard(page);
  await page.getByRole('radio', { name: 'Español' }).click();
  await expect(page.getByRole('heading', { name: 'Bienvenido a Loop' })).toBeVisible();
  await page.getByRole('button', { name: /programa de ejemplo/ }).click();
  await page.locator('input[type=date]').first().fill('2027-01-18');
  await page.getByLabel('Estatura').fill('180');
  await page.getByLabel('Peso hoy').fill('80');
  await page.getByRole('button', { name: 'Empezar', exact: true }).click();
  await expect(page.getByRole('navigation')).toBeVisible();
  await page.goto('./#/entreno/hacer/1/A');
  await page.getByRole('button', { name: 'Empezar las series' }).click();
  await page.getByRole('button', { name: 'Hecho', exact: true }).click();
  await page.goto('./#/ajustes/apariencia');
  // Con un entreno abierto no se reabre la app.
  await expect(page.getByRole('radio', { name: 'English' })).toBeDisabled();
  await page.goto('./#/');
  await page
    .getByRole('button', { name: /^Continuar/ })
    .or(page.getByRole('link', { name: /^Continuar/ }))
    .first()
    .click();
  await page.getByRole('button', { name: 'Lista', exact: true }).click();
  await page.getByRole('button', { name: 'Terminar', exact: true }).first().click();
  await page.getByRole('button', { name: '7', exact: true }).last().click();
  await page.getByRole('button', { name: /Guardar y ver/ }).click();
  await expect(page.getByRole('heading', { name: 'Resumen de la sesión' })).toBeVisible();

  await page.goto('./#/ajustes/apariencia');
  await page.getByRole('radio', { name: 'English' }).click();
  await expect(page.getByRole('heading', { name: 'Appearance and sound', level: 1 })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.goto('./#/');
  await expect(page.getByText('You already trained today')).toBeVisible();
  await page.goto('./#/plan/sesion/1/A');
  await expect(page.getByText('Hang power clean').first()).toBeVisible();
  await check(page, 'sesión del plan');
  await page.goto('./#/progreso?tab=cuerpo');
  await expect(page.getByText(/80(\.0)? kg/).first()).toBeVisible();

  await page.goto('./#/ajustes/apariencia');
  await page.getByRole('radio', { name: 'Español' }).click();
  await expect(page.getByRole('heading', { name: 'Apariencia y sonido', level: 1 })).toBeVisible();
  await page.goto('./#/');
  await expect(page.getByText('Ya entrenaste hoy')).toBeVisible();
  expect(found).toEqual([]);
});
