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
