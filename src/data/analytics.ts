import type { Checkin, DailyLog, FoodEntry, KickboxingLog, SetLog, Session, Suggestion } from './db';
import type { Program } from './programSchema';
import { gymSessions, mondayOfWeek, type CalendarConfig } from '../domain/calendar';
import { addDays, diffDays, mondayOf, type DayKey } from '../domain/dates';
import { effectiveRows, type LoadAdjustment } from '../domain/program';
import { e1rm, repsLow } from '../domain/strength';
import { nutritionDecision, weeklyAverages, weightTrend } from '../domain/body';
import {
  acwr,
  muscleVolume,
  proteinInsight,
  readinessInsight,
  sleepInsight,
  sparringInsight,
  type Insight,
  type LoadEntry,
} from '../domain/training';
import { performanceRatio } from '../domain/progression';

export interface AllData {
  sessions: Session[];
  sets: SetLog[];
  daily: DailyLog[];
  food: FoodEntry[];
  checkins: Checkin[];
  kick: KickboxingLog[];
  suggestions: Suggestion[];
}

export function bodyweightOn(daily: DailyLog[], date: DayKey, fallback: number) {
  const t = weightTrend(
    daily.filter((d) => d.weightKg).map((d) => ({ date: d.date, kg: d.weightKg! })),
    date,
  );
  const hit = t.find((x) => x.date === date) ?? t[t.length - 1];
  return hit?.trend ?? fallback;
}

/** Mejor e1RM por sesión de un ejercicio (para la dominada se muestra el lastre equivalente). */
export function e1rmSeries(program: Program, sets: SetLog[], exerciseId: string) {
  const ex = program.exercises[exerciseId];
  const by = new Map<DayKey, number>();
  for (const s of sets) {
    if (s.exerciseId !== exerciseId || !s.e1rm) continue;
    const v = ex.bodyweightLoad ? s.e1rm - (s.bodyweightKg ?? 0) : s.e1rm;
    by.set(s.date, Math.max(by.get(s.date) ?? -Infinity, v));
  }
  return [...by.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([date, v]) => ({ date, v }));
}

/** e1RM planeado semana a semana (serie clave: top, o primera serie de trabajo). */
export function planE1rmSeries(
  program: Program,
  cfg: CalendarConfig,
  adjs: LoadAdjustment[],
  exerciseId: string,
  bw: number,
) {
  const ex = program.exercises[exerciseId];
  const out: { date: DayKey; week: number; v: number }[] = [];
  for (const s of gymSessions(cfg)) {
    const rows = effectiveRows(program, s.week, s.day, adjs).filter(
      (r) => r.exerciseId === exerciseId && !r.test && r.plannedKg !== undefined,
    );
    const key = rows.find((r) => r.role === 'top') ?? rows.find((r) => r.role === 'straight');
    if (!key) continue;
    const load = key.plannedKg! + (ex.bodyweightLoad ? bw : 0);
    const v = e1rm(load, repsLow(key.reps), key.rirTarget?.[0] ?? 2);
    if (v) out.push({ date: s.date, week: s.week, v: ex.bodyweightLoad ? v - bw : v });
  }
  return out;
}

export function goalE1rm(program: Program, exerciseId: string, bw: number) {
  const g = program.goals.find((x) => x.exerciseId === exerciseId);
  if (!g) return null;
  const ex = program.exercises[exerciseId];
  const v = e1rm(g.kg + (ex?.bodyweightLoad ? bw : 0), repsLow(g.reps), 0);
  return v ? (ex?.bodyweightLoad ? v - bw : v) : null;
}

export function baselineE1rm(program: Program, exerciseId: string, bw: number) {
  const b = program.baselinePRs.find((x) => x.exerciseId === exerciseId);
  if (!b) return null;
  const ex = program.exercises[exerciseId];
  const v = e1rm(b.kg + (ex?.bodyweightLoad ? bw : 0), repsLow(b.reps), 0);
  return v ? (ex?.bodyweightLoad ? v - bw : v) : null;
}

export function loadEntries(data: AllData): LoadEntry[] {
  return [
    ...data.sessions
      .filter((s) => s.status === 'done' && s.rpe && s.durationMin)
      .map((s) => ({ date: s.date, minutes: s.durationMin!, rpe: s.rpe! })),
    ...data.kick.map((k) => ({ date: k.date, minutes: k.minutes, rpe: k.rpe })),
  ];
}

/** Horas de sueño por día: lo anotado, o lo del check-in si ese dato no fue supuesto. */
export function sleepPoints(data: AllData): { date: DayKey; v: number }[] {
  const m = new Map<DayKey, number>();
  for (const c of data.checkins) if (!c.sleepAssumed && c.answers.sleepH) m.set(c.date, c.answers.sleepH);
  for (const d of data.daily) if (d.sleepH) m.set(d.date, d.sleepH);
  return [...m].map(([date, v]) => ({ date, v }));
}

/** Litros de agua por día, solo de los días con registro. */
export function waterPoints(data: AllData): { date: DayKey; v: number }[] {
  return data.daily
    .filter((d) => d.waterEvents?.length)
    .map((d) => ({ date: d.date, v: d.waterEvents!.reduce((a, e) => a + e.ml, 0) / 1000 }));
}

export function proteinByDay(food: FoodEntry[]) {
  const m = new Map<DayKey, number>();
  for (const f of food) m.set(f.date, (m.get(f.date) ?? 0) + f.proteinG);
  return m;
}

/* ---------- Insights ---------- */

export function computeInsights(program: Program, data: AllData, adjs: LoadAdjustment[]): Insight[] {
  const sleepPairs: { x: number; y: number }[] = [];
  const readyPairs: { x: number; y: number }[] = [];
  const sparPairs: { x: number; y: number }[] = [];
  for (const s of data.sessions.filter((x) => x.status === 'done')) {
    const rows = effectiveRows(program, s.week, s.day, adjs);
    const ss = data.sets.filter((x) => x.sessionId === s.id);
    const ratios: number[] = [];
    for (const r of rows) {
      if (!r.exercise.main || r.role === 'backoff' || r.test || r.plannedKg === undefined) continue;
      const best = ss
        .filter((x) => x.rowIndex === r.index && x.reps)
        .sort((a, b) => (b.e1rm ?? 0) - (a.e1rm ?? 0))[0];
      if (!best) continue;
      const bw = best.bodyweightKg ?? 0;
      const ratio = performanceRatio(
        { kg: (best.kg ?? 0) + bw, reps: best.reps ?? 0, rir: best.rir ?? r.rirTarget?.[0] ?? 2 },
        { kg: r.plannedKg + bw, reps: r.repsMin ?? 1, rir: r.rirTarget?.[0] ?? 2 },
      );
      if (ratio) ratios.push(ratio);
    }
    if (!ratios.length) continue;
    const perf = ratios.reduce((a, b) => a + b, 0) / ratios.length;
    const day = data.daily.find((d) => d.date === s.date);
    const ck = data.checkins.find((c) => c.date === s.date);
    const sleep = day?.sleepH ?? (ck?.sleepAssumed ? undefined : ck?.answers.sleepH);
    if (sleep !== undefined) sleepPairs.push({ x: sleep, y: perf });
    if (ck) readyPairs.push({ x: ck.score, y: perf });
    const hard =
      ck?.answers.hardSparringYesterday ||
      data.kick.some((k) => k.date === addDays(s.date, -1) && k.hardSparring);
    sparPairs.push({ x: hard ? 1 : 0, y: perf });
  }
  // proteína semanal vs ritmo de peso
  const prot = proteinByDay(data.food);
  const weeks = weeklyAverages(
    data.daily.filter((d) => d.weightKg).map((d) => ({ date: d.date, kg: d.weightKg! })),
  );
  const protPairs: { x: number; y: number }[] = [];
  for (let i = 1; i < weeks.length; i++) {
    const w = weeks[i];
    if (diffDays(weeks[i - 1].monday, w.monday) !== 7) continue;
    const days = Array.from({ length: 7 }, (_, k) => prot.get(addDays(w.monday, k))).filter(
      (x): x is number => x !== undefined,
    );
    if (days.length < 4) continue;
    protPairs.push({ x: days.reduce((a, b) => a + b, 0) / days.length, y: w.avg - weeks[i - 1].avg });
  }
  return [
    sleepInsight(sleepPairs),
    readinessInsight(readyPairs),
    sparringInsight(sparPairs),
    proteinInsight(protPairs, program.targets.proteinGDay[0]),
  ].filter((x): x is Insight => !!x);
}

/* ---------- Revisión semanal ---------- */

export interface WeeklyReview {
  monday: DayKey;
  week?: number;
  sessionsDone: number;
  sessionsPlanned: number;
  setsDone: number;
  setsPlanned: number;
  tops: { name: string; plan: string; done: string; rir?: number | null }[];
  suggestions: Suggestion[];
  prs: { name: string; text: string }[];
  weightAvg?: number;
  weightPrevAvg?: number;
  decision: ReturnType<typeof nutritionDecision>;
  proteinAvg?: number;
  waterAvgL?: number;
  sleepAvg?: number;
  readinessAvg?: number;
  kickLoad: number;
  kickClasses: number;
  acwr: number | null;
  nextWeek?: { week: number; days: { day: string; name: string; mains: string[] }[] };
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : undefined);

export function weeklyReview(
  program: Program,
  cfg: CalendarConfig,
  adjs: LoadAdjustment[],
  data: AllData,
  monday: DayKey,
  today: DayKey,
): WeeklyReview {
  const sunday = addDays(monday, 6);
  const inWeek = (d: DayKey) => d >= monday && d <= sunday;
  const planned = gymSessions(cfg).filter((s) => inWeek(s.date));
  const sessions = data.sessions.filter((s) => s.status === 'done' && inWeek(s.date));
  const sets = data.sets.filter((s) => inWeek(s.date));
  const setsPlanned = planned.reduce(
    (a, p) => a + effectiveRows(program, p.week, p.day, adjs).reduce((x, r) => x + r.sets, 0),
    0,
  );
  const tops: WeeklyReview['tops'] = [];
  for (const s of sessions) {
    const rows = effectiveRows(program, s.week, s.day, adjs);
    for (const r of rows) {
      if (!r.exercise.main || r.role === 'backoff') continue;
      const ss = sets.filter((x) => x.sessionId === s.id && x.rowIndex === r.index);
      const last = ss[ss.length - 1];
      tops.push({
        name: `${r.exercise.name}${r.role === 'top' ? ' (top)' : ''}`,
        plan: r.raw,
        done: last
          ? `${last.reps ?? '–'} × ${r.load.type === 'bw_plus' || r.exercise.bodyweightLoad ? '+' : ''}${last.kg ?? 0} kg`
          : 'no registrada',
        rir: last?.rir,
      });
    }
  }
  const suggestions = data.suggestions.filter((s) => {
    const d = new Date(s.createdAt);
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return inWeek(k);
  });
  // récords de la semana
  const prs: WeeklyReview['prs'] = [];
  const before = data.sets.filter((s) => s.date < monday);
  const ids = [...new Set(sets.map((s) => s.exerciseId))];
  for (const id of ids) {
    const ex = program.exercises[id];
    if (!ex?.e1rm) continue;
    const best = sets
      .filter((s) => s.exerciseId === id && s.e1rm)
      .sort((a, b) => (b.e1rm ?? 0) - (a.e1rm ?? 0))[0];
    const prev = Math.max(0, ...before.filter((s) => s.exerciseId === id).map((s) => s.e1rm ?? 0));
    if (best && (best.e1rm ?? 0) > prev + 0.01 && prev > 0)
      prs.push({ name: ex.name, text: `${best.reps} × ${ex.bodyweightLoad ? '+' : ''}${best.kg} kg` });
  }
  const weights = data.daily.filter((d) => d.weightKg).map((d) => ({ date: d.date, kg: d.weightKg! }));
  const wa = weeklyAverages(weights);
  const cur = wa.find((w) => w.monday === monday);
  const prev = wa.find((w) => w.monday === addDays(monday, -7));
  const waists = data.daily.filter((d) => d.waistCm).map((d) => ({ date: d.date, cm: d.waistCm! }));
  const decisionDay = today > sunday ? addDays(sunday, 1) : today;
  const prot = proteinByDay(data.food);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i)).filter((d) => d <= today);
  const kick = data.kick.filter((k) => inWeek(k.date));
  const ck = data.checkins.filter((c) => inWeek(c.date));
  const dl = data.daily.filter((d) => inWeek(d.date));
  const weekEntry = planned[0]?.week;
  const nextMonday = addDays(monday, 7);
  const nextPlanned = gymSessions(cfg).filter(
    (s) => s.date >= nextMonday && s.date <= addDays(nextMonday, 6),
  );
  return {
    monday,
    week: weekEntry,
    sessionsDone: sessions.length,
    sessionsPlanned: planned.length,
    setsDone: sets.length,
    setsPlanned,
    tops,
    suggestions,
    prs,
    weightAvg: cur?.avg,
    weightPrevAvg: prev?.avg,
    decision: nutritionDecision(weights, waists, decisionDay, program.nutritionAdjustmentRule),
    proteinAvg: avg(days.map((d) => prot.get(d)).filter((x): x is number => x !== undefined)),
    waterAvgL: avg(
      dl.filter((d) => d.waterEvents?.length).map((d) => d.waterEvents!.reduce((a, e) => a + e.ml, 0) / 1000),
    ),
    sleepAvg: avg(dl.filter((d) => d.sleepH).map((d) => d.sleepH!)),
    readinessAvg: avg(ck.map((c) => c.score)),
    kickLoad: kick.reduce((a, k) => a + k.srpe, 0),
    kickClasses: kick.length,
    acwr: acwr(loadEntries(data), sunday < today ? sunday : today).ratio,
    nextWeek: nextPlanned.length
      ? {
          week: nextPlanned[0].week,
          days: nextPlanned.map((p) => ({
            day: p.day,
            name: program.dayTemplates[p.day].name,
            mains: effectiveRows(program, p.week, p.day, adjs)
              .filter((r) => r.exercise.main)
              .map((r) => `${r.exercise.name} ${r.raw}`),
          })),
        }
      : undefined,
  };
}

export function reviewMarkdown(r: WeeklyReview): string {
  const f = (n: number | undefined, d = 1) => (n === undefined ? '–' : n.toFixed(d));
  const lines = [
    `## Revisión semanal${r.week ? ` · Semana ${r.week}` : ''} (desde ${r.monday})`,
    `- Sesiones: ${r.sessionsDone}/${r.sessionsPlanned} · Series: ${r.setsDone}/${r.setsPlanned}`,
    '',
    '### Básicos',
    ...r.tops.map(
      (t) =>
        `- ${t.name}: plan ${t.plan} → hecho ${t.done}${t.rir !== undefined && t.rir !== null ? ` @ RIR ${t.rir}` : ''}`,
    ),
    '',
    '### Sugerencias',
    ...(r.suggestions.length ? r.suggestions.map((s) => `- ${s.text} (${s.status})`) : ['- Ninguna']),
    '',
    `### Récords: ${r.prs.length ? r.prs.map((p) => `${p.name} ${p.text}`).join('; ') : 'ninguno'}`,
    '',
    '### Cuerpo y hábitos',
    `- Peso promedio: ${f(r.weightAvg, 2)} kg (semana anterior ${f(r.weightPrevAvg, 2)} kg)`,
    `- Regla de nutrición: ${r.decision.text} (${r.decision.reason})`,
    `- Proteína promedio: ${f(r.proteinAvg, 0)} g · Agua: ${f(r.waterAvgL, 2)} L · Sueño: ${f(r.sleepAvg, 1)} h · Readiness: ${f(r.readinessAvg, 0)}`,
    `- Kickboxing: ${r.kickClasses} clases, carga ${r.kickLoad} UA · ACWR ${r.acwr === null ? '–' : r.acwr.toFixed(2)}`,
  ];
  if (r.nextWeek) {
    lines.push('', `### Próxima semana (S${r.nextWeek.week})`);
    for (const d of r.nextWeek.days) lines.push(`- Día ${d.day} – ${d.name}: ${d.mains.join('; ')}`);
  }
  return lines.join('\n');
}

export function weekVolume(program: Program, data: AllData, monday: DayKey) {
  const sets = data.sets.filter((s) => s.date >= monday && s.date <= addDays(monday, 6));
  return muscleVolume(
    sets.map((s) => ({ exerciseId: s.exerciseId, rir: s.rir })),
    program.exercises,
  );
}

export { mondayOf, mondayOfWeek };
