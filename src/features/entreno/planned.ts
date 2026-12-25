import { takesBackpack } from '../../data/sinEquipo';
import type { EffectiveRow } from '../../domain/program';

export interface Planned {
  reps?: number;
  repsLabel?: string;
  kg?: number | null;
  rir?: number | null;
  seconds?: number;
  meters?: number;
}

/** Lo que el plan pide en una serie: repeticiones, carga, RIR, segundos o metros. */
export function plannedFor(
  row: EffectiveRow,
  setIndex: number,
  lastLoads: Record<string, number | undefined>,
  testRef: Record<string, number>,
  exerciseId: string,
): Planned {
  let reps = row.repsMin;
  let repsLabel = row.reps ? `${row.reps}${row.perSide ? '/lado' : ''}` : undefined;
  if (row.components) {
    let acc = 0;
    for (const c of row.components) {
      if (setIndex < acc + c.sets) {
        reps = Number(c.reps);
        repsLabel = `${c.reps}${c.perSide ? '/lado' : ''}`;
        break;
      }
      acc += c.sets;
    }
  }
  let kg: number | null | undefined = null;
  if (row.load.type === 'kg' || row.load.type === 'bw_plus') kg = row.plannedKg;
  else if (row.load.type === 'test') kg = testRef[row.exerciseId];
  else if (row.load.type === 'auto') kg = lastLoads[exerciseId];
  else if (row.load.type === 'bodyweight' && row.exercise.bodyweightLoad) kg = 0;
  else if (row.load.type === 'bodyweight' && takesBackpack(row.exercise)) kg = lastLoads[exerciseId] ?? null;
  if (exerciseId !== row.exerciseId && row.load.type !== 'auto') kg = lastLoads[exerciseId] ?? null;
  return {
    reps,
    repsLabel,
    kg,
    rir: row.rirTarget ? row.rirTarget[0] : null,
    seconds: row.durationMin,
    meters: row.distanceMin,
  };
}

export function loadLabel(row: EffectiveRow, kg: number | null | undefined) {
  if (row.load.type === 'bodyweight' && takesBackpack(row.exercise)) return kg ? `mochila ${kg} kg` : 'PC';
  if (row.load.type === 'bw_plus' || (row.load.type === 'bodyweight' && row.exercise.bodyweightLoad))
    return kg ? `+${kg} kg` : 'PC';
  if (kg === null || kg === undefined)
    return row.load.type === 'bodyweight' ? 'PC' : row.load.type === 'test' ? 'test' : '— kg';
  return `${kg} kg`;
}

/** ¿Esta serie lleva una carga que se anota en kg? */
export const takesKg = (row: EffectiveRow) =>
  row.load.type !== 'bodyweight' ||
  !!row.exercise.bodyweightLoad ||
  row.exerciseId === 'dips' ||
  takesBackpack(row.exercise) ||
  row.distanceMin !== undefined;

export type Slot = { rowIndex: number; setIndex: number };

/** La primera serie pendiente desde `from`, dando la vuelta. undefined si ya están todas. */
export function pendingFrom(slots: Slot[], done: (s: Slot) => boolean, from: number): Slot | undefined {
  return [...slots.slice(from), ...slots.slice(0, from)].find((s) => !done(s));
}

/** La mejor serie del último día en que hiciste un ejercicio: más carga y, a igual carga, más repeticiones. */
export function bestOfLast<T extends SetNumbers & { date: string }>(sets: T[]): T | undefined {
  const last = sets.reduce((d, s) => (s.date > d ? s.date : d), '');
  const amount = (s: T) => s.reps ?? s.seconds ?? s.meters ?? 0;
  return sets
    .filter((s) => s.date === last)
    .sort((a, b) => (b.kg ?? 0) - (a.kg ?? 0) || amount(b) - amount(a))[0];
}

interface SetNumbers {
  kg?: number | null;
  reps?: number | null;
  seconds?: number | null;
  meters?: number | null;
}

/** "40 s" o, desde 2 minutos, "11 min" y "11 min 30 s". */
export function secondsText(s: number): string {
  if (s < 120) return `${s} s`;
  const rest = Math.round(s % 60);
  return `${Math.floor(s / 60)} min${rest ? ` ${rest} s` : ''}`;
}

/** "47.5 kg × 5", "30 s" o "8 repeticiones". */
export function setText(s: SetNumbers): string {
  const kg = s.kg ? `${s.kg} kg` : '';
  if (s.seconds) return [kg, secondsText(s.seconds)].filter(Boolean).join(' · ');
  if (s.meters) return [kg, `${s.meters} m`].filter(Boolean).join(' · ');
  if (!s.reps) return kg || 'sin números';
  return kg ? `${kg} × ${s.reps}` : `${s.reps} ${s.reps === 1 ? 'repetición' : 'repeticiones'}`;
}
