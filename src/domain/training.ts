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

/**
 * ACWR = carga 7 d / (carga 28 d / 4). Null sin carga crónica o con menos de 3 semanas de registros:
 * con una sola semana la cuenta daría 4 y parecería un aumento brusco.
 */
export function acwr(entries: LoadEntry[], end: DayKey) {
  const acute = loadInWindow(entries, end, 7);
  const chronic = loadInWindow(entries, end, 28) / 4;
  const from = addDays(end, -20);
  if (!(chronic > 0) || !entries.some((e) => e.date <= from))
    return { acute, chronic, ratio: null as number | null };
  return { acute, chronic, ratio: acute / chronic };
}

export function acwrZone(r: number | null): 'sin datos' | 'baja' | 'óptima' | 'alta' | 'muy alta' {
  if (r === null) return 'sin datos';
  if (r < 0.8) return 'baja';
  if (r <= 1.3) return 'óptima';
  if (r <= 1.5) return 'alta';
  return 'muy alta';
}

/* ---------- Utilidades ---------- */

export function daysBetween(a: DayKey, b: DayKey) {
  return Math.abs(diffDays(a, b));
}

/** Qué trabaja un ejercicio: cuánto enciende cada músculo (0 a 4) y cuál manda. */
export function exerciseMuscles(ex: Exercise) {
  const list = Object.entries(ex.muscles)
    .filter(([m, w]) => w > 0 && MUSCLE_NAMES[m])
    .sort((a, b) => b[1] - a[1]);
  return {
    levels: Object.fromEntries(list.map(([m, w]) => [m, w >= 0.9 ? 4 : w >= 0.5 ? 2 : 1])),
    main: list[0]?.[0],
    names: list.slice(0, 3).map(([m]) => MUSCLE_NAMES[m]),
  };
}
