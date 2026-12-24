/**
 * Estadística mínima para no confundir ruido con hallazgos. Todo lo que el análisis afirma sobre un
 * cambio o una relación pasa por aquí.
 */

export const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);

/** Desviación estándar de la muestra (n − 1). */
export function sd(xs: number[]) {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1));
}

function lnGamma(z: number): number {
  const c = [76.18009172947146, -86.5053203294168, 24.01409824083, -1.231739572450155, 0.00120865097386618];
  let s = 1.000000000190015;
  c.forEach((k, i) => (s += k / (z + i + 1)));
  const t = z + 5.5;
  return (z + 0.5) * Math.log(t) - t + Math.log((2.506628274631 * s) / z);
}

/** Beta incompleta regularizada, por fracción continua (Lentz). */
function betaInc(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  if (x > (a + 1) / (a + b + 2)) return 1 - betaInc(1 - x, b, a);
  const safe = (v: number) => (Math.abs(v) < 1e-300 ? 1e-300 : v);
  let c = 1;
  let d = 1 / safe(1 - ((a + b) * x) / (a + 1));
  let h = d;
  for (let m = 1; m <= 300; m++) {
    let k = (m * (b - m) * x) / ((a + 2 * m - 1) * (a + 2 * m));
    d = 1 / safe(1 + k * d);
    c = safe(1 + k / c);
    h *= d * c;
    k = (-(a + m) * (a + b + m) * x) / ((a + 2 * m) * (a + 2 * m + 1));
    d = 1 / safe(1 + k * d);
    c = safe(1 + k / c);
    h *= d * c;
    if (Math.abs(d * c - 1) < 1e-12) break;
  }
  const front = Math.exp(lnGamma(a + b) - lnGamma(a) - lnGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return (front * h) / a;
}

/** Probabilidad de ver un t así de lejos de cero por azar (dos colas). */
export const tTail = (t: number, df: number) => betaInc(df / (df + t * t), df / 2, 0.5);

/** El t que deja `level` en el centro (0.95 → intervalo del 95 %). */
export function tCrit(level: number, df: number) {
  let lo = 0;
  let hi = 1000;
  for (let i = 0; i < 60; i++) {
    const m = (lo + hi) / 2;
    if (tTail(m, df) > 1 - level) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}

export interface Estimate {
  value: number;
  lo: number;
  hi: number;
  /** Probabilidad de ver algo así si en realidad no hubiera nada. */
  p: number;
}

function estimate(value: number, se: number, df: number, level: number): Estimate {
  if (!(se > 0)) return { value, lo: value, hi: value, p: value === 0 ? 1 : 0 };
  const m = tCrit(level, df) * se;
  return { value, lo: value - m, hi: value + m, p: tTail(value / se, df) };
}

/** Diferencia de promedios `a − b` con su intervalo (Welch: no supone la misma variación). */
export function diffOfMeans(a: number[], b: number[], level = 0.95): Estimate | null {
  if (a.length < 2 || b.length < 2) return null;
  const va = sd(a) ** 2 / a.length;
  const vb = sd(b) ** 2 / b.length;
  // Si un grupo no varía nada, el intervalo saldría falsamente exacto: no se afirma nada.
  if (!(va > 0) || !(vb > 0)) return null;
  const df = (va + vb) ** 2 / (va ** 2 / (a.length - 1) + vb ** 2 / (b.length - 1));
  return estimate(mean(a) - mean(b), Math.sqrt(va + vb), df, level);
}

/** Pendiente de la recta con su intervalo. Null con menos de 4 puntos. */
export function slopeOf(xs: number[], ys: number[], level = 0.9): Estimate | null {
  const n = xs.length;
  if (n < 4) return null;
  const mx = mean(xs);
  const my = mean(ys);
  const sxx = xs.reduce((a, x) => a + (x - mx) ** 2, 0);
  if (!(sxx > 0)) return null;
  const b = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0) / sxx;
  const sse = ys.reduce((a, y, i) => a + (y - my - b * (xs[i] - mx)) ** 2, 0);
  return estimate(b, Math.sqrt(sse / (n - 2) / sxx), n - 2, level);
}

/**
 * Qué comparaciones se sostienen cuando se hacen muchas a la vez (Benjamini-Hochberg). Con `rate` 0.1,
 * si no hubiera nada que encontrar, aparecería algo falso 1 de cada 10 veces como mucho.
 */
export function discoveries(ps: number[], rate = 0.1): boolean[] {
  const order = ps.map((p, i) => [p, i] as const).sort((a, b) => a[0] - b[0]);
  let last = -1;
  order.forEach(([p], k) => {
    if (p <= ((k + 1) / ps.length) * rate) last = k;
  });
  const out = ps.map(() => false);
  order.slice(0, last + 1).forEach(([, i]) => (out[i] = true));
  return out;
}
