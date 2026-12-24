import { db, type DailyLog, type Session, type SetLog } from './db';
import type { DayId, Program } from './programSchema';
import { cycle1Days, cycle1End, type History } from './history';
import { C1, C2, cycleOf, isReal, isUnverifiedC1, sourceOf } from './sources';
import { setE1rm } from './repo';
import { cycle1SessionUid, setUid } from './identity';
import { takeCopy } from './safety';
import { effectiveRows } from '../domain/program';
import { addDays, diffDays, type DayKey } from '../domain/dates';

export { C1, C2, cycleOf, sourceOf, isReal, isUnverifiedC1 };

const noon = (d: DayKey) => {
  const [y, m, dd] = d.split('-').map(Number);
  return new Date(y, m - 1, dd, 12).getTime();
};

/** Mediana simple del peso disponible en una fecha (o el valor de respaldo). */
function bodyweightNear(daily: DailyLog[], date: DayKey, fallback: number) {
  const pts = daily.filter((d) => d.weightKg).sort((a, b) => (a.date < b.date ? -1 : 1));
  const before = [...pts].reverse().find((p) => p.date <= date);
  return before?.weightKg ?? pts[0]?.weightKg ?? fallback;
}

export interface ImportPreview {
  weeks: number;
  sessions: number;
  toImport: number;
  openSessions: number;
  bodyMetrics: number;
  lifts: number;
}

export function previewCycle1(h: History, today: DayKey, startDate?: DayKey): ImportPreview {
  const days = cycle1Days(h, startDate);
  const toImport = days.filter((d) => d.date < today).length;
  return {
    weeks: h.weeks.length,
    sessions: days.length,
    toImport,
    openSessions: days.length - toImport,
    bodyMetrics: h.reported.bodyMetrics.length,
    lifts: h.reported.lifts.length,
  };
}

/**
 * Importa el ciclo 1. Idempotente: no duplica sesiones, series, marcas ni mediciones.
 * Solo AGREGA: nunca toca registros existentes. Las sesiones con fecha igual o posterior a `today`
 * no se crean: quedan abiertas para registrarlas de verdad desde el modo entreno.
 */
export async function importCycle1(
  h: History,
  program1: Program,
  today: DayKey,
  fallbackBw = 81,
): Promise<{ sessions: number; sets: number; bodyMetrics: number; lifts: number }> {
  const res = { sessions: 0, sets: 0, bodyMetrics: 0, lifts: 0 };
  await takeCopy('ciclo1', { photos: false });
  await db.transaction('rw', [db.cycles, db.sessions, db.sets, db.dailyLogs], async () => {
    const existingCycle = await db.cycles.get(C1);
    const start = existingCycle?.startDate ?? h.cycle.startDate;
    const shift = diffDays(h.cycle.startDate, start);
    const end = cycle1End(h, start);
    await db.cycles.put({
      id: C1,
      title: h.cycle.title,
      startDate: start,
      endDate: end,
      status: today > end ? 'completed' : 'active',
      source: 'historial_macrociclo1.json',
      importedAt: existingCycle?.importedAt ?? Date.now(),
      reviewedWeeks: existingCycle?.reviewedWeeks ?? [],
    });

    // Mediciones corporales: solo en días sin registro propio.
    for (const m of h.reported.bodyMetrics) {
      if (await db.dailyLogs.get(m.date)) continue;
      await db.dailyLogs.add({
        date: m.date,
        weightKg: m.weightKg,
        fatPct: m.bodyFatPct,
        fatMethod: m.bodyFatMethod && /visual/i.test(m.bodyFatMethod) ? 'espejo' : undefined,
        approx: true,
        importedFrom: C1,
      });
      res.bodyMetrics++;
    }
    const daily = await db.dailyLogs.toArray();

    const existing = await db.sessions.where('cycleId').equals(C1).toArray();
    const have = new Set(existing.map((s) => `${s.week}${s.day}`));
    for (const d of cycle1Days(h, start)) {
      if (d.date >= today || have.has(`${d.week}${d.day}`)) continue;
      const sessionId = await db.sessions.add({
        date: d.date,
        week: d.week,
        day: d.day,
        status: 'done',
        startedAt: noon(d.date),
        endedAt: noon(d.date),
        cycleId: C1,
        source: 'plan_importado',
        // Importing the same history on two devices must give the same sessions, not copies of them.
        uid: cycle1SessionUid(d.week, d.day),
      });
      res.sessions++;
      const bw = bodyweightNear(daily, d.date, fallbackBw);
      const sets = planSets(program1, d.week, d.day, d.date, sessionId, bw);
      // Semana 14: el press inclinado se reemplaza por lo reportado.
      for (const l of h.reported.lifts) {
        const lDate = addDays(l.date, shift);
        if (lDate !== d.date || l.exerciseId !== 'incline_bench' || l.reps === null) continue;
        for (const s of sets)
          if (s.exerciseId === 'incline_bench') {
            s.kg = l.kg;
            s.reps = l.reps;
            s.rir = null;
            s.source = 'reportado';
            s.unverified = false;
          }
      }
      for (const s of sets) s.e1rm = s.kg !== null && s.kg !== undefined && s.reps ? setE1rm(s) : null;
      for (const s of sets) s.uid = setUid(cycle1SessionUid(d.week, d.day), s);
      await db.sets.bulkAdd(sets);
      res.sets += sets.length;
    }

    // Marcas reportadas (las que no reemplazan una fila del plan).
    const c1Sessions = await db.sessions.where('cycleId').equals(C1).toArray();
    const reportedSets = await db.sets.where('source').equals('reportado').toArray();
    for (const l of h.reported.lifts) {
      const date = addDays(l.date, shift);
      const s = c1Sessions.find((x) => x.date === date);
      if (!s?.id) continue;
      // El inclinado reportado ya reemplazó la fila del plan de esa sesión.
      if (l.exerciseId === 'incline_bench') continue;
      if (
        reportedSets.some((x) => x.sessionId === s.id && x.exerciseId === l.exerciseId && x.rowIndex === -1)
      )
        continue;
      const bwPlus = l.loadType === 'bw_plus' || program1.exercises[l.exerciseId]?.bodyweightLoad;
      const set: SetLog = {
        sessionId: s.id,
        date,
        week: l.week,
        exerciseId: l.exerciseId,
        rowIndex: -1,
        setIndex: 0,
        role: 'top',
        reps: l.reps,
        kg: l.kg,
        bodyweightKg: bwPlus ? bodyweightNear(daily, date, fallbackBw) : undefined,
        rir: l.reps !== null ? 0 : null,
        ts: noon(date) + 1,
        cycleId: C1,
        source: 'reportado',
      };
      set.e1rm = l.reps ? setE1rm(set) : null;
      set.uid = setUid(s.uid ?? cycle1SessionUid(s.week, s.day), set);
      await db.sets.add(set);
      res.lifts++;
    }
  });
  return res;
}

/** Series del plan: en rangos, el valor menor; RIR = 10 − RPE mayor (sin RPE, sin RIR). */
export function planSets(
  program1: Program,
  week: number,
  day: DayId,
  date: DayKey,
  sessionId: number,
  bw: number,
): SetLog[] {
  const out: SetLog[] = [];
  for (const r of effectiveRows(program1, week, day)) {
    const isKg = r.load.type === 'kg' || r.load.type === 'bw_plus';
    for (let i = 0; i < r.sets; i++)
      out.push({
        sessionId,
        date,
        week,
        exerciseId: r.exerciseId,
        rowIndex: r.index,
        setIndex: i,
        role: r.role,
        targetReps: r.repsMin,
        targetRepsMax: r.repsMax,
        targetKg: r.load.kg,
        targetRir: r.rirTarget,
        reps: r.repsMin ?? null,
        kg: isKg ? (r.load.kg ?? null) : null,
        bodyweightKg: r.load.type === 'bw_plus' ? Math.round(bw * 10) / 10 : undefined,
        rir: r.rirTarget ? r.rirTarget[0] : null,
        seconds: r.durationMin ?? null,
        meters: r.distanceMin ?? null,
        ts: noon(date) + r.index * 10 + i,
        cycleId: C1,
        source: 'plan_importado',
        unverified: isUnverifiedC1(r.exerciseId, week) || undefined,
      });
  }
  return out;
}

/** Deshace la importación: borra solo lo importado (nunca lo registrado en la app). */
export async function undoCycle1Import() {
  await takeCopy('ciclo1', { photos: false });
  await db.transaction('rw', [db.cycles, db.sessions, db.sets, db.dailyLogs], async () => {
    const sessions = await db.sessions.where('cycleId').equals(C1).toArray();
    const imported = sessions.filter((s) => s.source !== 'registrado');
    const ids = new Set(imported.map((s) => s.id!));
    const sets = await db.sets.where('cycleId').equals(C1).toArray();
    await db.sets.bulkDelete(
      sets.filter((s) => ids.has(s.sessionId) && s.source !== 'registrado').map((s) => s.id!),
    );
    await db.sessions.bulkDelete([...ids]);
    const logs = (await db.dailyLogs.toArray()).filter((d) => d.importedFrom === C1);
    // Si el usuario agregó algo a ese día, se conserva y solo se quita la marca de importado.
    for (const d of logs) {
      const own = Object.keys(d).filter(
        (k) =>
          !['date', 'weightKg', 'fatPct', 'fatMethod', 'approx', 'importedFrom', 'updatedAt'].includes(k),
      );
      if (own.length) await db.dailyLogs.put({ ...d, approx: undefined, importedFrom: undefined });
      else await db.dailyLogs.delete(d.date);
    }
    const remaining = await db.sessions.where('cycleId').equals(C1).count();
    if (!remaining) await db.cycles.delete(C1);
    else await db.cycles.update(C1, { importedAt: undefined, reviewedWeeks: [] });
  });
}

/** Mueve la fecha de inicio del ciclo 1: desplaza todas sus sesiones y series. */
export async function moveCycle1Start(h: History, newStart: DayKey) {
  await takeCopy('ciclo1', { photos: false });
  await db.transaction('rw', [db.cycles, db.sessions, db.sets], async () => {
    const c = await db.cycles.get(C1);
    const cur = c?.startDate ?? h.cycle.startDate;
    const delta = diffDays(cur, newStart);
    if (!delta) return;
    await db.sessions
      .where('cycleId')
      .equals(C1)
      .modify((s: Session) => {
        s.date = addDays(s.date, delta);
      });
    await db.sets
      .where('cycleId')
      .equals(C1)
      .modify((s: SetLog) => {
        s.date = addDays(s.date, delta);
        s.ts += delta * 86400000;
      });
    const end = cycle1End(h, newStart);
    if (c) await db.cycles.update(C1, { startDate: newStart, endDate: end });
    else
      await db.cycles.put({
        id: C1,
        title: h.cycle.title,
        startDate: newStart,
        endDate: end,
        status: 'completed',
        source: 'historial_macrociclo1.json',
      });
  });
}

/* ---------- Revisión del ciclo 1 ---------- */

export const C1_MAIN_LIFTS = [
  'back_squat',
  'bench_press',
  'weighted_pullup',
  'deadlift',
  'hip_thrust',
  'incline_bench',
  'overhead_press',
  'power_clean',
];

/** "Así fue": las series de esa fila pasan a confirmadas. */
export async function confirmRow(sessionId: number, rowIndex: number) {
  await db.sets
    .where('sessionId')
    .equals(sessionId)
    .and((s) => s.rowIndex === rowIndex && s.source === 'plan_importado')
    .modify((s: SetLog) => {
      s.source = 'confirmado';
      s.unverified = undefined;
    });
}

/** "Cambiar": corrige kg, reps y RIR de las series de la fila y las confirma. */
export async function correctRow(
  sessionId: number,
  rowIndex: number,
  v: { kg: number | null; reps: number | null; rir: number | null },
) {
  const sets = await db.sets
    .where('sessionId')
    .equals(sessionId)
    .and((s) => s.rowIndex === rowIndex)
    .toArray();
  for (const s of sets) {
    const next: SetLog = {
      ...s,
      kg: v.kg,
      reps: v.reps,
      rir: v.rir,
      source: 'confirmado',
      unverified: undefined,
    };
    next.e1rm = next.kg !== null && next.reps ? setE1rm(next) : null;
    await db.sets.put(next);
  }
}

export async function markWeekReviewed(week: number) {
  const c = await db.cycles.get(C1);
  if (!c) return;
  const set = new Set(c.reviewedWeeks ?? []);
  set.add(week);
  await db.cycles.update(C1, { reviewedWeeks: [...set].sort((a, b) => a - b) });
}

/** Completa las reps de una marca reportada sin reps (calcula el e1RM con RIR 0). */
export async function completeReportedReps(setId: number, reps: number) {
  const s = await db.sets.get(setId);
  if (!s) return;
  const next = { ...s, reps, rir: 0 };
  await db.sets.put({ ...next, e1rm: setE1rm(next) });
}
