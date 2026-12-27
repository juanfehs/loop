import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { dismissOverlays, onboard, importExampleHistory, showList } from './helpers';

/**
 * iPhone 17 Pro (402×874, DPR 3) con la zona segura simulada (?sim=iphone17pro → 62/34 px + isla).
 * Recorre todas las rutas y estados, arriba y tras desplazar, y falla si algo choca con la barra de
 * estado, la Dynamic Island o la barra de inicio. Guarda capturas en tests/screens/iphone17pro/.
 */
const TODAY = new Date('2026-12-04T09:00:00-05:00'); // viernes de la semana 17 del ciclo 1
const DIR = 'tests/screens/iphone17pro';
mkdirSync(DIR, { recursive: true });
let n = 0;

async function collisions(page: Page, mode: 'top' | 'scrolled') {
  return page.evaluate((mode) => {
    const px = (v: string) => {
      const d = document.createElement('div');
      d.style.cssText = `position:fixed;visibility:hidden;padding-top:${v}`;
      document.body.appendChild(d);
      const r = parseFloat(getComputedStyle(d).paddingTop);
      d.remove();
      return r;
    };
    const sat = px('var(--sat)');
    const sab = px('var(--sab)');
    const vh = innerHeight;
    const island = document.querySelector('[data-sim=island]')?.getBoundingClientRect();
    const bad: string[] = [];
    // Con una hoja abierta, lo de atrás queda tapado por el fondo: solo cuenta lo de la hoja.
    const modal = [...document.querySelectorAll('[role=dialog]')].pop();
    const atTop = window.scrollY < 1;
    const sel = 'a,button,input,select,textarea,h1,h2,h3,p,label,li,dt,dd,[role=img],img,svg';
    for (const el of document.querySelectorAll<HTMLElement>(sel)) {
      if (el.closest('[data-sim]')) continue;
      if (modal && !modal.contains(el)) continue;
      let r = el.getBoundingClientRect();
      let top = r.top;
      let bottom = r.bottom;
      let opacity = 1;
      let pinned = false;
      let inScroller = false;
      for (let e: HTMLElement | null = el; e; e = e.parentElement) {
        const st = getComputedStyle(e);
        opacity *= Number(st.opacity);
        if (st.visibility === 'hidden' || st.display === 'none') opacity = 0;
        if (st.position === 'fixed' || st.position === 'sticky') pinned = true;
        if (e !== el && (st.overflowY !== 'visible' || st.overflowX !== 'visible')) {
          const c = e.getBoundingClientRect();
          top = Math.max(top, c.top);
          bottom = Math.min(bottom, c.bottom);
          if (e.scrollHeight > e.clientHeight + 1) inScroller = true;
        }
      }
      // Fondos de pantalla completa (p. ej. el botón "Cerrar" detrás de una hoja) no son contenido.
      if (r.width >= innerWidth - 1 && r.height >= vh - 1) continue;
      if (opacity < 0.05 || r.width < 1 || bottom - top < 1 || bottom <= 0 || top >= vh) continue;
      r = new DOMRect(r.left, top, r.width, bottom - top);
      const name = `${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 32)}"`;
      const checkTop = (mode === 'top' && atTop) || pinned;
      if (checkTop && r.top < sat - 0.5)
        bad.push(`bajo la barra de estado: ${name} (top ${r.top.toFixed(1)} < ${sat})`);
      if (
        checkTop &&
        island &&
        r.top < island.bottom &&
        r.bottom > island.top &&
        r.left < island.right &&
        r.right > island.left
      )
        bad.push(`choca con la isla: ${name}`);
      // El contenido que se desplaza dentro de una hoja puede pasar bajo la barra de inicio (como en iOS);
      // lo fijo (barra de navegación, temporizador, botones de la hoja) no.
      if (pinned && !inScroller && r.top > vh / 2 && r.bottom > vh - sab + 0.5)
        bad.push(`sobre la barra de inicio: ${name} (bottom ${r.bottom.toFixed(1)} > ${vh - sab})`);
      // Botones de esquina en cabeceras: ≥ 8 px bajo la zona segura y 44 px de alto.
      if (
        checkTop &&
        (el.tagName === 'BUTTON' || el.tagName === 'A') &&
        el.closest('header') &&
        r.top < sat + 60
      ) {
        if (r.top < sat + 8 - 0.5)
          bad.push(`botón pegado a la zona segura: ${name} (top ${r.top.toFixed(1)})`);
        if (el.getBoundingClientRect().height < 43.5) bad.push(`botón de menos de 44 px: ${name}`);
      }
    }
    return [...new Set(bad)];
  }, mode);
}

async function check(page: Page, label: string, { scroll = true } = {}) {
  await page.waitForTimeout(450);
  await expect(page.getByText('Algo falló')).toHaveCount(0);
  const slug = `${String(++n).padStart(2, '0')}-${label}`;
  await page.screenshot({ path: `${DIR}/${slug}.png` });
  const problems = (await collisions(page, 'top')).map((p) => `[${label} arriba] ${p}`);
  if (scroll) {
    const can = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    if (can > 40) {
      await page.evaluate((y) => window.scrollTo(0, y), Math.min(700, can));
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${DIR}/${slug}-scroll.png` });
      problems.push(...(await collisions(page, 'scrolled')).map((p) => `[${label} desplazado] ${p}`));
      await page.evaluate(() => window.scrollTo(0, 0));
    }
  }
  return problems;
}

test('iPhone 17 Pro: nada choca con la isla, la barra de estado ni la barra de inicio', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.install({ time: TODAY });
  await page.goto('./?sim=iphone17pro');
  await expect(page.locator('[data-sim=island]')).toHaveCount(1);
  const problems: string[] = [];
  problems.push(...(await check(page, 'onboarding')));

  await onboard(page);
  await dismissOverlays(page);
  await importExampleHistory(page);
  problems.push(...(await check(page, 'hoy-importar-ciclo1')));

  // Importar el ciclo 1 desde Hoy (1 toque).
  await page.getByRole('button', { name: 'Importar ciclo 1' }).click();
  await expect(page.getByText(/Ciclo 1 importado: 50 sesiones/)).toBeVisible();
  problems.push(...(await check(page, 'hoy-ciclo1-s17')));

  const routes: [string, string][] = [
    ['#/plan', 'plan'],
    ['#/plan/sesion/1/A', 'plan-sesion'],
    ['#/plan/ciclo1', 'plan-ciclo1'],
    ['#/plan/ciclo1/17/C', 'plan-ciclo1-sesion'],
    ['#/progreso', 'progreso'],
    ['#/progreso?tab=ejercicios', 'progreso-ejercicios'],
    ['#/progreso?tab=musculos', 'progreso-musculos'],
    ['#/progreso?tab=musculos&m=pecho', 'progreso-pecho'],
    ['#/progreso?tab=fuerza', 'progreso-todo'],
    ['#/guia', 'guia'],
    ['#/guia/ciencia', 'guia-ciencia'],
    ['#/guia/protocolos', 'guia-protocolos'],
    ['#/guia/sin-equipo', 'guia-sin-equipo'],
    ['#/guia/ejercicios', 'guia-ejercicios'],
    ['#/ajustes', 'ajustes'],
    ['#/ajustes/perfil', 'ajustes-perfil'],
    ['#/ajustes/programa', 'ajustes-programa'],
    ['#/ajustes/datos', 'ajustes-datos'],
    ['#/revision', 'revision'],
    ['#/checkin', 'checkin'],
    ['#/fotos', 'fotos'],
    ['#/reloj', 'reloj'],
  ];
  for (const [hash, label] of routes) {
    await page.goto(`./${hash}`);
    problems.push(...(await check(page, label)));
  }

  // Ajustes → Pantalla muestra lo medido.
  await page.goto('./#/ajustes/apariencia');
  await expect(page.getByLabel('Diagnóstico de pantalla')).toContainText('arriba 62 · abajo 34');

  // Progreso: asistente de revisión del ciclo 1 (hoja).
  await page.goto('./#/progreso?tab=fuerza');
  await page.getByRole('button', { name: 'Empezar la revisión' }).click();
  problems.push(...(await check(page, 'revisa-ciclo1', { scroll: false })));
  await page.keyboard.press('Escape');

  // Hoja de registro rápido.
  await page.goto('./#/');
  await page.getByRole('button', { name: 'Registro rápido' }).click();
  problems.push(...(await check(page, 'registro-rapido', { scroll: false })));
  await page.keyboard.press('Escape');

  // Entreno de hoy (viernes S17 del ciclo 1): modo sesión, temporizador y aviso de sesión en curso.
  await page.goto('./#/');
  await page.getByRole('link', { name: /^Empezar Día C/ }).click();
  await expect(page).toHaveURL(/#\/entreno\/\d+/);
  problems.push(...(await check(page, 'sesion-calentamiento')));
  await page.getByRole('button', { name: 'Empezar las series' }).click();
  problems.push(...(await check(page, 'sesion-serie')));
  await page.getByRole('button', { name: 'Hecho' }).click();
  problems.push(...(await check(page, 'sesion-descanso')));
  await showList(page);
  problems.push(...(await check(page, 'sesion')));
  await page
    .getByRole('button', { name: /como planeada$/ })
    .first()
    .click();
  problems.push(...(await check(page, 'sesion-temporizador')));
  await page.goto('./#/');
  await expect(page.getByText(/Sesión en curso|en pausa/i).first()).toBeVisible();
  problems.push(...(await check(page, 'hoy-con-sesion-en-curso')));

  // El descanso que arrancó en la sesión sigue en Reloj; se ve a pantalla completa.
  await page.goto('./#/reloj');
  await page.getByRole('button', { name: 'Ver el reloj en pantalla completa' }).click();
  await expect(page.getByRole('dialog', { name: 'Reloj' })).toBeVisible();
  problems.push(...(await check(page, 'reloj-grande', { scroll: false })));
  await page.getByRole('button', { name: 'Cerrar el reloj' }).click();

  expect(problems, problems.join('\n')).toEqual([]);
  expect(errors).toEqual([]);
});
