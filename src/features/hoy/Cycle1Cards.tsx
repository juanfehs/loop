import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useCycle1, useCycle1Record, useProgram, useSettings, useToday } from '../../app/context';
import { db } from '../../data/db';
import { cycle1Days, cycle1End, type C1Day } from '../../data/history';
import { importCycle1, previewCycle1 } from '../../data/cycles';
import { C1, cycleOf, isReal, sourceOf } from '../../data/sources';
import { startSession } from '../../data/repo';
import type { DayId } from '../../data/programSchema';
import type { WeekSlot } from '../../domain/calendar';
import {
  diffDays,
  formatDateLong,
  fmtKg,
  isValidKey,
  isoWeekday,
  WEEKDAYS,
  type DayKey,
} from '../../domain/dates';
import { dayName, displayPrescription, effectiveRows, estimateMinutes } from '../../domain/program';
import { Icon, Sheet, toast } from '../../ui/ui';
import { GymCard, StartCycle2Sheet, usePreCycleSlots } from './TrainCards';

/** Día del ciclo 1 que cae hoy (si existe), según la fecha de inicio guardada. */
export function useCycle1Today(today: DayKey): C1Day | undefined {
  const c1 = useCycle1();
  const rec = useCycle1Record();
  if (!c1) return undefined;
  return cycle1Days(c1.history, rec?.startDate).find((d) => d.date === today);
}

/** true entre el final del ciclo 1 y el inicio del ciclo 2. */
export function useTransition(today: DayKey): { daysToC2: number } | null {
  const c1 = useCycle1();
  const rec = useCycle1Record();
  const settings = useSettings();
  if (!c1 || !settings) return null;
  const end = cycle1End(c1.history, rec?.startDate);
  if (today <= end || today >= settings.startDate) return null;
  return { daysToC2: diffDays(today, settings.startDate) };
}

export function ImportCycle1Card({ today }: { today: DayKey }) {
  const c1 = useCycle1();
  const rec = useCycle1Record();
  const [busy, setBusy] = useState(false);
  if (!c1 || rec?.importedAt) return null;
  const p = previewCycle1(c1.history, today, rec?.startDate);
  return (
    <section className="card space-y-3" aria-label="Importa tu Macrociclo 1">
      <div className="flex items-start gap-3">
        <Icon name="chart" className="mt-0.5 text-accent-text" />
        <div className="flex-1">
          <h2 className="h2">Importa tu Macrociclo 1</h2>
          <p className="text-sm text-muted">
            Para ver tu progreso desde agosto y no empezar de cero en enero.
          </p>
        </div>
      </div>
      <ul className="num grid grid-cols-2 gap-2 text-sm">
        <li className="rounded-2xl bg-surface p-3">
          <b className="block text-lg">{p.weeks}</b> semanas
        </li>
        <li className="rounded-2xl bg-surface p-3">
          <b className="block text-lg">{p.sessions}</b> sesiones
        </li>
        <li className="rounded-2xl bg-surface p-3">
          <b className="block text-lg">{p.bodyMetrics}</b> mediciones
        </li>
        <li className="rounded-2xl bg-surface p-3">
          <b className="block text-lg">{p.lifts}</b> marcas reportadas
        </li>
      </ul>
      <p className="text-xs text-muted">
        Las sesiones se crean como <b>estimadas</b> desde el manual (no cuentan para récords ni insights hasta
        que las confirmes).
        {p.openSessions > 0 &&
          ` ${p.openSessions === 1 ? 'La sesión de hoy queda abierta' : `${p.openSessions} sesiones quedan abiertas`} para registrarla de verdad.`}{' '}
        No toca nada de lo que ya tienes y se puede deshacer en Ajustes.
      </p>
      <button
        className="btn-primary w-full"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            const r = await importCycle1(c1.history, c1.program, today);
            toast(`Ciclo 1 importado: ${r.sessions} sesiones`);
          } catch (e) {
            toast(`No se pudo importar: ${(e as Error).message}`);
          } finally {
            setBusy(false);
          }
        }}
      >
        Importar ciclo 1
      </button>
    </section>
  );
}

/** Sesión del ciclo 1 de hoy (se registra de verdad en el modo entreno). */
export function Cycle1TodayCard({ day }: { day: C1Day }) {
  const c1 = useCycle1();
  const done = useLiveQuery(
    () =>
      db.sessions
        .where('date')
        .equals(day.date)
        .and((s) => cycleOf(s) === C1 && s.source === 'registrado')
        .first(),
    [day.date],
  );
  const open = done && done.status !== 'done';
  if (!c1) return null;
  const rows = effectiveRows(c1.program, day.week, day.day);
  const mains = rows.filter(
    (r) => ['basico', 'potencia'].includes(r.exercise.category) && r.role !== 'backoff',
  );
  return (
    <section className="card space-y-3" aria-label="Sesión de hoy del ciclo 1">
      <p className="eyebrow text-accent-text">Ciclo 1 · Semana {day.week} · última sesión</p>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="h2">
          <span className="text-accent-text">Día {day.day}</span> – {dayName(c1.program, day.week, day.day)}
        </h2>
        <span className="num shrink-0 text-sm text-muted">~{estimateMinutes(rows)} min</span>
      </div>
      <ul className="space-y-1 text-sm">
        {mains.map((r) => (
          <li key={r.index} className="flex justify-between gap-2">
            <span>{r.exercise.name}</span>
            <span className="num text-right font-semibold">{displayPrescription(r)}</span>
          </li>
        ))}
      </ul>
      {open ? (
        <Link to={`/entreno/${done.id}`} className="btn-primary w-full text-lg">
          <Icon name="play" /> Continuar entreno
        </Link>
      ) : done ? (
        <Link to={`/entreno/${done.id}`} className="btn-ghost w-full">
          <Icon name="check" /> Sesión completada · ver resumen
        </Link>
      ) : (
        <Link to="/entreno/hoy" className="btn-primary w-full text-lg">
          <Icon name="play" /> Empezar entreno
        </Link>
      )}
    </section>
  );
}

/** Lo mejor del ciclo 1 (solo datos reales: reportados, confirmados o registrados). */
export function useCycle1Best(): string | null {
  const program = useProgram();
  const sets = useLiveQuery(() => db.sets.where('cycleId').equals(C1).toArray(), []) ?? [];
  const best = new Map<string, { kg: number; reps: number | null | undefined }>();
  for (const s of sets) {
    if (!isReal(s) || s.kg === null || s.kg === undefined) continue;
    if (!['back_squat', 'bench_press', 'deadlift', 'hip_thrust', 'weighted_pullup'].includes(s.exerciseId))
      continue;
    const cur = best.get(s.exerciseId);
    if (!cur || s.kg > cur.kg) best.set(s.exerciseId, { kg: s.kg, reps: s.reps });
  }
  if (!best.size) return null;
  return [...best]
    .map(([id, b]) => {
      const plus = program.exercises[id]?.bodyweightLoad ? '+' : '';
      return `${program.exercises[id]?.name.toLowerCase()} ${plus}${fmtKg(b.kg)} kg${b.reps ? ` × ${b.reps}` : ''}`;
    })
    .join(' · ');
}

export function TransitionCard({ daysToC2, today }: { daysToC2: number; today: DayKey }) {
  const settings = useSettings();
  const best = useCycle1Best();
  return (
    <>
      <TransitionTrain today={today} />
      <section className="card space-y-2" aria-label="Transición">
        <h2 className="h2">
          Ciclo 1 terminado · faltan <span className="num text-accent-text">{daysToC2}</span> días para el
          Ciclo 2
        </h2>
        {best && <p className="text-sm">Lo mejor del ciclo 1: {best}.</p>}
        <p className="text-sm text-muted">
          El Macrociclo 2 empieza el {settings ? formatDateLong(settings.startDate) : ''}, o esta semana si
          empiezas un entreno arriba. Sigue registrando peso, cintura, sueño y comida.
        </p>
        <Link to="/ajustes" className="btn-ghost btn-sm">
          Cambiar fecha de inicio
        </Link>
      </section>
    </>
  );
}

/**
 * Sesiones de una semana del ciclo 1 (por defecto la última) con su estado: hecha o abierta solo si la
 * registraste de verdad. La versión estimada que importaste no cuenta como hecha.
 */
export function useC1WeekSlots(week?: number): WeekSlot[] {
  const c1 = useCycle1();
  const rec = useCycle1Record();
  const sessions = useLiveQuery(() => db.sessions.where('cycleId').equals(C1).toArray(), []);
  return useMemo(() => {
    if (!c1 || !sessions) return [];
    const w = week ?? c1.history.weeks.length;
    return cycle1Days(c1.history, rec?.startDate)
      .filter((d) => d.week === w)
      .sort((a, b) => (a.day < b.day ? -1 : 1))
      .map((d) => {
        const mine = sessions.filter((x) => x.week === w && x.day === d.day && sourceOf(x) === 'registrado');
        const done = mine.find((x) => x.status === 'done');
        const open = mine.find((x) => x.status !== 'done');
        return {
          date: d.date,
          week: w,
          day: d.day,
          repeat: false,
          doneId: done?.id,
          doneDate: done?.date,
          openId: open?.id,
        };
      });
  }, [c1, rec, sessions, week]);
}

const weekdayOf = (d: DayKey) => WEEKDAYS[isoWeekday(d) - 1].toLowerCase();

/** Registrar una sesión del ciclo 1: hoy (en vivo) o con la fecha en que la hiciste. */
export function RegisterC1Sheet({ slot, onClose }: { slot: WeekSlot | null; onClose: () => void }) {
  const today = useToday();
  const nav = useNavigate();
  const c1 = useCycle1();
  const rec = useCycle1Record();
  const [when, setWhen] = useState<'hoy' | 'otro'>('hoy');
  const [date, setDate] = useState<DayKey>(today);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (slot) {
      setWhen('hoy');
      setDate(slot.date <= today ? slot.date : today);
    }
  }, [slot, today]);
  const min = c1 ? (rec?.startDate ?? c1.history.cycle.startDate) : today;
  const chosen = when === 'hoy' ? today : date;
  const valid = isValidKey(chosen) && chosen <= today && chosen >= min;
  return (
    <Sheet
      open={!!slot}
      onClose={onClose}
      title={slot ? `Registrar Día ${slot.day} · Semana ${slot.week}` : 'Registrar'}
    >
      {slot && (
        <div className="space-y-4 text-sm">
          <p>
            Se guarda como <b>registrada</b> (dato real, con las cargas que anotes) y cuenta para récords,
            gráficas y el mapa de músculos. La versión estimada que importaste de esta sesión queda en el
            historial, sin contar.
          </p>
          <div className="segmented [&>*]:min-h-[44px]" role="radiogroup" aria-label="Cuándo">
            <button role="radio" aria-checked={when === 'hoy'} onClick={() => setWhen('hoy')}>
              La hago hoy
            </button>
            <button role="radio" aria-checked={when === 'otro'} onClick={() => setWhen('otro')}>
              Ya la hice
            </button>
          </div>
          {when === 'otro' && (
            <label className="block">
              <span className="label">¿Qué día la hiciste?</span>
              <input
                type="date"
                className="field"
                value={date}
                min={min}
                max={today}
                onChange={(e) => setDate(e.target.value)}
              />
              <span className="mt-1 block text-xs text-muted">
                Planeada el {weekdayOf(slot.date)} {formatDateLong(slot.date)}.
              </span>
            </label>
          )}
          <button
            className="btn-primary w-full text-lg"
            disabled={!valid || busy}
            onClick={async () => {
              setBusy(true);
              try {
                const id = await startSession(chosen, slot.week, slot.day as DayId, C1);
                onClose();
                nav(`/entreno/${id}`);
              } finally {
                setBusy(false);
              }
            }}
          >
            <Icon name="play" /> {when === 'hoy' ? 'Empezar entreno' : 'Anotar lo que hice'}
          </button>
          {when === 'otro' && (
            <p className="text-xs text-muted">
              Se abre la sesión con esa fecha: anota cada serie como la hiciste y termina con "Terminar".
            </p>
          )}
        </div>
      )}
    </Sheet>
  );
}

/** Plan → Ciclo 1 → sesión: registrarla (o ver la registrada). */
export function RegisterC1Button({ week, day }: { week: number; day: DayId }) {
  const slot = useC1WeekSlots(week).find((s) => s.day === day);
  const [chosen, setChosen] = useState<WeekSlot | null>(null);
  if (!slot) return null;
  if (slot.doneId)
    return (
      <Link to={`/entreno/${slot.doneId}`} className="btn-ghost mb-4 w-full">
        <Icon name="check" /> Registrada el {weekdayOf(slot.doneDate!)} · ver resumen
      </Link>
    );
  if (slot.openId)
    return (
      <Link to={`/entreno/${slot.openId}`} className="btn-primary mb-4 w-full">
        <Icon name="play" /> Continuar el registro
      </Link>
    );
  return (
    <>
      <button className="btn-primary mb-4 w-full" onClick={() => setChosen(slot)}>
        <Icon name="play" /> Registrar esta sesión
      </button>
      <RegisterC1Sheet slot={chosen} onClose={() => setChosen(null)} />
    </>
  );
}

/**
 * Entre ciclos: una sola tarjeta "Tu entreno" para terminar la última semana del ciclo 1 o empezar el
 * ciclo 2. Si al ciclo 1 le falta registrar algo, se abre ahí.
 */
export function TransitionTrain({ today }: { today: DayKey }) {
  const c1 = useCycle1();
  const rec = useCycle1Record();
  const c1Slots = useC1WeekSlots();
  const c2Slots = usePreCycleSlots(today);
  const [which, setWhich] = useState<'c1' | 'c2' | null>(null);
  const [c1Pick, setC1Pick] = useState<WeekSlot | null>(null);
  const [c2Pick, setC2Pick] = useState<WeekSlot | null>(null);
  const hasC1 = !!rec?.importedAt && !!c1 && c1Slots.length > 0;
  const lastWeek = c1?.history.weeks[c1.history.weeks.length - 1];
  const w = which ?? (hasC1 && (c1Slots.some((x) => !x.doneId) || !c2Slots.length) ? 'c1' : 'c2');
  if (!hasC1 && !c2Slots.length) return null;
  const switcher = hasC1 && c2Slots.length > 0 && (
    <div className="segmented [&>*]:min-h-[44px]" role="radiogroup" aria-label="Qué entrenas">
      <button role="radio" aria-checked={w === 'c1'} onClick={() => setWhich('c1')}>
        Ciclo 1 · S{lastWeek?.week}
      </button>
      <button role="radio" aria-checked={w === 'c2'} onClick={() => setWhich('c2')}>
        Ciclo 2 · S1
      </button>
    </div>
  );
  if (w === 'c1' && hasC1)
    return (
      <>
        <GymCard
          key="c1"
          program={c1.program}
          slots={c1Slots}
          today={today}
          head={
            <div className="space-y-3">
              {switcher}
              <div>
                <p className="eyebrow text-accent-text">
                  Ciclo 1 · Semana {lastWeek?.week} · {lastWeek?.name}
                </p>
                <p className="text-sm text-muted">
                  Registra lo que hiciste esta semana o haz hoy lo que te falte. Cuenta como dato real.
                </p>
              </div>
            </div>
          }
          planNote={(x) => `Planeada el ${weekdayOf(x.date)} ${formatDateLong(x.date)} · sin registrar`}
          onStart={setC1Pick}
        />
        <RegisterC1Sheet slot={c1Pick} onClose={() => setC1Pick(null)} />
      </>
    );
  return (
    <>
      <GymCard
        key="c2"
        slots={c2Slots}
        today={today}
        head={
          <div className="space-y-3">
            {switcher}
            <div>
              <p className="eyebrow text-accent-text">Ciclo 2 · Semana 1</p>
              <p className="text-sm text-muted">
                ¿Vas al gym? Elige la sesión y empieza. Al empezar, el Ciclo 2 arranca esta semana.
              </p>
            </div>
          </div>
        }
        planNote="Semana 1 del Ciclo 2 · A, B y C en el orden y los días que puedas"
        onStart={setC2Pick}
      />
      <StartCycle2Sheet slot={c2Pick} today={today} onClose={() => setC2Pick(null)} />
    </>
  );
}
