import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BodyMap } from '../../ui/BodyMap';
import { Info } from '../../ui/ui';
import {
  FATIGUE_WINDOW_DAYS,
  recoveryLevel,
  recoveryOf,
  stimLevel,
  type MuscleWeek,
  type RecoveryState,
} from '../../domain/stimulus';
import { MUSCLES, MUSCLE_NAMES } from '../../domain/training';

const STIM_LEGEND = ['Nada', 'Poco', 'La mitad', 'Casi', 'Completo'];
const REC_LEGEND: RecoveryState[] = ['fresco', 'recuperando', 'cargado'];
const REC_LABEL: Record<RecoveryState, string> = {
  fresco: 'Fresco',
  recuperando: 'Recuperando',
  cargado: 'Cargado',
};
const fmt = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(1));

/**
 * Estímulo de la semana sobre el cuerpo: cada músculo se llena según lo que has hecho del plan
 * de la semana. Con `fatigue`, también la vista de recuperación (series de los últimos 3 días).
 */
export function StimulusCard({
  stimulus,
  fatigue,
  title = 'Estímulo de la semana',
  detailLink,
  compact,
}: {
  stimulus: MuscleWeek[];
  fatigue?: Record<string, number>;
  title?: string;
  detailLink?: string;
  /** En Hoy: la lista de músculos va detrás de un botón. */
  compact?: boolean;
}) {
  const [mode, setMode] = useState<'semana' | 'rec'>('semana');
  const [list, setList] = useState(!compact);
  const [sel, setSel] = useState<string | null>(null);
  const rec = mode === 'rec' && fatigue;
  const byMuscle = new Map(stimulus.map((m) => [m.muscle, m]));
  const recOf = (m: string) => recoveryOf(fatigue?.[m] ?? 0);
  const muscles = rec ? MUSCLES : stimulus.map((m) => m.muscle);
  const levels: Record<string, number> = {};
  for (const m of MUSCLES)
    levels[m] = rec ? recoveryLevel(recOf(m)) : byMuscle.has(m) ? stimLevel(byMuscle.get(m)!) : 0;

  const summary = rec
    ? `Recuperación. ${REC_LEGEND.filter((s) => s !== 'fresco')
        .map((s) => {
          const ms = MUSCLES.filter((m) => recOf(m) === s).map((m) => MUSCLE_NAMES[m].toLowerCase());
          return ms.length ? `${REC_LABEL[s]}: ${ms.join(', ')}.` : '';
        })
        .join(' ')} El resto, fresco.`
    : `Estímulo de la semana. ${stimulus
        .map((m) => `${MUSCLE_NAMES[m.muscle]}: ${fmt(m.done)} de ${fmt(m.planned)} series`)
        .join('; ')}.`;

  const selected = sel ? byMuscle.get(sel) : undefined;
  const detail = !sel
    ? 'Toca un músculo para ver sus series.'
    : rec
      ? `${MUSCLE_NAMES[sel]}: ${REC_LABEL[recOf(sel)].toLowerCase()} (${fmt(Math.round((fatigue?.[sel] ?? 0) * 10) / 10)} series recientes ponderadas).`
      : selected
        ? selected.planned > 0
          ? `${MUSCLE_NAMES[sel]}: ${fmt(selected.done)} de ${fmt(selected.planned)} series del plan (${Math.round(selected.pct * 100)} %).${selected.pending > 0 ? ` Las sesiones que faltan traen ${fmt(selected.pending)}.` : ''}`
          : `${MUSCLE_NAMES[sel]}: ${fmt(selected.done)} series (no está en el plan de esta semana).`
        : `${MUSCLE_NAMES[sel]}: no está en el plan de esta semana.`;

  return (
    <section className="card space-y-3" aria-label={title}>
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold uppercase tracking-wide text-muted">{title}</h2>
        <Info>
          <p>
            <b>Estímulo:</b> series efectivas (RIR 4 o menos) por el peso del músculo en cada ejercicio: 1 si
            es directo, 0.5 si es indirecto. Se compara con lo que pide el plan de esta semana; lleno =
            hiciste lo del plan. Los saltos y los olímpicos no suman a ningún músculo en el programa.
          </p>
          {fatigue && (
            <p>
              <b>Recuperación:</b> estimación simple con tus series de los últimos {FATIGUE_WINDOW_DAYS} días:
              una serie de hoy cuenta 1, de ayer 0.5 y de anteayer 0.25. Cargado = 4 o más; recuperando = 1.5
              o más. No mide tu recuperación real: úsala junto con el check-in y cómo te sientes.
            </p>
          )}
        </Info>
      </div>

      {fatigue && (
        <div className="segmented" role="radiogroup" aria-label="Vista del mapa">
          <button role="radio" aria-checked={mode === 'semana'} onClick={() => setMode('semana')}>
            Semana
          </button>
          <button role="radio" aria-checked={mode === 'rec'} onClick={() => setMode('rec')}>
            Recuperación
          </button>
        </div>
      )}

      <BodyMap
        levels={levels}
        palette={rec ? 'rec' : 'stim'}
        selected={sel}
        onSelect={(m) => setSel((x) => (x === m ? null : m))}
        label={summary}
        names={MUSCLE_NAMES}
      />

      <div
        className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-muted"
        aria-hidden
      >
        {(rec ? REC_LEGEND.map((s) => REC_LABEL[s]) : STIM_LEGEND).map((t, i) => (
          <span key={t} className="inline-flex items-center gap-1">
            <span
              className="inline-block h-3 w-3 rounded-[4px]"
              style={{ background: `var(--${rec ? 'rec' : 'heat'}-${i})` }}
            />
            {t}
          </span>
        ))}
      </div>

      <p className="min-h-[2.5rem] text-center text-sm" aria-live="polite">
        {detail}
      </p>

      {!list && (
        <button className="btn-ghost btn-sm w-full" onClick={() => setList(true)}>
          Ver todos los músculos
        </button>
      )}
      {list && (
        <ul className="grid grid-cols-2 gap-1.5">
          {muscles.map((m) => {
            const s = byMuscle.get(m);
            const on = sel === m;
            return (
              <li key={m}>
                <button
                  className={`flex min-h-[44px] w-full items-center gap-2 rounded-xl px-2.5 text-left text-sm transition ${on ? 'bg-[var(--raised)] ring-1 ring-fg/30' : 'bg-surface'}`}
                  aria-pressed={on}
                  onClick={() => setSel((x) => (x === m ? null : m))}
                >
                  <span
                    className="h-3 w-3 shrink-0 rounded-[4px]"
                    style={{ background: `var(--${rec ? 'rec' : 'heat'}-${levels[m]})` }}
                    aria-hidden
                  />
                  <span className="flex-1 truncate">{MUSCLE_NAMES[m]}</span>
                  <span className="num text-xs text-muted">
                    {rec ? REC_LABEL[recOf(m)] : s ? `${fmt(s.done)}/${fmt(s.planned)}` : '–'}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {detailLink && (
        <Link to={detailLink} className="block text-center text-sm font-semibold text-accent-text">
          Ver series por semana
        </Link>
      )}
    </section>
  );
}
