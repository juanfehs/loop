/**
 * La carga de la siguiente serie, según cómo salió la anterior. Solo propone: la persona decide.
 *
 * Al estimar cuántas repeticiones quedaban, el error normal es de cerca de una (Halperin 2021, Refalo
 * 2024). Por eso una diferencia de 1 no cambia nada: hace falta no llegar a las repeticiones, técnica
 * rota o una diferencia de 2 o más.
 */
export interface LastSet {
  kg?: number | null;
  reps?: number | null;
  rir?: number | null;
  broken?: boolean;
  bodyweightKg?: number;
  targetReps?: number;
  targetRepsMax?: number;
  targetKg?: number;
  targetRir?: [number, number];
}

export interface NextLoad {
  kg: number;
  /** La carga que harías sin el cambio. */
  from: number;
  dir: 'sube' | 'baja';
  why: string;
}

/** Diferencia (en repeticiones) desde la que el cambio no es solo un error al estimar. */
export const MIN_GAP = 2;
/** Con más repeticiones la reserva se estima mucho peor: ahí no se sube por ella. */
export const MAX_REPS_TO_RAISE = 12;
/** Lo más que cambia de una serie a otra. */
const MAX_UP = 1.05;
const MAX_DOWN = 0.9;

export function nextSetLoad({
  last,
  base,
  sameRow,
  canRaise = true,
  step = 2.5,
  fit,
}: {
  last: LastSet;
  /** Carga con la que saldría la siguiente serie: la que llevas o, si pasas de top a backoff, la del plan. */
  base: number | null | undefined;
  /** ¿Es la misma línea del plan? Si no (top → backoff), se compara con la carga que pedía el plan. */
  sameRow: boolean;
  /**
   * No se sube en descarga, con molestias, con el día amarillo o rojo ni tras sparring duro. Tampoco si
   * hoy ya cambiaste la carga de este ejercicio: subiría y bajaría a cada serie.
   */
  canRaise?: boolean;
  step?: number;
  /** Lleva unos kg a la carga más cercana que se puede armar (barra con discos en lb). */
  fit?: (kg: number) => number;
}): NextLoad | null {
  const { kg, reps, rir, targetReps } = last;
  if (!base || !kg || reps === null || reps === undefined || !targetReps) return null;
  const ref = sameRow ? kg : last.targetKg;
  if (!ref) return null;
  const [lo, hi] = last.targetRir ?? [0, 0];
  const top = Math.max(targetReps, last.targetRepsMax ?? targetReps);
  const missed = reps < targetReps;
  /** Repeticiones que podía hacer: sin llegar a las del plan, la reserva era 0. */
  const could = reps + (missed ? 0 : (rir ?? lo));
  const under = targetReps + lo - could;
  const over = last.targetRir && rir !== null && rir !== undefined ? could - (top + hi) : 0;

  let ratio: number;
  let why: string;
  const bw = last.bodyweightKg ?? 0;
  const power = (load: number, n: number) => (load + bw) * (1 + n / 30);
  const drift = sameRow ? 1 : (kg + bw) / (ref + bw);
  if (missed || last.broken || under >= MIN_GAP) {
    ratio = Math.min(1, power(kg, could) / power(ref, targetReps + lo));
    if (last.broken) ratio = Math.min(ratio, 0.95);
    why = missed
      ? `Hiciste ${reps} de ${targetReps}.`
      : last.broken
        ? 'Se rompió la técnica.'
        : rir === 0
          ? `Quedaste sin reserva y el plan pide ${lo}.`
          : `Te ${rir === 1 ? 'quedaba' : 'quedaban'} ${rir} y el plan pide ${lo}.`;
  } else if (!sameRow && drift < 0.96) {
    ratio = drift;
    why = `La anterior fue con ${kg} kg y el plan pedía ${last.targetKg}.`;
  } else if (canRaise && over >= MIN_GAP && reps <= MAX_REPS_TO_RAISE) {
    ratio = power(kg, could) / power(ref, top + hi);
    why =
      reps > top
        ? `Hiciste ${reps} y el plan pide ${top}.`
        : `Te sobraban ${rir! >= 4 ? '4 o más' : rir} y el plan pide ${hi}.`;
  } else return null;

  ratio = Math.min(MAX_UP, Math.max(MAX_DOWN, ratio));
  const want = Math.max(0, (base + bw) * ratio - bw);
  const steps = (want - base) / step;
  // Al subir se redondea hacia abajo; al bajar, a lo más cercano.
  const whole = ratio > 1 ? Math.floor(steps + 1e-6) : Math.round(steps);
  const fits = (n: number) =>
    Math.abs(n - base) >= step * 0.4 &&
    (ratio > 1 ? n > base && (n + bw) / (base + bw) <= MAX_UP + 0.01 : n < base);
  // Un salto que no se puede armar, o que pasa de lo pedido, no se propone: con poco peso, 2.5 kg es mucho.
  const next = (
    fit ? [fit(want), fit((want + base) / 2)] : [Math.max(0, Math.round((base + whole * step) * 100) / 100)]
  ).find(fits);
  if (next === undefined) return null;
  return { kg: next, from: base, dir: next > base ? 'sube' : 'baja', why };
}
