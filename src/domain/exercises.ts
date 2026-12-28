import type { Exercise } from '../data/programSchema';
import { diffDays, type DayKey } from './dates';
import { trendSummary, type TrendPoint } from './trend';

/**
 * El progreso de cada ejercicio, en una sola medida que se entienda:
 * - Con peso: el 1RM estimado de la mejor serie del día. Si casi siempre pasas de 12 repeticiones, esa
 *   cuenta no sirve y se sigue la carga.
 * - Sin peso: las repeticiones. Por tiempo: los segundos.
 * Quien llama pasa solo series reales: lo estimado nunca entra aquí.
 */
export type Metric = '1rm' | 'carga' | 'reps' | 'tiempo' | 'distancia';

/** sube / baja: cambio mayor que la variación normal. igual: hay datos y no se ve un cambio claro. */
export type ExerciseState = 'sube' | 'igual' | 'baja' | 'pocos';

export interface ESet {
  date: DayKey;
  exerciseId: string;
  kg?: number | null;
  reps?: number | null;
  rir?: number | null;
  seconds?: number | null;
  meters?: number | null;
  e1rm?: number | null;
  bodyweightKg?: number;
  /** Las repeticiones que pedía el plan. */
  targetReps?: number;
}

export interface ExerciseDay<S extends ESet = ESet> {
  date: DayKey;
  sets: S[];
  /** La medida de ese día, o null si ninguna serie la tiene. */
  v: number | null;
}

export interface ExerciseProgress<S extends ESet = ESet> {
  id: string;
  metric: Metric;
  /** Del más viejo al más nuevo. */
  days: ExerciseDay<S>[];
  points: TrendPoint[];
  state: ExerciseState;
  /** Lo más reciente y su cambio en los últimos 6 meses (null si no se pueden comparar). */
  value: number | null;
  delta: number | null;
  since?: DayKey;
  best: TrendPoint | null;
  /** La mejor marca es la última y supera a las de antes. */
  record: boolean;
  lastDate: DayKey;
}

/** Con menos entrenos que estos no se dice si sube o baja. */
export const MIN_DAYS = 4;

/** El valor de una serie en una medida. En las de peso corporal, el 1RM se muestra como lastre. */
function valueOf(s: ESet, m: Metric, ex?: Pick<Exercise, 'bodyweightLoad'>): number | null {
  switch (m) {
    case '1rm':
      return s.e1rm ? (ex?.bodyweightLoad ? s.e1rm - (s.bodyweightKg ?? 0) : s.e1rm) : null;
    case 'carga':
      return s.kg || null;
    case 'reps':
      return s.reps || null;
    case 'tiempo':
      return s.seconds || null;
    case 'distancia':
      return s.meters || null;
  }
}

/** La medida que más entrenos de este ejercicio permiten seguir. */
export function metricOf(days: ESet[][]): Metric {
  const share = (f: (s: ESet) => unknown) => days.filter((d) => d.some(f)).length / (days.length || 1);
  if (share((s) => s.e1rm) >= 0.5) return '1rm';
  if (share((s) => s.kg) >= 0.5) return 'carga';
  if (share((s) => s.reps) >= 0.5) return 'reps';
  if (share((s) => s.seconds) >= 0.5) return 'tiempo';
  return share((s) => s.meters) >= 0.5 ? 'distancia' : 'reps';
}

export function exerciseProgress<S extends ESet>(
  sets: S[],
  exercises: Record<string, Pick<Exercise, 'bodyweightLoad'>>,
  today: DayKey,
): ExerciseProgress<S>[] {
  const by = new Map<string, Map<DayKey, S[]>>();
  for (const s of sets) {
    if (s.date > today) continue;
    let ds = by.get(s.exerciseId);
    if (!ds) by.set(s.exerciseId, (ds = new Map()));
    const day = ds.get(s.date);
    if (day) day.push(s);
    else ds.set(s.date, [s]);
  }
  return [...by].map(([id, ds]) => {
    const dates = [...ds.keys()].sort();
    const metric = metricOf(dates.map((d) => ds.get(d)!));
    const days = dates.map((date) => {
      const list = ds.get(date)!;
      const vs = list.flatMap((s) => valueOf(s, metric, exercises[id]) ?? []);
      return { date, sets: list, v: vs.length ? Math.max(...vs) : null };
    });
    const points = days.flatMap((d) => (d.v === null ? [] : [{ date: d.date, v: d.v }]));
    const sum = trendSummary(points, today, 'semestre', 'ultimo');
    const lastPoint = points[points.length - 1];
    const best = points.reduce<TrendPoint | null>((a, p) => (!a || p.v > a.v ? p : a), null);
    // Si el plan pasó de pedir 15 a pedir 10, hacer menos no es bajar: con repeticiones no se compara.
    const asked = (d?: DayKey) => Math.max(0, ...(ds.get(d!) ?? []).map((s) => s.targetReps ?? 0));
    const other = metric === 'reps' && !!sum.since && asked(sum.since) !== asked(lastPoint.date);
    const state: ExerciseState =
      sum.n < MIN_DAYS || sum.delta === null
        ? 'pocos'
        : sum.clear && !other
          ? sum.delta > 0
            ? 'sube'
            : 'baja'
          : 'igual';
    return {
      id,
      metric,
      days,
      points,
      state,
      value: lastPoint?.v ?? null,
      delta: other ? null : sum.delta,
      since: sum.since,
      best,
      record: points.length > 1 && best === lastPoint,
      lastDate: dates[dates.length - 1],
    };
  });
}

const ORDER: Record<ExerciseState, number> = { sube: 0, igual: 1, baja: 2, pocos: 3 };
/** Por estado y, dentro de cada uno, primero lo que entrenaste hace menos. */
export const byState = (a: ExerciseProgress, b: ExerciseProgress) =>
  ORDER[a.state] - ORDER[b.state] ||
  diffDays(a.lastDate, b.lastDate) ||
  b.days.length - a.days.length ||
  (a.id < b.id ? -1 : 1);

/** Cuántos hay en cada estado. */
export function countStates(list: ExerciseProgress[]) {
  const out: Record<ExerciseState, number> = { sube: 0, igual: 0, baja: 0, pocos: 0 };
  for (const e of list) out[e.state]++;
  return out;
}

export interface VersusLast {
  id: string;
  metric: Metric;
  v: number;
  /** La vez anterior y el cambio; null si es la primera o si el plan pedía otras repeticiones. */
  prev: TrendPoint | null;
  delta: number | null;
}

/** Cada ejercicio de un entreno contra la última vez que lo hiciste. Quien llama pasa solo series reales. */
export function versusLast(
  sets: ESet[],
  exercises: Record<string, Pick<Exercise, 'bodyweightLoad'>>,
  date: DayKey,
): VersusLast[] {
  const today = new Set(sets.filter((s) => s.date === date).map((s) => s.exerciseId));
  return exerciseProgress(
    sets.filter((s) => today.has(s.exerciseId)),
    exercises,
    date,
  ).flatMap((x) => {
    const now = x.points[x.points.length - 1];
    if (now?.date !== date) return [];
    const prev = x.points[x.points.length - 2] ?? null;
    const asked = (d: DayKey) =>
      Math.max(0, ...x.days.find((y) => y.date === d)!.sets.map((s) => s.targetReps ?? 0));
    const same = prev && (x.metric !== 'reps' || asked(prev.date) === asked(date));
    return [{ id: x.id, metric: x.metric, v: now.v, prev, delta: same ? now.v - prev.v : null }];
  });
}
