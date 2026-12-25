import { expect, test, type Page } from '@playwright/test';
import { logPlannedSets, showList } from './helpers';

const TODAY = new Date('2026-12-25T09:00:00-05:00');
const TABS = ['musculos', 'fuerza', 'cuerpo', 'nutricion', 'recuperacion', 'volumen'].map(
  (t) => `#/progreso?tab=${t}`,
);

/** Alguien que empieza, tres días y 45 minutos, hasta la pregunta de dónde entrena. */
async function toPlace(page: Page) {
  await page.getByRole('button', { name: /Ganar músculo/ }).click();
  await page.getByRole('button', { name: /Empiezo o volví/ }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: '45 minutos' }).click();
}

/** Sin temas de salud, otro deporte ni datos personales. */
async function toRoutine(page: Page) {
  await page.getByRole('button', { name: 'Ninguna aplica' }).click();
  await page.getByRole('button', { name: 'Ninguna', exact: true }).click();
  await page.getByRole('button', { name: 'No hago otro' }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Ver mi rutina' }).click();
  await expect(page.getByRole('heading', { name: 'Por qué es así' })).toBeVisible();
}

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
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByLabel('Cómo te llamas').fill('Ana');
  await page.getByRole('button', { name: 'Ver mi rutina' }).click();

  await expect(page.getByRole('heading', { name: /Ganar músculo: 4 días de torso y pierna/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Por qué es así' })).toBeVisible();
  await expect(page.getByText('La semana 8 es de descarga', { exact: true })).toBeVisible();
  await expect(page.getByText('Sentadilla búlgara')).toHaveCount(0);
  await page.getByRole('button', { name: 'Empezar con esta rutina' }).click();

  await expect(page.getByRole('navigation', { name: 'Navegación principal' })).toBeVisible();
  await page.goto('./#/ajustes');
  await expect(page.getByText('Creado por Loop con tus respuestas.')).toBeVisible();
  for (const p of ['#/plan', ...TABS, '#/guia', '#/guia/tu-rutina', '#/analisis', '#/']) {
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
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Ver mi rutina' }).click();
  await expect(page.getByRole('alert')).toContainText('habla con un médico');
  const start = page.getByRole('button', { name: 'Empezar con esta rutina' });
  await expect(start).toBeDisabled();
  await page.getByLabel('Entiendo').check();
  await expect(start).toBeEnabled();
});

test('elegir máquina por máquina, cambiar un ejercicio y quitar una que no hay', async ({ page }) => {
  await page.clock.install({ time: TODAY });
  await page.goto('./');
  await page.getByRole('button', { name: 'Crear mi rutina' }).click();
  await toPlace(page);
  await page.getByRole('button', { name: /Elijo lo que tengo/ }).click();
  await page.getByRole('button', { name: 'Marcar todo: Poleas y máquinas' }).click();
  await page.getByRole('button', { name: 'Smith', exact: true }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await toRoutine(page);

  const change = (name: string) => page.getByRole('button', { name: `Cambiar ${name}`, exact: true });
  await expect(change('Prensa de piernas').first()).toBeVisible();
  await expect(change('Sentadilla en Smith')).toHaveCount(0);

  // Cambiar uno por otro parecido.
  await change('Press de pecho en máquina').first().click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^Contractora/ })
    .click();
  await expect(change('Contractora').first()).toBeVisible();

  // Una máquina que no hay desaparece de toda la rutina.
  await change('Prensa de piernas').first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'No hay prensa de piernas' }).click();
  await expect(change('Prensa de piernas')).toHaveCount(0);
  await expect(change('Contractora').first()).toBeVisible();
  await page.getByRole('button', { name: 'Empezar con esta rutina' }).click();
  await expect(page.getByRole('navigation', { name: 'Navegación principal' })).toBeVisible();
});

test('entrenar, terminar el bloque y empezar otra rutina sin perder nada', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.install({ time: new Date('2027-01-11T09:00:00-05:00') });
  await page.goto('./');
  await page.getByRole('button', { name: 'Crear mi rutina' }).click();
  await toPlace(page);
  await page.getByRole('button', { name: /Gimnasio completo/ }).click();
  await toRoutine(page);
  await page.getByRole('button', { name: 'Empezar con esta rutina' }).click();
  await page
    .getByRole('button', { name: /^Empezar Día A/ })
    .or(page.getByRole('link', { name: /^Empezar Día A/ }))
    .click();

  // Con un entreno abierto no se cambia de rutina.
  await showList(page);
  const session = page.url();
  await page.goto('./#/crear');
  await expect(page.getByText('Tienes un entreno abierto')).toBeVisible();
  await page.goto(session);
  await expect(page.getByRole('button', { name: /como planeada$/ }).first()).toBeVisible();
  const sets = await logPlannedSets(page);
  expect(sets).toBeGreaterThan(4);
  await page.getByRole('button', { name: 'Terminar sesión' }).click();
  await page
    .getByRole('group', { name: 'RPE de la sesión' })
    .getByRole('button', { name: '7', exact: true })
    .click();
  await page.getByRole('button', { name: 'Guardar y ver resumen' }).click();
  await expect(page.getByText(/tonelaje/i).first()).toBeVisible();

  // Nueve semanas después el bloque terminó: Hoy ofrece el siguiente, con las respuestas puestas.
  await page.clock.setFixedTime(new Date('2027-03-08T09:00:00-05:00'));
  await page.goto('./#/');
  await page.reload();
  await page.getByRole('link', { name: 'Crear mi siguiente rutina' }).click();
  await toPlace(page);
  await page.getByRole('button', { name: /Casa con mancuernas/ }).click();
  await toRoutine(page);
  await page.getByRole('button', { name: 'Empezar con esta rutina' }).click();
  await expect(page.getByRole('region', { name: 'Tu entreno' }).getByText('0/3 hechas')).toBeVisible();

  // El entreno anterior sigue ahí y abre con sus ejercicios.
  await page.goto(session);
  await expect(page.getByText(/tonelaje/i).first()).toBeVisible();
  await expect(page.getByText('Prensa de piernas').first()).toBeVisible();
  for (const p of [...TABS, '#/plan', '#/analisis']) {
    await page.goto(`./${p}`);
    await page.waitForTimeout(300);
    await expect(page.getByText('Algo falló')).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});
