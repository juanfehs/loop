import { expect, test } from '@playwright/test';
import { dismissOverlays, onboard, W5_MONDAY, waitForServiceWorker } from './helpers';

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
  await page.getByRole('link', { name: 'Empezar entreno' }).click();
  await expect(page).toHaveURL(/#\/entreno\/\d+/);

  // Registrar una serie planeada toma 1 toque.
  const first = page.getByRole('button', { name: /^Registrar serie 1 como planeada/ }).first();
  await first.click();
  await expect(page.getByRole('button', { name: 'Serie 1 registrada' }).first()).toBeVisible();

  // Todas las demás series con un toque cada una.
  const pending = page.getByRole('button', { name: /como planeada$/ });
  for (let guard = 0; guard < 200 && (await pending.count()) > 0; guard++)
    await pending.first().dispatchEvent('click');
  await expect(pending).toHaveCount(0);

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
  expect(saved.sets).toBeGreaterThan(15);
});

test('el temporizador marca bien tras 60 s en segundo plano', async ({ page }) => {
  await page.clock.install({ time: W5_MONDAY });
  await onboard(page);
  await dismissOverlays(page);
  await page.goto('./#/entreno/hoy');
  await expect(page).toHaveURL(/#\/entreno\/\d+/);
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

test('un sábado puedes hacer la sesión que te falta de la semana', async ({ page }) => {
  // Sábado de la semana 5: en la semana tipo es descanso.
  await page.clock.install({ time: new Date('2027-02-20T08:00:00-05:00') });
  await onboard(page);
  await dismissOverlays(page);
  const card = page.getByRole('region', { name: 'Sesión de hoy' });
  await expect(card.getByText('Te falta la del lunes · hazla hoy')).toBeVisible();
  await expect(card.getByText('Semana: 0/3 sesiones')).toBeVisible();

  // Elegir otra: la del viernes (C).
  await card.getByRole('button', { name: 'Elegir otra sesión' }).click();
  await page.getByRole('link', { name: /Día C/ }).click();
  await expect(page).toHaveURL(/#\/entreno\/\d+$/);
  await expect(page.getByText(/Día C/).first()).toBeVisible();

  // De vuelta en Hoy, la sesión abierta se puede continuar.
  await page.goto('./#/');
  await expect(card.getByRole('link', { name: 'Continuar entreno' })).toBeVisible();
});
