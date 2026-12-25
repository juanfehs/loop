import { dayIdsOf, type DayId, type Program } from '../data/programSchema';
import { effectiveRows, type LoadAdjustment } from './program';
import { e1rm } from './strength';

export interface LoggedSet {
  rowIndex: number;
  setIndex: number;
  exerciseId: string;
  role: 'straight' | 'top' | 'backoff';
  reps?: number | null;
  kg?: number | null;
  rir?: number | null;
  broken?: boolean;
  done: boolean;
  /** Repeticiones mínimas objetivo de la serie (guardadas con la serie). */
  targetReps?: number;
}

export type SuggestionKind = 'increase' | 'repeat' | 'accessory' | 'decrease' | 'week7' | 'deload';

export interface SuggestionDraft {
  kind: SuggestionKind;
  exerciseId?: string;
  week: number;
  day?: DayId;
  text: string;
  detail: string;
  adjustment?: Omit<LoadAdjustment, 'createdAt' | 'reason' | 'id' | 'suggestionId'>;
}

export const isDeload = (program: Program, week: number) =>
  !!program.weeks.find((w) => w.week === week)?.deload;

export function nextRow(
  program: Program,
  adjustments: LoadAdjustment[],
  week: number,
  exerciseId: string,
  role: LoggedSet['role'],
) {
  for (let w = week + 1; w <= program.meta.weeks; w++) {
    // La descarga es suave a propósito: ninguna sugerencia le sube la carga, pasa a la semana de después.
    if (isDeload(program, w)) continue;
    for (const d of dayIdsOf(program)) {
      const rows = effectiveRows(program, w, d, adjustments).filter(
        (r) => r.exerciseId === exerciseId && !r.test,
      );
      if (!rows.length) continue;
      const same = rows.find((r) => r.role === role) ?? rows.find((r) => r.role === 'top') ?? rows[0];
      return { week: w, day: d, row: same };
    }
  }
  return null;
}

/** Serie "clave" de un básico: el top set, o la última serie de trabajo en series rectas. */
function keySets(sets: LoggedSet[], exerciseId: string): LoggedSet[] {
  const ex = sets.filter((s) => s.exerciseId === exerciseId && s.done);
  const tops = ex.filter((s) => s.role === 'top');
  if (tops.length) return tops;
  const straight = ex.filter((s) => s.role === 'straight');
  return straight.length ? [straight[straight.length - 1]] : [];
}

/**
 * Evalúa las reglas de `progressionRules` al cerrar una sesión.
 * `prevSetsOf(exerciseId)` devuelve las series de la sesión anterior de ese ejercicio (para la regla de 2 sesiones fallidas).
 */
export function evaluateSession(
  program: Program,
  session: { week: number; day: DayId; sets: LoggedSet[] },
  adjustments: LoadAdjustment[],
  prevSetsOf: (exerciseId: string) => LoggedSet[] | undefined,
): SuggestionDraft[] {
  // En la descarga todo debe sentirse fácil: que sobre no dice nada sobre la carga que sigue.
  if (isDeload(program, session.week)) return [];
  const out: SuggestionDraft[] = [];
  const rows = effectiveRows(program, session.week, session.day, adjustments);
  const seen = new Set<string>();

  for (const r of rows) {
    if (seen.has(r.exerciseId)) continue;
    seen.add(r.exerciseId);
    const ex = r.exercise;
    const exSets = session.sets.filter((s) => s.exerciseId === r.exerciseId && s.done);
    if (!exSets.length) continue;

    if (ex.main && !r.test) {
      const keys = keySets(session.sets, r.exerciseId);
      const key = keys[keys.length - 1];
      const keyRow = key ? rows[key.rowIndex] : undefined;
      if (
        key &&
        keyRow &&
        (keyRow.load.type === 'kg' || keyRow.load.type === 'bw_plus' || ex.bodyweightLoad)
      ) {
        const nxt = nextRow(program, adjustments, session.week, r.exerciseId, key.role);
        const anyRir0 = exSets.some((s) => s.rir === 0 || s.broken);
        if (anyRir0 && nxt && nxt.row.plannedKg !== undefined) {
          const used = key.kg ?? keyRow.plannedKg ?? 0;
          const delta = Math.round((used - (nxt.row.plannedKg ?? 0)) * 100) / 100;
          out.push({
            kind: 'repeat',
            exerciseId: r.exerciseId,
            week: nxt.week,
            day: nxt.day,
            text: `${ex.name}: repite la carga de esta semana (${used} kg) ${nxt.week === session.week + 1 ? 'la próxima' : `en la semana ${nxt.week}`}`,
            detail: 'Top set a RIR 0 o técnica rota.',
            adjustment:
              delta !== 0
                ? {
                    exerciseId: r.exerciseId,
                    fromWeek: nxt.week,
                    toWeek: nxt.week,
                    deltaKg: delta,
                    role: key.role,
                  }
                : undefined,
          });
        } else if (
          session.week === 1 &&
          program.blocks.some((b) => b.block === 1) &&
          (r.exerciseId === 'incline_bench' || r.exerciseId === 'overhead_press') &&
          key.rir !== undefined &&
          key.rir !== null &&
          key.rir >= 4
        ) {
          const b1 = program.blocks.find((b) => b.block === 1)!;
          out.push({
            kind: 'increase',
            exerciseId: r.exerciseId,
            week: 2,
            text: `${ex.name}: +2.5 kg desde la semana 2 y corre todo el bloque`,
            detail: `Semana 1 a RIR ${key.rir >= 4 ? '4 o más' : key.rir}.`,
            adjustment: {
              exerciseId: r.exerciseId,
              fromWeek: 2,
              toWeek: b1.weeks[1],
              deltaKg: 2.5,
              role: 'all',
            },
          });
        } else if (
          session.week !== 1 &&
          // El top set de la semana 7 tiene su propia regla (todo el bloque 3): no se suma dos veces.
          !(session.week === 7 && key.role === 'top') &&
          key.rir !== undefined &&
          key.rir !== null &&
          key.rir >= 3 &&
          nxt &&
          session.week < program.meta.weeks
        ) {
          out.push({
            kind: 'increase',
            exerciseId: r.exerciseId,
            week: nxt.week,
            day: nxt.day,
            text: `${ex.name}: +2.5 kg la próxima semana`,
            detail: `Top set a RIR ${key.rir}.`,
            adjustment: {
              exerciseId: r.exerciseId,
              fromWeek: nxt.week,
              toWeek: nxt.week,
              deltaKg: 2.5,
              role: 'all',
            },
          });
        }

        // Revisión de la semana 7
        if (
          session.week === 7 &&
          key.role === 'top' &&
          program.blocks.some((b) => b.block === 3) &&
          key.rir !== undefined &&
          key.rir !== null &&
          key.rir >= 2
        ) {
          const b3 = program.blocks.find((b) => b.block === 3)!;
          out.push({
            kind: 'week7',
            exerciseId: r.exerciseId,
            week: b3.weeks[0],
            text: `${ex.name}: +2.5 kg a todas las cargas del bloque 3`,
            detail: `Revisión de la semana 7: top set a RIR ${key.rir}.`,
            adjustment: {
              exerciseId: r.exerciseId,
              fromWeek: b3.weeks[0],
              toWeek: b3.weeks[1],
              deltaKg: 2.5,
              role: 'all',
            },
          });
        }
      }

      // Inclinado o militar: repeticiones fallidas dos sesiones seguidas
      if (r.exerciseId === 'incline_bench' || r.exerciseId === 'overhead_press') {
        const failedNow = failedReps(exSets, rows);
        const prev = prevSetsOf(r.exerciseId);
        const failedPrev = prev ? failedReps(prev, null) : false;
        if (failedNow && failedPrev) {
          const nxt = nextRow(program, adjustments, session.week, r.exerciseId, 'straight');
          if (nxt)
            out.push({
              kind: 'decrease',
              exerciseId: r.exerciseId,
              week: nxt.week,
              day: nxt.day,
              text: `${ex.name}: baja 5 kg y vuelve a construir`,
              detail: 'Fallaste repeticiones dos sesiones seguidas.',
              adjustment: { exerciseId: r.exerciseId, fromWeek: nxt.week, deltaKg: -5, role: 'all' },
            });
        }
      }
    }

    // Accesorios: todas las series al tope del rango con el RIR objetivo
    if (
      (ex.category === 'accesorio' || (ex.category === 'basico' && !ex.main)) &&
      r.load.type === 'auto' &&
      r.repsMax
    ) {
      const allRows = rows.filter((x) => x.exerciseId === r.exerciseId);
      const total = allRows.reduce((a, x) => a + x.sets * (x.perSide ? 1 : 1), 0);
      const doneSets = exSets.filter((s) => s.reps !== undefined && s.reps !== null);
      const atTop = doneSets.length >= total && doneSets.every((s) => (s.reps ?? 0) >= (r.repsMax ?? 0));
      const rirOk = doneSets.every(
        (s) => s.rir === undefined || s.rir === null || !r.rirTarget || s.rir >= r.rirTarget[0],
      );
      const lastKg = [...doneSets].reverse().find((s) => s.kg)?.kg;
      if (atTop && rirOk && lastKg) {
        const nxt = nextRow(program, adjustments, session.week, r.exerciseId, 'straight');
        // Sin otra sesión con ese ejercicio en el programa no hay nada que subir.
        if (!nxt) continue;
        out.push({
          kind: 'accessory',
          exerciseId: r.exerciseId,
          week: nxt.week,
          day: nxt.day,
          text: `${ex.name}: sube a ${lastKg + 2.5} kg (o la siguiente mancuerna) y vuelve al mínimo del rango`,
          detail: `Todas las series llegaron a ${r.repsMax} reps con el RIR indicado.`,
          adjustment: {
            exerciseId: r.exerciseId,
            fromWeek: nxt.week,
            absoluteKg: lastKg + 2.5,
          },
        });
      }
    }
  }
  return out;
}

function failedReps(sets: LoggedSet[], rows: { repsMin?: number }[] | null): boolean {
  return sets.some((s) => {
    if (!s.done || s.reps === undefined || s.reps === null) return false;
    const min = s.targetReps ?? (rows ? rows[s.rowIndex]?.repsMin : undefined);
    return min !== undefined ? s.reps < min : false;
  });
}

/** Rendimiento del top set relativo al plan: e1RM real / e1RM planeado (RIR objetivo bajo). */
export function performanceRatio(
  actual: { kg: number; reps: number; rir: number },
  plan: { kg: number; reps: number; rir: number },
): number | null {
  const a = e1rm(actual.kg, actual.reps, actual.rir);
  const p = e1rm(plan.kg, plan.reps, plan.rir);
  if (!a || !p) return null;
  return a / p;
}

/** Dos sesiones seguidas con e1RM más de 5 % bajo el plan, o readiness rojo 2 días seguidos. */
export function shouldSuggestDeload(
  sessionRatios: (number | null)[],
  readinessColors: string[],
): string | null {
  const r = sessionRatios.filter((x): x is number => x !== null);
  if (r.length >= 2 && r[r.length - 1] < 0.95 && r[r.length - 2] < 0.95)
    return 'Dos sesiones seguidas con el top set más de 5 % por debajo del plan.';
  const c = readinessColors;
  if (c.length >= 2 && c[c.length - 1] === 'rojo' && c[c.length - 2] === 'rojo')
    return 'Readiness rojo dos días seguidos.';
  return null;
}
