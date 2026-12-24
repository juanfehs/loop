import { useEffect, useState } from 'react';
import { useCycle1, useCycle1Record, useToday } from '../../app/context';
import { isStandalone } from '../../app/InstallGuide';
import { cycle1End } from '../../data/history';
import { importCycle1, moveCycle1Start, undoCycle1Import } from '../../data/cycles';
import { formatDateLong, isValidKey, isoWeekday } from '../../domain/dates';
import { attempt, Section, Sheet, toast } from '../../ui/ui';

/** Lee un valor de longitud CSS tal como lo resuelve el navegador (env(), var()…). */
function measure(css: string): number {
  const el = document.createElement('div');
  el.style.cssText = `position:fixed;visibility:hidden;pointer-events:none;padding-top:${css}`;
  document.body.appendChild(el);
  const v = parseFloat(getComputedStyle(el).paddingTop) || 0;
  el.remove();
  return v;
}

interface ScreenInfo {
  env: { top: number; bottom: number; left: number; right: number };
  used: { top: number; bottom: number };
  vw: number;
  vh: number;
  dpr: number;
  standalone: boolean;
  sim: boolean;
}

function readScreen(): ScreenInfo {
  return {
    env: {
      top: measure('env(safe-area-inset-top, 0px)'),
      bottom: measure('env(safe-area-inset-bottom, 0px)'),
      left: measure('env(safe-area-inset-left, 0px)'),
      right: measure('env(safe-area-inset-right, 0px)'),
    },
    used: { top: measure('var(--sat)'), bottom: measure('var(--sab)') },
    vw: window.innerWidth,
    vh: window.innerHeight,
    dpr: window.devicePixelRatio,
    standalone: isStandalone(),
    sim: document.documentElement.classList.contains('sim-iphone17pro'),
  };
}

/** Diagnóstico: lo que el iPhone reporta (para confirmar las zonas seguras reales). */
export function Pantalla() {
  const [info, setInfo] = useState<ScreenInfo | null>(null);
  useEffect(() => {
    const up = () => setInfo(readScreen());
    up();
    window.addEventListener('resize', up);
    window.addEventListener('orientationchange', up);
    return () => {
      window.removeEventListener('resize', up);
      window.removeEventListener('orientationchange', up);
    };
  }, []);
  if (!info) return null;
  const row = (k: string, v: string) => (
    <div className="flex justify-between gap-3 py-1.5">
      <dt className="text-muted">{k}</dt>
      <dd className="num text-right font-semibold">{v}</dd>
    </div>
  );
  return (
    <Section title="Pantalla">
      <dl className="divide-y divide-line text-sm" aria-label="Diagnóstico de pantalla">
        {row(
          'Zona segura (env)',
          `arriba ${info.env.top} · abajo ${info.env.bottom} · izq. ${info.env.left} · der. ${info.env.right} px`,
        )}
        {row(
          'Zona segura usada',
          `arriba ${info.used.top} · abajo ${info.used.bottom} px${info.sim ? ' (simulada)' : ''}`,
        )}
        {row('Viewport', `${info.vw} × ${info.vh} px`)}
        {row('Densidad (DPR)', `${info.dpr}`)}
        {row('Modo app (standalone)', info.standalone ? 'sí' : 'no')}
        {row('Versión', `Loop v${__APP_VERSION__}`)}
      </dl>
      <p className="text-xs text-muted">
        En un iPhone 17 Pro instalado en la pantalla de inicio se esperan ~62 px arriba y 34 px abajo. La app
        siempre usa lo que el iPhone reporta.
      </p>
    </Section>
  );
}

/** Ciclo 1: fecha de inicio editable, importar y deshacer la importación. */
export function Ciclo1Ajustes() {
  const c1 = useCycle1();
  const rec = useCycle1Record();
  const today = useToday();
  const [date, setDate] = useState('');
  const [confirm, setConfirm] = useState(false);
  if (!c1) return null;
  const start = rec?.startDate ?? c1.history.cycle.startDate;
  return (
    <Section title="Macrociclo 1 (historial)">
      <p className="text-sm text-muted">
        {formatDateLong(start)} – {formatDateLong(cycle1End(c1.history, start))}. Fecha derivada (estabas en
        la semana 14 el 13 de noviembre); si no es exacta, muévela y se corren todas las fechas.
      </p>
      <label className="block">
        <span className="label">Inicio del ciclo 1 (lunes)</span>
        <div className="flex gap-2">
          <input
            type="date"
            className="field flex-1"
            value={date || start}
            onChange={(e) => setDate(e.target.value)}
          />
          <button
            className="btn-ghost"
            disabled={!date || date === start}
            onClick={async () => {
              if (!isValidKey(date) || isoWeekday(date) !== 1) return toast('Elige un lunes');
              await attempt(async () => {
                await moveCycle1Start(c1.history, date);
                setDate('');
                toast('Fechas del ciclo 1 movidas');
              });
            }}
          >
            Mover
          </button>
        </div>
      </label>
      {rec?.importedAt ? (
        <button className="btn-ghost w-full" onClick={() => setConfirm(true)}>
          Deshacer la importación del ciclo 1
        </button>
      ) : (
        <button
          className="btn-primary w-full"
          onClick={() =>
            attempt(async () => {
              const r = await importCycle1(c1.history, c1.program, today);
              toast(`Ciclo 1 importado: ${r.sessions} sesiones`);
            })
          }
        >
          Importar ciclo 1
        </button>
      )}
      <Sheet open={confirm} onClose={() => setConfirm(false)} title="Deshacer importación">
        <p className="mb-4 text-sm">
          Se borran solo las sesiones, series, marcas y mediciones que vinieron del historial (también las que
          confirmaste o corregiste). Lo que registraste en la app se queda.
        </p>
        <button
          className="btn-primary w-full"
          onClick={() =>
            attempt(async () => {
              await undoCycle1Import();
              setConfirm(false);
              toast('Importación deshecha');
            })
          }
        >
          Deshacer
        </button>
      </Sheet>
    </Section>
  );
}
