import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useCalendar, useLoadAdjustments, useProgram, useSettings, useSport } from '../../app/context';
import { db } from '../../data/db';
import { patchSettings } from '../../data/repo';
import { C2, cycleOf, isReal } from '../../data/sources';
import { withSinEquipo } from '../../data/sinEquipo';
import type { DayId, Program } from '../../data/programSchema';
import { weekSlots, weekOf, type WeekSlot } from '../../domain/calendar';
import { coachToday, type CoachResult, type Verdict } from '../../domain/coach';
import {
  addDays,
  formatDateLong,
  isoWeekday,
  isValidKey,
  mondayOf,
  WEEKDAYS,
  type DayKey,
} from '../../domain/dates';
import { dayName, displayPrescription, effectiveRows, estimateMinutes } from '../../domain/program';
import {
  muscleFatigue,
  topMuscles,
  volumeOfRows,
  weekStimulus,
  type MuscleWeek,
  type StimSet,
} from '../../domain/stimulus';
import { MUSCLE_NAMES } from '../../domain/training';
import { Icon, Sheet, toast } from '../../ui/ui';

export interface TrainingState {
  slots: WeekSlot[];
  coach?: CoachResult;
  /** Estímulo de esta semana por músculo (hecho contra plan). */
  stimulus: MuscleWeek[];
  /** Carga reciente por músculo (últimos 3 días). */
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
  const monday = mondayOf(today);
  const sunday = addDays(monday, 6);
  const prevMonday = addDays(monday, -7);
  const setsFrom = addDays(today, -2) < monday ? addDays(today, -2) : monday;
  const data = useLiveQuery(async () => {
    const [sessions, sets, checkin, daily] = await Promise.all([
      db.sessions.where('date').between(prevMonday, sunday, true, true).toArray(),
      db.sets.where('date').between(setsFrom, today, true, true).toArray(),
      db.checkins.get(today),
      db.dailyLogs.get(today),
    ]);
    return { sessions, sets: sets.filter((s) => isReal(s)), checkin, daily };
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
    const fatigue = muscleFatigue(stimSets, today, ex);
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
      sleepH: data.daily?.sleepH,
      sleepTarget: program.targets.sleepH[0],
      prevWeekMissed: prev.filter((s) => !s.doneId).map((s) => s.day),
      fatigue,
      sessionVolume,
      rules: program.progressionRules,
    });
    const target = coach?.slot ?? slots.find((s) => !s.doneId);
    const sessionMuscles = target ? topMuscles(rowsOf(target), ex) : [];
    return { slots, coach, stimulus, fatigue, gymYesterday, sessionMuscles };
  }, [cal, data, program, adjs, today, monday, prevMonday]);
}

/** Sesiones de la semana actual con su estado (vacío fuera del ciclo). */
export function useWeekSlots(today: DayKey): WeekSlot[] {
  return useTraining(today).slots;
}

const weekday = (d: DayKey) => WEEKDAYS[isoWeekday(d) - 1].toLowerCase();

export const startPath = (s: WeekSlot, today: DayKey) =>
  s.date === today ? '/entreno/hoy' : `/entreno/hacer/${s.week}/${s.day}`;

export const VERDICT: Record<Verdict, { icon: string; label: string; cls: string }> = {
  entrena: { icon: 'play', label: 'Entrena', cls: 'bg-ok/15 text-ok' },
  suave: { icon: 'heart', label: 'Suave', cls: 'bg-warn/15 text-warn' },
  descansa: { icon: 'moon', label: 'Descansa', cls: 'bg-[#0A84FF]/15 text-[#0A84FF] dark:text-[#64B5FF]' },
  hecho: { icon: 'check', label: 'Hecho', cls: 'bg-ok/15 text-ok' },
};

export const SOURCE: Record<string, string> = {
  programa: 'Programa',
  'check-in': 'Check-in',
  'tus datos': 'Tus datos',
};

/** La recomendación del día: veredicto, título y por qué (cada razón dice de dónde sale). */
function CoachHeader({ coach }: { coach: CoachResult }) {
  const [more, setMore] = useState(false);
  const v = VERDICT[coach.verdict];
  const shown = more ? coach.advice : coach.advice.slice(0, 2);
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${v.cls}`}
        >
          <Icon name={v.icon} size={14} /> {v.label}
        </span>
        <p className="font-semibold">{coach.title}</p>
      </div>
      <ul className="space-y-1.5 text-sm">
        {shown.map((a) => (
          <li key={a.id} className="flex gap-2">
            <span className="mt-0.5 shrink-0 self-start rounded-md bg-[var(--raised)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
              {SOURCE[a.source]}
            </span>
            <span>{a.text}</span>
          </li>
        ))}
      </ul>
      {coach.advice.length > 2 && (
        <button className="text-sm font-semibold text-accent-text" onClick={() => setMore((x) => !x)}>
          {more ? 'Ver menos' : `Ver ${coach.advice.length - 2} más`}
        </button>
      )}
    </div>
  );
}

/** En Hoy la tarjeta va compacta: la recomendación ya está arriba y el detalle, en la sesión. */
export const CompactTrain = createContext(false);

/**
 * Tu entreno de la semana: las 3 sesiones a la vista; empiezas la que quieras, cuando quieras.
 * Arriba, la recomendación del día.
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
  /** Encabezado propio cuando no hay recomendación (antes de empezar el ciclo). */
  head?: ReactNode;
  /** Texto en lugar de "Planeada el …". */
  planNote?: string | ((s: WeekSlot) => string);
  /** Si está, "Empezar entreno" llama a esto en vez de ir directo a la sesión. */
  onStart?: (s: WeekSlot) => void;
  /** Otro programa (el del ciclo 1 o el sin equipo); sin ajustes de carga. */
  program?: Program;
  /** Minutos de calentamiento y enfriamiento para la duración estimada. */
  overheadMin?: number;
}) {
  const c2 = useProgram();
  const c2Adjs = useLoadAdjustments();
  const program = programOverride ?? c2;
  const adjs = programOverride ? [] : c2Adjs;
  const compact = useContext(CompactTrain);
  const [pick, setPick] = useState<DayId | null>(null);
  const fallback = slots.find((s) => s.openId) ?? coach?.slot ?? slots.find((s) => !s.doneId) ?? slots[0];
  const slot = slots.find((s) => s.day === pick) ?? fallback;
  if (!slot) return null;
  const rows = effectiveRows(program, slot.week, slot.day, adjs);
  const mains = new Map<string, string[]>();
  for (const r of rows)
    if (r.exercise.main)
      mains.set(r.exercise.name, [...(mains.get(r.exercise.name) ?? []), displayPrescription(r)]);
  const focus = topMuscles(
    rows.map((r) => ({ exerciseId: r.exerciseId, sets: r.sets })),
    program.exercises,
  );
  const doneCount = slots.filter((s) => s.doneId).length;
  const calm = coach && (coach.verdict === 'descansa' || coach.verdict === 'hecho');
  return (
    <section className="card space-y-4" aria-label="Tu entreno">
      {coach && !compact && <CoachHeader coach={coach} />}
      {head}
      <div>
        <div className="mb-2 flex items-baseline justify-between text-sm">
          <span className="font-semibold">Sesiones de la semana</span>
          <span className="num text-muted">
            {doneCount}/{slots.length} hechas
          </span>
        </div>
        <div className="segmented [&>*]:min-h-[44px]" role="radiogroup" aria-label="Elige la sesión">
          {slots.map((s) => (
            <button
              key={s.day}
              role="radio"
              aria-checked={s.day === slot.day}
              aria-label={`Día ${s.day}${s.doneId ? ', hecha' : s.openId ? ', empezada' : ''}`}
              onClick={() => setPick(s.day)}
            >
              <span className="inline-flex items-center gap-1">
                Día {s.day}
                {s.doneId ? (
                  <Icon name="check" size={14} className="text-ok" />
                ) : s.openId ? (
                  <span className="h-1.5 w-1.5 rounded-full bg-accent-text" aria-hidden />
                ) : null}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="h2">
            <span className="text-accent-text">Día {slot.day}</span> – {dayName(program, slot.week, slot.day)}
          </h2>
          <span className="num shrink-0 text-sm text-muted">~{estimateMinutes(rows, overheadMin)} min</span>
        </div>
        <p className="text-xs text-muted">
          {slot.doneDate
            ? `Hecha el ${weekday(slot.doneDate)}`
            : typeof planNote === 'function'
              ? planNote(slot)
              : (planNote ?? `Planeada el ${weekday(slot.date)} · hazla el día que quieras de esta semana`)}
          {focus.length > 0 && <> · Foco: {focus.map((m) => MUSCLE_NAMES[m].toLowerCase()).join(', ')}</>}
        </p>
      </div>
      <ul className={`space-y-1 text-sm ${compact ? 'hidden' : ''}`}>
        {[...mains].map(([name, presc]) => (
          <li key={name} className="flex justify-between gap-2">
            <span>{name}</span>
            <span className="num text-right font-semibold">{presc.join(' + ')}</span>
          </li>
        ))}
      </ul>
      {slot.doneId ? (
        <Link to={`/entreno/${slot.doneId}`} className="btn-ghost w-full">
          <Icon name="check" /> Sesión completada · ver resumen
        </Link>
      ) : slot.openId ? (
        <Link to={`/entreno/${slot.openId}`} className="btn-primary w-full text-lg">
          <Icon name="play" /> Continuar entreno
        </Link>
      ) : onStart ? (
        <button className="btn-primary w-full text-lg" onClick={() => onStart(slot)}>
          <Icon name="play" /> Empezar entreno
        </button>
      ) : (
        <Link to={startPath(slot, today)} className={`${calm ? 'btn-ghost' : 'btn-primary text-lg'} w-full`}>
          <Icon name="play" /> {calm ? `Empezar el Día ${slot.day} de todas formas` : 'Empezar entreno'}
        </Link>
      )}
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
  const nav = useNavigate();
  const [busy, setBusy] = useState(false);
  const monday = mondayOf(today);
  const end = addDays(monday, program.meta.weeks * 7 - 1);
  return (
    <Sheet open={!!slot} onClose={onClose} title="Empieza el Ciclo 2">
      {slot && settings && (
        <div className="space-y-4 text-sm">
          <p>
            Para entrenar con el programa, el Ciclo 2 arranca esta semana: la <b>semana 1</b> cuenta desde el{' '}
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
                toast('Ciclo 2 en marcha: semana 1');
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
  const [chosen, setChosen] = useState<WeekSlot | null>(null);
  if (slots.length === 0) return null;
  return (
    <>
      <GymCard
        slots={slots}
        today={today}
        head={
          <div>
            <p className="eyebrow text-accent-text">Ciclo 2 · Semana 1</p>
            <p className="text-sm text-muted">
              ¿Vas al gym? Elige la sesión y empieza. Al empezar, el Ciclo 2 arranca esta semana.
            </p>
          </div>
        }
        planNote="Semana 1 del Ciclo 2 · A, B y C en el orden y los días que puedas"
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
