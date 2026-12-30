import { Link } from 'react-router-dom';
import { useProgram } from '../../app/context';
import { goToday, useClassToday, type SportToday } from '../../app/hooks';
import type { C1Day } from '../../data/history';
import type { DayPlan } from '../../domain/calendar';
import type { DayKey } from '../../domain/dates';
import { doubleDayTips } from '../../domain/doubleDay';
import { mainMuscles } from '../../domain/sportLoad';
import { MUSCLE_NAMES } from '../../domain/training';
import { sessionLine } from '../../domain/sports';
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
  onQuick: (k: QuickKind, sport?: string) => void;
}) {
  const { going, chosen, gymDone } = useClassToday(today);
  const { slots, coach } = training;
  const toGym = ['entrena', 'suave'].includes(coach?.verdict ?? '');
  // Lo que falta va primero: con las pesas hechas (o sin pesas hoy), la clase sube.
  const classFirst = going && !toGym && (slots.length > 0 || gymDone);
  const classCard = (
    <Classes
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

/**
 * Tus otros deportes. Con uno solo, su tarjeta; con varios, una tarjeta para cada uno de los de hoy y el
 * resto en una lista corta, para no llenar la pantalla de lo que hoy no haces.
 */
function Classes({
  today,
  gym,
  main,
  onQuick,
}: {
  today: DayKey;
  /** Las pesas de hoy; null si hoy no tocan. */
  gym: 'pendiente' | 'hecho' | null;
  main: boolean;
  onQuick: (k: QuickKind, sport?: string) => void;
}) {
  const { each } = useClassToday(today);
  // Siempre a mano: una sesión de lo que sea, aunque no esté en tu lista ni toque hoy.
  const another = (
    <button
      className="flex min-h-[60px] w-full items-center gap-3 px-4 text-left font-semibold"
      onClick={() => onQuick('deporte')}
    >
      <Icon name="plus" className="shrink-0 text-muted" />
      {each.length ? 'Registrar otro deporte' : 'Registrar un deporte'}
    </button>
  );
  if (each.length < 2)
    return (
      <>
        {each.map((x) => (
          <ClassCard key={x.sport.name} one={x} each={each} {...{ today, gym, main, onQuick }} />
        ))}
        <section className="group-list" aria-label="Tus otros deportes">
          {another}
        </section>
      </>
    );
  const now = each.filter((x) => x.going || x.logs.length > 0);
  const rest = each.filter((x) => !now.includes(x));
  // Un solo botón naranja: el del primero que falta.
  const first = now.find((x) => x.going);
  // El consejo sale una vez, con el que falta: dos juntos se contradicen.
  const told = first ?? now[now.length - 1];
  return (
    <>
      {now.map((x) => (
        <ClassCard
          key={x.sport.name}
          one={x}
          each={each}
          today={today}
          gym={gym}
          main={main && x === first}
          quiet={x !== told}
          onQuick={onQuick}
        />
      ))}
      <section className="group-list" aria-label="Tus otros deportes">
        <ul>
          {rest.map(({ sport }) => (
            <li key={sport.name} className="flex min-h-[60px] items-center gap-3 px-4">
              <Icon name={sport.icon} className="shrink-0 text-muted" />
              <span className="min-w-0 flex-1 truncate font-semibold">{sport.name}</span>
              <button
                className="btn-ghost btn-sm shrink-0"
                aria-label={`Hoy voy a ${sport.lower}`}
                onClick={() => goToday(today, each, sport)}
              >
                Hoy voy
              </button>
              <button
                className="btn-ghost btn-sm shrink-0"
                aria-label={`Registrar ${sport.lower}`}
                onClick={() => onQuick('kickboxing', sport.tag)}
              >
                <Icon name="plus" size={18} />
              </button>
            </li>
          ))}
          <li>{another}</li>
        </ul>
      </section>
    </>
  );
}

/** Uno de tus deportes: decir que hoy vas, qué cambia si también hay pesas, y anotarlo. */
function ClassCard({
  one,
  each,
  today,
  gym,
  main,
  quiet,
  onQuick,
}: {
  one: SportToday;
  each: SportToday[];
  today: DayKey;
  gym: 'pendiente' | 'hecho' | null;
  main: boolean;
  /** Sin consejos: ya los da la tarjeta de otro deporte de hoy. */
  quiet?: boolean;
  onQuick: (k: QuickKind, sport?: string) => void;
}) {
  const program = useProgram();
  const { sport, logs, scheduled, chosen, going } = one;
  const last = logs[logs.length - 1];
  const worked = mainMuscles(sport)
    .map((m) => MUSCLE_NAMES[m].toLowerCase())
    .join(', ');
  const tips = doubleDayTips({
    gym,
    clase: last ? 'hecha' : going ? 'pendiente' : null,
    hardSparring: logs.some((k) => k.hardSparring),
    sport: sport.lower,
    combat: sport.kind === 'combate',
    cardio: program.optional.cardio.days.length > 0,
  });
  return (
    <section className="card" aria-label={sport.name}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex flex-1 basis-[140px] items-center gap-3 font-semibold">
          <Icon name={sport.icon} className="shrink-0 text-muted" />
          <span className="min-w-0">
            {sport.name}
            {(last || going) && (
              <span className="num block text-sm font-normal text-muted">
                {last ? sessionLine({ ...last, sport }) : scheduled ? 'Hoy toca' : 'Hoy también vas'}
              </span>
            )}
          </span>
        </span>
        {sport.kind === 'combate' && (
          <Link to="/reloj" className="btn-ghost btn-sm shrink-0" aria-label="Reloj de rounds">
            <Icon name="timer" size={18} />
          </Link>
        )}
        <button
          className={`shrink-0 ${going && main ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}`}
          onClick={() => onQuick('kickboxing', sport.tag)}
        >
          {last ? 'Corregir' : sport.kind === 'combate' ? 'Registrar clase' : 'Registrar'}
        </button>
      </div>
      {!quiet && tips.length > 0 && (
        <ul className="mt-3 space-y-1.5 border-t border-line pt-3 text-sm text-muted">
          {tips.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      )}
      {last && worked.length > 0 && (
        <Link
          to="/progreso?tab=musculos&ver=rec"
          className="-mb-2 mt-2 flex min-h-[44px] items-center gap-2 text-sm text-muted"
        >
          <span className="min-w-0 flex-1">Cargó sobre todo {worked}</span>
          <Icon name="next" size={16} className="shrink-0" />
        </Link>
      )}
      {!last &&
        (scheduled ? (
          !sport.tag && <KickboxingNotYet today={today} quiet />
        ) : (
          <button
            className="-mb-2 mt-1 min-h-[44px] text-sm font-semibold text-muted"
            onClick={() => goToday(today, each, sport)}
          >
            {chosen ? 'Hoy no voy' : 'Hoy también voy'}
          </button>
        ))}
    </section>
  );
}
