import type { DataSource } from './db';

export const C1 = 'macrociclo-1';
export const C2 = 'macrociclo-2';
/** Entrenos sin equipo (vacaciones, viajes): programa aparte, no cuenta para el ciclo 2. */
export const SE = 'sin-equipo';

export const cycleOf = (x: { cycleId?: string }) => x.cycleId ?? C2;
export const sourceOf = (x: { source?: DataSource }) => x.source ?? 'registrado';

/** Cuenta como dato real (récords, insights, adherencia): nunca lo estimado ni lo "por confirmar". */
export function isReal(x: { source?: DataSource; unverified?: boolean }) {
  return sourceOf(x) !== 'plan_importado' && !x.unverified;
}

/** Ejercicios que el usuario dijo que se estancaron en el ciclo 1 (quedan "por confirmar"). */
export function isUnverifiedC1(exerciseId: string, week: number) {
  return exerciseId === 'overhead_press' || (exerciseId === 'incline_bench' && week >= 10);
}

export const SOURCE_LABEL: Record<DataSource, string> = {
  registrado: 'registrado',
  plan_importado: 'estimado',
  reportado: 'reportado',
  confirmado: 'confirmado',
};
