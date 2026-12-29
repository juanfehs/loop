import { expect, test } from '@playwright/test';
import {
  dismissOverlays,
  onboard,
  trainAtGym,
  W5_MONDAY,
  waitForServiceWorker,
  importExampleHistory,
  logPlannedSets,
  showList,
} from './helpers';

test('completa offline la sesión del lunes de la semana 5 y sigue guardada tras recargar', async ({
  page,
  context,
}) => {
  await page.clock.install({ time: W5_MONDAY });
  await onboard(page);
  await waitForServiceWorker(page);
  await page.reload();
  await dismissOverlays(page);

  // Sin red desde aquí.
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText('Semana 5', { exact: false }).first()).toBeVisible();
  await page.getByRole('link', { name: /^Empezar Día A/ }).click();
  await showList(page);

  // Registrar una serie planeada toma 1 toque.
  const first = page.getByRole('button', { name: /^Registrar serie 1 como planeada/ }).first();
  await first.click();
  await expect(page.getByRole('button', { name: 'Serie 1 registrada' }).first()).toBeVisible();

  // Todas las demás series con un toque cada una.
  const left = await logPlannedSets(page);

  await page.getByRole('button', { name: 'Terminar sesión' }).click();
  await page
    .getByRole('group', { name: 'RPE de la sesión' })
    .getByRole('button', { name: '8', exact: true })
    .click();
  await page.getByRole('button', { name: 'Guardar y ver resumen' }).click();
  await expect(page.getByText(/Tonelaje|tonelaje/).first()).toBeVisible();

  // Tras recargar (aún sin red) la sesión sigue guardada.
  await page.reload();
  const saved = await page.evaluate(async () => {
    const req = indexedDB.open('loop');
    const db: IDBDatabase = await new Promise((res, rej) => {
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
    const get = (store: string) =>
      new Promise<unknown[]>((res) => {
        const r = db.transaction(store).objectStore(store).getAll();
        r.onsuccess = () => res(r.result);
      });
    const sessions = (await get('sessions')) as { week: number; day: string; status: string; rpe: number }[];
    const sets = await get('sets');
    return { sessions, sets: sets.length };
  });
  expect(saved.sessions).toEqual([expect.objectContaining({ week: 5, day: 'A', status: 'done', rpe: 8 })]);
  expect(left).toBeGreaterThan(15);
  expect(saved.sets).toBe(left + 1);
});

test('dos toques seguidos en una serie la guardan una sola vez', async ({ page }) => {
  await page.clock.install({ time: W5_MONDAY });
  await onboard(page);
  await dismissOverlays(page);
  await page.goto('./#/entreno/hoy');
  await showList(page);
  const pending = page.getByRole('button', { name: /como planeada$/ });
  await expect(pending.first()).toBeVisible();
  const total = await pending.count();
  // Los dos toques llegan antes de que la pantalla marque la serie, como en un teléfono trabado.
  await pending.first().evaluate((b: HTMLButtonElement) => {
    b.click();
    b.click();
  });
  await expect(pending).toHaveCount(total - 1);
  await expect(page.getByText(new RegExp(`(^|\\D)1/${total} series`)).first()).toBeVisible();
  const rows = await page.evaluate(async () => {
    const db: IDBDatabase = await new Promise((res) => {
      const req = indexedDB.open('loop');
      req.onsuccess = () => res(req.result);
    });
    return new Promise<number>((res) => {
      const r = db.transaction('sets').objectStore('sets').count();
      r.onsuccess = () => res(r.result);
    });
  });
  expect(rows).toBe(1);
});

test('el temporizador marca bien tras 60 s en segundo plano', async ({ page }) => {
  await page.clock.install({ time: W5_MONDAY });
  await onboard(page);
  await dismissOverlays(page);
  await page.goto('./#/entreno/hoy');
  await showList(page);
  // Primer ejercicio de fuerza con descanso largo: registramos la primera serie de la sentadilla.
  const squat = page.getByRole('article', { name: 'Sentadilla trasera' });
  await squat
    .getByRole('button', { name: /^Registrar serie 1 como planeada/ })
    .first()
    .click();
  const clock = page.locator('.num.text-3xl');
  await expect(clock).toBeVisible();
  const before = await clock.textContent();
  // Simula 60 s con la app en segundo plano: el reloj se basa en marcas de tiempo, no en ticks.
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.clock.fastForward(60_000);
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.clock.runFor(500);
  const toSec = (t: string | null) => {
    const [m, s] = (t ?? '0:0').split(':').map(Number);
    return m * 60 + s;
  };
  const after = await clock.textContent();
  expect(toSec(before) - toSec(after)).toBeGreaterThanOrEqual(59);
  expect(toSec(before) - toSec(after)).toBeLessThanOrEqual(62);
});

test('un sábado eliges cualquier sesión de la semana y la empiezas', async ({ page }) => {
  // Sábado de la semana 5: en la semana tipo es descanso.
  await page.clock.install({ time: new Date('2027-02-20T08:00:00-05:00') });
  await onboard(page);
  await dismissOverlays(page);
  // La recomendación va arriba, en una línea; el porqué completo, a un toque.
  const hero = page.getByRole('region', { name: 'Hoy para ti' });
  await expect(hero.getByText('Entrena hoy: Día A')).toBeVisible();
  await hero.getByRole('button', { name: /Por qué/ }).click();
  // Quedan 3 y 2 días: la recomendación lo dice.
  await expect(
    page.getByRole('dialog', { name: 'Tu día, explicado' }).getByText(/no alcanzas todas sin juntar días/),
  ).toBeVisible();
  await page.keyboard.press('Escape');

  // Cualquiera de las 3: la C.
  const card = page.getByRole('region', { name: 'Tu entreno' });
  await expect(card.getByText('0/3 hechas')).toBeVisible();
  await card.getByRole('radio', { name: 'Día C' }).click();
  await expect(card.getByRole('heading', { name: /Día C/ })).toBeVisible();
  await card.getByRole('link', { name: /^(Empezar Día C|Hacer el Día C)/ }).click();
  await expect(page).toHaveURL(/#\/entreno\/\d+$/);
  await expect(page.getByText(/Día C/).first()).toBeVisible();
  await showList(page);

  // Reloj de descanso a mano desde la sesión.
  await page.getByRole('button', { name: 'Descanso a mano' }).click();
  await page.getByRole('button', { name: '1:30', exact: true }).click();
  await expect(page.getByRole('timer')).toContainText(/1:[23]\d/);

  // De vuelta en Hoy, la sesión abierta se puede continuar.
  await page.goto('./#/');
  await expect(hero.getByText('Continúa el Día C')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Continuar Día C' })).toBeVisible();
});

test('desde el Plan se empieza cualquier sesión de esta semana', async ({ page }) => {
  await page.clock.install({ time: W5_MONDAY });
  await onboard(page);
  await dismissOverlays(page);
  await page.goto('./#/plan/sesion/5/C');
  await page.getByRole('link', { name: 'Hacer esta sesión hoy' }).click();
  await showList(page);
  await expect(page.getByRole('heading', { name: /^Día C/ })).toBeVisible();
  // Una de otra semana no se ofrece.
  await page.goto('./#/plan/sesion/6/A');
  await expect(page.getByRole('link', { name: 'Hacer esta sesión hoy' })).toHaveCount(0);
});

test('antes del ciclo 2 también se empieza un entreno desde Hoy (y el ciclo arranca esa semana)', async ({
  page,
}) => {
  // Martes 5 de enero de 2027; el ciclo 2 empieza el 18.
  await page.clock.install({ time: new Date('2027-01-05T08:00:00-05:00') });
  await onboard(page);
  await dismissOverlays(page);
  await trainAtGym(page);
  const card = page.getByRole('region', { name: 'Tu entreno' });
  await expect(card.getByText('Tu programa · Semana 1')).toBeVisible();
  await card.getByRole('radio', { name: 'Día B' }).click();
  await card.getByRole('button', { name: 'Empezar Día B' }).click();
  const sheet = page.getByRole('dialog', { name: 'Empieza tu programa' });
  await expect(sheet.getByText(/4 de enero de 2027/)).toBeVisible();
  await sheet.getByRole('button', { name: 'Empezar el Día B ahora' }).click();
  await showList(page);
  await expect(page.getByRole('heading', { name: /^Día B/ })).toBeVisible();
  await expect(page.getByText(/Semana 1/).first()).toBeVisible();

  await page.goto('./#/');
  await expect(
    page.getByRole('region', { name: 'Hoy para ti' }).getByText('Continúa el Día B'),
  ).toBeVisible();
});

test('antes del ciclo 2, el Plan ofrece empezar con una sesión de la semana 1', async ({ page }) => {
  await page.clock.install({ time: new Date('2027-01-05T08:00:00-05:00') });
  await onboard(page);
  await dismissOverlays(page);
  await page.goto('./#/plan/sesion/1/C');
  await page.getByRole('button', { name: 'Empezar tu programa con esta sesión' }).click();
  await page.getByRole('button', { name: 'Empezar el Día C ahora' }).click();
  await showList(page);
  await expect(page.getByRole('heading', { name: /^Día C/ })).toBeVisible();
});

test('entre ciclos se registra la semana 17 del ciclo 1 (con la fecha en que la hiciste)', async ({
  page,
}) => {
  // Martes 8 de diciembre de 2026: el ciclo 1 terminó el 4 y el ciclo 2 empieza el 18 de enero.
  await page.clock.install({ time: new Date('2026-12-08T08:00:00-05:00') });
  await onboard(page);
  await dismissOverlays(page);
  await importExampleHistory(page);
  await page.getByRole('button', { name: 'Importar ciclo 1' }).click();
  await expect(page.getByText(/Ciclo 1 importado/)).toBeVisible();
  await trainAtGym(page);

  const card = page.getByRole('region', { name: 'Tu entreno' });
  await expect(card.getByRole('radio', { name: 'Ciclo 1 · S17' })).toHaveAttribute('aria-checked', 'true');
  await expect(card.getByText(/Ciclo 1 · Semana 17/)).toBeVisible();
  await expect(card.getByText('0/3 hechas')).toBeVisible();

  await card.getByRole('radio', { name: 'Día C' }).click();
  await card.getByRole('button', { name: 'Empezar Día C' }).click();
  const sheet = page.getByRole('dialog', { name: 'Registrar Día C · Semana 17' });
  await sheet.getByRole('radio', { name: 'Ya la hice' }).click();
  await sheet.getByLabel('¿Qué día la hiciste?').fill('2026-12-04');
  await sheet.getByRole('button', { name: 'Anotar lo que hice' }).click();
  await showList(page);
  await expect(page.getByRole('heading', { name: /^Día C/ })).toBeVisible();

  // En el Plan del ciclo 1 queda como registrada (abierta).
  await page.goto('./#/plan/ciclo1/17/C');
  await expect(page.getByRole('link', { name: 'Continuar el registro' })).toBeVisible();

  // Y se puede cambiar a empezar el ciclo 2 en la misma tarjeta.
  await page.goto('./#/');
  await card.getByRole('radio', { name: 'Ciclo 2 · S1' }).click();
  await expect(card.getByText('Ciclo 2 · Semana 1')).toBeVisible();
});

test('Progreso → Músculos: mapa, brazos y medida del brazo', async ({ page }) => {
  await page.clock.install({ time: W5_MONDAY });
  await onboard(page);
  await dismissOverlays(page);
  await page.goto('./#/progreso');
  await page.getByRole('link', { name: 'Músculos', exact: true }).click();
  const map = page.getByRole('region', { name: 'Tus músculos' });
  await map.getByRole('radio', { name: 'Progreso' }).click();
  await expect(map.getByText('Aún no se puede comparar')).toBeVisible();
  await map.getByRole('radio', { name: 'Series' }).click();
  await map.getByRole('radio', { name: 'Esta semana' }).click();
  await expect(map.getByText('Sin series esta semana')).toBeVisible();
  await map.getByRole('radio', { name: 'Recuperación' }).click();
  await expect(map.getByText('de 11 frescos')).toBeVisible();
  // Cada músculo abre su detalle, desde la lista o desde el dibujo.
  await page
    .getByRole('region', { name: 'Por músculo' })
    .getByRole('button', { name: /^Bíceps/ })
    .click();
  // Sin series todavía, la ficha lo dice en vez de llenarse de ceros.
  await expect(
    page.getByRole('dialog', { name: 'Bíceps' }).getByText('Sin series en 8 semanas'),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await page
    .getByRole('region', { name: 'Por músculo' })
    .getByRole('button', { name: /^Pecho/ })
    .click();
  await expect(page.getByRole('dialog', { name: 'Pecho' })).toBeVisible();
  await page.keyboard.press('Escape');

  const arms = page.getByRole('region', { name: 'Brazos' });
  await expect(arms.getByText('Extensión de tríceps sobre la cabeza en polea')).toBeVisible();
  await arms.getByRole('button', { name: 'Medir' }).click();
  await page.getByLabel('Brazo contraído').fill('38,5');
  await page.getByRole('dialog', { name: 'Brazo' }).getByRole('button', { name: 'Guardar' }).click();
  await expect(arms.getByText(/38[.,]5 cm/).first()).toBeVisible();
});

test('series extra durante el entreno y editar la sesión ya terminada', async ({ page }) => {
  await page.clock.install({ time: W5_MONDAY });
  await onboard(page);
  await dismissOverlays(page);
  await page.getByRole('link', { name: /^Empezar Día A/ }).click();
  await showList(page);

  const first = page.locator('article').first();
  const name = (await first.getAttribute('aria-label'))!;
  await first.getByRole('button', { name: /^Registrar serie 1 como planeada/ }).click();
  await first.getByRole('button', { name: `Serie extra de ${name}` }).click();
  const editor = page.getByRole('dialog', { name: new RegExp(`${name} · serie \\d+ · extra`) });
  await editor.getByRole('button', { name: 'Guardar serie' }).click();
  await expect(
    first.getByRole('button', { name: new RegExp(`^Editar serie \\d+ \\(extra\\) de ${name}`) }),
  ).toBeVisible();
  await expect(page.getByText(/\+ 1 extra/).first()).toBeVisible();

  await logPlannedSets(page);
  await page.getByRole('button', { name: 'Terminar sesión' }).click();
  await page
    .getByRole('group', { name: 'RPE de la sesión' })
    .getByRole('button', { name: '8', exact: true })
    .click();
  await page.getByRole('button', { name: 'Guardar y ver resumen' }).click();

  // El resumen muestra lo que hiciste, con la serie extra.
  const done = page.getByRole('region', { name: 'Lo que hiciste' });
  await expect(done.getByText('extra')).toBeVisible();

  // Editar: borrar una serie (y deshacer) y cambiar el RPE.
  await page.getByRole('button', { name: 'Editar sesión' }).click();
  await expect(page).toHaveURL(/editar=1/);
  await expect(page.getByText(/Editando · Semana 5/)).toBeVisible();
  const card = page.locator('article').first();
  await card.getByRole('button', { name: `Editar serie 1 de ${name}` }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Borrar' }).click();
  await expect(card.getByRole('button', { name: 'Registrar serie 1 como planeada' })).toBeVisible();
  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(card.getByRole('button', { name: 'Serie 1 registrada' })).toBeVisible();

  const details = page.getByRole('region', { name: 'Datos de la sesión' });
  await details
    .getByRole('group', { name: 'RPE de la sesión' })
    .getByRole('button', { name: '6', exact: true })
    .click();
  await page.getByRole('button', { name: 'Listo' }).last().click();
  await expect(page).toHaveURL(/#\/entreno\/\d+$/);
  await expect(
    page.getByText('RPE de sesión').locator('xpath=..').getByText('6 de 10', { exact: true }),
  ).toBeVisible();
});

test('una sesión que no hiciste se descarta, con deshacer', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-08T08:00:00-05:00') });
  await onboard(page);
  await dismissOverlays(page);
  await importExampleHistory(page);
  await page.getByRole('button', { name: 'Importar ciclo 1' }).click();
  await expect(page.getByText(/Ciclo 1 importado/)).toBeVisible();
  await trainAtGym(page);

  const card = page.getByRole('region', { name: 'Tu entreno' });
  await card.getByRole('radio', { name: 'Día C' }).click();
  await card.getByRole('button', { name: 'Empezar Día C' }).click();
  const sheet = page.getByRole('dialog', { name: 'Registrar Día C · Semana 17' });
  await sheet.getByRole('radio', { name: 'Ya la hice' }).click();
  await sheet.getByLabel('¿Qué día la hiciste?').fill('2026-12-04');
  await sheet.getByRole('button', { name: 'Anotar lo que hice' }).click();
  await showList(page);
  await page
    .getByRole('button', { name: /^Registrar serie 1 como planeada/ })
    .first()
    .click();

  await page.getByRole('button', { name: 'No la hice: descartar' }).click();
  const confirm = page.getByRole('dialog', { name: 'Descartar esta sesión' });
  await expect(confirm.getByText(/Día C · Semana 17/)).toBeVisible();
  await expect(confirm.getByText(/versión estimada del ciclo 1 se queda/)).toBeVisible();
  await confirm.getByRole('button', { name: 'Descartar sesión' }).click();
  await expect(page).toHaveURL(/#\/$/);
  // Deshacer la devuelve, con su serie.
  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(page.getByText(/Sesión en curso/)).toBeVisible();
  await page.goto('./#/plan/ciclo1/17/C');
  await expect(page.getByRole('link', { name: 'Continuar el registro' })).toBeVisible();
});

test('descartar el entreno que arrancó el ciclo 2 devuelve la fecha de inicio', async ({ page }) => {
  await page.clock.install({ time: new Date('2027-01-05T08:00:00-05:00') });
  await onboard(page);
  await dismissOverlays(page);
  await trainAtGym(page);
  const card = page.getByRole('region', { name: 'Tu entreno' });
  await card.getByRole('radio', { name: 'Día B' }).click();
  await card.getByRole('button', { name: 'Empezar Día B' }).click();
  await page.getByRole('button', { name: 'Empezar el Día B ahora' }).click();
  await showList(page);

  await page.getByRole('button', { name: 'No la hice: descartar' }).click();
  const confirm = page.getByRole('dialog', { name: 'Descartar esta sesión' });
  const revert = confirm.getByRole('checkbox', { name: /18 de enero de 2027/ });
  await expect(revert).toBeChecked();
  await confirm.getByRole('button', { name: 'Descartar sesión' }).click();
  await expect(page).toHaveURL(/#\/$/);
  // Vuelve la pretemporada: empezar un entreno pide otra vez arrancar el ciclo.
  await expect(card.getByText('Al empezar una sesión, tu programa arranca esta semana.')).toBeVisible();
  await expect(card.getByRole('button', { name: 'Empezar Día A' })).toBeVisible();
});

test('Hoy: un número con el check-in, un botón para empezar y lo diario a un toque', async ({ page }) => {
  await page.clock.install({ time: W5_MONDAY });
  await onboard(page);
  await dismissOverlays(page);
  const hero = page.getByRole('region', { name: 'Hoy para ti' });
  // Sin check-in no hay número.
  await expect(hero.getByText('¿Cómo te sientes hoy?')).toBeVisible();
  await expect(hero.getByRole('button', { name: /Gym/ })).toHaveCount(0);

  await page.goto('./#/checkin');
  await page.getByLabel('Horas de sueño').fill('8');
  for (const [g, v] of [
    ['Calidad del sueño', '5'],
    ['Dolor muscular', '1'],
    ['Estrés', '1'],
    ['Ganas de entrenar', '5'],
  ])
    await page
      .getByRole('group', { name: g })
      .getByRole('button', { name: new RegExp(`^${v} `) })
      .click();
  await page.getByRole('button', { name: 'No', exact: true }).click();
  await page.getByRole('button', { name: 'Guardar check-in' }).click();
  await page.goto('./#/');

  await hero.getByRole('button', { name: /^100 % Alta · Gym/ }).click();
  const why = page.getByRole('dialog', { name: 'Tu día, explicado' });
  await expect(why.getByText('Tu check-in de hoy').first()).toBeVisible();
  await expect(why.getByRole('heading', { name: 'Kickboxing' })).toBeVisible();
  await expect(why.getByText('Cómo se calcula')).toBeVisible();
  await page.keyboard.press('Escape');

  // La sesión de hoy a un toque.
  await expect(page.getByRole('link', { name: 'Empezar Día A' })).toBeVisible();

  // Creatina en 1 toque; lo demás, en "Ver todo".
  const creatine = page.getByRole('button', { name: /^Creatina/ });
  await creatine.click();
  await expect(creatine).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Ver todo' }).click();
  const day = page.getByRole('region', { name: 'Tu día' });
  await expect(day.getByRole('button', { name: 'Marcar creatina tomada' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(day.getByRole('img', { name: /^Sueño: 8 h/ })).toBeVisible();
});

test('el check-in trae el sueño que ya registraste, y registrar el sueño después lo actualiza', async ({
  page,
}) => {
  await page.clock.install({ time: W5_MONDAY });
  await onboard(page);
  await dismissOverlays(page);
  // Primero el sueño.
  await page.getByRole('button', { name: 'Registro rápido' }).click();
  await page.getByRole('button', { name: 'Sueño', exact: true }).click();
  await page.getByLabel('O escribe las horas directo').fill('7,5');
  await page
    .getByRole('group', { name: 'Calidad del sueño' })
    .getByRole('button', { name: '4 Buena' })
    .click();
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByText('Sueño: 7.5 h')).toBeVisible();

  // El check-in ya lo tiene.
  await page.goto('./#/checkin');
  await expect(page.getByLabel('Horas de sueño')).toHaveValue('7.5');
  await expect(page.getByText(/^De tu registro de sueño de hoy/)).toBeVisible();
  await expect(
    page.getByRole('group', { name: 'Calidad del sueño' }).getByRole('button', { name: '4 Buena' }),
  ).toHaveAttribute('aria-pressed', 'true');
  for (const [g, v] of [
    ['Dolor muscular', '1 Nada'],
    ['Estrés', '2 Poco'],
    ['Ganas de entrenar', '4 Muchas'],
  ])
    await page.getByRole('group', { name: g }).getByRole('button', { name: v }).click();
  await expect(page.getByText(/Lo que más restó: estrés \(−4\) · ganas \(−4\)/)).toBeVisible();
  await page.getByRole('button', { name: 'Guardar check-in' }).click();

  // Corregir el sueño después actualiza el check-in (menos de 6 h: no sale verde).
  await page.getByRole('button', { name: 'Registro rápido' }).click();
  await page.getByRole('button', { name: 'Sueño', exact: true }).click();
  await expect(page.getByLabel('O escribe las horas directo')).toHaveValue('7.5');
  await page.getByLabel('O escribe las horas directo').fill('5');
  await expect(page.getByText(/se actualiza con este sueño/)).toBeVisible();
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByText('Sueño: 5.0 h · check-in actualizado')).toBeVisible();
  await page.goto('./#/checkin');
  await expect(page.getByLabel('Horas de sueño')).toHaveValue('5');
  await expect(page.getByText(/Dormiste menos de 6 h/)).toBeVisible();
});

test('calculadora de discos en libras', async ({ page }) => {
  await page.clock.install({ time: W5_MONDAY });
  await onboard(page);
  await dismissOverlays(page);
  await page.getByRole('link', { name: /^Empezar Día A/ }).click();
  await page.getByRole('button', { name: 'Empezar las series' }).click();
  await page.getByRole('button', { name: 'Más opciones' }).click();
  await page.getByRole('button', { name: 'Calculadora de discos' }).click();
  const sheet = page.getByRole('dialog', { name: 'Calculadora de discos' });
  await expect(sheet.getByRole('radio', { name: 'lb' })).toHaveAttribute('aria-checked', 'true');
  await expect(sheet.getByText('Barra de 45 lb')).toBeVisible();
  await expect(sheet.getByText(/^En la barra: \d+ lb = [\d,]+ kg$/)).toBeVisible();
  await expect(sheet.getByText(/El plan pide [\d,]+ kg/)).toBeVisible();
  // Cambiar a kg y volver.
  await sheet.getByRole('radio', { name: 'kg' }).click();
  await expect(sheet.getByText('Barra de 20 kg')).toBeVisible();
  await sheet.getByRole('radio', { name: 'lb' }).click();
  await expect(sheet.getByText('Barra de 45 lb')).toBeVisible();
});

test('sin equipo: entre ciclos se entrena donde estés y cuenta en músculos y análisis', async ({ page }) => {
  // Lunes 21 de diciembre de 2026: vacaciones entre ciclos.
  await page.clock.install({ time: new Date('2026-12-21T08:00:00-05:00') });
  await onboard(page);
  await dismissOverlays(page);
  const where = page.getByRole('radiogroup', { name: 'Dónde entrenas hoy' });
  await expect(where.getByRole('radio', { name: 'Sin equipo' })).toHaveAttribute('aria-checked', 'true');
  const card = page.getByRole('region', { name: 'Tu entreno' });
  await expect(card.getByText('Semana 1 de 4 · Adaptación')).toBeVisible();
  await card.getByRole('radio', { name: 'Día B' }).click();
  await expect(card.getByText(/Cadena posterior y jalón/)).toBeVisible();
  await card.getByRole('button', { name: 'Empezar Día B' }).click();
  await showList(page);
  await expect(page.getByRole('heading', { name: 'Día B – Cadena posterior y jalón' })).toBeVisible();
  await expect(page.getByText(/^Sin equipo · Semana 1/)).toBeVisible();

  // La mochila es opcional: el editor pide su peso.
  await page.getByRole('button', { name: 'Editar serie 1 de Hip thrust a una pierna' }).click();
  await expect(page.getByText('Mochila (kg, opcional)')).toBeVisible();
  await page.getByRole('button', { name: 'Guardar serie' }).click();
  // Las variantes más fáciles o difíciles, a un toque.
  await page.getByRole('button', { name: 'Sustituir Curl nórdico' }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: /Curl deslizante/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await page
    .getByRole('button', { name: /^Registrar serie 1 como planeada/ })
    .first()
    .click();

  await page.getByRole('button', { name: 'Terminar', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: '7', exact: true }).click();
  await page.getByRole('button', { name: 'Guardar y ver resumen' }).click();
  await expect(page.getByText(/· sin equipo/)).toBeVisible();
  await expect(page.getByText('Repeticiones', { exact: true })).toBeVisible();

  await page.goto('./#/');
  await expect(card.getByText('1/3 hechas')).toBeVisible();
  await expect(card.getByRole('radio', { name: 'Día B, hecha' })).toBeVisible();
  // Gimnasio sigue a un toque (el ciclo 2 sin tocar).
  await where.getByRole('radio', { name: 'Gimnasio' }).click();
  await expect(card.getByText('Tu programa · Semana 1')).toBeVisible();

  await page.goto('./#/analisis');
  await expect(page.getByText('Sin equipo: 1 sesión en 4 semanas').first()).toBeVisible();
});

test('Análisis: tu semana contra lo tuyo, patrones con su margen y el plan', async ({ page }) => {
  await page.clock.install({ time: new Date('2027-03-03T07:00:00-05:00') });
  await onboard(page);
  await dismissOverlays(page);
  await page.goto('./#/ajustes/datos');
  await page.getByRole('button', { name: 'Cargar datos de demostración' }).click();
  await page.getByRole('button', { name: 'Cargar de todas formas' }).click();
  await expect(page.getByRole('button', { name: 'Borrar datos de demostración' })).toBeVisible();
  await page.goto('./#/analisis');
  const week = page.getByRole('region', { name: 'Tu semana contra lo tuyo' });
  await expect(week.getByText(/de 8 en tu rango/)).toBeVisible();
  await expect(week.getByRole('listitem')).toHaveCount(8);
  await page.getByRole('radio', { name: 'Patrones' }).click();
  const why = page.getByRole('region', { name: 'Qué te ayuda y qué te frena' });
  await expect(why.getByRole('heading', { name: 'Tu fuerza' })).toBeVisible();
  await expect(why.getByText('Aún reuniendo datos (días con y sin):').first()).toBeVisible();
  await page.getByRole('radio', { name: 'Tu plan' }).click();
  await expect(page.getByRole('heading', { name: 'Para tu próximo ciclo' })).toBeVisible();
});

test('Músculos: tocar el cuerpo en 3D enciende el músculo y abre su detalle', async ({ page }) => {
  await onboard(page);
  await dismissOverlays(page);
  await page.goto('./#/progreso?tab=musculos');
  const map = page.getByRole('region', { name: 'Tus músculos' });
  const body = map.locator('canvas[role=img], [role=img]:has(svg)');
  await expect(body).toBeVisible();
  await page.waitForTimeout(2500); // la figura carga y se detiene
  if (await map.locator('canvas').count()) {
    const box = (await body.boundingBox())!;
    // Arrastrar da la vuelta; el botón la deshace.
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + 60, y);
    await page.mouse.down();
    await page.mouse.move(box.x + 320, y, { steps: 8 });
    await page.mouse.up();
    await map.getByRole('button', { name: 'Ver de frente' }).click();
    await expect(map.getByRole('button', { name: 'Ver de espalda' })).toBeVisible();
    await page.waitForTimeout(2000);
    await page.evaluate(() => window.scrollTo(0, 0));
    const b = (await body.boundingBox())!;
    await page.touchscreen.tap(b.x + b.width * 0.46, b.y + b.height * 0.25);
  } else await map.locator('path', { hasText: 'Pecho' }).first().click({ force: true });
  await expect(map.getByText('Pecho', { exact: true }).first()).toBeAttached();
  await map.getByRole('button', { name: 'Ver detalle' }).click();
  await expect(page.getByRole('dialog', { name: 'Pecho' })).toBeVisible();
});

test('Músculos: sin 3D, queda el dibujo plano', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await onboard(page);
  await dismissOverlays(page);
  await page.goto('./#/progreso?tab=musculos');
  const map = page.getByRole('region', { name: 'Tus músculos' });
  await expect(map.locator('svg[viewBox="40 85 648 1268"]')).toBeVisible();
  await expect(map.locator('canvas')).toHaveCount(0);
});

test('una serie a la vez: calentar, cambiar la carga, descansar y seguir', async ({ page }) => {
  await page.clock.install({ time: W5_MONDAY });
  await onboard(page);
  await dismissOverlays(page);
  await page.getByRole('link', { name: /^Empezar Día A/ }).click();
  await page.getByRole('button', { name: 'Empezar las series' }).click();
  const name = (await page.getByRole('heading', { level: 1 }).textContent())!;
  await expect(page.getByText('Serie 1 de 4')).toBeVisible();

  await page.getByRole('button', { name: 'Carga más 2.5' }).click();
  await expect(page.getByRole('group', { name: 'Carga' })).toContainText('52.5 kg');
  // Un doble toque no guarda dos series ni se salta el descanso.
  await page.getByRole('button', { name: 'Hecho' }).dblclick();
  const timer = page.getByRole('timer');
  await expect(timer).toContainText(/\d:\d\d/);
  await expect(page.getByText(`¿Cuántas más podías en ${name}?`)).toBeVisible();
  await page.getByRole('group', { name: 'RIR' }).getByRole('button', { name: '3', exact: true }).click();
  await expect(
    page.getByRole('group', { name: 'RIR' }).getByRole('button', { name: '3', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');

  // Sumar tiempo y empezar antes.
  const sec = async () => {
    const [m, s] = (await timer.textContent())!.split(':').map(Number);
    return m * 60 + s;
  };
  const before = await sec();
  await page.getByRole('button', { name: 'Sumar 30 s' }).click();
  expect(await sec()).toBeGreaterThan(before + 25);
  await page.clock.runFor(1000);
  await page.getByRole('button', { name: 'Empezar ya' }).click();

  // La segunda serie parte de la carga que usaste.
  await expect(page.getByText('Serie 2 de 4')).toBeVisible();
  await expect(page.getByRole('group', { name: 'Carga' })).toContainText('52.5 kg');

  // Saltar a otro ejercicio y volver a la lista, que tiene lo mismo.
  await page.getByRole('button', { name: 'Ejercicio siguiente' }).click();
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveText(name);
  await showList(page);
  await expect(page.getByText(/· 1\/\d+ series/)).toBeVisible();
  const first = page.getByRole('article', { name, exact: true }).first();
  await expect(first.getByRole('button', { name: /^Editar serie 1 de/ })).toContainText(/52\.5 kg\s*RIR 3/);
  // La vista elegida se recuerda.
  await page.reload();
  await expect(page.getByRole('button', { name: 'Una a una' })).toBeVisible();
});

test('una serie a la vez: la última lleva a terminar', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-21T08:00:00-05:00') });
  await onboard(page);
  await dismissOverlays(page);
  await page.getByRole('button', { name: 'Empezar Día A' }).click();
  await page.getByRole('button', { name: 'Empezar las series' }).click();
  const end = page.getByRole('heading', { name: /^Hiciste las \d+ series$/ });
  for (let i = 0; i < 60 && !(await end.isVisible()); i++) {
    await page.getByRole('button', { name: 'Hecho' }).click();
    const go = page.getByRole('button', { name: 'Empezar ya' });
    await expect(go.or(end)).toBeVisible();
    await page.clock.runFor(1000);
    if (await go.isVisible()) await go.click();
    await expect(page.getByRole('button', { name: 'Hecho' }).or(end)).toBeVisible();
  }
  await expect(end).toBeVisible();
  await page.getByRole('button', { name: 'Terminar sesión' }).click();
  await page.getByRole('dialog').getByRole('button', { name: '7', exact: true }).click();
  await page.getByRole('button', { name: 'Guardar y ver resumen' }).click();
  await expect(page.getByText('RPE de sesión')).toBeVisible();
});

test('check-in de un toque: "Bien" da el número, se explica y se deshace', async ({ page }) => {
  await page.clock.install({ time: W5_MONDAY });
  await onboard(page);
  await dismissOverlays(page);
  const hero = page.getByRole('region', { name: 'Hoy para ti' });
  await hero.getByRole('button', { name: 'Bien', exact: true }).click();
  await hero.getByRole('button', { name: /^85 % Alta · Gym/ }).click();
  await expect(page.getByText(/en tus promedios de sueño no cuenta/)).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(hero.getByText('¿Cómo te sientes hoy?')).toBeVisible();

  // Si algo va mal: parte de un día normal y cambias solo eso.
  await hero.getByRole('link', { name: 'Algo va mal' }).click();
  await expect(
    page.getByRole('group', { name: 'Estrés' }).getByRole('button', { name: '2 Poco' }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel('Horas de sueño')).toHaveValue('');
});

test('la barra de abajo anota lo que escribes y dice cuando no entiende', async ({ page }) => {
  await page.clock.install({ time: W5_MONDAY });
  await onboard(page);
  await dismissOverlays(page);
  const bar = page.getByRole('button', { name: 'Registro rápido' });
  await bar.click();
  const field = page.getByRole('textbox', { name: 'Registra o busca algo' });
  await field.fill('un litro de agua');
  await page.getByRole('button', { name: 'Anotar 1000 ml de agua' }).click();
  await expect(page.getByRole('button', { name: /^Agua 1\.0 \// })).toBeVisible();

  await bar.click();
  await field.fill('asdf qwer');
  await expect(page.getByText(/No lo entiendo todavía/)).toBeVisible();
  await field.fill('3 huevos con arepa');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('¿Qué comiste?')).toHaveValue('3 huevos con arepa');
  await page.keyboard.press('Escape');

  await bar.click();
  await field.fill('sentadilla');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#\/guia\/ejercicios\//);
});

test('en Hoy, "Sin equipo" está a la vista un día de gimnasio y empieza desde ahí', async ({ page }) => {
  await page.clock.install({ time: W5_MONDAY });
  await onboard(page);
  await dismissOverlays(page);
  const where = page.getByRole('radiogroup', { name: 'Dónde entrenas hoy' });
  await expect(where.getByRole('radio', { name: 'Gimnasio' })).toHaveAttribute('aria-checked', 'true');
  await where.getByRole('radio', { name: 'Sin equipo' }).click();
  const card = page.getByRole('region', { name: 'Tu entreno' });
  await expect(card.getByText('Semana 1 de 4 · Adaptación')).toBeVisible();
  await card.getByRole('button', { name: 'Empezar Día A' }).click();
  await showList(page);
  await expect(page.getByText(/^Sin equipo · Semana 1/)).toBeVisible();
});

test('tendencias: el número cambia con el periodo y al tocar la gráfica', async ({ page }) => {
  await page.clock.install({ time: W5_MONDAY });
  await onboard(page);
  await dismissOverlays(page);
  await page.getByRole('button', { name: /^Agua .*\+600 ml$/ }).click();
  await page.goto('./#/progreso?tab=nutricion');
  const water = page.getByRole('region', { name: 'Agua' });
  await expect(water.getByText('0.6 L al día', { exact: true }).first()).toBeVisible();
  await water.getByRole('radio', { name: '7 días' }).click();
  await expect(water.getByText('Promedio de 7 días')).toBeVisible();
  await water.locator('svg').last().click();
  await expect(water.getByText('Lunes 15 feb').first()).toBeVisible();
});

test('terminar sin haber anotado series ofrece descartar', async ({ page }) => {
  await page.clock.install({ time: W5_MONDAY });
  await onboard(page);
  await dismissOverlays(page);
  await page.getByRole('link', { name: /^Empezar Día A/ }).click();
  await showList(page);
  await page.getByRole('button', { name: 'Terminar', exact: true }).click();
  await expect(page.getByText('No anotaste ninguna serie.', { exact: false })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'No la hice: descartar' }).click();
  await page.getByRole('button', { name: 'Descartar sesión' }).click();
  await expect(page.getByText('Sesión descartada')).toBeVisible();
  await expect(page.getByRole('link', { name: /^Empezar Día A/ })).toBeVisible();
});

test('un enlace a una sesión que no existe lo dice y deja volver', async ({ page }) => {
  await page.clock.install({ time: W5_MONDAY });
  await onboard(page);
  await dismissOverlays(page);
  for (const id of ['99999', 'otra']) {
    await page.goto(`./#/entreno/${id}`);
    await expect(page.getByRole('heading', { name: 'No encontré esa sesión' })).toBeVisible();
    await page.getByRole('link', { name: 'Volver a Hoy' }).click();
    await expect(page.getByRole('heading', { name: 'Tu día' })).toBeVisible();
  }
});

test('mover una sesión: no deja taparla con otra y moverla dos veces no la duplica', async ({ page }) => {
  await page.clock.install({ time: W5_MONDAY });
  await onboard(page);
  await dismissOverlays(page);
  const monday = await page.evaluate(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const plus = (n: number) =>
    new Date(Date.parse(`${monday}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
  await page.goto(`./#/plan/s/${monday}`);
  const sheet = page.getByRole('dialog', { name: 'Mover sesión' });
  const open = () =>
    page
      .getByRole('button', { name: /^Mover la sesión/ })
      .first()
      .click();
  await open();
  await sheet.getByLabel('Nuevo día').fill(plus(2));
  await expect(sheet.getByText('Ese día ya tiene el Día B.', { exact: false })).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Mover' })).toBeDisabled();
  for (const day of [1, 3]) {
    if (day === 3) await open();
    await sheet.getByLabel('Nuevo día').fill(plus(day));
    await sheet.getByRole('button', { name: 'Mover' }).click();
    await expect(sheet).toBeHidden();
    await expect(page.getByRole('link', { name: 'Día A' })).toHaveCount(1);
  }
  await expect(page.getByRole('button', { name: /^Mover la sesión/ })).toHaveCount(3);
});

test('la siguiente serie: si la anterior salió pesada propone menos, y solo cambia si lo aceptas', async ({
  page,
}) => {
  await page.clock.install({ time: W5_MONDAY });
  await onboard(page);
  await dismissOverlays(page);
  await page.getByRole('link', { name: /^Empezar Día A/ }).click();
  await page.getByRole('button', { name: 'Empezar las series' }).click();
  const card = page.getByRole('group', { name: 'Carga para la siguiente serie' });
  const kg = async () =>
    Number(
      (await page.getByRole('group', { name: 'Carga', exact: true }).innerText()).match(/([\d.]+) kg/)![1],
    );
  // Pasa de ejercicio hasta uno pesado con más de una serie.
  let start = 0;
  for (let i = 0; i < 12 && !start; i++) {
    const load = page.getByRole('group', { name: 'Carga', exact: true });
    await expect(page.getByRole('button', { name: 'Hecho' })).toBeVisible();
    const many = /Serie 1 de [2-9]/.test(await page.getByRole('main').innerText());
    if (many && (await load.count()) && /\d kg/.test(await load.innerText()) && (await kg()) >= 60)
      start = await kg();
    else await page.getByRole('button', { name: 'Ejercicio siguiente' }).click();
  }
  expect(start).toBeGreaterThanOrEqual(60);

  // Tal como la pide el plan: sin propuesta.
  await expect(card).toHaveCount(0);
  // Se quedó corto de repeticiones.
  const reps = page.getByRole('group', { name: 'Repeticiones' });
  await reps.getByRole('button', { name: 'Repeticiones menos 1' }).click();
  await reps.getByRole('button', { name: 'Repeticiones menos 1' }).click();
  await page.getByRole('button', { name: 'Hecho' }).click();
  await expect(card).toBeVisible();
  await expect(card).toContainText(/Hiciste \d+ de \d+/);
  const use = card.getByRole('button', { name: /^Usar/ });
  const offered = Number((await use.innerText()).match(/[\d.]+/)![0]);
  expect(offered).toBeLessThan(start);
  // Sin tocarla, lo que sigue dice la carga que llevas; al aceptarla, la nueva.
  await expect(page.getByText(new RegExp(`Sigue: .*${start} kg`))).toBeVisible();
  await use.click();
  await expect(page.getByText(new RegExp(`Sigue: .*${offered} kg`))).toBeVisible();
  await page.clock.runFor(1000);
  await page.getByRole('button', { name: 'Empezar ya' }).click();
  expect(await kg()).toBe(offered);
  await card.getByRole('button', { name: /^Volver a/ }).click();
  expect(await kg()).toBe(start);
});

test('día doble: dice el orden y que sobra el cardio, y la clase se corrige y se borra', async ({ page }) => {
  await page.clock.install({ time: W5_MONDAY });
  await onboard(page);
  await dismissOverlays(page);
  await page.goto('./#/');
  const card = page.getByRole('region', { name: 'Kickboxing', exact: true });
  await expect(card.getByText(/Primero las pesas/)).toHaveCount(0);
  await card.getByRole('button', { name: 'Hoy también voy' }).click();
  await expect(card.getByText(/Primero las pesas/)).toBeVisible();
  await expect(card.getByText(/sin cardio extra/)).toBeVisible();

  // Dentro del entreno, el cardio opcional dice lo mismo; al acabar la última serie no queda descanso.
  await page.getByRole('link', { name: /^Empezar Día A/ }).click();
  await showList(page);
  await expect(page.getByText(/hoy no hace falta/)).toBeVisible();
  await logPlannedSets(page);
  await expect(page.getByRole('button', { name: 'Saltar' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Terminar sesión' }).click();
  await page
    .getByRole('group', { name: 'RPE de la sesión' })
    .getByRole('button', { name: '8', exact: true })
    .click();
  await page.getByRole('button', { name: 'Guardar y ver resumen' }).click();
  await page.goto('./#/');
  await expect(page.getByText('Pesas hechas. Falta kickboxing')).toBeVisible();

  const sheet = page.getByRole('dialog', { name: 'Clase de kickboxing' });
  const save = async (rpe: string, button: string) => {
    await sheet.getByRole('button', { name: rpe, exact: true }).click();
    await sheet.getByRole('button', { name: button }).click();
  };
  await card.getByRole('button', { name: 'Registrar clase' }).click();
  await save('7', 'Guardar clase');
  await expect(page.getByText('Día completo')).toBeVisible();
  await expect(card.getByText('60 min · RPE 7')).toBeVisible();
  await card.getByRole('button', { name: 'Corregir' }).click();
  await save('9', 'Guardar cambios');
  await expect(card.getByText('60 min · RPE 9')).toBeVisible();
  await card.getByRole('button', { name: 'Corregir' }).click();
  await sheet.getByRole('button', { name: 'Borrar clase' }).click();
  await expect(card.getByRole('button', { name: 'Registrar clase' })).toBeVisible();
  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(card.getByText('60 min · RPE 9')).toBeVisible();

  // Atrás con una hoja abierta la cierra: antes quedaba encima de la otra pantalla.
  await page.goto('./#/plan');
  await page.getByRole('button', { name: 'Registro rápido' }).click();
  await expect(page.getByRole('dialog', { name: 'Registrar' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('día doble antes del ciclo: "también voy" da los consejos aunque no haya sesión del plan', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-12-28T07:00:00-05:00') });
  await onboard(page);
  await dismissOverlays(page);
  await page.goto('./#/');
  const card = page.getByRole('region', { name: 'Kickboxing', exact: true });
  await card.getByRole('button', { name: 'Hoy también voy' }).click();
  await expect(card.getByText(/Primero las pesas/)).toBeVisible();
  await card.getByRole('button', { name: 'Hoy no voy' }).click();
  await expect(card.getByText(/Primero las pesas/)).toHaveCount(0);
  // Una clase de ayer que se quedó sin anotar no cuenta como de hoy.
  await card.getByRole('button', { name: 'Registrar clase' }).click();
  const sheet = page.getByRole('dialog', { name: 'Clase de kickboxing' });
  await sheet.getByRole('button', { name: 'Ayer' }).click();
  await sheet.getByRole('button', { name: '6', exact: true }).click();
  await sheet.getByRole('button', { name: 'Guardar clase' }).click();
  await expect(card.getByRole('button', { name: 'Registrar clase' })).toBeVisible();
  await card.getByRole('button', { name: 'Registrar clase' }).click();
  await expect(sheet.getByRole('region', { name: 'Tus últimas clases' })).toContainText('27 dic');
});
