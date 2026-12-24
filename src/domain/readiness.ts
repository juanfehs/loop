export interface CheckinAnswers {
  sleepH: number;
  sleepQuality: number; // 1-5
  soreness: number; // 1-5
  stress: number; // 1-5
  motivation: number; // 1-5
  knee: number; // 0-10
  lowBack: number; // 0-10
  hardSparringYesterday: boolean;
}

export type ReadinessColor = 'verde' | 'amarillo' | 'rojo';

export interface ReadinessResult {
  score: number;
  color: ReadinessColor;
  message: string;
  parts: {
    sueño: number;
    dolor: number;
    estrés: number;
    ganas: number;
    articulaciones: number;
    sparring: number;
  };
  kneeWarning: boolean;
  backWarning: boolean;
  /** Dormiste menos de 6 h y el puntaje se topó en 74 (amarillo). */
  sleepCapped: boolean;
}

export interface ReadinessOptions {
  /** Meta mínima de sueño del programa (h). Sin ella, 8 h, como la fórmula original. */
  sleepTargetH?: number;
}

/** Por debajo de esto el día no puede salir verde: dormir poco empeora el rendimiento (Craven et al., 2022). */
export const SHORT_SLEEP_H = 6;
const SHORT_SLEEP_CAP = 74;

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

export const READINESS_MESSAGES: Record<ReadinessColor, string> = {
  verde: 'Entrena según el plan.',
  amarillo: 'Haz los básicos según el plan; quita 1 serie a cada accesorio.',
  rojo: 'Top sets a RIR 3, quita 1 serie a cada ejercicio y evita los saltos de máxima intensidad. Si se repite mañana, considera una descarga.',
};

export function readiness(a: CheckinAnswers, o: ReadinessOptions = {}): ReadinessResult {
  const target = o.sleepTargetH ?? 8;
  const sueño = Math.min(a.sleepH / target, 1) * 20 + ((clamp(a.sleepQuality, 1, 5) - 1) / 4) * 10;
  const dolor = ((5 - clamp(a.soreness, 1, 5)) / 4) * 20;
  const estrés = ((5 - clamp(a.stress, 1, 5)) / 4) * 15;
  const ganas = ((clamp(a.motivation, 1, 5) - 1) / 4) * 15;
  const articulaciones = Math.max(0, 20 - 2.5 * Math.max(a.knee, a.lowBack));
  const sparring = a.hardSparringYesterday ? -10 : 0;
  const raw = sueño + dolor + estrés + ganas + articulaciones + sparring;
  const free = Math.round(clamp(raw, 0, 100));
  const sleepCapped = a.sleepH < SHORT_SLEEP_H && free > SHORT_SLEEP_CAP;
  const score = sleepCapped ? SHORT_SLEEP_CAP : free;
  const color: ReadinessColor = score >= 75 ? 'verde' : score >= 55 ? 'amarillo' : 'rojo';
  return {
    score,
    color,
    message: READINESS_MESSAGES[color],
    parts: { sueño, dolor, estrés, ganas, articulaciones, sparring },
    kneeWarning: a.knee > 3,
    backWarning: a.lowBack > 3,
    sleepCapped,
  };
}

/** Máximo de cada parte, para decir qué restó. */
export const PART_MAX: Record<keyof ReadinessResult['parts'], number> = {
  sueño: 30,
  dolor: 20,
  estrés: 15,
  ganas: 15,
  articulaciones: 20,
  sparring: 0,
};

const PART_LABEL: Record<keyof ReadinessResult['parts'], string> = {
  sueño: 'sueño',
  dolor: 'dolor muscular',
  estrés: 'estrés',
  ganas: 'ganas',
  articulaciones: 'rodilla o lumbar',
  sparring: 'sparring de ayer',
};

/** Lo que más le restó al puntaje (3 puntos o más), de mayor a menor. */
export function biggestDeductions(
  parts: ReadinessResult['parts'],
  max = 2,
): { label: string; pts: number }[] {
  return (Object.keys(parts) as (keyof ReadinessResult['parts'])[])
    .map((k) => ({ label: PART_LABEL[k], pts: Math.round(PART_MAX[k] - parts[k]) }))
    .filter((d) => d.pts >= 3)
    .sort((a, b) => b.pts - a.pts)
    .slice(0, max);
}

export interface ReadinessBaseline {
  mean: number;
  sd: number;
  n: number;
}

/** Tu normal: promedio y desviación de tus check-ins recientes (mínimo 7). */
export function readinessBaseline(scores: number[]): ReadinessBaseline | null {
  if (scores.length < 7) return null;
  const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
  const sd = Math.sqrt(scores.reduce((a, b) => a + (b - mean) ** 2, 0) / (scores.length - 1));
  return { mean: Math.round(mean), sd: Math.round(sd * 10) / 10, n: scores.length };
}

/** Qué tan lejos estás hoy de tu normal. "Lejos" es al menos 8 puntos y al menos una desviación. */
export function vsBaseline(score: number, b: ReadinessBaseline) {
  const delta = score - b.mean;
  const far = Math.max(8, b.sd);
  return { delta, below: delta <= -far, above: delta >= far };
}

/**
 * Un día normal, para el check-in de un toque ("Bien"): sueño bueno, dolor leve, poco estrés, ganas y
 * nada de dolor en las articulaciones. Las horas de sueño y el sparring salen de tus registros.
 */
export const NORMAL_DAY = {
  sleepQuality: 4,
  soreness: 2,
  stress: 2,
  motivation: 4,
  knee: 0,
  lowBack: 0,
} as const;

/** Palabras de cada punto de las escalas 1-5 del check-in (escalas con ancla en cada valor). */
export const CHECKIN_ANCHORS = {
  sleepQuality: ['Muy mala', 'Mala', 'Normal', 'Buena', 'Excelente'],
  soreness: ['Nada', 'Leve', 'Moderado', 'Fuerte', 'Mucho'],
  stress: ['Nada', 'Poco', 'Normal', 'Alto', 'Mucho'],
  motivation: ['Ninguna', 'Pocas', 'Normales', 'Muchas', 'Al tope'],
} as const;

export const KNEE_EXERCISES = [
  'back_squat',
  'bulgarian_split_squat',
  'box_jump',
  'depth_jump',
  'jumps_wed',
  'broad_jump',
  'triple_broad_jump',
  'copenhagen_plank',
  'leg_extension',
  // Sin equipo
  'se_bulgarian',
  'se_split_squat',
  'se_reverse_lunge',
  'se_shrimp_squat',
  'se_pistol_box',
  'se_jump_squat',
  'se_skater',
  'se_pogo',
  'se_copenhagen',
];
export const BACK_EXERCISES = [
  'deadlift',
  'back_squat',
  'hip_thrust',
  'power_clean',
  'hang_power_clean',
  'push_press',
  'se_sl_rdl',
  'se_backpack_row',
];

export function jointWarnings(exerciseId: string, knee: boolean, back: boolean): string[] {
  const out: string[] = [];
  if (knee && KNEE_EXERCISES.includes(exerciseId)) out.push('Rodilla: reduce rango o carga hoy.');
  if (back && BACK_EXERCISES.includes(exerciseId)) out.push('Lumbar: baja la carga un 20 %.');
  return out;
}

export const READINESS_DISCLAIMER =
  'Es una heurística de autorregulación, no una evaluación médica. Si un dolor persiste, consúltalo con un profesional.';
