import { useId, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { Checkin } from '../../data/db';
import { LEVEL_LABEL, type Availability, type AvailabilityLevel } from '../../domain/availability';
import type { CoachResult } from '../../domain/coach';
import { READINESS_DISCLAIMER } from '../../domain/readiness';
import { Icon, Sheet } from '../../ui/ui';
import { SOURCE, VERDICT } from './TrainCards';
import { useSport } from '../../app/context';

/*
 * Hoy, versión limpia: arriba la disponibilidad (gym y kickboxing) y la recomendación en una línea;
 * el porqué completo, a un toque. Colores solo para el nivel (alta, media, baja) y siempre con texto.
 */

const LEVEL_VAR: Record<AvailabilityLevel, string> = { alta: '--c-ok', media: '--c-warn', baja: '--c-bad' };
const LEVEL_COLOR = (l: AvailabilityLevel, alpha = 1) => `rgb(var(${LEVEL_VAR[l]}) / ${alpha})`;

const W = 132;
const R = 54;
const C = 2 * Math.PI * R;
const ARC = (C * 240) / 360;
/** Marca de un corte (55 % o 75 %) sobre el arco de 240°, que empieza abajo a la izquierda. */
function tick(pct: number) {
  const a = ((150 + (240 * pct) / 100) * Math.PI) / 180;
  const p = (r: number) => `${W / 2 + r * Math.cos(a)},${W / 2 + r * Math.sin(a)}`;
  return `M${p(R - 7)}L${p(R - 3)}`;
}

/** Medidor de 240°: el número al centro, la etiqueta y el nivel debajo. */
export function Gauge({
  label,
  a,
  onOpen,
  hintId,
}: {
  label: string;
  a?: Availability;
  onOpen: () => void;
  hintId: string;
}) {
  const color = a ? LEVEL_COLOR(a.level) : undefined;
  const p = a ? a.pct / 100 : 0;
  return (
    <button
      className="flex flex-col items-center rounded-3xl py-1 transition active:scale-[0.98]"
      onClick={onOpen}
      aria-describedby={hintId}
    >
      <svg width={W} height={100} viewBox={`0 0 ${W} 100`} aria-hidden className="overflow-visible">
        <circle
          cx={W / 2}
          cy={W / 2}
          r={R}
          fill="none"
          stroke={a ? 'rgb(var(--c-fg) / 0.08)' : 'rgb(var(--c-fg) / 0.05)'}
          strokeWidth={8}
          strokeLinecap="round"
          strokeDasharray={`${ARC} ${C}`}
          transform={`rotate(150 ${W / 2} ${W / 2})`}
        />
        {a && (
          <circle
            cx={W / 2}
            cy={W / 2}
            r={R}
            fill="none"
            stroke={color}
            strokeWidth={8}
            strokeLinecap="round"
            strokeDasharray={`${ARC * p} ${C}`}
            strokeOpacity={p > 0 ? 1 : 0}
            transform={`rotate(150 ${W / 2} ${W / 2})`}
            style={{
              transition: 'stroke-dasharray 0.9s cubic-bezier(0.2, 0.9, 0.3, 1)',
              filter: `drop-shadow(0 0 5px ${LEVEL_COLOR(a.level, 0.45)})`,
            }}
          />
        )}
        {[55, 75].map((t) => (
          <path key={t} d={tick(t)} stroke="rgb(var(--c-muted) / 0.6)" strokeWidth={1.5} />
        ))}
        <text x="50%" y={W / 2 + 4} textAnchor="middle" className="num fill-fg text-[30px] font-bold">
          {a ? a.pct : '—'}
          {a && (
            <tspan className="fill-muted text-[13px] font-semibold" dx={2}>
              %
            </tspan>
          )}
        </text>
      </svg>
      {/* El nombre accesible es el texto visible: "Gym 83 % Alta" o "Gym Sin check-in". */}
      <span className="hud-label mt-0.5">{label}</span>
      {a && <span className="sr-only"> {a.pct} %</span>}
      <span className="mt-0.5 text-sm font-semibold" style={{ color: a ? color : undefined }}>
        {a ? LEVEL_LABEL[a.level] : <span className="text-muted">Sin check-in</span>}
      </span>
    </button>
  );
}

export interface DayHeadline {
  icon: string;
  chip: string;
  cls: string;
  title: string;
  line?: string;
}

/** Recomendación del día desde el coach (si hay ciclo activo) o desde el plan. */
export function headlineOf(coach: CoachResult | undefined, fallback: DayHeadline): DayHeadline {
  if (!coach) return fallback;
  const v = VERDICT[coach.verdict];
  return { icon: v.icon, chip: v.label, cls: v.cls, title: coach.title, line: coach.advice[0]?.text };
}

/** La tarjeta de arriba: disponibilidad para gym y kickboxing, y qué hacer hoy. */
export function ReadinessHero({
  gym,
  kick,
  checkin,
  coach,
  headline,
  askCheckin,
}: {
  gym?: Availability;
  kick?: Availability;
  checkin?: Checkin;
  coach?: CoachResult;
  headline: DayHeadline;
  askCheckin: boolean;
}) {
  const [why, setWhy] = useState(false);
  const hintId = useId();
  const sport = useSport();
  const knee = checkin && checkin.answers.knee > 3;
  const back = checkin && checkin.answers.lowBack > 3;
  return (
    <section className="card hud-card space-y-4" aria-label="Hoy para ti">
      <div className="flex items-center justify-between">
        <h2 className="hud-label">Disponibilidad</h2>
        <button className="hud-link" onClick={() => setWhy(true)}>
          Por qué <Icon name="next" size={14} />
        </button>
      </div>
      <div className={sport.on ? 'grid grid-cols-2' : 'grid grid-cols-1'}>
        <Gauge label="Gym" a={gym} onOpen={() => setWhy(true)} hintId={hintId} />
        {sport.on && <Gauge label={sport.name} a={kick} onOpen={() => setWhy(true)} hintId={hintId} />}
      </div>
      <p id={hintId} className="sr-only">
        Disponibilidad para entrenar hoy. Toca para ver por qué.
      </p>
      {askCheckin && !checkin && (
        <Link to="/checkin" className="btn-ghost w-full">
          <Icon name="heart" className="text-accent-text" /> Check-in de 30 s para ver tu %
        </Link>
      )}
      <div className="hud-divider" />
      <div className="space-y-1.5">
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${headline.cls}`}
          >
            <Icon name={headline.icon} size={14} /> {headline.chip}
          </span>
          <p className="font-semibold leading-snug">{headline.title}</p>
        </div>
        {headline.line && <p className="text-sm text-muted">{headline.line}</p>}
        {knee && (
          <p className="text-sm text-warn">
            Rodilla {checkin.answers.knee}/10: verás avisos en los ejercicios afectados.
          </p>
        )}
        {back && (
          <p className="text-sm text-warn">
            Lumbar {checkin.answers.lowBack}/10: baja la carga un 20 % en bisagra y sentadilla.
          </p>
        )}
      </div>
      <WhySheet open={why} onClose={() => setWhy(false)} gym={gym} kick={kick} coach={coach} />
    </section>
  );
}

function Parts({ title, a }: { title: string; a?: Availability }) {
  if (!a) return null;
  return (
    <section className="space-y-2">
      <div className="flex items-baseline justify-between">
        <h3 className="font-bold">{title}</h3>
        <span className="num font-bold" style={{ color: LEVEL_COLOR(a.level) }}>
          {a.pct} % · {LEVEL_LABEL[a.level]}
        </span>
      </div>
      <ul className="num space-y-1">
        {a.parts.map((p) => (
          <li key={p.text} className="flex justify-between gap-3">
            <span>{p.text}</span>
            <span className={p.delta < 0 ? 'text-warn' : 'text-muted'}>
              {p.delta < 0 ? `−${-p.delta}` : p.delta}
            </span>
          </li>
        ))}
      </ul>
      <p className="text-muted">{a.hint}</p>
    </section>
  );
}

function WhySheet({
  open,
  onClose,
  gym,
  kick,
  coach,
}: {
  open: boolean;
  onClose: () => void;
  gym?: Availability;
  kick?: Availability;
  coach?: CoachResult;
}) {
  const sport = useSport();
  return (
    <Sheet open={open} onClose={onClose} title="Tu día, explicado">
      <div className="space-y-5 text-sm leading-relaxed">
        {coach && coach.advice.length > 0 && (
          <section className="space-y-2">
            <h3 className="font-bold">Recomendación</h3>
            <ul className="space-y-1.5">
              {coach.advice.map((x) => (
                <li key={x.id} className="flex gap-2">
                  <span className="mt-0.5 shrink-0 self-start rounded-md bg-[var(--raised)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
                    {SOURCE[x.source]}
                  </span>
                  <span>{x.text}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <Parts title="Gym" a={gym} />
        {sport.on && <Parts title={sport.name} a={kick} />}
        {!gym && (
          <p>
            La disponibilidad sale de tu <b>check-in</b> (sueño, dolor, estrés, ganas, articulaciones y
            sparring). Sin él no hay número: no se inventa.
          </p>
        )}
        <section className="space-y-1 text-muted">
          <h3 className="font-bold text-fg">Cómo se calcula</h3>
          <p>
            Parte del puntaje del check-in. Al gym le restan los músculos de la sesión que siguen cargados
            (−15, o −5 si se recuperan) y haber entrenado gym ayer (−15). Al kickboxing, la rodilla o la
            lumbar con dolor (−10) y las piernas cargadas (−10, o −5). Alta desde 75 %, media desde 55 %.
          </p>
          <p>{READINESS_DISCLAIMER}</p>
        </section>
        <div className="grid grid-cols-2 gap-2">
          <Link to="/checkin" className="btn-ghost btn-sm" onClick={onClose}>
            {gym ? 'Repetir check-in' : 'Hacer check-in'}
          </Link>
          <Link to="/progreso" className="btn-ghost btn-sm" onClick={onClose}>
            Ver músculos
          </Link>
        </div>
      </div>
    </Sheet>
  );
}

/** Una fila de "Tu día": nombre, valor, barra fina y una acción a la derecha. */
export function DayRow({
  label,
  value,
  of,
  pct,
  aria,
  onOpen,
  openLabel,
  action,
}: {
  label: string;
  value: ReactNode;
  of?: string;
  pct?: number;
  /** Texto accesible de la barra (p. ej. "Agua: 0.6 / 3.5 L"). */
  aria: string;
  onOpen?: () => void;
  openLabel: string;
  action?: ReactNode;
}) {
  const done = pct !== undefined && pct >= 1;
  return (
    <li className="flex min-h-[56px] items-center gap-3">
      <button className="min-w-0 flex-1 py-2 text-left" onClick={onOpen}>
        <span className="sr-only">{openLabel}:</span>
        <span className="flex items-baseline justify-between gap-2">
          <span className="flex items-center gap-1.5 text-sm font-semibold">
            {label}
            {done && <Icon name="check" size={14} className="text-ok" />}
          </span>
          <span className="num text-sm">
            <b>{value}</b>
            {of && <span className="text-muted"> {of}</span>}
          </span>
        </span>
        {pct !== undefined && (
          <span className="meter mt-2" role="img" aria-label={aria}>
            <span style={{ width: `${Math.min(100, pct * 100)}%` }} />
          </span>
        )}
        {pct === undefined && <span className="sr-only">{aria}</span>}
      </button>
      {action}
    </li>
  );
}
