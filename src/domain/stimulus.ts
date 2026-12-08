import { addDays, diffDays, type DayKey } from './dates';
import type { Exercise } from '../data/programSchema';
import { MUSCLES, muscleVolume } from './training';

/**
 * Estímulo por músculo: series efectivas (RIR ≤ 4) × peso del músculo en el ejercicio
 * (1 directo, 0.5 indirecto), igual que Progreso → Volumen.
 */
export interface StimSet {
  date: DayKey;
  exerciseId: string;
  rir?: number | null;
}

export interface PlanRow {
  exerciseId: string;
  sets: number;
}

export interface MuscleWeek {
  muscle: string;
  /** Series efectivas hechas esta semana. */
  done: number;
  /** Series del plan de la semana (las 3 sesiones). */
  planned: number;
  /** Series que traen las sesiones que aún no haces. */
  pending: number;
  /** done / planned (1 = hiciste lo del plan). */
  pct: number;
}

const r1 = (x: number) => Math.round(x * 10) / 10;

/** Series por músculo de una lista de filas (peso 1 directo, 0.5 indirecto). */
export function volumeOfRows(rows: PlanRow[], exercises: Record<string, Exercise>) {
  const out: Record<string, number> = {};
  for (const r of rows) {
    const ex = exercises[r.exerciseId];
    if (!ex) continue;
    for (const [m, w] of Object.entries(ex.muscles)) out[m] = (out[m] ?? 0) + w * r.sets;
  }
  return out;
}

/** Estímulo de la semana: lo hecho contra lo que pide el plan de esa semana. */
export function weekStimulus(o: {
  monday: DayKey;
  sets: StimSet[];
  plannedRows: PlanRow[];
  pendingRows: PlanRow[];
  exercises: Record<string, Exercise>;
}): MuscleWeek[] {
  const sunday = addDays(o.monday, 6);
  const done = muscleVolume(
    o.sets.filter((s) => s.date >= o.monday && s.date <= sunday),
    o.exercises,
  );
  const planned = volumeOfRows(o.plannedRows, o.exercises);
  const pending = volumeOfRows(o.pendingRows, o.exercises);
  return MUSCLES.map((m) => {
    const d = done[m] ?? 0;
    const p = planned[m] ?? 0;
    return {
      muscle: m,
      done: r1(d),
      planned: r1(p),
      pending: r1(pending[m] ?? 0),
      pct: p > 0 ? d / p : d > 0 ? 1 : 0,
    };
  }).filter((x) => x.planned > 0 || x.done > 0);
}

/** Nivel de color 0-4 para el mapa: 0 nada, 4 = hiciste todo lo del plan. */
export function stimLevel(m: Pick<MuscleWeek, 'done' | 'pct'>): 0 | 1 | 2 | 3 | 4 {
  if (m.done <= 0) return 0;
  if (m.pct >= 1) return 4;
  if (m.pct >= 2 / 3) return 3;
  if (m.pct >= 1 / 3) return 2;
  return 1;
}

/* ---------- Recuperación (estimación simple) ---------- */

/** Vida media del "cansancio" de una serie, en días. */
export const FATIGUE_HALF_LIFE_DAYS = 1;
/** Solo cuentan las series de los últimos 3 días (hoy incluido). */
export const FATIGUE_WINDOW_DAYS = 3;

export type RecoveryState = 'fresco' | 'recuperando' | 'cargado';

/**
 * Carga reciente por músculo: cada serie efectiva vale su peso × ½^(días desde entonces).
 * Una serie de hoy vale 1, de ayer 0.5, de anteayer 0.25. Es una heurística, no una medición.
 */
export function muscleFatigue(
  sets: StimSet[],
  today: DayKey,
  exercises: Record<string, Exercise>,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of sets) {
    const age = diffDays(s.date, today);
    if (age < 0 || age >= FATIGUE_WINDOW_DAYS) continue;
    if (s.rir !== undefined && s.rir !== null && s.rir > 4) continue;
    const ex = exercises[s.exerciseId];
    if (!ex) continue;
    const k = Math.pow(0.5, age / FATIGUE_HALF_LIFE_DAYS);
    for (const [m, w] of Object.entries(ex.muscles)) out[m] = (out[m] ?? 0) + w * k;
  }
  return out;
}

/** cargado ≥ 4 (p. ej. 4 series hoy u 8 ayer); recuperando ≥ 1.5 (p. ej. 3 series ayer). */
export function recoveryOf(fatigue: number): RecoveryState {
  if (fatigue >= 4) return 'cargado';
  if (fatigue >= 1.5) return 'recuperando';
  return 'fresco';
}

export function recoveryLevel(state: RecoveryState): 0 | 1 | 2 {
  return state === 'cargado' ? 2 : state === 'recuperando' ? 1 : 0;
}

/** En el foco de una sesión pesan más los básicos que los accesorios y el core. */
const FOCUS_WEIGHT: Record<string, number> = { basico: 2, accesorio: 1, core: 0.5 };

/** Músculos principales de una sesión (los básicos pesan doble), de mayor a menor. */
export function topMuscles(rows: PlanRow[], exercises: Record<string, Exercise>, n = 3): string[] {
  const v: Record<string, number> = {};
  for (const r of rows) {
    const ex = exercises[r.exerciseId];
    if (!ex) continue;
    const k = FOCUS_WEIGHT[ex.category] ?? 0;
    for (const [m, w] of Object.entries(ex.muscles)) v[m] = (v[m] ?? 0) + w * r.sets * k;
  }
  return Object.entries(v)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([m]) => m);
}

/** Cuánto de una sesión cae sobre músculos que aún se recuperan (0-1). */
export function overlapWithFatigue(
  rows: PlanRow[],
  fatigue: Record<string, number>,
  exercises: Record<string, Exercise>,
): number {
  const v = volumeOfRows(rows, exercises);
  const total = Object.values(v).reduce((a, b) => a + b, 0);
  if (!total) return 0;
  let hit = 0;
  for (const [m, x] of Object.entries(v)) if (recoveryOf(fatigue[m] ?? 0) !== 'fresco') hit += x;
  return hit / total;
}
