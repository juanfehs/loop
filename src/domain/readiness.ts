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
}

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

export const READINESS_MESSAGES: Record<ReadinessColor, string> = {
  verde: 'Entrena según el plan.',
  amarillo: 'Haz los básicos según el plan; quita 1 serie a cada accesorio.',
  rojo: 'Top sets a RIR 3, quita 1 serie a cada ejercicio y evita los saltos de máxima intensidad. Si se repite mañana, considera una descarga.',
};

export function readiness(a: CheckinAnswers): ReadinessResult {
  const sueño = Math.min(a.sleepH / 8, 1) * 20 + ((clamp(a.sleepQuality, 1, 5) - 1) / 4) * 10;
  const dolor = ((5 - clamp(a.soreness, 1, 5)) / 4) * 20;
  const estrés = ((5 - clamp(a.stress, 1, 5)) / 4) * 15;
  const ganas = ((clamp(a.motivation, 1, 5) - 1) / 4) * 15;
  const articulaciones = Math.max(0, 20 - 2.5 * Math.max(a.knee, a.lowBack));
  const sparring = a.hardSparringYesterday ? -10 : 0;
  const raw = sueño + dolor + estrés + ganas + articulaciones + sparring;
  const score = Math.round(clamp(raw, 0, 100));
  const color: ReadinessColor = score >= 75 ? 'verde' : score >= 55 ? 'amarillo' : 'rojo';
  return {
    score,
    color,
    message: READINESS_MESSAGES[color],
    parts: { sueño, dolor, estrés, ganas, articulaciones, sparring },
    kneeWarning: a.knee > 3,
    backWarning: a.lowBack > 3,
  };
}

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
];
export const BACK_EXERCISES = [
  'deadlift',
  'back_squat',
  'hip_thrust',
  'power_clean',
  'hang_power_clean',
  'push_press',
];

export function jointWarnings(exerciseId: string, knee: boolean, back: boolean): string[] {
  const out: string[] = [];
  if (knee && KNEE_EXERCISES.includes(exerciseId)) out.push('Rodilla: reduce rango o carga hoy.');
  if (back && BACK_EXERCISES.includes(exerciseId)) out.push('Lumbar: baja la carga un 20 %.');
  return out;
}

export const READINESS_DISCLAIMER =
  'Es una heurística de autorregulación, no una evaluación médica. Si un dolor persiste, consúltalo con un profesional.';
