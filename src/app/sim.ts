/**
 * Simulación del iPhone 17 Pro para desarrollo y pruebas e2e (en Playwright `env()` vale 0).
 * Se activa SOLO con `?sim=iphone17pro` (se recuerda en localStorage; `?sim=off` la quita) y solo
 * existe en `vite dev` o en builds con VITE_SIM=1: el build que se publica no la incluye.
 * Fija --sat/--sab (62/34 px) y dibuja, sin capturar toques, la isla, la barra de estado y la de inicio.
 */
export const SIM_ISLAND = { top: 11, width: 125, height: 37 };

export function initSim() {
  if (!(import.meta.env.DEV || import.meta.env.VITE_SIM === '1')) return;
  const q = new URLSearchParams(location.search).get('sim');
  if (q === 'off') localStorage.removeItem('loop.sim');
  else if (q) localStorage.setItem('loop.sim', q);
  if (localStorage.getItem('loop.sim') !== 'iphone17pro') return;
  document.documentElement.classList.add('sim-iphone17pro');
  const o = document.createElement('div');
  o.setAttribute('aria-hidden', 'true');
  o.dataset.sim = 'overlay';
  o.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647';
  const i = SIM_ISLAND;
  o.innerHTML =
    `<div data-sim="statusbar" style="position:absolute;inset:0 0 auto 0;height:62px;box-shadow:inset 0 -1px 0 rgba(255,59,48,.55)"></div>` +
    `<div data-sim="island" style="position:absolute;top:${i.top}px;left:50%;width:${i.width}px;height:${i.height}px;margin-left:-${i.width / 2}px;border-radius:${i.height / 2}px;background:#000"></div>` +
    `<div data-sim="home" style="position:absolute;bottom:8px;left:50%;width:140px;height:5px;margin-left:-70px;border-radius:3px;background:rgba(128,128,128,.85)"></div>`;
  document.body.appendChild(o);
}
