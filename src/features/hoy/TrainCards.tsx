import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useCalendar, useLoadAdjustments, useProgram, useSettings } from '../../app/context';
import { db } from '../../data/db';
import { patchSettings } from '../../data/repo';
import { C2, cycleOf } from '../../data/sources';
import { weekSlots, weekOf, type WeekSlot } from '../../domain/calendar';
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
import { Icon, Sheet, toast } from '../../ui/ui';

/** Sesiones de la semana actual con su estado (vacío fuera del ciclo). */
export function useWeekSlots(today: DayKey): WeekSlot[] {
  const cal = useCalendar();
  const monday = mondayOf(today);
  const sessions =
    useLiveQuery(
      async () =>
        (await db.sessions.where('date').between(monday, addDays(monday, 6), true, true).toArray()).filter(
          (s) => cycleOf(s) === C2,
        ),
      [monday],
    ) ?? [];
  if (!cal || weekOf(today, cal.cfg, cal.timeline).status !== 'active') return [];
  return weekSlots(today, cal.cfg, sessions);
}

const weekday = (d: DayKey) => WEEKDAYS[isoWeekday(d) - 1].toLowerCase();

export const startPath = (s: WeekSlot, today: DayKey) =>
  s.date === today ? '/entreno/hoy' : `/entreno/hacer/${s.week}/${s.day}`;

/**
 * La sesión que toca, sin importar el día: la primera pendiente de la semana.
 * Si hoy ya entrenaste, muestra esa sesión como hecha.
 */
export function GymCard({ slots, today }: { slots: WeekSlot[]; today: DayKey }) {
  const program = useProgram();
  const adjs = useLoadAdjustments();
  const [pick, setPick] = useState(false);
  const trainedToday = slots.find((s) => s.doneDate === today);
  const pending = slots.filter((s) => !s.doneId);
  const slot = trainedToday ?? pending.find((s) => s.openId) ?? pending[0];
  if (!slot) return null;
  const rows = effectiveRows(program, slot.week, slot.day, adjs);
  const mains = new Map<string, string[]>();
  for (const r of rows)
    if (r.exercise.main)
      mains.set(r.exercise.name, [...(mains.get(r.exercise.name) ?? []), displayPrescription(r)]);
  const done = slot.doneId && slot === trainedToday;
  const eyebrow = done
    ? null
    : slot.date === today
      ? null
      : slot.date < today
        ? `Te falta la del ${weekday(slot.date)} · hazla hoy`
        : `¿Vas al gym hoy? Adelanta la del ${weekday(slot.date)}`;
  const doneCount = slots.filter((s) => s.doneId).length;
  return (
    <section className="card space-y-3" aria-label="Sesión de hoy">
      {eyebrow && <p className="eyebrow text-accent-text">{eyebrow}</p>}
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="h2">
          <span className="text-accent-text">Día {slot.day}</span> – {dayName(program, slot.week, slot.day)}
        </h2>
        <span className="num shrink-0 text-sm text-muted">~{estimateMinutes(rows)} min</span>
      </div>
      <ul className="space-y-1 text-sm">
        {[...mains].map(([name, presc]) => (
          <li key={name} className="flex justify-between gap-2">
            <span>{name}</span>
            <span className="num text-right font-semibold">{presc.join(' + ')}</span>
          </li>
        ))}
      </ul>
      {done ? (
        <Link to={`/entreno/${slot.doneId}`} className="btn-ghost w-full">
          <Icon name="check" /> Sesión completada · ver resumen
        </Link>
      ) : slot.openId ? (
        <Link to={`/entreno/${slot.openId}`} className="btn-primary w-full text-lg">
          <Icon name="play" /> Continuar entreno
        </Link>
      ) : (
        <Link to={startPath(slot, today)} className="btn-primary w-full text-lg">
          <Icon name="play" /> Empezar entreno
        </Link>
      )}
      <div className="flex items-center justify-between gap-2 text-sm text-muted">
        <span className="num">
          Semana: {doneCount}/{slots.length} sesiones
        </span>
        {!done && pending.length > 1 && (
          <button className="btn-ghost btn-sm" onClick={() => setPick(true)}>
            Elegir otra sesión
          </button>
        )}
      </div>
      <Sheet open={pick} onClose={() => setPick(false)} title="¿Qué sesión haces hoy?">
        <p className="mb-3 text-sm text-muted">Haz las 3 sesiones de la semana los días que puedas.</p>
        <ul className="group-list">
          {slots.map((s) => (
            <li key={`${s.week}${s.day}`}>
              {s.doneId ? (
                <span className="flex min-h-[56px] items-center gap-3 px-4 py-2 text-muted">
                  <Icon name="check" size={18} />
                  <span className="flex-1">
                    Día {s.day} – {dayName(program, s.week, s.day)}
                  </span>
                  <span className="text-xs">hecha</span>
                </span>
              ) : (
                <Link
                  to={s.openId ? `/entreno/${s.openId}` : startPath(s, today)}
                  className="flex min-h-[56px] items-center gap-3 px-4 py-2"
                  onClick={() => setPick(false)}
                >
                  <span className="flex-1">
                    <b className="text-accent-text">Día {s.day}</b> – {dayName(program, s.week, s.day)}
                    <span className="block text-xs text-muted">Planeada el {weekday(s.date)}</span>
                  </span>
                  <Icon name="play" size={18} />
                </Link>
              )}
            </li>
          ))}
        </ul>
      </Sheet>
    </section>
  );
}

/** En pretemporada o transición: arrancar el ciclo 2 esta semana (mueve la fecha de inicio). */
export function StartCycle2Now({ today }: { today: DayKey }) {
  const settings = useSettings();
  const program = useProgram();
  const [open, setOpen] = useState(false);
  const monday = mondayOf(today);
  if (!settings || settings.startDate <= monday) return null;
  const end = addDays(monday, program.meta.weeks * 7 - 1);
  return (
    <>
      <button className="btn-primary w-full" onClick={() => setOpen(true)}>
        <Icon name="play" /> Empezar el Ciclo 2 esta semana
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Empezar el Ciclo 2 ya">
        <div className="space-y-4 text-sm">
          <p>
            La semana 1 empieza el <b>{formatDateLong(monday)}</b> (en vez del{' '}
            {formatDateLong(settings.startDate)}) y las {program.meta.weeks} semanas terminan el{' '}
            {formatDateLong(end)}. Todo el calendario se corre; no se borra nada.
          </p>
          <p className="text-muted">
            Haz el Día A, B y C los días que puedas de cada semana: la app te muestra cuál toca.
          </p>
          <button
            className="btn-primary w-full"
            onClick={async () => {
              await patchSettings({ startDate: monday });
              setOpen(false);
              toast('Ciclo 2 en marcha: semana 1');
            }}
          >
            Empezar el {formatDateLong(monday)}
          </button>
          <p className="text-xs text-muted">Puedes volver a cambiar la fecha en Ajustes → Perfil.</p>
        </div>
      </Sheet>
    </>
  );
}

/** "Aún no empiezo kickboxing": esos días pasan a descanso hasta la fecha que elijas. */
export function KickboxingNotYet({ today }: { today: DayKey }) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(addDays(mondayOf(today), 7));
  return (
    <>
      <button className="btn-ghost btn-sm" onClick={() => setOpen(true)}>
        Aún no empiezo kickboxing
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="¿Cuándo empiezas kickboxing?">
        <div className="space-y-4">
          <p className="text-sm text-muted">
            Hasta esa fecha, los días de kickboxing cuentan como descanso (y la meta de agua no sube).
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
              toast(`Kickboxing desde el ${formatDateLong(date)}`);
            }}
          >
            Guardar
          </button>
        </div>
      </Sheet>
    </>
  );
}
