import { Link } from 'react-router-dom';
import { useProgram } from '../../app/context';
import { useClassToday } from '../../app/hooks';
import type { C1Day } from '../../data/history';
import { patchSettings } from '../../data/repo';
import type { DayPlan } from '../../domain/calendar';
import type { DayKey } from '../../domain/dates';
import { doubleDayTips } from '../../domain/doubleDay';
import { Icon } from '../../ui/ui';
import type { QuickKind } from '../registro/QuickSheet';
import { Cycle1TodayCard, TransitionTrain } from './Cycle1Cards';
import { SinEquipoCard, type Where } from './SinEquipo';
import { GymCard, KickboxingNotYet, PreCycleTrainCard, type TrainingState } from './TrainCards';

/** Tu entreno en Hoy: dónde entrenas (gimnasio o sin equipo), la sesión y tu otro deporte. */
export function TrainPanel({
  today,
  plan,
  training,
  c1Today,
  transition,
  where,
  setWhere,
  onQuick,
}: {
  today: DayKey;
  plan: DayPlan;
  training: TrainingState;
  c1Today?: C1Day;
  transition: boolean;
  where: Where;
  setWhere: (w: Where) => void;
  onQuick: (k: QuickKind) => void;
}) {
  const { sport, going, chosen, gymDone } = useClassToday(today);
  const { slots, coach } = training;
  const toGym = ['entrena', 'suave'].includes(coach?.verdict ?? '');
  // Lo que falta va primero: con las pesas hechas (o sin pesas hoy), la clase sube.
  const classFirst = going && !toGym && (slots.length > 0 || gymDone);
  const classCard = sport.on && (
    <ClassCard
      today={today}
      // Fuera del ciclo no hay sesión del día: "también voy" ya dice que habrá pesas.
      gym={gymDone ? 'hecho' : toGym || (chosen && !slots.length) ? 'pendiente' : null}
      // Un solo botón naranja: si hay que ir al gimnasio, la clase no compite con él.
      main={gymDone || (where === 'gym' && !toGym)}
      onQuick={onQuick}
    />
  );
  return (
    <div className="space-y-3">
      {classFirst && classCard}
      <div className="segmented [&>*]:min-h-[44px]" role="radiogroup" aria-label="Dónde entrenas hoy">
        <button role="radio" aria-checked={where === 'gym'} onClick={() => setWhere('gym')}>
          Gimnasio
        </button>
        <button role="radio" aria-checked={where === 'sin-equipo'} onClick={() => setWhere('sin-equipo')}>
          Sin equipo
        </button>
      </div>
      {where === 'sin-equipo' ? (
        <SinEquipoCard today={today} gymDay={plan.kind === 'gym'} />
      ) : plan.kind !== 'gym' && c1Today ? (
        <Cycle1TodayCard day={c1Today} />
      ) : plan.kind === 'preseason' && transition ? (
        <TransitionTrain today={today} />
      ) : slots.length > 0 || plan.kind === 'preseason' ? (
        <>
          {slots.length > 0 && <GymCard slots={slots} today={today} coach={coach} />}
          {plan.kind === 'preseason' && <PreCycleTrainCard today={today} />}
        </>
      ) : (
        <p className="card text-muted">
          {plan.kind === 'paused'
            ? 'Semana pausada: no hay sesión de gimnasio. Si entrenas, hazlo sin equipo.'
            : 'No hay sesión de gimnasio en el plan esta semana.'}
        </p>
      )}
      {!classFirst && classCard}
    </div>
  );
}

/** Tu otro deporte: decir que hoy vas, qué cambia si también hay pesas, y anotar la clase. */
function ClassCard({
  today,
  gym,
  main,
  onQuick,
}: {
  today: DayKey;
  /** Las pesas de hoy; null si hoy no tocan. */
  gym: 'pendiente' | 'hecho' | null;
  main: boolean;
  onQuick: (k: QuickKind) => void;
}) {
  const program = useProgram();
  const { sport, logs, scheduled, chosen, going } = useClassToday(today);
  const last = logs[logs.length - 1];
  const tips = doubleDayTips({
    gym,
    clase: last ? 'hecha' : going ? 'pendiente' : null,
    hardSparring: logs.some((k) => k.hardSparring),
    sport: sport.lower,
    cardio: program.optional.cardio.days.length > 0,
  });
  return (
    <section className="card" aria-label={sport.name}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex flex-1 basis-[140px] items-center gap-3 font-semibold">
          <Icon name="glove" className="shrink-0 text-muted" />
          <span className="min-w-0">
            {sport.name}
            {(last || going) && (
              <span className="num block text-sm font-normal text-muted">
                {last
                  ? `${last.minutes} min · RPE ${last.rpe}${last.sparring ? ' · sparring' : ''}`
                  : scheduled
                    ? 'Hoy toca clase'
                    : 'Hoy también vas'}
              </span>
            )}
          </span>
        </span>
        <Link to="/reloj" className="btn-ghost btn-sm shrink-0" aria-label="Reloj de rounds">
          <Icon name="timer" size={18} />
        </Link>
        <button
          className={`shrink-0 ${going && main ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}`}
          onClick={() => onQuick('kickboxing')}
        >
          {last ? 'Corregir' : 'Registrar clase'}
        </button>
      </div>
      {tips.length > 0 && (
        <ul className="mt-3 space-y-1.5 border-t border-line pt-3 text-sm text-muted">
          {tips.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      )}
      {!last &&
        (scheduled ? (
          <KickboxingNotYet today={today} quiet />
        ) : (
          <button
            className="-mb-2 mt-1 min-h-[44px] text-sm font-semibold text-muted"
            onClick={() => patchSettings({ sportToday: chosen ? undefined : today })}
          >
            {chosen ? 'Hoy no voy' : 'Hoy también voy'}
          </button>
        ))}
    </section>
  );
}
