import { addDays, diffDays, type DayKey } from './dates';

/**
 * Modelo de gasto energético adaptativo (filtro de Kalman), 100 % en el dispositivo.
 *
 * Estado diario x = [peso real W (kg), gasto total T (kcal/día)].
 *   Predicción:  W(d) = W(d−1) + (comida(d−1) − T) / ρ        T(d) = T(d−1) + ruido
 *   Medición:    báscula(d) = W(d) + ruido de agua/digestión
 * Con días de comida bien registrados y pesajes, aprende tu gasto REAL. Si registras de menos de forma
 * constante, el gasto aprendido baja en la misma medida, así que la meta de comida sigue funcionando
 * en tus propias "unidades de registro". Los días sin registro completo no enseñan nada sobre el gasto.
 */

export interface EnergyDay {
  date: DayKey;
  /** kcal del día, solo si el registro está completo. */
  intakeKcal?: number;
  /** Pesaje en ayunas. */
  weightKg?: number;
}

export interface EnergyParams {
  /** kcal por kg de cambio de peso (aproximación estándar ~7700). */
  rho: number;
  /** Cuánto puede cambiar tu gasto de un día a otro (desviación, kcal). */
  driftKcal: number;
  /** Error típico de un día bien registrado (kcal). */
  intakeErrKcal: number;
  /** Incertidumbre de un día sin registro completo (kcal). */
  unknownKcal: number;
  /** Ruido de la báscula de un día a otro: agua, sal, digestión (kg). */
  scaleKg: number;
}

export const ENERGY_PARAMS: EnergyParams = {
  rho: 7700,
  driftKcal: 20,
  intakeErrKcal: 250,
  unknownKcal: 700,
  scaleKg: 0.6,
};

export interface EnergyPoint {
  date: DayKey;
  tdee: number;
  sd: number;
  weight: number;
  intakeKcal?: number;
}

type M2 = [[number, number], [number, number]];

/** Corre el filtro día a día desde el primer pesaje. */
export function runEnergyFilter(
  days: EnergyDay[],
  prior: { tdee: number; sd: number },
  p: EnergyParams = ENERGY_PARAMS,
): EnergyPoint[] {
  const sorted = [...days].sort((a, b) => (a.date < b.date ? -1 : 1));
  const first = sorted.find((d) => d.weightKg !== undefined);
  if (!first) return [];
  const byDate = new Map(sorted.map((d) => [d.date, d]));
  const last = sorted[sorted.length - 1].date;
  let x: [number, number] = [first.weightKg!, prior.tdee];
  let P: M2 = [
    [p.scaleKg ** 2, 0],
    [0, prior.sd ** 2],
  ];
  const out: EnergyPoint[] = [
    { date: first.date, tdee: x[1], sd: Math.sqrt(P[1][1]), weight: x[0], intakeKcal: first.intakeKcal },
  ];
  let prev = first;
  for (let d = addDays(first.date, 1); d <= last; d = addDays(d, 1)) {
    const today = byDate.get(d) ?? { date: d };
    // Predicción con la comida de AYER (se ve en la báscula de hoy en ayunas).
    const I = prev.intakeKcal;
    if (I !== undefined) {
      const a = -1 / p.rho;
      x = [x[0] + (I - x[1]) / p.rho, x[1]];
      // P = F P Fᵀ + Q con F = [[1, a], [0, 1]]
      const p00 = P[0][0] + 2 * a * P[0][1] + a * a * P[1][1] + (p.intakeErrKcal / p.rho) ** 2;
      const p01 = P[0][1] + a * P[1][1];
      const p11 = P[1][1] + p.driftKcal ** 2;
      P = [
        [p00, p01],
        [p01, p11],
      ];
    } else {
      P = [
        [P[0][0] + (p.unknownKcal / p.rho) ** 2, P[0][1]],
        [P[0][1], P[1][1] + p.driftKcal ** 2],
      ];
    }
    // Corrección con el pesaje de hoy.
    if (today.weightKg !== undefined) {
      const S = P[0][0] + p.scaleKg ** 2;
      const k0 = P[0][0] / S;
      const k1 = P[0][1] / S;
      const y = today.weightKg - x[0];
      x = [x[0] + k0 * y, x[1] + k1 * y];
      P = [
        [(1 - k0) * P[0][0], (1 - k0) * P[0][1]],
        [(1 - k0) * P[0][1], P[1][1] - k1 * P[0][1]],
      ];
    }
    out.push({
      date: d,
      tdee: x[1],
      sd: Math.sqrt(Math.max(P[1][1], 0)),
      weight: x[0],
      intakeKcal: today.intakeKcal,
    });
    prev = today;
  }
  return out;
}

/**
 * Punto de partida antes de tener datos: Katch-McArdle (usa masa magra, no pide sexo) × 1.4 por la vida
 * diaria + el gasto aproximado de tus entrenos de la semana. Es solo una estimación inicial (±300 kcal).
 */
export function priorTdee(o: {
  weightKg: number;
  fatPct: number;
  gymPerWeek: number;
  kickboxingPerWeek: number;
}) {
  const lbm = o.weightKg * (1 - o.fatPct / 100);
  const bmr = 370 + 21.6 * lbm;
  const exercise = (o.gymPerWeek * 300 + o.kickboxingPerWeek * 500) / 7;
  return { tdee: Math.round(bmr * 1.4 + exercise), sd: 300, bmr: Math.round(bmr) };
}

/**
 * kcal de un día si el registro sirve para el modelo:
 * - marcado como completo y todas las comidas con kcal, o
 * - sin marcar, con 3 o más comidas, todas con kcal y al menos la mitad de tu gasto estimado.
 * Marcado como incompleto (false) nunca cuenta, ni un día con comidas estimadas por descripción
 * (su error es demasiado grande para aprender el gasto: mejor no aprender que aprender mal).
 */
export function dayIntake(
  entries: { kcal?: number; estimated?: boolean }[],
  complete: boolean | undefined,
  estimate: number,
): number | undefined {
  if (complete === false || !entries.length) return undefined;
  if (entries.some((e) => e.kcal === undefined || e.kcal === null || e.estimated)) return undefined;
  const total = entries.reduce((a, e) => a + (e.kcal ?? 0), 0);
  if (complete) return total;
  return entries.length >= 3 && total >= 0.5 * estimate ? total : undefined;
}

export type Confidence = 'alta' | 'media' | 'baja';

export interface EnergyModel {
  tdee: number;
  sd: number;
  confidence: Confidence;
  /** Días de comida completos y pesajes que usó en la ventana. */
  intakeDays: number;
  weighIns: number;
  /** Meta de comida = gasto + superávit del programa, redondeada a 50 kcal. */
  target: [number, number];
  series: EnergyPoint[];
  prior: { tdee: number; sd: number };
}

export function confidenceOf(sd: number): Confidence {
  return sd < 120 ? 'alta' : sd < 220 ? 'media' : 'baja';
}

const r50 = (n: number) => Math.round(n / 50) * 50;

/** Modelo completo sobre una ventana de días (por defecto 120). */
export function energyModel(o: {
  today: DayKey;
  daily: { date: DayKey; weightKg?: number; foodComplete?: boolean }[];
  entries: { date: DayKey; kcal?: number; estimated?: boolean }[];
  prior: { tdee: number; sd: number };
  surplus: [number, number];
  windowDays?: number;
  params?: EnergyParams;
}): EnergyModel {
  const from = addDays(o.today, -(o.windowDays ?? 120) + 1);
  const byDay = new Map<DayKey, { kcal?: number; estimated?: boolean }[]>();
  for (const e of o.entries)
    if (e.date >= from && e.date <= o.today) byDay.set(e.date, [...(byDay.get(e.date) ?? []), e]);
  const dailyBy = new Map(o.daily.map((d) => [d.date, d]));
  const days: EnergyDay[] = [];
  for (let d = from; d <= o.today; d = addDays(d, 1)) {
    const dl = dailyBy.get(d);
    // El día de hoy aún no termina: su comida no se usa.
    const intake = d < o.today ? dayIntake(byDay.get(d) ?? [], dl?.foodComplete, o.prior.tdee) : undefined;
    days.push({ date: d, intakeKcal: intake, weightKg: dl?.weightKg });
  }
  const series = runEnergyFilter(days, o.prior, o.params);
  const last = series[series.length - 1];
  const tdee = last ? last.tdee : o.prior.tdee;
  const sd = last ? last.sd : o.prior.sd;
  return {
    tdee: Math.round(tdee),
    sd: Math.round(sd),
    confidence: confidenceOf(sd),
    intakeDays: days.filter((d) => d.intakeKcal !== undefined).length,
    weighIns: days.filter((d) => d.weightKg !== undefined).length,
    target: [r50(tdee + o.surplus[0]), r50(tdee + o.surplus[1])],
    series,
    prior: o.prior,
  };
}

/** Días entre dos fechas (exportado para pruebas y gráficas). */
export const spanDays = (a: DayKey, b: DayKey) => diffDays(a, b);
