import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useSport } from '../../app/context';
import { db } from '../../data/db';
import type { C1Day } from '../../data/history';
import type { DayPlan } from '../../domain/calendar';
import type { DayKey } from '../../domain/dates';
import { Icon, Sheet } from '../../ui/ui';
import type { QuickKind } from '../registro/QuickSheet';
import { Cycle1TodayCard, TransitionTrain } from './Cycle1Cards';
import { SinEquipoCard, type Where } from './SinEquipo';
import { CompactTrain, GymCard, KickboxingNotYet, PreCycleTrainCard, type TrainingState } from './TrainCards';

/** Todos los entrenos posibles hoy: gimnasio, sin equipo, ciclo 1 o tu otro deporte. */
export function TrainSheet({
  open,
  onClose,
  today,
  plan,
  training,
  c1Today,
  transition,
  where,
  setWhere,
  onQuick,
}: {
  open: boolean;
  onClose: () => void;
  today: DayKey;
  plan: DayPlan;
  training: TrainingState;
  c1Today?: C1Day;
  transition: boolean;
  where: Where;
  setWhere: (w: Where) => void;
  onQuick: (k: QuickKind) => void;
}) {
  const sport = useSport();
  const { slots, coach } = training;
  return (
    <Sheet open={open} onClose={onClose} title="Elige tu entreno">
      <CompactTrain.Provider value>
        <div className="space-y-4">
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
            <p className="text-sm text-muted">
              {plan.kind === 'paused'
                ? 'Semana pausada: no hay sesión de gimnasio. Si entrenas, hazlo sin equipo.'
                : 'No hay sesión de gimnasio en el plan esta semana.'}
            </p>
          )}
          {sport.on && (
            <KickQuick
              today={today}
              kickDay={plan.kind === 'kickboxing'}
              onQuick={(k) => {
                onClose();
                onQuick(k);
              }}
            />
          )}
        </div>
      </CompactTrain.Provider>
    </Sheet>
  );
}

/** Kickboxing a un toque: registrar la clase y el reloj de rounds. */
function KickQuick({
  today,
  kickDay,
  onQuick,
}: {
  today: string;
  kickDay: boolean;
  onQuick: (k: QuickKind) => void;
}) {
  const kickToday = useLiveQuery(() => db.kickboxing.where('date').equals(today).first(), [today]);
  const sport = useSport();
  return (
    <section className="card flex flex-wrap items-center gap-2" aria-label={sport.name}>
      <span className="flex flex-1 items-center gap-2 font-semibold">
        <Icon name="glove" className="text-accent-text" />
        <span>
          {sport.name}
          <span className="block text-xs font-normal text-muted">
            {kickToday
              ? `Registrada: ${kickToday.minutes} min · RPE ${kickToday.rpe}${kickToday.sparring ? ' · sparring' : ''}`
              : kickDay
                ? 'Hoy toca clase'
                : 'Cuando entrenes'}
          </span>
        </span>
      </span>
      <Link to="/reloj" className="btn-ghost btn-sm" aria-label="Reloj de rounds">
        <Icon name="timer" size={18} />
      </Link>
      {!kickToday && (
        <button
          className={kickDay ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}
          onClick={() => onQuick('kickboxing')}
        >
          Registrar clase
        </button>
      )}
      {kickDay && !kickToday && (
        <div className="w-full">
          <KickboxingNotYet today={today} quiet />
        </div>
      )}
    </section>
  );
}
