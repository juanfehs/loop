import { useState } from 'react';
import type { NextLoad } from '../../domain/nextSet';
import { usePlateSetup } from '../../app/context';
import { kgToLb, lbToKg, nearestLoadable, rampSets } from '../../domain/strength';

/** Series de aproximación hasta la carga del día. */
export function Ramp({
  topKg,
  barKg,
  steps,
}: {
  topKg: number;
  barKg: number;
  steps: { pct: number; reps: number | string; label?: string }[];
}) {
  const [open, setOpen] = useState(false);
  const ps = usePlateSetup();
  const lb = ps.unit === 'lb';
  // En libras: la misma rampa del programa, llevada a la carga en lb más cercana que puedes armar.
  const r = (lb ? rampSets(topKg, steps, lbToKg(ps.bar)) : rampSets(topKg, steps, barKg))
    .map((x) => ({ ...x, v: lb ? nearestLoadable(kgToLb(x.kg), ps.bar, ps.plates) : x.kg }))
    .filter((x, i, all) => i === 0 || x.v !== all[i - 1].v);
  const unit = lb ? 'lb' : 'kg';
  const topLb = nearestLoadable(kgToLb(topKg), ps.bar, ps.plates);
  return (
    <div>
      <button
        className="text-sm font-semibold text-accent-text"
        onClick={() => setOpen((x) => !x)}
        aria-expanded={open}
      >
        Series de aproximación {open ? '▴' : '▾'}
      </button>
      {open && (
        <ol className="num mt-1 flex flex-wrap gap-2 text-sm">
          {r.map((x, i) => (
            <li key={i} className="rounded-lg bg-raised px-2 py-1">
              {x.v} {unit} × {x.reps}
            </li>
          ))}
          <li className="rounded-lg bg-accent px-2 py-1 text-accent-fg">
            Top {lb ? `${topLb} lb (${topKg} kg)` : `${topKg} kg`}
          </li>
        </ol>
      )}
    </div>
  );
}

/** En un gimnasio en libras: cuánto es en lb y, con barra, la carga que puedes armar y sus kg exactos. */
export function LbHint({
  kg,
  barbell,
  onUse,
}: {
  kg: number;
  barbell: boolean;
  onUse: (kg: number) => void;
}) {
  const ps = usePlateSetup();
  const f = (x: number) => x.toLocaleString('es-CO', { maximumFractionDigits: 1 });
  if (!barbell) return <p className="num mt-1 text-center text-sm text-muted">≈ {f(kgToLb(kg))} lb</p>;
  const onBar = nearestLoadable(kgToLb(kg), ps.bar, ps.plates);
  const exact = Math.round(lbToKg(onBar) * 10) / 10;
  return (
    <div className="mt-1 flex items-center justify-center gap-2 text-sm text-muted">
      <span className="num">
        En la barra: {f(onBar)} lb = {f(exact)} kg
      </span>
      {Math.abs(exact - kg) >= 0.1 && (
        <button className="btn-ghost btn-sm whitespace-nowrap" onClick={() => onUse(exact)}>
          Usar {f(exact)} kg
        </button>
      )}
    </div>
  );
}

/** Propuesta para la siguiente serie: por qué y un botón. Si no la tocas, nada cambia. */
export function NextLoadCard({
  p,
  using,
  onPick,
  className = '',
}: {
  p: NextLoad;
  /** ¿Ya es la carga con la que vas a hacer la serie? */
  using: boolean;
  onPick: (kg: number) => void;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label="Carga para la siguiente serie"
      className={`flex items-center gap-3 rounded-[20px] bg-raised p-3 pl-4 ${className}`}
    >
      <p className="min-w-0 flex-1 text-[15px] leading-snug" aria-live="polite">
        {using ? `Cambiaste a ${p.kg} kg.` : p.why}
        <span className="block text-muted">
          {using ? `Antes: ${p.from} kg` : `${p.dir === 'baja' ? 'Bajaría' : 'Subiría'} a ${p.kg} kg`}
        </span>
      </p>
      <button
        className={`btn-ghost btn-sm num shrink-0 ${using ? '' : 'text-accent-text'}`}
        onClick={() => onPick(using ? p.from : p.kg)}
      >
        {using ? `Volver a ${p.from} kg` : `Usar ${p.kg} kg`}
      </button>
    </div>
  );
}
