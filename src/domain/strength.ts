/** e1RM (Epley con RIR): carga × (1 + (reps + RIR) / 30). Solo para 1-12 reps. */
export function e1rm(loadKg: number, reps: number, rir = 0): number | null {
  if (!(loadKg > 0) || reps < 1 || reps > 12) return null;
  return loadKg * (1 + (reps + Math.max(0, rir)) / 30);
}

export function roundTo(x: number, step = 2.5): number {
  return Math.round(x / step) * step;
}

export interface RampSet {
  kg: number;
  reps: number | string;
  label: string;
}

/** Series de aproximación: barra ×8 → 50 % ×5 → 70 % ×3 → 85 % ×1-2, redondeadas a 2.5 kg, mínimo la barra. */
export function rampSets(
  topKg: number,
  steps: { pct: number; reps: number | string; label?: string }[] = [
    { pct: 0, reps: 8, label: 'Barra vacía' },
    { pct: 50, reps: 5 },
    { pct: 70, reps: 3 },
    { pct: 85, reps: '1-2' },
  ],
  barKg = 20,
): RampSet[] {
  const out: RampSet[] = [];
  for (const s of steps) {
    const kg = s.pct === 0 ? barKg : Math.max(barKg, roundTo((topKg * s.pct) / 100));
    if (out.length && out[out.length - 1].kg === kg && s.pct !== 0) continue;
    out.push({ kg, reps: s.reps, label: s.label ?? `${s.pct} %` });
  }
  return out;
}

export interface PlateResult {
  perSide: number[];
  achievedKg: number;
  remainderKg: number;
}

/** Discos por lado (algoritmo voraz con discos ilimitados de cada tamaño). */
export function platesPerSide(
  totalKg: number,
  barKg = 20,
  plates = [25, 20, 15, 10, 5, 2.5, 1.25],
): PlateResult {
  const sorted = [...plates].sort((a, b) => b - a);
  let side = Math.max(0, (totalKg - barKg) / 2);
  const out: number[] = [];
  for (const p of sorted) {
    while (side + 1e-9 >= p) {
      out.push(p);
      side -= p;
    }
  }
  const achieved = barKg + 2 * out.reduce((a, b) => a + b, 0);
  return { perSide: out, achievedKg: achieved, remainderKg: Math.round((totalKg - achieved) * 100) / 100 };
}

/* ---------- Libras ---------- */

export const LB_PER_KG = 2.20462;
export const kgToLb = (kg: number) => kg * LB_PER_KG;
export const lbToKg = (lb: number) => lb / LB_PER_KG;
export const DEFAULT_BAR_LB = 45;
export const DEFAULT_PLATES_LB = [45, 35, 25, 10, 5, 2.5];
export const ALL_PLATES_LB = [55, 45, 35, 25, 15, 10, 5, 2.5, 1.25];

/**
 * La carga más cercana a `total` que se puede armar con la barra y pares de discos.
 * Sirve igual en kg o en lb. En empate, la más baja.
 */
export function nearestLoadable(total: number, bar: number, plates: number[]): number {
  if (!plates.length || total <= bar) return bar;
  const below = platesPerSide(total, bar, plates).achievedKg;
  const step = 2 * Math.min(...plates);
  const above = platesPerSide(below + step, bar, plates).achievedKg;
  return above > below && above - total < total - below ? above : below;
}

/** Discos en lb: colores de bumpers comunes (55 rojo, 45 azul, 35 amarillo, 25 verde, 10 blanco). */
export const PLATE_COLORS_LB: Record<string, string> = {
  '55': '#C0392B',
  '45': '#2563EB',
  '35': '#D4A72C',
  '25': '#2F8F83',
  '15': '#64748B',
  '10': '#E8ECF3',
  '5': '#64748B',
  '2.5': '#94A3B8',
  '1.25': '#94A3B8',
};

export const PLATE_COLORS: Record<string, string> = {
  '25': '#C0392B',
  '20': '#2563EB',
  '15': '#D4A72C',
  '10': '#2F8F83',
  '5': '#E8ECF3',
  '2.5': '#64748B',
  '1.25': '#94A3B8',
};

/** Repeticiones numéricas a partir de "1-2" → 1. */
export function repsLow(reps?: string): number {
  if (!reps) return 0;
  const m = reps.match(/\d+/);
  return m ? Number(m[0]) : 0;
}
