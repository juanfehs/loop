import { addDays, diffDays, mondayOf, type DayKey } from './dates';

export interface WeightPoint {
  date: DayKey;
  kg: number;
}

/** Tendencia EMA diaria: t = t_ayer + 0.1 × (peso − t_ayer). Sin pesaje, la tendencia se mantiene. */
export function weightTrend(
  points: WeightPoint[],
  until?: DayKey,
  alpha = 0.1,
): { date: DayKey; trend: number; kg?: number }[] {
  const sorted = [...points].filter((p) => p.kg > 0).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (!sorted.length) return [];
  const byDate = new Map(sorted.map((p) => [p.date, p.kg]));
  const end = until && until > sorted[sorted.length - 1].date ? until : sorted[sorted.length - 1].date;
  const out: { date: DayKey; trend: number; kg?: number }[] = [];
  let t = sorted[0].kg;
  for (let d = sorted[0].date; d <= end; d = addDays(d, 1)) {
    const kg = byDate.get(d);
    if (kg !== undefined) t = t + alpha * (kg - t);
    out.push({ date: d, trend: t, kg });
  }
  return out;
}

/** Pendiente por mínimos cuadrados (y por unidad de x). */
export function linearSlope(xs: number[], ys: number[]): number {
  const n = xs.length;
  if (n < 2) return 0;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    den += (xs[i] - mx) ** 2;
  }
  return den === 0 ? 0 : num / den;
}

/** Pesajes mínimos para hablar de un ritmo, y días sin pesarte tras los que ya no se sabe. */
export const RATE_MIN_WEIGHTS = 4;
export const RATE_MAX_GAP = 14;

/**
 * Ritmo de la tendencia de los últimos 21 días en kg/semana y kg/mes. Los días sin pesaje la tendencia
 * se repite: por eso se mide hasta el último pesaje. Con pocos o viejos, null: no se sabe, no es "0".
 */
export function weightRate(trend: { date: DayKey; trend: number; kg?: number }[], days = 21) {
  let end = trend.length;
  while (end > 0 && trend[end - 1].kg === undefined) end--;
  if (trend.length - end > RATE_MAX_GAP) return null;
  const tail = trend.slice(Math.max(0, end - days), end);
  if (tail.length < 7 || tail.filter((t) => t.kg !== undefined).length < RATE_MIN_WEIGHTS) return null;
  const x0 = tail[0].date;
  const slope = linearSlope(
    tail.map((t) => diffDays(x0, t.date)),
    tail.map((t) => t.trend),
  );
  return { perDay: slope, perWeek: slope * 7, perMonth: slope * 30.44, n: tail.length };
}

export function projectDate(
  currentTrend: number,
  perDay: number,
  target: number,
  today: DayKey,
): DayKey | null {
  if (currentTrend >= target) return today;
  if (!(perDay > 0)) return null;
  const days = Math.ceil((target - currentTrend) / perDay);
  if (days > 3650) return null;
  return addDays(today, days);
}

/** Promedios semanales (lunes a domingo) de los pesajes reales. */
export function weeklyAverages(points: WeightPoint[]): { monday: DayKey; avg: number; n: number }[] {
  const m = new Map<DayKey, number[]>();
  for (const p of points) {
    const k = mondayOf(p.date);
    if (!m.has(k)) m.set(k, []);
    m.get(k)!.push(p.kg);
  }
  return [...m.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([monday, v]) => ({ monday, avg: v.reduce((a, b) => a + b, 0) / v.length, n: v.length }));
}

export type NutritionDecision = { action: 'mantener' | 'sumar' | 'quitar'; text: string; reason: string };

/**
 * Regla de ajuste: 2 semanas seguidas sin subir el promedio semanal → suma 150-200 kcal;
 * el promedio sube más de 0.5 kg en una semana, o la cintura sube más de 2 cm en 4 semanas → quita.
 * Solo usa semanas completas (antes del lunes de `today`).
 */
export function nutritionDecision(
  weights: WeightPoint[],
  waists: { date: DayKey; cm: number }[],
  today: DayKey,
  rule = {
    noGainWeeks: 2,
    tooFastKgPerWeek: 0.5,
    waistCmPerMonth: 2,
    noGainAction: 'Suma 150-200 kcal (ej. avena y banano en el batido).',
    tooFastAction: 'Quita 150-200 kcal.',
  },
): NutritionDecision {
  const currentMonday = mondayOf(today);
  const weeks = weeklyAverages(weights).filter((w) => w.monday < currentMonday);
  const sorted = [...waists].sort((a, b) => (a.date < b.date ? -1 : 1));
  const lastWaist = sorted[sorted.length - 1];
  if (lastWaist) {
    const ref = [...sorted]
      .reverse()
      .find((w) => diffDays(w.date, lastWaist.date) >= 28 && diffDays(w.date, lastWaist.date) <= 35);
    if (ref && lastWaist.cm - ref.cm > rule.waistCmPerMonth)
      return {
        action: 'quitar',
        text: rule.tooFastAction,
        reason: `La cintura subió ${(lastWaist.cm - ref.cm).toFixed(1)} cm en 4 semanas.`,
      };
  }
  if (weeks.length >= 2) {
    const a = weeks[weeks.length - 2];
    const b = weeks[weeks.length - 1];
    if (diffDays(a.monday, b.monday) === 7 && b.avg - a.avg > rule.tooFastKgPerWeek)
      return {
        action: 'quitar',
        text: rule.tooFastAction,
        reason: `El promedio semanal subió ${(b.avg - a.avg).toFixed(2)} kg en una semana.`,
      };
  }
  if (weeks.length >= rule.noGainWeeks + 1) {
    const tail = weeks.slice(-(rule.noGainWeeks + 1));
    const consecutive = tail.every((w, i) => i === 0 || diffDays(tail[i - 1].monday, w.monday) === 7);
    const noGain = tail.every((w, i) => i === 0 || w.avg <= tail[i - 1].avg);
    if (consecutive && noGain)
      return {
        action: 'sumar',
        text: rule.noGainAction,
        reason: `${rule.noGainWeeks} semanas seguidas sin subir el promedio semanal.`,
      };
  }
  if (weeks.length < 2)
    return { action: 'mantener', text: 'Mantén.', reason: 'Aún no hay 2 semanas completas de pesajes.' };
  return { action: 'mantener', text: 'Mantén.', reason: 'El ritmo está dentro de lo esperado.' };
}

export function leanMass(weightKg: number, fatPct: number) {
  return weightKg * (1 - fatPct / 100);
}

export function ffmi(weightKg: number, fatPct: number, heightCm: number) {
  const h = heightCm / 100;
  const lean = leanMass(weightKg, fatPct);
  const raw = lean / (h * h);
  return { lean, ffmi: raw, normalized: raw + 6.1 * (1.8 - h) };
}

export function proteinTarget(trendKg: number, perKg: [number, number] = [1.8, 2.0]): [number, number] {
  return [Math.round(trendKg * perKg[0]), Math.round(trendKg * perKg[1])];
}

export function waterTargetL(
  opts: { gym: boolean; kickboxing: boolean },
  t = { waterLBase: 3.0, waterLGymBonus: 0.5, waterLKickboxingBonus: 0.75, waterLMax: 4.0 },
): number {
  const v =
    t.waterLBase + (opts.gym ? t.waterLGymBonus : 0) + (opts.kickboxing ? t.waterLKickboxingBonus : 0);
  return Math.min(t.waterLMax, v);
}

export function sleepHours(bed: string, wake: string): number {
  const [bh, bm] = bed.split(':').map(Number);
  const [wh, wm] = wake.split(':').map(Number);
  let mins = wh * 60 + wm - (bh * 60 + bm);
  if (mins <= 0) mins += 24 * 60;
  return Math.round((mins / 60) * 100) / 100;
}
