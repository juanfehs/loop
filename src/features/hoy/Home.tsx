import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { Checkin } from '../../data/db';
import { LEVEL_LABEL, type Availability, type AvailabilityLevel } from '../../domain/availability';
import type { CoachResult } from '../../domain/coach';
import { READINESS_DISCLAIMER } from '../../domain/readiness';
import { Icon, MiniRing, Sheet } from '../../ui/ui';
import { SOURCE } from './TrainCards';
import type { Sport } from '../../domain/sports';

/*
 * Hoy, arriba: tu disponibilidad en un anillo y qué hacer en una frase. El porqué, a un toque.
 * El nivel se dice con palabras; el color del anillo solo lo acompaña.
 */

const LEVEL_VAR: Record<AvailabilityLevel, string> = { alta: '--c-ok', media: '--c-warn', baja: '--c-bad' };
const LEVEL_COLOR = (l: AvailabilityLevel) => `rgb(var(${LEVEL_VAR[l]}))`;

/** El anillo de tu disponibilidad. Abre el porqué. */
function DayRing({ label, a, onOpen }: { label: string; a: Availability; onOpen: () => void }) {
  return (
    <button className="flex shrink-0 flex-col items-center gap-1" onClick={onOpen}>
      <MiniRing
        size={84}
        stroke={7}
        pct={a.pct / 100}
        color={a.level === 'alta' ? undefined : LEVEL_COLOR(a.level)}
      >
        <span className="num text-[32px] font-light leading-none tracking-tighter">
          {a.pct}
          <span className="sr-only"> %</span>
        </span>
      </MiniRing>{' '}
      <span className="text-xs text-muted">
        <span className="font-semibold text-fg">{LEVEL_LABEL[a.level]}</span> · {label}
      </span>
      <span className="sr-only">. Por qué</span>
    </button>
  );
}

export interface DayHeadline {
  title: string;
  line?: string;
}

/** Recomendación del día desde el coach (si hay ciclo activo) o desde el plan. */
export function headlineOf(coach: CoachResult | undefined, fallback: DayHeadline): DayHeadline {
  if (!coach) return fallback;
  return { title: coach.title, line: coach.advice[0]?.text };
}

/** Lo de arriba: el anillo, el check-in de un toque y qué hacer hoy en una frase. */
export function ReadinessHero({
  gym,
  kicks,
  focus,
  checkin,
  coach,
  headline,
  onGood,
  children,
}: {
  gym?: Availability;
  /** La de cada uno de tus otros deportes. */
  kicks: { sport: Sport; a?: Availability }[];
  /** De qué es el número grande: de lo que toca hoy. Sin valor, del gimnasio. */
  focus?: Sport;
  checkin?: Checkin;
  coach?: CoachResult;
  headline: DayHeadline;
  onGood: () => void;
  /** Un hallazgo o las sugerencias, al pie. */
  children?: ReactNode;
}) {
  const [why, setWhy] = useState(false);
  const knee = checkin && checkin.answers.knee > 3;
  const back = checkin && checkin.answers.lowBack > 3;
  const av = focus ? kicks.find((x) => x.sport === focus)?.a : gym;
  return (
    <section className="card" aria-label="Hoy para ti">
      <div className="flex items-center gap-4">
        {/* Sin check-in no hay número: no se inventa. */}
        {av && <DayRing label={focus ? focus.name : 'Gym'} a={av} onOpen={() => setWhy(true)} />}
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-[20px] font-semibold leading-tight tracking-tight">{headline.title}</p>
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
      </div>
      {!checkin && (
        <div className="mt-3" role="group" aria-label="Check-in">
          <div className="flex items-center justify-between">
            <p className="text-sm">¿Cómo te sientes hoy?</p>
            <button className="hud-link !text-muted" onClick={() => setWhy(true)}>
              Por qué
            </button>
          </div>
          <div className="flex gap-2">
            <button className="btn-ghost min-h-[44px] flex-1" onClick={onGood}>
              Bien
            </button>
            <Link to="/checkin?desde=normal" className="btn-ghost min-h-[44px] flex-1">
              Algo va mal
            </Link>
          </div>
        </div>
      )}
      {children}
      <WhySheet
        open={why}
        onClose={() => setWhy(false)}
        gym={gym}
        kicks={kicks}
        coach={coach}
        checkin={checkin}
      />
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
  kicks,
  coach,
  checkin,
}: {
  open: boolean;
  onClose: () => void;
  gym?: Availability;
  kicks: { sport: Sport; a?: Availability }[];
  coach?: CoachResult;
  checkin?: Checkin;
}) {
  return (
    <Sheet open={open} onClose={onClose} title="Tu día, explicado">
      <div className="space-y-5 text-sm leading-relaxed">
        {coach && coach.advice.length > 0 && (
          <section className="space-y-2">
            <h3 className="font-bold">Recomendación</h3>
            <ul className="space-y-1.5">
              {coach.advice.map((x) => (
                <li key={x.id} className="flex gap-2">
                  <span className="mt-0.5 shrink-0 self-start rounded-md bg-[var(--raised)] px-1.5 py-0.5 text-xs font-semibold text-muted">
                    {SOURCE[x.source]}
                  </span>
                  <span>{x.text}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <Parts title="Gym" a={gym} />
        {kicks.map((x) => (
          <Parts key={x.sport.name} title={x.sport.name} a={x.a} />
        ))}
        {checkin?.quick && (
          <p>
            Hiciste el check-in de un toque: cuenta un día normal, con sueño bueno, poco dolor y poco estrés.
            {checkin.sleepAssumed &&
              ' Como no has registrado tu sueño, toma la meta del programa; en tus promedios de sueño no cuenta.'}
          </p>
        )}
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
            (−15, o −5 si se recuperan) y haber entrenado gym ayer (−15). A tu otro deporte, la rodilla o la
            lumbar con dolor (−10) y las piernas cargadas (−10, o −5). Alta desde 75 %, media desde 55 %.
          </p>
          <p>{READINESS_DISCLAIMER}</p>
        </section>
        <div className="grid grid-cols-2 gap-2">
          <Link to="/checkin" className="btn-ghost btn-sm" onClick={onClose}>
            {!gym ? 'Hacer check-in' : checkin?.quick ? 'Dar detalles' : 'Repetir check-in'}
          </Link>
          <Link to="/progreso?tab=musculos" className="btn-ghost btn-sm" onClick={onClose}>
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
