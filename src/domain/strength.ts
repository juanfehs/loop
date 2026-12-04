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
