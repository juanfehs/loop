import { expect, type Page } from '@playwright/test';

/** Lunes de la semana 5 si el ciclo arranca el 18 de enero de 2027 (fecha por defecto del JSON). */
export const W5_MONDAY = new Date('2027-02-15T07:00:00-05:00');

export async function onboard(page: Page) {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Bienvenido a Loop' })).toBeVisible();
  await page.getByLabel('Fecha de inicio (lunes)').fill('2027-01-18');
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

/** En Hoy, entre ciclos se abre "Sin equipo": cambia a Gimnasio. */
export async function trainAtGym(page: Page) {
  await page
    .getByRole('radiogroup', { name: 'Dónde entrenas hoy' })
    .getByRole('radio', { name: 'Gimnasio' })
    .click();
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
