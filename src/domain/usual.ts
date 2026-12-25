import { addDays, diffDays, type DayKey } from './dates';
import { mean, sd, tCrit } from './stats';
import type { TrendPoint } from './trend';

/**
 * Tu semana contra lo tuyo: el promedio de los últimos 7 días y el rango donde caería una semana
 * normal, calculado con tus 6 semanas anteriores. No compara con otras personas.
 */

/** Registros mínimos esta semana y antes, para poder comparar. */
export const MIN_WEEK = 4;
export const MIN_BASE = 14;
const BASE_DAYS = 42;

export interface Usual {
  value: number;
  lo: number;
  hi: number;
  state: 'normal' | 'bajo' | 'alto';
  n: number;
  nBase: number;
}

/** Rango del 95 % para el promedio de `n` valores nuevos, visto lo que varían los de antes. */
function range(base: number[], n: number, minHalf: number): [number, number] {
  const half = tCrit(0.95, base.length - 1) * sd(base) * Math.sqrt(1 / n + 1 / base.length);
  const m = mean(base);
  const h = Math.max(half, minHalf);
  return [m - h, m + h];
}

const place = (value: number, lo: number, hi: number): Usual['state'] =>
  value < lo ? 'bajo' : value > hi ? 'alto' : 'normal';

/** `minHalf` es el cambio más pequeño que vale la pena mencionar en esa medida. */
export function usualOf(points: TrendPoint[], today: DayKey, minHalf: number): Usual | null {
  const from = addDays(today, -6);
  const start = addDays(from, -BASE_DAYS);
  const now = points.filter((p) => p.date >= from && p.date <= today).map((p) => p.v);
  const base = points.filter((p) => p.date >= start && p.date < from).map((p) => p.v);
  if (now.length < MIN_WEEK || base.length < MIN_BASE) return null;
  const value = mean(now);
  const [lo, hi] = range(base, now.length, minHalf);
  return { value, lo, hi, state: place(value, lo, hi), n: now.length, nBase: base.length };
}

/** Lo mismo para lo que se suma por semana (la carga): contra tus bloques anteriores de 7 días. */
export function usualSum(points: TrendPoint[], today: DayKey, minHalf: number): Usual | null {
  const first = points.reduce<DayKey | null>((m, p) => (!m || p.date < m ? p.date : m), null);
  if (!first) return null;
  const sum = (end: DayKey) =>
    points.filter((p) => p.date > addDays(end, -7) && p.date <= end).reduce((a, p) => a + p.v, 0);
  const blocks: number[] = [];
  for (let k = 1; k <= BASE_DAYS / 7; k++) {
    const end = addDays(today, -7 * k);
    // Solo bloques completos desde que hay registros.
    if (diffDays(first, addDays(end, -6)) >= 0) blocks.push(sum(end));
  }
  if (blocks.length < 4) return null;
  const value = sum(today);
  const [lo, hi] = range(blocks, 1, minHalf);
  return { value, lo: Math.max(0, lo), hi, state: place(value, lo, hi), n: 1, nBase: blocks.length };
}
