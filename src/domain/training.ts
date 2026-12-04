import { addDays, diffDays, type DayKey } from './dates';
import type { Exercise } from '../data/programSchema';

/* ---------- Volumen por músculo (4.5) ---------- */

export interface VolumeSet {
  exerciseId: string;
  rir?: number | null;
}

/** Series efectivas: series con RIR ≤ 4 × peso del músculo (1 directo, 0.5 indirecto). */
export function muscleVolume(sets: VolumeSet[], exercises: Record<string, Exercise>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of sets) {
    if (s.rir !== undefined && s.rir !== null && s.rir > 4) continue;
    const ex = exercises[s.exerciseId];
    if (!ex) continue;
    for (const [m, w] of Object.entries(ex.muscles)) out[m] = (out[m] ?? 0) + w;
  }
  return out;
}

/** Volumen planeado de una lista de prescripciones. */
export function plannedVolume(
  rows: { exerciseId: string; sets: number }[],
  exercises: Record<string, Exercise>,
) {
  const sets: VolumeSet[] = [];
  for (const r of rows) for (let i = 0; i < r.sets; i++) sets.push({ exerciseId: r.exerciseId });
  return muscleVolume(sets, exercises);
}

export const MUSCLES = [
  'cuadriceps',
  'isquios',
  'gluteos',
  'pecho',
  'espalda',
  'hombros',
  'biceps',
  'triceps',
  'pantorrillas',
  'core',
  'aductores',
];
export const MUSCLE_NAMES: Record<string, string> = {
  cuadriceps: 'Cuádriceps',
  isquios: 'Isquiotibiales',
  gluteos: 'Glúteos',
  pecho: 'Pecho',
  espalda: 'Espalda',
  hombros: 'Hombros',
  biceps: 'Bíceps',
  triceps: 'Tríceps',
  pantorrillas: 'Pantorrillas',
  core: 'Core',
  aductores: 'Aductores',
};

/* ---------- Carga de entrenamiento (4.6) ---------- */

export interface LoadEntry {
  date: DayKey;
  minutes: number;
  rpe: number;
}

export function sRPE(minutes: number, rpe: number) {
  return Math.round(minutes * rpe);
}

export function loadInWindow(entries: LoadEntry[], end: DayKey, days: number) {
  const start = addDays(end, -(days - 1));
  return entries
    .filter((e) => e.date >= start && e.date <= end)
    .reduce((a, e) => a + sRPE(e.minutes, e.rpe), 0);
}

/** ACWR = carga 7 d / (carga 28 d / 4). Null si no hay carga crónica. */
export function acwr(entries: LoadEntry[], end: DayKey) {
  const acute = loadInWindow(entries, end, 7);
  const chronic = loadInWindow(entries, end, 28) / 4;
  if (!(chronic > 0)) return { acute, chronic, ratio: null as number | null };
  return { acute, chronic, ratio: acute / chronic };
}

export function acwrZone(r: number | null): 'sin datos' | 'baja' | 'óptima' | 'alta' | 'muy alta' {
  if (r === null) return 'sin datos';
  if (r < 0.8) return 'baja';
  if (r <= 1.3) return 'óptima';
  if (r <= 1.5) return 'alta';
  return 'muy alta';
}

/* ---------- Insights (3.2-C) ---------- */

export interface Pair {
  x: number;
  y: number;
}

export interface Insight {
  id: string;
  text: string;
  n: number;
  diffPct?: number;
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** Diferencia de promedios de `y` entre el grupo x ≥ umbral y x < umbral. Null si n < 6 o algún grupo < 3. */
export function groupDiff(pairs: Pair[], threshold: number, minN = 6) {
  if (pairs.length < minN) return null;
  const hi = pairs.filter((p) => p.x >= threshold).map((p) => p.y);
  const lo = pairs.filter((p) => p.x < threshold).map((p) => p.y);
  if (hi.length < 3 || lo.length < 3) return null;
  return { hi: mean(hi), lo: mean(lo), nHi: hi.length, nLo: lo.length, n: pairs.length };
}

/** Diferencias de menos de 1 % son ruido: se dicen como tal, sin dirección. */
const SMALL = 1;
const amount = (d: number, more: string, less: string) =>
  Math.abs(d) < SMALL
    ? `prácticamente igual (diferencia menor a ${SMALL} %)`
    : `en promedio ${Math.abs(d).toFixed(1)} % ${d >= 0 ? more : less}`;

export function sleepInsight(pairs: Pair[]): Insight | null {
  const g = groupDiff(pairs, 7.5);
  if (!g) return null;
  const d = (g.hi - g.lo) * 100;
  return {
    id: 'sueño',
    n: g.n,
    diffPct: d,
    text: `Cuando duermes 7.5 h o más, tu top set rinde ${amount(d, 'más', 'menos')} respecto al plan (n = ${g.n}).`,
  };
}

export function readinessInsight(pairs: Pair[]): Insight | null {
  const g = groupDiff(pairs, 75);
  if (!g) return null;
  const d = (g.hi - g.lo) * 100;
  return {
    id: 'readiness',
    n: g.n,
    diffPct: d,
    text: `Con readiness verde (≥ 75), tu top set rinde ${amount(d, 'más', 'menos')} que con amarillo o rojo (n = ${g.n}).`,
  };
}

export function sparringInsight(pairs: Pair[]): Insight | null {
  const g = groupDiff(pairs, 0.5);
  if (!g) return null;
  const d = (g.lo - g.hi) * 100;
  return {
    id: 'sparring',
    n: g.n,
    diffPct: d,
    text: `El día después de sparring fuerte tu top set rinde ${amount(d, 'menos', 'más')} (n = ${g.n}).`,
  };
}

export function proteinInsight(pairs: Pair[], threshold = 150): Insight | null {
  const g = groupDiff(pairs, threshold);
  if (!g) return null;
  return {
    id: 'proteína',
    n: g.n,
    text: `Las semanas con proteína promedio ≥ ${threshold} g subiste ${g.hi.toFixed(2)} kg/sem; por debajo, ${g.lo.toFixed(2)} kg/sem (n = ${g.n} semanas).`,
  };
}

/* ---------- Utilidades ---------- */

export function daysBetween(a: DayKey, b: DayKey) {
  return Math.abs(diffDays(a, b));
}
