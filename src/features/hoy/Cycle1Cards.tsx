import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useCycle1, useCycle1Record, useProgram, useSettings } from '../../app/context';
import { db } from '../../data/db';
import { cycle1Days, cycle1End, type C1Day } from '../../data/history';
import { importCycle1, previewCycle1 } from '../../data/cycles';
import { C1, cycleOf, isReal } from '../../data/sources';
import { diffDays, formatDateLong, fmtKg, type DayKey } from '../../domain/dates';
import { dayName, displayPrescription, effectiveRows, estimateMinutes } from '../../domain/program';
import { Icon, toast } from '../../ui/ui';
import { PreCycleTrainCard } from './TrainCards';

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
      <PreCycleTrainCard today={today} />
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
