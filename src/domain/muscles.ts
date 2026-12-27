import { addDays, mondayOf, type DayKey } from './dates';
import type { Exercise } from '../data/programSchema';
import { MUSCLES } from './training';

/**
 * Métricas por músculo para Progreso → Músculos. Todo sale de tus series reales:
 * - Series efectivas fraccionales: una serie con RIR ≤ 4 cuenta 1 en el músculo que trabaja
 *   directo y 0.5 en el que trabaja indirecto (como Pelland et al., 2026).
 * - Frecuencia: días por semana en que el músculo recibió al menos una serie efectiva directa.
 * - Cercanía al fallo: RIR medio de las series directas que tienen RIR anotado.
 */

export interface MSet {
  date: DayKey;
  exerciseId: string;
  rir?: number | null;
  kg?: number | null;
  reps?: number | null;
  e1rm?: number | null;
}

export interface BestSet {
  date: DayKey;
  kg?: number | null;
  reps?: number | null;
  rir?: number | null;
  e1rm?: number | null;
}

export interface ExerciseTrend {
  exerciseId: string;
  /** Series efectivas directas en la ventana. */
  sets: number;
  first?: BestSet;
  last?: BestSet;
  /** Cambio del e1RM entre la primera y la última sesión de la ventana (%), si hay carga. */
  changePct?: number;
}

export interface MuscleStats {
  muscle: string;
  /** Series efectivas fraccionales por semana, de la más vieja a la actual (la última va en curso). */
  weekly: number[];
  mondays: DayKey[];
  thisWeek: number;
  /** Promedio de las últimas 4 semanas completas (sin la actual). */
  avg4: number;
  /**
   * Lo mismo, sin contar las semanas de antes de tu primera serie: quien empezó hace dos semanas no
   * tiene dos semanas en cero. `weeks` dice cuántas entran (0 si aún no hay una completa).
   */
  usual: { weeks: number; avg: number; direct: number; indirect: number; freq: number };
  direct4: number;
  indirect4: number;
  /** Días por semana con trabajo directo (promedio de las 4 completas). */
  freq4: number;
  rirAvg: number | null;
  rirN: number;
  lastDate?: DayKey;
  exercises: ExerciseTrend[];
}

const effective = (s: MSet) => s.rir === undefined || s.rir === null || s.rir <= 4;

/** Mejor serie de una lista: mayor e1RM; si no hay carga, más repeticiones. */
function best(sets: MSet[]): BestSet | undefined {
  let b: MSet | undefined;
  for (const s of sets) {
    if (!b) b = s;
    else if ((s.e1rm ?? 0) > (b.e1rm ?? 0)) b = s;
    else if (!s.e1rm && !b.e1rm && (s.reps ?? 0) > (b.reps ?? 0)) b = s;
  }
  return b && { date: b.date, kg: b.kg, reps: b.reps, rir: b.rir, e1rm: b.e1rm };
}

export function muscleStats(
  sets: MSet[],
  exercises: Record<string, Exercise>,
  today: DayKey,
  weeks = 8,
): MuscleStats[] {
  const thisMonday = mondayOf(today);
  const mondays = Array.from({ length: weeks }, (_, i) => addDays(thisMonday, (i - weeks + 1) * 7));
  const from = mondays[0];
  const inWin = sets.filter((s) => s.date >= from && s.date <= today && effective(s));
  const weekIdx = (d: DayKey) => mondays.indexOf(mondayOf(d));
  const complete4 = mondays.slice(-5, -1);
  // Desde la primera serie de cualquier músculo: si no entrenaste uno, eso sí es un cero.
  const start = sets.reduce<DayKey | null>((a, s) => (a === null || s.date < a ? s.date : a), null);
  const seen = start === null ? 0 : complete4.filter((m) => m >= mondayOf(start)).length;

  return MUSCLES.map((muscle) => {
    const weekly = Array<number>(weeks).fill(0);
    let direct4 = 0;
    let indirect4 = 0;
    const directDays = new Map<DayKey, Set<DayKey>>();
    let rirSum = 0;
    let rirN = 0;
    let lastDate: DayKey | undefined;
    const byEx = new Map<string, MSet[]>();
    for (const s of inWin) {
      const w = exercises[s.exerciseId]?.muscles?.[muscle];
      if (!w) continue;
      const i = weekIdx(s.date);
      if (i < 0) continue;
      weekly[i] += w;
      const inComplete = complete4.includes(mondays[i]);
      if (w >= 1) {
        if (inComplete) direct4 += w;
        const m = mondays[i];
        if (!directDays.has(m)) directDays.set(m, new Set());
        directDays.get(m)!.add(s.date);
        if (s.rir !== undefined && s.rir !== null && s.date >= complete4[0]) {
          rirSum += s.rir;
          rirN++;
        }
        byEx.set(s.exerciseId, [...(byEx.get(s.exerciseId) ?? []), s]);
      } else if (inComplete) indirect4 += w;
      if (!lastDate || s.date > lastDate) lastDate = s.date;
    }
    const exList: ExerciseTrend[] = [...byEx].map(([exerciseId, list]) => {
      const dates = [...new Set(list.map((s) => s.date))].sort();
      const first = best(list.filter((s) => s.date === dates[0]));
      const last = best(list.filter((s) => s.date === dates[dates.length - 1]));
      const changePct =
        dates.length > 1 && first?.e1rm && last?.e1rm
          ? Math.round(((last.e1rm - first.e1rm) / first.e1rm) * 1000) / 10
          : undefined;
      return { exerciseId, sets: list.length, first, last, changePct };
    });
    exList.sort((a, b) => b.sets - a.sets);
    const round = (x: number) => Math.round(x * 10) / 10;
    const sum4 = complete4.reduce((a, m) => a + weekly[mondays.indexOf(m)], 0);
    const days4 = complete4.reduce((a, m) => a + (directDays.get(m)?.size ?? 0), 0);
    const per = (x: number) => (seen ? round(x / seen) : 0);
    return {
      muscle,
      weekly: weekly.map(round),
      mondays,
      thisWeek: round(weekly[weeks - 1]),
      avg4: round(sum4 / 4),
      usual: {
        weeks: seen,
        avg: per(sum4),
        direct: per(direct4),
        indirect: per(indirect4),
        freq: per(days4),
      },
      direct4: round(direct4 / 4),
      indirect4: round(indirect4 / 4),
      freq4: round(days4 / 4),
      rirAvg: rirN ? round(rirSum / rirN) : null,
      rirN,
      lastDate,
      exercises: exList,
    };
  });
}

/** Banda de series por semana (para el color del mapa): 0, 1-4, 5-9, 10-19, 20 o más. */
export const SET_BANDS = ['0', '1-4', '5-9', '10-19', '20+'] as const;
export function setBand(v: number): 0 | 1 | 2 | 3 | 4 {
  if (v <= 0) return 0;
  if (v < 5) return 1;
  if (v < 10) return 2;
  if (v < 20) return 3;
  return 4;
}

/** Lectura honesta de un promedio semanal frente a la evidencia (10-20 series fraccionales). */
export function volumeVerdict(avg: number, programRange: [number, number]): string {
  if (avg <= 0) return 'Sin series efectivas en las últimas 4 semanas.';
  // Lo que pide tu programa va primero: en uno suave o de principiante, 6 series pueden ser las justas.
  if (avg >= programRange[0] && avg <= programRange[1])
    return `Dentro de lo que pide tu programa (${programRange[0]}-${programRange[1]}).`;
  if (avg < 5) return 'Pocas series: el estímulo para crecer es bajo.';
  if (avg < 10) return 'Por debajo de 10 series: hay margen para más volumen si recuperas bien.';
  if (avg <= 20) return 'Dentro de la referencia de 10 a 20 series; vigila la recuperación.';
  return 'Más de 20 series: puede seguir sumando, con rendimientos decrecientes y más fatiga.';
}

/** Series planeadas por semana, directas y de apoyo, de cada músculo (mín-máx entre semanas). */
export function plannedRange(
  weeks: { days: Record<string, { exerciseId: string; sets: number }[]> }[],
  exercises: Record<string, Exercise>,
  muscle: string,
): [number, number] {
  const per = weeks.map((w) =>
    Object.values(w.days)
      .flat()
      .reduce((a, r) => a + (exercises[r.exerciseId]?.muscles?.[muscle] ?? 0) * r.sets, 0),
  );
  return per.length ? [Math.min(...per), Math.max(...per)] : [0, 0];
}

/** Series directas planeadas por semana en el programa para un músculo (mín-máx entre semanas). */
export function plannedDirectRange(
  weeks: { days: Record<string, { exerciseId: string; sets: number }[]> }[],
  exercises: Record<string, Exercise>,
  muscle: string,
): [number, number] {
  const per = weeks.map((w) =>
    Object.values(w.days)
      .flat()
      .reduce((a, r) => a + ((exercises[r.exerciseId]?.muscles?.[muscle] ?? 0) >= 1 ? r.sets : 0), 0),
  );
  return [Math.min(...per), Math.max(...per)];
}
