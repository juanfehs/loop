import { READINESS_MESSAGES } from './readiness';
import type { SportKind } from './sports';
import { recoveryOf, type RecoveryState } from './stimulus';
import { MUSCLES, MUSCLE_NAMES } from './training';

/**
 * Disponibilidad para entrenar hoy (0-100 %), por separado para el gimnasio y tu otro deporte.
 *
 * Parte del puntaje del check-in (sueño, dolor, estrés, ganas, articulaciones y sparring) y le resta
 * lo que cada actividad carga distinto. Sin check-in no hay número: no se inventa. Es una
 * heurística de autorregulación, no una medición ni una evaluación médica.
 */
export type AvailabilityLevel = 'alta' | 'media' | 'baja';

export interface AvailabilityPart {
  text: string;
  /** Puntos que suma (el check-in) o resta (el resto). */
  delta: number;
  source: 'check-in' | 'tus datos' | 'programa';
}

export interface Availability {
  pct: number;
  level: AvailabilityLevel;
  /** Qué hacer, en una línea. */
  hint: string;
  parts: AvailabilityPart[];
}

export const LEVEL_LABEL: Record<AvailabilityLevel, string> = {
  alta: 'Alta',
  media: 'Media',
  baja: 'Baja',
};

/** Mismos cortes que el check-in: 75 verde, 55 amarillo. */
export function levelOf(pct: number): AvailabilityLevel {
  return pct >= 75 ? 'alta' : pct >= 55 ? 'media' : 'baja';
}

export const PENALTY = {
  /** Algún músculo principal de la sesión sigue cargado (o recuperándose). */
  sessionLoaded: 15,
  sessionRecovering: 5,
  /** Gimnasio ayer: el programa no junta dos días seguidos. */
  gymYesterday: 15,
  /** Rodilla o lumbar > 3/10: patadas, giros y desplazamientos los cargan. */
  joints: 10,
  /** Piernas cargadas (o recuperándose), por las pesas o por otro deporte. */
  legsLoaded: 10,
  legsRecovering: 5,
};

export const LEGS = ['cuadriceps', 'isquios', 'gluteos', 'pantorrillas', 'aductores'];

const clamp = (x: number) => Math.max(0, Math.min(100, Math.round(x)));

const names = (ms: string[]) => {
  const n = ms.map((m) => MUSCLE_NAMES[m]?.toLowerCase() ?? m);
  return n.length <= 1 ? n.join('') : `${n.slice(0, -1).join(', ')} y ${n[n.length - 1]}`;
};

/** Músculos de la lista en un estado de recuperación dado. */
function inState(muscles: string[], fatigue: Record<string, number>, s: RecoveryState) {
  return muscles.filter((m) => recoveryOf(fatigue[m] ?? 0) === s);
}

export interface AvailabilityInput {
  checkin?: { score: number; knee: number; lowBack: number };
  /** Carga reciente por músculo, de series y de deporte. */
  fatigue: Record<string, number>;
  /** Músculos principales de la sesión que harías hoy; vacío = todos. */
  sessionMuscles: string[];
  /** Hubo sesión de gimnasio real ayer. */
  gymYesterday: boolean;
  /** Qué clase de deporte es el de hoy: cada uno carga distinto. */
  sport?: SportKind;
}

export function gymAvailability(o: AvailabilityInput): Availability | undefined {
  if (!o.checkin) return undefined;
  const parts: AvailabilityPart[] = [
    { text: 'Tu check-in de hoy', delta: o.checkin.score, source: 'check-in' },
  ];
  const muscles = o.sessionMuscles.length ? o.sessionMuscles : MUSCLES;
  const loaded = inState(muscles, o.fatigue, 'cargado');
  const recovering = inState(muscles, o.fatigue, 'recuperando');
  if (loaded.length)
    parts.push({
      text: `${capital(names(loaded))} ${loaded.length > 1 ? 'siguen cargados' : 'sigue cargado'}`,
      delta: -PENALTY.sessionLoaded,
      source: 'tus datos',
    });
  else if (recovering.length)
    parts.push({
      text: `${capital(names(recovering))} ${recovering.length > 1 ? 'aún se recuperan' : 'aún se recupera'}`,
      delta: -PENALTY.sessionRecovering,
      source: 'tus datos',
    });
  if (o.gymYesterday)
    parts.push({
      text: 'Entrenaste gimnasio ayer (el programa no junta dos días seguidos)',
      delta: -PENALTY.gymYesterday,
      source: 'programa',
    });
  const pct = clamp(parts.reduce((a, p) => a + p.delta, 0));
  const level = levelOf(pct);
  const hint =
    level === 'alta'
      ? READINESS_MESSAGES.verde
      : level === 'media'
        ? READINESS_MESSAGES.amarillo
        : READINESS_MESSAGES.rojo;
  return { pct, level, hint, parts };
}

/** Criterio de Loop: qué movimientos cargan la rodilla y la espalda en cada clase de deporte. */
const JOINTS: Record<SportKind, string> = {
  combate: 'patadas y giros la cargan',
  raqueta: 'zancadas y frenadas la cargan',
  otro: 'saltos, giros y frenadas la cargan',
};
const HINTS: Record<SportKind, Record<AvailabilityLevel, string>> = {
  combate: {
    alta: 'Clase normal.',
    media: 'Técnica y saco; sparring suave o nada.',
    baja: 'Solo técnica suave, sin sparring.',
  },
  raqueta: {
    alta: 'Juega normal.',
    media: 'Técnica o un partido suave. Evita las zancadas muy largas.',
    baja: 'Solo golpes suaves, sin partido.',
  },
  otro: {
    alta: 'Entrena normal.',
    media: 'Baja la intensidad: técnica o un rato corto.',
    baja: 'Muy suave, o déjalo para otro día.',
  },
};

export function kickAvailability(o: AvailabilityInput): Availability | undefined {
  if (!o.checkin) return undefined;
  const parts: AvailabilityPart[] = [
    { text: 'Tu check-in de hoy', delta: o.checkin.score, source: 'check-in' },
  ];
  if (Math.max(o.checkin.knee, o.checkin.lowBack) > 3)
    parts.push({
      text: `${o.checkin.knee >= o.checkin.lowBack ? 'Rodilla' : 'Lumbar'} con dolor: ${JOINTS[o.sport ?? 'combate']}`,
      delta: -PENALTY.joints,
      source: 'check-in',
    });
  const loaded = inState(LEGS, o.fatigue, 'cargado');
  const recovering = inState(LEGS, o.fatigue, 'recuperando');
  if (loaded.length)
    parts.push({
      text: `Piernas cargadas (${names(loaded)})`,
      delta: -PENALTY.legsLoaded,
      source: 'tus datos',
    });
  else if (recovering.length)
    parts.push({
      text: `Piernas recuperándose (${names(recovering)})`,
      delta: -PENALTY.legsRecovering,
      source: 'tus datos',
    });
  const pct = clamp(parts.reduce((a, p) => a + p.delta, 0));
  const level = levelOf(pct);
  const hint =
    level === 'alta'
      ? HINTS[o.sport ?? 'combate'].alta
      : level === 'media'
        ? HINTS[o.sport ?? 'combate'].media
        : HINTS[o.sport ?? 'combate'].baja;
  return { pct, level, hint, parts };
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
