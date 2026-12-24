import { addDays, diffDays, mondayOf, type DayKey } from './dates';
import { diffOfMeans, slopeOf } from './stats';

/** Ventanas de una tendencia: 7 días, 28 días o 26 semanas (una barra por semana). */
export type TrendRange = 'semana' | 'mes' | 'semestre';

export interface TrendPoint {
  date: DayKey;
  v: number;
}

export interface TrendSlot {
  /** Primer día del tramo. */
  from: DayKey;
  /** Promedio de lo registrado en el tramo; null si no hay nada. */
  v: number | null;
}

const DAYS = { semana: 7, mes: 28 } as const;
const WEEKS = 26;
/** Con menos registros que estos no se comparan dos periodos. */
export const MIN_COMPARE = 3;

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const between = (pts: TrendPoint[], from: DayKey, to: DayKey) =>
  pts.filter((p) => p.date >= from && p.date <= to);

function startOf(today: DayKey, range: TrendRange): DayKey {
  return range === 'semestre'
    ? addDays(mondayOf(today), -7 * (WEEKS - 1))
    : addDays(today, -(DAYS[range] - 1));
}

/** Los tramos de la gráfica. En 26 semanas se quita lo vacío del principio (quedan 8 como mínimo). */
export function trendSlots(points: TrendPoint[], today: DayKey, range: TrendRange): TrendSlot[] {
  const start = startOf(today, range);
  if (range !== 'semestre')
    return Array.from({ length: DAYS[range] }, (_, i) => {
      const d = addDays(start, i);
      return { from: d, v: mean(between(points, d, d).map((p) => p.v)) };
    });
  const slots = Array.from({ length: WEEKS }, (_, i) => {
    const from = addDays(start, 7 * i);
    return { from, v: mean(between(points, from, addDays(from, 6)).map((p) => p.v)) };
  });
  const first = slots.findIndex((s) => s.v !== null);
  return slots.slice(Math.min(first < 0 ? WEEKS : first, WEEKS - 8));
}

/**
 * El número de la ventana y su cambio.
 * - `media`: promedio, contra el periodo igual de largo que va justo antes (si ambos tienen 3 registros).
 * - `ultimo`: lo más reciente, contra lo primero de la ventana.
 * `clear` dice si el cambio es mayor que la variación normal: solo entonces merece color.
 */
export function trendSummary(
  points: TrendPoint[],
  today: DayKey,
  range: TrendRange,
  mode: 'media' | 'ultimo',
): { value: number | null; n: number; delta: number | null; clear: boolean; since?: DayKey } {
  const start = startOf(today, range);
  const now = between(points, start, today).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (!now.length) return { value: null, n: 0, delta: null, clear: false };
  if (mode === 'ultimo') {
    const last = now[now.length - 1].v;
    const delta = now.length > 1 ? last - now[0].v : null;
    const est = slopeOf(
      now.map((p) => diffDays(now[0].date, p.date)),
      now.map((p) => p.v),
    );
    // La recta y el cambio que se muestra tienen que ir hacia el mismo lado.
    const clear = !!est && !!delta && (delta > 0 ? est.lo > 0 : est.hi < 0);
    return { value: last, n: now.length, delta, clear, since: now[0].date };
  }
  const value = mean(now.map((p) => p.v))!;
  const days = range === 'semestre' ? WEEKS * 7 : DAYS[range];
  const before = between(points, addDays(start, -days), addDays(start, -1));
  const enough = now.length >= MIN_COMPARE && before.length >= MIN_COMPARE;
  const change = diffOfMeans(
    now.map((p) => p.v),
    before.map((p) => p.v),
  );
  return {
    value,
    n: now.length,
    delta: enough ? value - mean(before.map((p) => p.v))! : null,
    clear: enough && !!change && change.p < 0.05,
  };
}

/** Unas pocas marcas redondas que cubren el rango. */
export function niceTicks(min: number, max: number): number[] {
  if (max <= min) return [min];
  const raw = (max - min) / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 3, 5, 10].map((k) => k * pow).find((s) => s >= raw)!;
  const out: number[] = [];
  for (let k = Math.ceil(min / step - 1e-9); k * step <= max + step * 1e-9; k++)
    out.push(Math.round(k * step * 1000) / 1000 + 0);
  return out;
}
