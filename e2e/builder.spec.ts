import { expect, test, type Page } from '@playwright/test';
import { logPlannedSets, showList } from './helpers';

const TODAY = new Date('2026-12-25T09:00:00-05:00');
const TABS = ['ejercicios', 'musculos', 'fuerza', 'cuerpo', 'nutricion', 'recuperacion', 'volumen'].map(
  (t) => `#/progreso?tab=${t}`,
);

/** Alguien que empieza, tres días y 45 minutos, hasta la pregunta de dónde entrena. */
async function toPlace(page: Page, style = /Pesas y máquinas/) {
  await page.getByRole('button', { name: 'Saltar' }).click();
  await page.getByRole('button', { name: /Ganar músculo/ }).click();
  await page.getByRole('button', { name: /^(Saltar|Continuar)$/ }).click();
  await page.getByRole('button', { name: style }).click();
  if (style.source.includes('Calistenia'))
    await page.getByRole('button', { name: 'Continuar sin habilidad' }).click();
  await page.getByRole('button', { name: /Empiezo o volví/ }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: '45 minutos' }).click();
}

/** Sin temas de salud, otro deporte ni datos personales. */
async function toRoutine(page: Page) {
  await page.getByRole('button', { name: 'Ninguna aplica' }).click();
  await page.getByRole('button', { name: 'Ninguna', exact: true }).click();
  await page.getByRole('button', { name: 'No hago otro' }).click();
  await toEnd(page);
}

/** Desde la prioridad hasta la rutina. */
async function toEnd(page: Page) {
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Nada de esto' }).click();
  await page.getByRole('button', { name: 'Ver mi rutina' }).click();
  await expect(page.getByRole('heading', { name: 'Por qué es así' })).toBeVisible();
}

test('crear mi rutina desde cero: preguntas, razones y el primer día en Hoy', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.install({ time: TODAY });
  await page.goto('./');
  await page.getByRole('button', { name: 'Crear mi rutina' }).click();

  await page.getByLabel('Cómo te llamas').fill('Ana');
  await page.getByLabel('Tu correo').fill('ana@');
  await expect(page.getByRole('button', { name: 'Continuar' })).toBeDisabled();
  await page.getByLabel('Tu correo').fill('ana@example.com');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: /Ganar músculo/ }).click();
  await page.getByRole('button', { name: 'Sentirme fuerte' }).click();
  await page.getByRole('button', { name: 'Crear un hábito' }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: /Pesas y máquinas/ }).click();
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
  await page.getByRole('button', { name: 'Falta de tiempo' }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Ver mi rutina' }).click();

  await expect(page.getByRole('heading', { name: /Ganar músculo: 4 días de torso y pierna/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Por qué es así' })).toBeVisible();
  await expect(page.getByText('La semana 8 es de descarga', { exact: true })).toBeVisible();
  await expect(page.getByText('Sentadilla búlgara')).toHaveCount(0);
  await expect(page.getByText('Sentirme fuerte y crear un hábito')).toBeVisible();
  await expect(page.getByText('Si un día no tienes tiempo')).toBeVisible();
  await page.getByRole('button', { name: 'Empezar con esta rutina' }).click();

  await expect(page.getByRole('navigation', { name: 'Navegación principal' })).toBeVisible();
  await page.goto('./#/ajustes/programa');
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
  await page.getByRole('button', { name: 'Saltar' }).click();
  await page.getByRole('button', { name: /Estar en forma/ }).click();
  await page.getByRole('button', { name: 'Saltar' }).click();
  await page.getByRole('button', { name: /Suave y movilidad/ }).click();
  await page.getByRole('button', { name: /Empiezo o volví/ }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: '30 minutos' }).click();
  await page.getByRole('button', { name: /Sin equipo/ }).click();
  await page.getByLabel(/dolor en el pecho/).check();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Ninguna' }).click();
  await page.getByRole('button', { name: 'No hago otro' }).click();
  await toEnd(page);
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

test('una máquina propia, el orden de días y ejercicios, y el motivo que vuelve a la semana', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.install({ time: new Date('2027-01-11T09:00:00-05:00') });
  await page.goto('./');
  await page.getByRole('button', { name: 'Crear mi rutina' }).click();
  await page.getByRole('button', { name: 'Saltar' }).click();
  await page.getByRole('button', { name: /Ganar músculo/ }).click();
  await page.getByLabel('Con tus palabras').fill('subir la escalera sin cansarme');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: /Pesas y máquinas/ }).click();
  await page.getByRole('button', { name: /Empiezo o volví/ }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: '60 minutos' }).click();
  await page.getByRole('button', { name: /Elijo lo que tengo/ }).click();
  await page.getByRole('button', { name: 'Marcar todo: Poleas y máquinas' }).click();
  await page.getByRole('button', { name: 'Agregar una que no está' }).click();
  await page.getByLabel('Cómo se llama').fill('Péndulo');
  await page.getByLabel('Qué haces en ella').selectOption({ label: 'Empujar con las dos piernas' });
  await page.getByRole('button', { name: 'Agregar', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Péndulo' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await toRoutine(page);

  // La máquina propia va primero; el orden se cambia antes de empezar.
  const days = page.getByRole('list', { name: 'Tu semana' }).locator('> li');
  await expect(days.first()).toContainText('Lunes · Cuerpo completo A');
  await expect(days.first().getByRole('button').first()).toHaveAccessibleName('Cambiar Péndulo');
  await page.getByRole('button', { name: 'Cambiar orden' }).click();
  await page.getByRole('button', { name: 'Bajar Péndulo' }).click();
  await page.getByRole('button', { name: 'Mover Cuerpo completo B antes' }).click();
  await page.getByRole('button', { name: 'Listo' }).click();
  await expect(days.first()).toContainText('Lunes · Cuerpo completo B');
  await expect(days.nth(1).getByRole('button').nth(1)).toHaveAccessibleName('Cambiar Péndulo');
  await page.getByRole('button', { name: 'Empezar con esta rutina' }).click();

  // Una serie anotada sigue en su ejercicio aunque después cambie el orden.
  await page.goto('./#/plan/sesion/1/B');
  await page.getByRole('link', { name: /Hacer esta sesión hoy/ }).click();
  await showList(page);
  await page
    .getByRole('button', { name: /como planeada$/ })
    .first()
    .click();
  const titles = () => page.locator('main h2, main h3').allInnerTexts();
  const before = await titles();
  const session = page.url();
  await page.getByRole('button', { name: 'Cambiar orden' }).click();
  const sheet = page.getByRole('dialog');
  const names = await sheet.getByRole('listitem').allInnerTexts();
  await sheet
    .getByRole('button', { name: /^Bajar/ })
    .first()
    .click();
  await sheet.getByRole('button', { name: 'Guardar orden' }).click();
  await expect.poll(async () => (await titles()).join()).not.toBe(before.join());
  await page.reload();
  await expect(page.getByText(/1\/\d+ series/).first()).toBeVisible();
  await expect.poll(async () => (await titles()).join()).not.toBe(before.join());
  const stored = await page.evaluate(
    () =>
      new Promise<{ rowIndex: number }[]>((done) => {
        const open = indexedDB.open('loop');
        open.onsuccess = () => {
          const q = open.result.transaction('sets').objectStore('sets').getAll();
          q.onsuccess = () => done(q.result);
        };
      }),
  );
  expect(stored.map((x) => x.rowIndex)).toEqual([0]);
  expect(names.length).toBeGreaterThan(3);

  // En el entreno se puede usar otra máquina que no estaba.
  await page.getByRole('button', { name: 'Sustituir Péndulo' }).click();
  await page.getByRole('button', { name: 'Usar una máquina que no está' }).click();
  await page.getByLabel('Cómo se llama').fill('Hack squat');
  await page.getByRole('button', { name: 'Agregar', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Sustituir Hack squat' })).toBeVisible();

  // Las dos están en Ajustes; quitar una no toca lo entrenado.
  await page.goto('./#/ajustes/gimnasio');
  await page.getByRole('button', { name: 'Quitar Hack squat' }).click();
  await expect(page.getByRole('button', { name: 'Quitar Hack squat' })).toHaveCount(0);
  await page.goto(session);
  await expect(page.getByRole('button', { name: 'Sustituir Hack squat' })).toBeVisible();

  // Una semana sin entrenar: el motivo, sin reproche.
  await page.clock.setFixedTime(new Date('2027-01-20T09:00:00-05:00'));
  await page.goto('./#/');
  await page.reload();
  await expect(page.getByRole('region', { name: 'Tu motivo' })).toContainText('subir la escalera');
  expect(errors).toEqual([]);
});

test('calistenia y volver a una zona: solo con el sí de un profesional', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.install({ time: TODAY });
  await page.goto('./');
  await page.getByRole('button', { name: 'Crear mi rutina' }).click();
  await toPlace(page, /Calistenia/);
  await page.getByRole('button', { name: /Parque con barras/ }).click();
  await page.getByRole('button', { name: 'Ninguna aplica' }).click();
  await page.getByRole('button', { name: 'Tobillo' }).click();
  await page.getByRole('radio', { name: 'Recuperar' }).click();
  await expect(page.getByRole('button', { name: 'Continuar' })).toBeDisabled();
  await page.getByRole('radio', { name: 'Todavía no' }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'No hago otro' }).click();
  await page.getByRole('button', { name: 'Movilidad' }).click();
  await toEnd(page);
  await expect(page.getByText('Primero, que un profesional revise: tobillo')).toBeVisible();
  await expect(page.getByText('Equilibrio en un pie')).toHaveCount(0);

  // Con el visto bueno, los ejercicios suaves aparecen.
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: 'Atrás', exact: true }).click();
  await page.getByRole('radio', { name: 'Sí' }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'No hago otro' }).click();
  await toEnd(page);
  await expect(page.getByText('Volver poco a poco: tobillo')).toBeVisible();
  await expect(page.getByText('Equilibrio en un pie').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: /Calistenia: 3 días/ })).toBeVisible();
  await page.getByRole('button', { name: 'Empezar con esta rutina' }).click();
  await page
    .getByRole('button', { name: /^Empezar Día A/ })
    .or(page.getByRole('link', { name: /^Empezar Día A/ }))
    .click();
  await showList(page);
  expect(await logPlannedSets(page)).toBeGreaterThan(4);
  expect(errors).toEqual([]);
});

test('65 o más, un día por semana y 20 minutos en casa: la rutina, y todas las pantallas abren', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.install({ time: TODAY });
  await page.goto('./');
  await page.getByRole('button', { name: 'Crear mi rutina' }).click();
  await page.getByLabel('Tu correo').fill('ana@example.com');
  await page.getByRole('radio', { name: '65 o más' }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: /Moverme mejor/ }).click();
  await page.getByRole('button', { name: 'Saltar' }).click();
  await page.getByRole('button', { name: /Suave y movilidad/ }).click();
  await page.getByRole('button', { name: /Empiezo o volví/ }).click();
  for (const d of ['Lunes', 'Miércoles']) await page.getByRole('button', { name: d }).click();
  await expect(page.getByText('1 día por semana')).toBeVisible();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: '20 minutos' }).click();
  await page.getByRole('button', { name: /Sin equipo/ }).click();
  await page.getByRole('button', { name: 'Ninguna aplica' }).click();
  await page.getByRole('button', { name: 'Ninguna', exact: true }).click();
  await page.getByRole('button', { name: 'Saltar lo que falta y ver mi rutina' }).click();
  await expect(page.getByText('Fuerza y equilibrio cada día')).toBeVisible();
  await expect(page.getByRole('button', { name: /Cambiar Equilibrio/ })).toHaveCount(1);
  await page.getByRole('button', { name: 'Empezar con esta rutina' }).click();
  await expect(page.getByRole('navigation', { name: 'Navegación principal' })).toBeVisible();
  for (const p of [
    '#/plan',
    '#/plan/sesion/1/A',
    ...TABS,
    '#/analisis',
    '#/revision',
    '#/ajustes/programa',
    '#/',
  ]) {
    await page.goto(`./${p}`);
    await page.waitForTimeout(300);
    await expect(page.getByText('Algo falló')).toHaveCount(0);
  }
  // El correo queda en el perfil y se puede borrar.
  await page.goto('./#/ajustes/perfil');
  await expect(page.getByLabel('Correo (opcional)')).toHaveValue('ana@example.com');
  await page.getByLabel('Correo (opcional)').fill('');
  await page.getByRole('button', { name: 'Guardar perfil' }).click();
  await expect(page.getByText('Perfil guardado.')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Correo (opcional)')).toHaveValue('');
  expect(errors).toEqual([]);
});

test('13 a 17: sin bajar grasa, ni peso, ni creatina', async ({ page }) => {
  await page.clock.install({ time: TODAY });
  await page.goto('./');
  await page.getByRole('button', { name: 'Crear mi rutina' }).click();
  await page.getByRole('radio', { name: '13 a 17' }).click();
  await expect(page.getByText('Entrena con un adulto que sepa')).toBeVisible();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('button', { name: /Bajar grasa/ })).toHaveCount(0);
  await page.getByRole('button', { name: /Ganar fuerza/ }).click();
  await page.getByRole('button', { name: 'Saltar' }).click();
  await page.getByRole('button', { name: /Pesas y máquinas/ }).click();
  await page.getByRole('button', { name: /Empiezo o volví/ }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: '45 minutos' }).click();
  await page.getByRole('button', { name: /Gimnasio completo/ }).click();
  await page.getByRole('button', { name: 'Ninguna aplica' }).click();
  await page.getByRole('button', { name: 'Ninguna', exact: true }).click();
  await page.getByRole('button', { name: 'No hago otro' }).click();
  await page.getByRole('radio', { name: 'Menos' }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Nada de esto' }).click();
  await expect(page.getByLabel('Tu peso (kg)')).toHaveCount(0);
  await expect(page.getByText('Tomo creatina')).toHaveCount(0);
  await page.getByRole('button', { name: 'Ver mi rutina' }).click();
  await expect(page.getByText('Primero la técnica, con alguien que sepa')).toBeVisible();
});
