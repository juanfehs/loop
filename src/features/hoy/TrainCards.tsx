import { dayMinutes } from '../../builder/routine';
import { usePlanName } from '../../app/planName';
import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  useCalendar,
  useLoadAdjustments,
  useProgram,
  useSettings,
  useSport,
  useSports,
} from '../../app/context';
import { db } from '../../data/db';
import { patchSettings } from '../../data/repo';
import { C2, cycleOf, isReal } from '../../data/sources';
import { withSinEquipo } from '../../data/sinEquipo';
import type { DayId, Program } from '../../data/programSchema';
import { weekSlots, weekOf, type WeekSlot } from '../../domain/calendar';
import { coachToday, type CoachResult } from '../../domain/coach';
import {
  addDays,
  formatDateLong,
  isoWeekday,
  isValidKey,
  mondayOf,
  WEEKDAYS,
  type DayKey,
} from '../../domain/dates';
import { dayName, displayPrescription, effectiveRows, inOrder } from '../../domain/program';
import { addLoads, sportFatigue } from '../../domain/sportLoad';
import { sportBy } from '../../domain/sports';
import {
  muscleFatigue,
  topMuscles,
  volumeOfRows,
  weekStimulus,
  type MuscleWeek,
  type StimSet,
} from '../../domain/stimulus';
import { MUSCLE_NAMES, plannedVolume } from '../../domain/training';
import { Body3D } from '../../ui/body3d/Body3D';
import { Icon, Sheet, toast } from '../../ui/ui';
import { inSentence } from '../../i18n/t';

export interface TrainingState {
  slots: WeekSlot[];
  coach?: CoachResult;
  /** Estímulo de esta semana por músculo (hecho contra plan). */
  stimulus: MuscleWeek[];
  /** Carga reciente por músculo (últimos 3 días), de las series y del deporte. */
  fatigue: Record<string, number>;
  /** Hubo sesión de gimnasio real ayer (de cualquier ciclo). */
  gymYesterday: boolean;
  /** Músculos principales de la sesión que harías hoy (vacío fuera del ciclo). */
  sessionMuscles: string[];
}

/**
 * Todo lo que Hoy necesita del entreno: las sesiones de la semana, el estímulo por músculo,
 * la recuperación y la recomendación del día. Solo usa datos reales (nunca lo estimado del ciclo 1).
 */
export function useTraining(today: DayKey): TrainingState {
  const cal = useCalendar();
  const program = useProgram();
  const adjs = useLoadAdjustments();
  const sports = useSports();
  const monday = mondayOf(today);
  const sunday = addDays(monday, 6);
  const prevMonday = addDays(monday, -7);
  const setsFrom = addDays(today, -2) < monday ? addDays(today, -2) : monday;
  const data = useLiveQuery(async () => {
    const [sessions, sets, checkin, daily, kick] = await Promise.all([
      db.sessions.where('date').between(prevMonday, sunday, true, true).toArray(),
      db.sets.where('date').between(setsFrom, today, true, true).toArray(),
      db.checkins.get(today),
      db.dailyLogs.get(today),
      db.kickboxing.where('date').between(addDays(today, -2), today, true, true).toArray(),
    ]);
    return {
      sessions,
      sets: sets.filter((s) => isReal(s)),
      checkin,
      daily,
      kick,
      hardSparringYesterday: kick.some((k) => k.hardSparring && k.date === addDays(today, -1)),
    };
  }, [prevMonday, sunday, setsFrom, today]);
  return useMemo(() => {
    const empty: TrainingState = {
      slots: [],
      stimulus: [],
      fatigue: {},
      gymYesterday: false,
      sessionMuscles: [],
    };
    if (!cal || !data) return empty;
    // Incluye los ejercicios sin equipo: lo que hiciste en casa también cansa y también suma.
    const ex = withSinEquipo(program.exercises);
    const stimSets: StimSet[] = data.sets.map((s) => ({
      date: s.date,
      exerciseId: s.exerciseId,
      rir: s.rir,
    }));
    const bySets = muscleFatigue(stimSets, today, ex);
    const bySport = sportFatigue(data.kick, today, sports);
    const fatigue = addLoads(bySets, bySport);
    const withSets = new Set(data.sets.map((s) => s.sessionId));
    const gymDates = data.sessions
      .filter((s) => isReal(s) && (s.status === 'done' || withSets.has(s.id!)))
      .map((s) => s.date);
    const gymYesterday = gymDates.includes(addDays(today, -1));
    if (weekOf(today, cal.cfg, cal.timeline).status !== 'active') return { ...empty, fatigue, gymYesterday };
    const c2 = data.sessions.filter((s) => cycleOf(s) === C2);
    const slots = weekSlots(today, cal.cfg, c2);
    const prev = weekSlots(prevMonday, cal.cfg, c2);
    const rowsOf = (s: WeekSlot) =>
      effectiveRows(program, s.week, s.day, adjs).map((r) => ({ exerciseId: r.exerciseId, sets: r.sets }));
    const stimulus = weekStimulus({
      monday,
      sets: stimSets,
      plannedRows: slots.flatMap(rowsOf),
      pendingRows: slots.filter((s) => !s.doneId).flatMap(rowsOf),
      exercises: ex,
    });
    const sessionVolume: Partial<Record<DayId, Record<string, number>>> = {};
    for (const s of slots) sessionVolume[s.day] = volumeOfRows(rowsOf(s), ex);
    const coach = coachToday({
      today,
      slots,
      gymDates,
      checkin: data.checkin
        ? { color: data.checkin.color, hardSparringYesterday: data.checkin.answers.hardSparringYesterday }
        : undefined,
      hardSparringYesterday: data.hardSparringYesterday,
      sleepH: data.daily?.sleepH,
      sleepTarget: program.targets.sleepH[0],
      prevWeekMissed: prev.filter((s) => !s.doneId).map((s) => s.day),
      fatigue: bySets,
      sport: {
        load: bySport,
        names: [...new Set(data.kick.map((k) => sportBy(sports, k.sport).lower))],
      },
      sessionVolume,
      rules: program.progressionRules,
    });
    const target = coach?.slot ?? slots.find((s) => !s.doneId);
    const sessionMuscles = target ? topMuscles(rowsOf(target), ex) : [];
    return { slots, coach, stimulus, fatigue, gymYesterday, sessionMuscles };
  }, [cal, data, program, adjs, sports, today, monday, prevMonday]);
}

/** Sesiones de la semana actual con su estado (vacío fuera del ciclo). */
export function useWeekSlots(today: DayKey): WeekSlot[] {
  return useTraining(today).slots;
}

const weekday = (d: DayKey) => inSentence(WEEKDAYS[isoWeekday(d) - 1]);

export const startPath = (s: WeekSlot, today: DayKey) =>
  s.date === today ? '/entreno/hoy' : `/entreno/hacer/${s.week}/${s.day}`;

export const SOURCE: Record<string, string> = {
  programa: 'Programa',
  'check-in': 'Check-in',
  'tus datos': 'Tus datos',
};

/** Cuántos ejercicios se adelantan en la tarjeta: los básicos primero. */
const PREVIEW = 4;

/**
 * Tu entreno: eliges la sesión de la semana, ves qué vas a hacer y empiezas. Se puede hacer cualquiera,
 * cualquier día.
 */
export function GymCard({
  slots,
  today,
  coach,
  head,
  planNote,
  onStart,
  program: programOverride,
  overheadMin,
}: {
  slots: WeekSlot[];
  today: DayKey;
  coach?: CoachResult;
  /** Encabezado propio cuando no es la semana normal del ciclo. */
  head?: ReactNode;
  /** Texto en lugar de "Planeada el …". */
  planNote?: string | ((s: WeekSlot) => string);
  /** Si está, el botón llama a esto en vez de ir directo a la sesión. */
  onStart?: (s: WeekSlot) => void;
  /** Otro programa (el del ciclo 1 o el sin equipo); sin ajustes de carga. */
  program?: Program;
  /** Minutos de calentamiento y enfriamiento para la duración estimada. */
  overheadMin?: number;
}) {
  const c2 = useProgram();
  const c2Adjs = useLoadAdjustments();
  const settings = useSettings();
  const program = programOverride ?? c2;
  const adjs = programOverride ? [] : c2Adjs;
  const [pick, setPick] = useState<DayId | null>(null);
  const fallback = slots.find((s) => s.openId) ?? coach?.slot ?? slots.find((s) => !s.doneId) ?? slots[0];
  const slot = slots.find((s) => s.day === pick) ?? fallback;
  if (!slot) return null;
  const order = programOverride ? undefined : settings?.order?.[slot.day];
  const rows = inOrder(effectiveRows(program, slot.week, slot.day, adjs), order);
  // Un ejercicio por línea: el top y sus series de descarga van juntos.
  const byName = new Map<string, { main: boolean; presc: string[] }>();
  for (const r of rows) {
    const x = byName.get(r.exercise.name) ?? { main: !!r.exercise.main, presc: [] };
    byName.set(r.exercise.name, { ...x, presc: [...x.presc, displayPrescription(r)] });
  }
  const all = [...byName];
  const shown = (order ? all : [...all.filter(([, x]) => x.main), ...all.filter(([, x]) => !x.main)]).slice(
    0,
    PREVIEW,
  );
  const focus = topMuscles(
    rows.map((r) => ({ exerciseId: r.exerciseId, sets: r.sets })),
    program.exercises,
  );
  // El cuerpo se ilumina según las series de la sesión: 6 o más, el tono más claro.
  const sets = plannedVolume(
    rows.map((r) => ({ exerciseId: r.exerciseId, sets: r.sets })),
    program.exercises,
  );
  const levels = Object.fromEntries(
    Object.entries(sets).map(([m, v]) => [m, v >= 6 ? 4 : v >= 4 ? 3 : v >= 2 ? 2 : v > 0 ? 1 : 0]),
  );
  const doneCount = slots.filter((s) => s.doneId).length;
  // Si hoy no toca, el botón no empuja. Tampoco si ya entrenaste hoy (con cualquier programa).
  const calm = coach
    ? coach.verdict === 'descansa' || coach.verdict === 'hecho'
    : slots.some((s) => s.doneDate === today);
  const startCls = calm ? 'btn-line' : 'btn-main';
  const startText = calm ? `Hacer el Día ${slot.day} de todas formas` : `Empezar Día ${slot.day}`;
  return (
    <section className="card space-y-3.5" aria-label="Tu entreno">
      {head}
      <div className="flex items-center gap-3">
        <div className="flex flex-1 gap-2" role="radiogroup" aria-label="Elige la sesión">
          {slots.map((s) => (
            <button
              key={s.day}
              role="radio"
              aria-checked={s.day === slot.day}
              aria-label={`Día ${s.day}${s.doneId ? ', hecha' : s.openId ? ', empezada' : ''}`}
              onClick={() => setPick(s.day)}
              className={`relative flex h-12 w-12 items-center justify-center rounded-full text-[17px] font-semibold transition active:scale-95 ${
                s.day === slot.day ? 'bg-fg text-ink' : s.doneId ? 'bg-raised text-data' : 'bg-raised'
              }`}
            >
              {s.doneId && s.day !== slot.day ? <Icon name="check" size={20} /> : s.day}
              {s.openId && (
                <span
                  className="absolute right-0.5 top-0.5 h-3 w-3 rounded-full border-2 border-card bg-accent"
                  aria-hidden
                />
              )}
            </button>
          ))}
        </div>
        <span className="num text-sm text-muted">
          {doneCount}/{slots.length} hechas
        </span>
      </div>
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="text-[24px] font-semibold leading-tight tracking-tight">
            <span className="block text-sm font-medium tracking-normal text-muted">
              Día {slot.day}
              <span className="num"> · {dayMinutes(program, rows, overheadMin)} min</span>
            </span>
            {dayName(program, slot.week, slot.day)}
          </h2>
          <p className="mt-1 text-sm text-muted">
            {slot.doneDate
              ? `Hecha el ${weekday(slot.doneDate)}`
              : typeof planNote === 'function'
                ? planNote(slot)
                : (planNote ?? `Planeada el ${weekday(slot.date)}`)}
          </p>
        </div>
        <Body3D
          levels={levels}
          palette="stim"
          label={`Trabaja sobre todo ${focus.map((m) => MUSCLE_NAMES[m].toLowerCase()).join(', ')}`}
          names={MUSCLE_NAMES}
          className="h-[116px] w-[118px] shrink-0"
        />
      </div>
      {slot.doneId ? (
        <Link to={`/entreno/${slot.doneId}`} className="btn-line">
          <Icon name="check" className="text-data" /> Hecha · ver resumen
        </Link>
      ) : slot.openId ? (
        <Link to={`/entreno/${slot.openId}`} className="btn-main">
          Continuar Día {slot.day}
        </Link>
      ) : onStart ? (
        <button className={startCls} onClick={() => onStart(slot)}>
          {startText}
        </button>
      ) : (
        <Link to={startPath(slot, today)} className={startCls}>
          {startText}
        </Link>
      )}
      <ul className="space-y-2.5">
        {shown.map(([name, x]) => (
          <li key={name} className="flex items-baseline justify-between gap-3 text-[16px]">
            <span className="min-w-0 flex-1 truncate">{name}</span>
            <span className="num shrink-0 text-right text-muted">{x.presc[0]}</span>
          </li>
        ))}
        {all.length > shown.length && (
          <li className="text-sm text-muted">
            y {all.length - shown.length} {all.length - shown.length === 1 ? 'ejercicio' : 'ejercicios'} más
          </li>
        )}
      </ul>
    </section>
  );
}

/**
 * Antes del ciclo 2 (pretemporada o transición): las sesiones que tendría la semana 1 si el ciclo
 * empezara este lunes. Vacío si el ciclo ya empezó o empieza esta misma semana.
 */
export function usePreCycleSlots(today: DayKey): WeekSlot[] {
  const cal = useCalendar();
  const settings = useSettings();
  const monday = mondayOf(today);
  return useMemo(() => {
    if (!cal || !settings || settings.startDate <= monday) return [];
    return weekSlots(today, { ...cal.cfg, startDate: monday }, []);
  }, [cal, settings, today, monday]);
}

/** Confirma que el ciclo 2 arranca esta semana y abre la sesión elegida. */
export function StartCycle2Sheet({
  slot,
  today,
  onClose,
}: {
  slot: WeekSlot | null;
  today: DayKey;
  onClose: () => void;
}) {
  const settings = useSettings();
  const program = useProgram();
  const plan = usePlanName();
  const nav = useNavigate();
  const [busy, setBusy] = useState(false);
  const monday = mondayOf(today);
  const end = addDays(monday, program.meta.weeks * 7 - 1);
  return (
    <Sheet open={!!slot} onClose={onClose} title={`Empieza ${plan.the}`}>
      {slot && settings && (
        <div className="space-y-4 text-sm">
          <p>
            Para entrenar hoy, {plan.the} arranca esta semana: la <b>semana 1</b> cuenta desde el{' '}
            <b>{formatDateLong(monday)}</b> (en vez del {formatDateLong(settings.startDate)}) y las{' '}
            {program.meta.weeks} semanas terminan el {formatDateLong(end)}.
          </p>
          <p className="text-muted">
            Todo el calendario se corre; no se borra nada. Puedes volver a cambiar la fecha en Ajustes →
            Perfil.
          </p>
          <button
            className="btn-primary w-full text-lg"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                // Guarda la fecha anterior: si borras este entreno sin haberlo hecho, se puede volver.
                await patchSettings({ startDate: monday, prevStartDate: settings.startDate });
                toast(`${plan.name} en marcha: semana 1`);
                onClose();
                nav(`/entreno/hacer/${slot.week}/${slot.day}`);
              } finally {
                setBusy(false);
              }
            }}
          >
            <Icon name="play" /> Empezar el Día {slot.day} ahora
          </button>
        </div>
      )}
    </Sheet>
  );
}

/**
 * Pretemporada o transición: igual se puede entrenar. Eliges A, B o C de la semana 1 y, al
 * empezar, el ciclo 2 arranca esta semana (con confirmación).
 */
export function PreCycleTrainCard({ today }: { today: DayKey }) {
  const slots = usePreCycleSlots(today);
  const plan = usePlanName();
  const [chosen, setChosen] = useState<WeekSlot | null>(null);
  if (slots.length === 0) return null;
  return (
    <>
      <GymCard
        slots={slots}
        today={today}
        head={
          <div>
            <p className="eyebrow">{plan.name} · Semana 1</p>
            <p className="text-sm text-muted">Al empezar una sesión, {plan.the} arranca esta semana.</p>
          </div>
        }
        planNote="En el orden y los días que puedas"
        onStart={setChosen}
      />
      <StartCycle2Sheet slot={chosen} today={today} onClose={() => setChosen(null)} />
    </>
  );
}

/** "Aún no empiezo kickboxing": esos días pasan a descanso hasta la fecha que elijas. */
export function KickboxingNotYet({ today, quiet = false }: { today: DayKey; quiet?: boolean }) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(addDays(mondayOf(today), 7));
  const sport = useSport();
  if (!sport.on) return null;
  return (
    <>
      <button
        className={quiet ? 'min-h-[44px] text-sm font-semibold text-muted' : 'btn-ghost btn-sm'}
        onClick={() => setOpen(true)}
      >
        Aún no empiezo {sport.lower}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={`¿Cuándo empiezas ${sport.lower}?`}>
        <div className="space-y-4">
          <p className="text-sm text-muted">
            Hasta esa fecha, los días de {sport.lower} cuentan como descanso (y la meta de agua no sube).
          </p>
          <label className="block">
            <span className="label">Empiezo el</span>
            <input type="date" className="field" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <button
            className="btn-primary w-full"
            disabled={!isValidKey(date) || date <= today}
            onClick={async () => {
              await patchSettings({ kickboxingFrom: date });
              setOpen(false);
              toast(`${sport.name} desde el ${formatDateLong(date)}`);
            }}
          >
            Guardar
          </button>
        </div>
      </Sheet>
    </>
  );
}
