import { expect, type Page } from '@playwright/test';

/** Lunes de la semana 5 si el ciclo arranca el 18 de enero de 2027 (fecha por defecto del JSON). */
export const W5_MONDAY = new Date('2027-02-15T07:00:00-05:00');

export async function onboard(page: Page) {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Bienvenido a Loop' })).toBeVisible();
  await page.getByLabel('Fecha de inicio (lunes)').fill('2027-01-18');
  await page.getByLabel('Estatura').fill('180');
  await page.getByLabel('Peso hoy').fill('80');
  await page.getByLabel('Meta').fill('82');
  await page.getByLabel('Otro deporte que practicas (opcional)').fill('Kickboxing');
  // Las marcas de referencia de la plantilla: las cargas quedan iguales a las del manual.
  for (const [lift, kg] of [
    ['Sentadilla trasera', '122,5'],
    ['Press banca', '102,5'],
    ['Peso muerto', '125'],
  ]) {
    await page.getByLabel(`${lift}, kg`).fill(kg);
    await page.getByLabel(`${lift}, repeticiones`).fill('1');
  }
  await page.getByRole('button', { name: 'Empezar' }).click();
  await expect(page.getByRole('navigation', { name: 'Navegación principal' })).toBeVisible();
}

export async function waitForServiceWorker(page: Page) {
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((res) => {
        navigator.serviceWorker.addEventListener('controllerchange', () => res(), { once: true });
        setTimeout(res, 5000);
      });
    }
    return !!reg.active;
  });
}

/** Hoy → "Otro entreno": la hoja con todas las sesiones posibles. */
export async function openTrainSheet(page: Page) {
  await page.getByRole('button', { name: 'Otro entreno' }).click();
  await expect(page.getByRole('dialog', { name: 'Elige tu entreno' })).toBeVisible();
}

/** El entreno abre una serie a la vez; "Lista" muestra todas. La elección se recuerda. */
export async function showList(page: Page) {
  await expect(page).toHaveURL(/#\/entreno\/\d+/);
  await page.getByRole('button', { name: 'Lista', exact: true }).click();
}

/** En la hoja de entrenos, entre ciclos se abre "Sin equipo": cambia a Gimnasio. */
export async function trainAtGym(page: Page) {
  await openTrainSheet(page);
  await page
    .getByRole('radiogroup', { name: 'Dónde entrenas hoy' })
    .getByRole('radio', { name: 'Gimnasio' })
    .click();
}

/** El historial del ciclo 1 ya no viene con la app: se importa el de ejemplo (inventado) desde Ajustes. */
export async function importExampleHistory(page: Page) {
  await page.goto('./#/ajustes');
  await page
    .getByLabel('Importar programa o historial (JSON)')
    .setInputFiles('src/data/fixtures/historial_ejemplo.json');
  await expect(page.getByText('Historial del ciclo 1 importado')).toBeVisible();
  await page.goto('./#/');
}

/** Cierra avisos de instalación/actualización si aparecen. */
export async function dismissOverlays(page: Page) {
  for (const name of ['Cerrar aviso']) {
    const b = page.getByRole('button', { name, exact: true });
    if (
      await b
        .first()
        .isVisible()
        .catch(() => false)
    )
      await b.first().click();
  }
}

/** Registra las series que faltan, de a una y esperando a que la pantalla marque cada una. Devuelve cuántas. */
export async function logPlannedSets(page: Page) {
  const pending = page.getByRole('button', { name: /como planeada$/ });
  const left = await pending.count();
  for (let n = left; n > 0; n--) {
    await pending.first().dispatchEvent('click');
    await expect(pending).toHaveCount(n - 1);
  }
  return left;
}
