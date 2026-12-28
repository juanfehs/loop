import type { Exercise } from '../data/programSchema';

/**
 * Exercises the routine builder can choose from.
 *
 * Each entry says what it needs, which movement it fills (its slot), the areas for which it is
 * swapped out, and the experience it asks for. Ids that also exist in the template keep the same id,
 * so records and history carry over. Order inside a slot is the order of preference: the first one
 * that fits is the main choice, the next one the alternative for a second day.
 */

/** Machine by machine: two gyms rarely have the same ones. */
export const EQUIPMENT = [
  'barra',
  'rack',
  'mancuernas',
  'kettlebell',
  'banco',
  'polea',
  'jalon',
  'remo_maq',
  'pecho_maq',
  'contractora',
  'hombro_maq',
  'smith',
  'prensa',
  'extension',
  'femoral',
  'gluteo_maq',
  'talones_maq',
  'barra_fija',
  'paralelas',
  'anillas',
  'bandas',
] as const;
export type Equipment = (typeof EQUIPMENT)[number];

/** Joints and muscles from "¿Alguna zona que cuidar?". They remove or swap exercises. */
export const AREAS = [
  'hombro',
  'codo',
  'muneca',
  'cuello',
  'lumbar',
  'cadera',
  'rodilla',
  'tobillo',
  'isquios',
  'cuadriceps',
  'pantorrilla',
  'aductores',
  'pecho',
  'biceps',
] as const;
export type Area = (typeof AREAS)[number];

/** Skills of calisthenics. Each one has a step per level. */
export const SKILLS = ['parada', 'lsit', 'front', 'muscleup'] as const;
export type Skill = (typeof SKILLS)[number];

/** 1 = starting out, 2 = 6 months to 2 years, 3 = more than 2 years. */
export type Level = 1 | 2 | 3;

export type Slot =
  | 'sentadilla'
  | 'bisagra'
  | 'una_pierna'
  | 'cuadriceps'
  | 'isquios'
  | 'pantorrilla'
  | 'empuje_h'
  | 'empuje_v'
  | 'jalon_v'
  | 'remo'
  | 'hombro_lateral'
  | 'hombro_posterior'
  | 'biceps'
  | 'triceps'
  | 'core'
  | 'salto'
  | 'potencia'
  | 'carga'
  | 'habilidad'
  | 'recuperacion'
  | 'movilidad'
  | 'equilibrio'
  | 'cardio';

export interface CatalogEntry {
  id: string;
  name: string;
  slot: Slot;
  category: Exercise['category'];
  needs: Equipment[];
  avoidIf: Area[];
  level: Level;
  muscles: Record<string, number>;
  /** Shown as "equipo" in the app. */
  equipment: string;
  note: string;
  query: string;
  /** Loads that can be compared over time (records, e1RM). */
  e1rm?: boolean;
  /** Body weight plus optional load (pull-up, dip, push-up). */
  bodyweightLoad?: boolean;
  /** Steady, easy-to-control option: preferred when the health answers ask for a gentle plan. */
  stable?: boolean;
  perSide?: boolean;
  /** Resistance without a number in kg (bands): progress is in repetitions. */
  noLoad?: boolean;
  /** Held or done for time: seconds, shortest and longest. */
  seconds?: [number, number];
  /** Only picked for calisthenics. Anyone can still swap to it. */
  cali?: boolean;
  skill?: Skill;
  /** Easy work for an area the person is getting back to. */
  area?: Area;
  /** Added by the person: a machine Loop does not know, or something their physio gave them. */
  own?: boolean;
}

const LEGS = { cuadriceps: 1, gluteos: 1 };
const HINGE = { isquios: 1, gluteos: 1, espalda: 0.5 };
const PUSH = { pecho: 1, triceps: 0.5, hombros: 0.5 };
const PULL = { espalda: 1, biceps: 0.5 };
const OHP = { hombros: 1, triceps: 0.5 };

// prettier-ignore
export const CATALOG: CatalogEntry[] = [
  // Sentadilla
  { id: 'back_squat', name: 'Sentadilla trasera', slot: 'sentadilla', category: 'basico', needs: ['barra', 'rack'], avoidIf: ['lumbar', 'rodilla'], level: 2, muscles: LEGS, equipment: 'barra y rack', note: 'Baja hasta donde mantengas la espalda neutra', query: 'back squat technique', e1rm: true },
  { id: 'leg_press', name: 'Prensa de piernas', slot: 'sentadilla', category: 'basico', needs: ['prensa'], avoidIf: [], level: 1, muscles: LEGS, equipment: 'máquina', note: 'Espalda pegada al respaldo; no bloquees las rodillas', query: 'leg press technique', e1rm: true, stable: true },
  { id: 'goblet_squat', name: 'Sentadilla goblet', slot: 'sentadilla', category: 'basico', needs: ['mancuernas'], avoidIf: [], level: 1, muscles: LEGS, equipment: 'mancuerna', note: 'Mancuerna pegada al pecho, rodillas siguiendo la punta del pie', query: 'goblet squat technique', e1rm: true, stable: true },
  { id: 'smith_squat', name: 'Sentadilla en Smith', slot: 'sentadilla', category: 'basico', needs: ['smith'], avoidIf: ['rodilla'], level: 1, muscles: LEGS, equipment: 'máquina Smith', note: 'Pies un poco adelante, espalda neutra', query: 'smith machine squat technique', e1rm: true, stable: true },
  { id: 'kb_goblet_squat', name: 'Sentadilla goblet con pesa rusa', slot: 'sentadilla', category: 'basico', needs: ['kettlebell'], avoidIf: [], level: 1, muscles: LEGS, equipment: 'pesa rusa', note: 'Pesa pegada al pecho, rodillas siguiendo la punta del pie', query: 'kettlebell goblet squat', stable: true },
  { id: 'bw_squat', name: 'Sentadilla con peso corporal', slot: 'sentadilla', category: 'basico', needs: [], avoidIf: [], level: 1, muscles: LEGS, equipment: 'peso corporal', note: 'Baja lento en 3 segundos; con mochila cuando sea fácil', query: 'bodyweight squat technique', stable: true },
  { id: 'pause_squat', name: 'Sentadilla con pausa', slot: 'sentadilla', category: 'basico', needs: [], avoidIf: ['rodilla'], level: 1, muscles: LEGS, equipment: 'peso corporal', note: 'Quédate 2 segundos abajo, talones en el piso', query: 'bodyweight pause squat' },
  { id: 'chair_squat', name: 'Sentarse y pararse de una silla', slot: 'sentadilla', category: 'basico', needs: [], avoidIf: [], level: 1, muscles: LEGS, equipment: 'silla firme contra la pared', note: 'Sin caer de golpe; ayúdate con las manos si hace falta', query: 'sit to stand exercise', stable: true },

  // Bisagra
  { id: 'romanian_deadlift', name: 'Peso muerto rumano', slot: 'bisagra', category: 'basico', needs: ['barra'], avoidIf: ['lumbar'], level: 2, muscles: HINGE, equipment: 'barra', note: 'Cadera atrás, barra pegada a las piernas, espalda neutra', query: 'romanian deadlift technique', e1rm: true },
  { id: 'hip_thrust', name: 'Hip thrust', slot: 'bisagra', category: 'basico', needs: ['barra', 'banco'], avoidIf: [], level: 1, muscles: { gluteos: 1, isquios: 0.5 }, equipment: 'barra y banco', note: 'Mentón al pecho, pausa de 1 s arriba', query: 'barbell hip thrust technique', e1rm: true, stable: true },
  { id: 'db_rdl', name: 'Peso muerto rumano con mancuernas', slot: 'bisagra', category: 'basico', needs: ['mancuernas'], avoidIf: ['lumbar'], level: 1, muscles: HINGE, equipment: 'mancuernas', note: 'Cadera atrás, mancuernas cerca de las piernas', query: 'dumbbell romanian deadlift', e1rm: true },
  { id: 'db_hip_thrust', name: 'Hip thrust con mancuerna', slot: 'bisagra', category: 'basico', needs: ['mancuernas'], avoidIf: [], level: 1, muscles: { gluteos: 1, isquios: 0.5 }, equipment: 'mancuerna y sofá o banco', note: 'Espalda alta apoyada, pausa arriba', query: 'dumbbell hip thrust', stable: true },
  { id: 'machine_hip_thrust', name: 'Hip thrust en máquina', slot: 'bisagra', category: 'basico', needs: ['gluteo_maq'], avoidIf: [], level: 1, muscles: { gluteos: 1, isquios: 0.5 }, equipment: 'máquina', note: 'Mentón al pecho, pausa de 1 s arriba', query: 'hip thrust machine', e1rm: true, stable: true },
  { id: 'cable_pull_through', name: 'Jalón de cadera en polea', slot: 'bisagra', category: 'basico', needs: ['polea'], avoidIf: [], level: 1, muscles: { gluteos: 1, isquios: 0.5 }, equipment: 'polea con cuerda', note: 'De espaldas a la polea baja, lleva la cadera atrás', query: 'cable pull through technique', stable: true },
  { id: 'kb_deadlift', name: 'Peso muerto con pesa rusa', slot: 'bisagra', category: 'basico', needs: ['kettlebell'], avoidIf: ['lumbar'], level: 1, muscles: HINGE, equipment: 'pesa rusa', note: 'Pesa entre los pies, espalda neutra', query: 'kettlebell deadlift technique' },
  { id: 'band_rdl', name: 'Peso muerto rumano con banda', slot: 'bisagra', category: 'basico', needs: ['bandas'], avoidIf: [], level: 1, muscles: { isquios: 1, gluteos: 1 }, equipment: 'banda elástica', note: 'Pisa la banda, cadera atrás', query: 'resistance band romanian deadlift', noLoad: true },
  { id: 'glute_bridge', name: 'Puente de glúteo a una pierna', slot: 'bisagra', category: 'basico', needs: [], avoidIf: [], level: 1, muscles: { gluteos: 1, isquios: 0.5 }, equipment: 'peso corporal', note: 'Pausa de 2 s arriba', query: 'single leg glute bridge', stable: true, perSide: true },
  { id: 'two_leg_bridge', name: 'Puente de glúteo', slot: 'bisagra', category: 'basico', needs: [], avoidIf: [], level: 1, muscles: { gluteos: 1, isquios: 0.5 }, equipment: 'peso corporal', note: 'Pausa de 2 s arriba, costillas abajo', query: 'glute bridge technique', stable: true },

  // Una pierna
  { id: 'bulgarian_split_squat', name: 'Sentadilla búlgara', slot: 'una_pierna', category: 'accesorio', needs: ['mancuernas', 'banco'], avoidIf: ['rodilla'], level: 2, muscles: LEGS, equipment: 'mancuernas y banco', note: 'Torso un poco adelante, rodilla sobre el pie', query: 'bulgarian split squat technique', perSide: true },
  { id: 'reverse_lunge', name: 'Zancada atrás', slot: 'una_pierna', category: 'accesorio', needs: [], avoidIf: ['rodilla'], level: 1, muscles: LEGS, equipment: 'peso corporal o mancuernas', note: 'Paso largo atrás, rodilla de atrás cerca del piso', query: 'reverse lunge technique', perSide: true },
  { id: 'step_up', name: 'Subida al cajón', slot: 'una_pierna', category: 'accesorio', needs: [], avoidIf: [], level: 1, muscles: LEGS, equipment: 'cajón, banco o escalón firme', note: 'Empuja con el pie de arriba, sin impulso del de abajo', query: 'step up exercise technique', perSide: true, stable: true },

  // Aislamientos de pierna
  { id: 'leg_extension', name: 'Extensión de cuádriceps', slot: 'cuadriceps', category: 'accesorio', needs: ['extension'], avoidIf: [], level: 1, muscles: { cuadriceps: 1 }, equipment: 'máquina', note: 'Pausa arriba, baja en 2 s', query: 'leg extension machine', stable: true },
  { id: 'seated_leg_curl', name: 'Curl femoral sentado', slot: 'isquios', category: 'accesorio', needs: ['femoral'], avoidIf: [], level: 1, muscles: { isquios: 1 }, equipment: 'máquina', note: 'Cadera pegada al asiento', query: 'seated leg curl', stable: true },
  { id: 'nordic_curl', name: 'Curl nórdico', slot: 'isquios', category: 'accesorio', needs: [], avoidIf: ['rodilla'], level: 3, muscles: { isquios: 1 }, equipment: 'talones fijos bajo un sofá o barra', note: 'Baja lo más lento que puedas; ayúdate con las manos', query: 'nordic hamstring curl' },
  { id: 'se_slider_curl', name: 'Curl deslizante', slot: 'isquios', category: 'accesorio', needs: [], avoidIf: [], level: 1, muscles: { isquios: 1 }, equipment: 'toalla o medias en piso liso', note: 'Cadera arriba todo el tiempo', query: 'slider hamstring curl', stable: true },
  { id: 'standing_calf_raise', name: 'Elevación de talón de pie', slot: 'pantorrilla', category: 'accesorio', needs: ['talones_maq'], avoidIf: [], level: 1, muscles: { pantorrillas: 1 }, equipment: 'máquina', note: 'Pausa de 1 s abajo, estirado', query: 'standing calf raise', stable: true },
  { id: 'se_calf', name: 'Elevación de talón a una pierna', slot: 'pantorrilla', category: 'accesorio', needs: [], avoidIf: [], level: 1, muscles: { pantorrillas: 1 }, equipment: 'escalón', note: 'Talón por debajo del escalón al bajar', query: 'single leg calf raise', perSide: true, stable: true },

  // Empuje horizontal
  { id: 'bench_press', name: 'Press banca', slot: 'empuje_h', category: 'basico', needs: ['barra', 'rack', 'banco'], avoidIf: ['hombro', 'muneca'], level: 2, muscles: PUSH, equipment: 'barra y banco', note: 'Bajada controlada, toca el pecho', query: 'bench press technique', e1rm: true },
  { id: 'db_bench_press', name: 'Press con mancuernas', slot: 'empuje_h', category: 'basico', needs: ['mancuernas', 'banco'], avoidIf: [], level: 1, muscles: PUSH, equipment: 'mancuernas y banco', note: 'Codos a unos 45° del cuerpo', query: 'dumbbell bench press technique', e1rm: true, stable: true },
  { id: 'db_floor_press', name: 'Press en el piso con mancuernas', slot: 'empuje_h', category: 'basico', needs: ['mancuernas'], avoidIf: [], level: 1, muscles: PUSH, equipment: 'mancuernas', note: 'Acostado en el piso; baja hasta apoyar los codos', query: 'dumbbell floor press', e1rm: true, stable: true },
  { id: 'machine_chest_press', name: 'Press de pecho en máquina', slot: 'empuje_h', category: 'basico', needs: ['pecho_maq'], avoidIf: [], level: 1, muscles: PUSH, equipment: 'máquina', note: 'Agarre a la altura del pecho', query: 'machine chest press', e1rm: true, stable: true },
  { id: 'smith_bench_press', name: 'Press banca en Smith', slot: 'empuje_h', category: 'basico', needs: ['smith', 'banco'], avoidIf: ['hombro'], level: 1, muscles: PUSH, equipment: 'máquina Smith y banco', note: 'Baja a la mitad del pecho', query: 'smith machine bench press', e1rm: true, stable: true },
  { id: 'band_chest_press', name: 'Press de pecho con banda', slot: 'empuje_h', category: 'basico', needs: ['bandas'], avoidIf: [], level: 1, muscles: PUSH, equipment: 'banda elástica', note: 'Banda detrás de la espalda o en una puerta', query: 'resistance band chest press', noLoad: true },
  { id: 'pushup', name: 'Flexiones', slot: 'empuje_h', category: 'basico', needs: [], avoidIf: [], level: 1, muscles: PUSH, equipment: 'peso corporal', note: 'Cuerpo en línea; inclinadas en una mesa si aún no salen, sobre los puños si te molesta la muñeca', query: 'push up technique', bodyweightLoad: true },
  { id: 'incline_pushup', name: 'Flexiones con manos elevadas', slot: 'empuje_h', category: 'basico', needs: [], avoidIf: ['muneca'], level: 1, muscles: PUSH, equipment: 'mesa firme o banco', note: 'Cuanto más alto el apoyo, más fácil', query: 'incline push up technique', stable: true },
  { id: 'dips', name: 'Fondos en paralelas', slot: 'empuje_h', category: 'accesorio', needs: ['paralelas'], avoidIf: ['hombro'], level: 2, muscles: { pecho: 1, triceps: 1 }, equipment: 'paralelas', note: 'Baja hasta que el hombro quede a la altura del codo', query: 'parallel bar dips technique', bodyweightLoad: true },
  { id: 'pec_deck', name: 'Contractora', slot: 'empuje_h', category: 'accesorio', needs: ['contractora'], avoidIf: ['hombro'], level: 1, muscles: { pecho: 1 }, equipment: 'máquina', note: 'Codos un poco doblados, junta en 1 s', query: 'pec deck machine', stable: true },

  // Empuje vertical
  { id: 'overhead_press', name: 'Press militar', slot: 'empuje_v', category: 'basico', needs: ['barra', 'rack'], avoidIf: ['hombro', 'lumbar'], level: 2, muscles: OHP, equipment: 'barra', note: 'Glúteos apretados, sin arquear la espalda', query: 'overhead press technique', e1rm: true },
  { id: 'db_shoulder_press', name: 'Press de hombro con mancuernas', slot: 'empuje_v', category: 'basico', needs: ['mancuernas'], avoidIf: ['hombro'], level: 1, muscles: OHP, equipment: 'mancuernas', note: 'Sentado con respaldo si tienes banco', query: 'seated dumbbell shoulder press', e1rm: true, stable: true },
  { id: 'machine_shoulder_press', name: 'Press de hombro en máquina', slot: 'empuje_v', category: 'basico', needs: ['hombro_maq'], avoidIf: ['hombro'], level: 1, muscles: OHP, equipment: 'máquina', note: 'Espalda pegada al respaldo', query: 'machine shoulder press', e1rm: true, stable: true },
  { id: 'kb_press', name: 'Press de hombro con pesa rusa', slot: 'empuje_v', category: 'basico', needs: ['kettlebell'], avoidIf: ['hombro'], level: 1, muscles: OHP, equipment: 'pesa rusa', note: 'Glúteos apretados, muñeca recta', query: 'kettlebell overhead press', perSide: true },
  { id: 'landmine_press', name: 'Press landmine a una mano', slot: 'empuje_v', category: 'basico', needs: ['barra'], avoidIf: [], level: 1, muscles: OHP, equipment: 'barra en una esquina', note: 'Empuje en diagonal, amable con el hombro', query: 'landmine press technique', perSide: true, stable: true },
  { id: 'band_shoulder_press', name: 'Press de hombro con banda', slot: 'empuje_v', category: 'basico', needs: ['bandas'], avoidIf: ['hombro'], level: 1, muscles: OHP, equipment: 'banda elástica', note: 'Pisa la banda, sin arquear la espalda', query: 'resistance band shoulder press', noLoad: true },
  { id: 'se_pike_pushup', name: 'Flexiones pica', slot: 'empuje_v', category: 'basico', needs: [], avoidIf: ['hombro', 'muneca'], level: 2, muscles: OHP, equipment: 'peso corporal', note: 'Cadera alta, cabeza entre las manos', query: 'pike push up technique' },

  // Jalón vertical
  { id: 'neutral_lat_pulldown', name: 'Jalón al pecho', slot: 'jalon_v', category: 'basico', needs: ['jalon'], avoidIf: [], level: 1, muscles: PULL, equipment: 'polea', note: 'Lleva los codos hacia las costillas', query: 'lat pulldown technique', e1rm: true, stable: true },
  { id: 'pullup', name: 'Dominadas', slot: 'jalon_v', category: 'basico', needs: ['barra_fija'], avoidIf: [], level: 2, muscles: PULL, equipment: 'barra fija', note: 'Si aún no salen, solo la bajada lenta', query: 'pull up technique', bodyweightLoad: true },
  { id: 'band_pullup', name: 'Dominadas con banda', slot: 'jalon_v', category: 'basico', needs: ['barra_fija', 'bandas'], avoidIf: [], level: 1, muscles: PULL, equipment: 'barra fija y banda elástica', note: 'La banda bajo los pies ayuda a subir', query: 'band assisted pull up', noLoad: true },
  { id: 'negative_pullup', name: 'Dominadas negativas', slot: 'jalon_v', category: 'basico', needs: ['barra_fija'], avoidIf: [], level: 2, muscles: PULL, equipment: 'barra fija', note: 'Sube con un salto y baja en 3 a 5 segundos', query: 'negative pull up technique', noLoad: true },
  { id: 'cable_one_arm_pulldown', name: 'Jalón a una mano en polea', slot: 'jalon_v', category: 'basico', needs: ['polea'], avoidIf: [], level: 1, muscles: PULL, equipment: 'polea alta', note: 'De rodillas o sentado, codo hacia la cadera', query: 'single arm cable pulldown', perSide: true, stable: true },
  { id: 'band_pulldown', name: 'Jalón con banda', slot: 'jalon_v', category: 'basico', needs: ['bandas'], avoidIf: [], level: 1, muscles: PULL, equipment: 'banda elástica anclada arriba', note: 'Codos hacia las costillas', query: 'resistance band lat pulldown', noLoad: true, stable: true },

  // Remo
  { id: 'chest_supported_row', name: 'Remo con pecho apoyado', slot: 'remo', category: 'basico', needs: ['mancuernas', 'banco'], avoidIf: [], level: 1, muscles: PULL, equipment: 'mancuernas y banco inclinado', note: 'Pecho apoyado, codos atrás', query: 'chest supported dumbbell row', e1rm: true, stable: true },
  { id: 'seated_cable_row', name: 'Remo en polea sentado', slot: 'remo', category: 'basico', needs: ['remo_maq'], avoidIf: [], level: 1, muscles: PULL, equipment: 'polea', note: 'Torso quieto, lleva los codos atrás', query: 'seated cable row technique', e1rm: true, stable: true },
  { id: 'db_row', name: 'Remo con mancuerna', slot: 'remo', category: 'basico', needs: ['mancuernas'], avoidIf: [], level: 1, muscles: PULL, equipment: 'mancuerna y un apoyo', note: 'Mano libre apoyada, espalda plana', query: 'one arm dumbbell row', e1rm: true, perSide: true, stable: true },
  { id: 'barbell_row', name: 'Remo con barra', slot: 'remo', category: 'basico', needs: ['barra'], avoidIf: ['lumbar'], level: 2, muscles: PULL, equipment: 'barra', note: 'Torso inclinado y quieto, barra hacia el ombligo', query: 'barbell row technique', e1rm: true },
  { id: 'cable_row', name: 'Remo en polea de pie', slot: 'remo', category: 'basico', needs: ['polea'], avoidIf: [], level: 1, muscles: PULL, equipment: 'polea', note: 'Torso quieto, lleva los codos atrás', query: 'standing cable row', stable: true },
  { id: 'kb_row', name: 'Remo con pesa rusa', slot: 'remo', category: 'basico', needs: ['kettlebell'], avoidIf: [], level: 1, muscles: PULL, equipment: 'pesa rusa y un apoyo', note: 'Mano libre apoyada, espalda plana', query: 'kettlebell row technique', perSide: true, stable: true },
  { id: 'band_row', name: 'Remo con banda', slot: 'remo', category: 'basico', needs: ['bandas'], avoidIf: [], level: 1, muscles: PULL, equipment: 'banda elástica', note: 'Sentado, banda en los pies o en una puerta', query: 'resistance band seated row', noLoad: true, stable: true },
  { id: 'prone_row', name: 'Remo acostado boca abajo', slot: 'remo', category: 'basico', needs: [], avoidIf: ['lumbar', 'cuello', 'hombro'], level: 1, muscles: PULL, equipment: 'piso o cama firme', note: 'Lleva los codos a las costillas, pausa de 2 s; mira al piso', query: 'prone row bodyweight exercise', stable: true },
  { id: 'se_inverted_row', name: 'Remo invertido', slot: 'remo', category: 'basico', needs: [], avoidIf: [], level: 1, muscles: PULL, equipment: 'mesa firme o barra baja', note: 'Cuerpo recto; más fácil con las rodillas dobladas', query: 'inverted row under table', bodyweightLoad: true },

  // Hombro
  { id: 'db_lateral_raise', name: 'Elevación lateral', slot: 'hombro_lateral', category: 'accesorio', needs: ['mancuernas'], avoidIf: [], level: 1, muscles: { hombros: 1 }, equipment: 'mancuernas', note: 'Sube hasta la altura del hombro, sin balanceo', query: 'dumbbell lateral raise technique', stable: true },
  { id: 'cable_lateral_raise', name: 'Elevación lateral en polea', slot: 'hombro_lateral', category: 'accesorio', needs: ['polea'], avoidIf: [], level: 1, muscles: { hombros: 1 }, equipment: 'polea', note: 'Polea a la altura de la cadera', query: 'cable lateral raise', stable: true, perSide: true },
  { id: 'band_lateral_raise', name: 'Elevación lateral con banda', slot: 'hombro_lateral', category: 'accesorio', needs: ['bandas'], avoidIf: [], level: 1, muscles: { hombros: 1 }, equipment: 'banda elástica', note: 'Pisa la banda, sube hasta el hombro', query: 'resistance band lateral raise', noLoad: true, stable: true },
  { id: 'face_pull', name: 'Face pull', slot: 'hombro_posterior', category: 'accesorio', needs: ['polea'], avoidIf: [], level: 1, muscles: { hombros: 1, espalda: 0.5 }, equipment: 'polea con cuerda', note: 'Tira hacia la frente, codos altos', query: 'face pull technique', stable: true },
  { id: 'db_rear_delt_fly', name: 'Pájaro con mancuernas', slot: 'hombro_posterior', category: 'accesorio', needs: ['mancuernas'], avoidIf: [], level: 1, muscles: { hombros: 1, espalda: 0.5 }, equipment: 'mancuernas', note: 'Torso inclinado, brazos casi rectos', query: 'dumbbell rear delt fly', stable: true },
  { id: 'band_pull_apart', name: 'Apertura con banda', slot: 'hombro_posterior', category: 'accesorio', needs: ['bandas'], avoidIf: [], level: 1, muscles: { hombros: 1, espalda: 0.5 }, equipment: 'banda elástica', note: 'Brazos rectos, junta los omóplatos', query: 'band pull apart', noLoad: true, stable: true },
  { id: 'se_prone_yt', name: 'Y-T boca abajo', slot: 'hombro_posterior', category: 'accesorio', needs: [], avoidIf: [], level: 1, muscles: { hombros: 1, espalda: 0.5 }, equipment: 'peso corporal', note: 'Pulgares arriba, pausa de 2 s', query: 'prone Y T raise', stable: true },

  // Brazos
  { id: 'incline_db_curl', name: 'Curl inclinado', slot: 'biceps', category: 'accesorio', needs: ['mancuernas', 'banco'], avoidIf: [], level: 1, muscles: { biceps: 1 }, equipment: 'mancuernas y banco', note: 'Codos atrás, bíceps estirado abajo', query: 'incline dumbbell curl', stable: true },
  { id: 'db_curl', name: 'Curl con mancuernas', slot: 'biceps', category: 'accesorio', needs: ['mancuernas'], avoidIf: [], level: 1, muscles: { biceps: 1 }, equipment: 'mancuernas', note: 'Codos quietos a los lados', query: 'dumbbell curl technique', stable: true },
  { id: 'bayesian_curl', name: 'Curl bayesiano', slot: 'biceps', category: 'accesorio', needs: ['polea'], avoidIf: [], level: 1, muscles: { biceps: 1 }, equipment: 'polea', note: 'De espaldas a la polea, brazo atrás', query: 'bayesian cable curl', perSide: true, stable: true },
  { id: 'barbell_curl', name: 'Curl con barra', slot: 'biceps', category: 'accesorio', needs: ['barra'], avoidIf: ['muneca'], level: 1, muscles: { biceps: 1 }, equipment: 'barra', note: 'Codos quietos, sin balanceo', query: 'barbell curl technique', stable: true },
  { id: 'band_curl', name: 'Curl con banda', slot: 'biceps', category: 'accesorio', needs: ['bandas'], avoidIf: [], level: 1, muscles: { biceps: 1 }, equipment: 'banda elástica', note: 'Pisa la banda, codos quietos', query: 'resistance band curl', noLoad: true, stable: true },
  { id: 'se_towel_curl', name: 'Curl con toalla', slot: 'biceps', category: 'accesorio', needs: [], avoidIf: [], level: 1, muscles: { biceps: 1 }, equipment: 'toalla', note: 'Pisa la toalla y resiste con la otra pierna', query: 'towel bicep curl isometric' },
  { id: 'overhead_cable_ext', name: 'Extensión de tríceps sobre la cabeza', slot: 'triceps', category: 'accesorio', needs: ['polea'], avoidIf: ['hombro'], level: 1, muscles: { triceps: 1 }, equipment: 'polea', note: 'Codos quietos, estira atrás de la cabeza', query: 'overhead cable triceps extension', stable: true },
  { id: 'cable_pushdown', name: 'Extensión de tríceps en polea', slot: 'triceps', category: 'accesorio', needs: ['polea'], avoidIf: [], level: 1, muscles: { triceps: 1 }, equipment: 'polea', note: 'Codos pegados al cuerpo', query: 'triceps pushdown technique', stable: true },
  { id: 'db_overhead_ext', name: 'Extensión de tríceps con mancuerna', slot: 'triceps', category: 'accesorio', needs: ['mancuernas'], avoidIf: ['hombro'], level: 1, muscles: { triceps: 1 }, equipment: 'mancuerna', note: 'Con las dos manos, codos al frente', query: 'dumbbell overhead triceps extension', stable: true },
  { id: 'band_pushdown', name: 'Extensión de tríceps con banda', slot: 'triceps', category: 'accesorio', needs: ['bandas'], avoidIf: [], level: 1, muscles: { triceps: 1 }, equipment: 'banda elástica anclada arriba', note: 'Codos pegados al cuerpo', query: 'resistance band triceps pushdown', noLoad: true, stable: true },
  { id: 'se_chair_dip', name: 'Fondos en silla', slot: 'triceps', category: 'accesorio', needs: [], avoidIf: ['hombro', 'muneca'], level: 1, muscles: { triceps: 1, pecho: 0.5 }, equipment: 'silla firme o cama', note: 'Baja hasta 90° de codo', query: 'chair dips triceps' },
  { id: 'se_diamond_pushup', name: 'Flexiones cerradas', slot: 'triceps', category: 'accesorio', needs: [], avoidIf: ['muneca'], level: 1, muscles: { triceps: 1, pecho: 0.5 }, equipment: 'peso corporal', note: 'Manos bajo los hombros, codos pegados', query: 'close grip push up' },

  // Core
  { id: 'pallof_press', name: 'Press Pallof', slot: 'core', category: 'core', needs: ['polea'], avoidIf: [], level: 1, muscles: { core: 1 }, equipment: 'polea o banda', note: 'Resiste la rotación, pausa de 2 s', query: 'pallof press', perSide: true, stable: true },
  { id: 'band_pallof', name: 'Press Pallof con banda', slot: 'core', category: 'core', needs: ['bandas'], avoidIf: [], level: 1, muscles: { core: 1 }, equipment: 'banda elástica', note: 'Resiste la rotación, pausa de 2 s', query: 'band pallof press', perSide: true, noLoad: true, stable: true },
  { id: 'hanging_leg_raise', name: 'Elevación de piernas colgado', slot: 'core', category: 'core', needs: ['barra_fija'], avoidIf: ['lumbar'], level: 2, muscles: { core: 1 }, equipment: 'barra fija', note: 'Sin balanceo; rodillas dobladas si cuesta', query: 'hanging leg raise' },
  { id: 'dead_bug', name: 'Dead bug', slot: 'core', category: 'core', needs: [], avoidIf: [], level: 1, muscles: { core: 1 }, equipment: 'peso corporal', note: 'Zona lumbar pegada al piso', query: 'dead bug exercise', stable: true },
  { id: 'side_plank', name: 'Plancha lateral', slot: 'core', category: 'core', needs: [], avoidIf: ['hombro'], level: 1, muscles: { core: 1 }, equipment: 'peso corporal', note: 'Cuerpo en línea, cadera arriba', query: 'side plank', perSide: true, stable: true, seconds: [20, 40] },

  // Saltos (solo para rendir en un deporte)
  { id: 'box_jump', name: 'Salto al cajón', slot: 'salto', category: 'salto', needs: [], avoidIf: ['rodilla'], level: 1, muscles: {}, equipment: 'cajón firme', note: 'Cae suave y baja caminando', query: 'box jump technique' },
  { id: 'broad_jump', name: 'Salto largo', slot: 'salto', category: 'salto', needs: [], avoidIf: ['rodilla'], level: 1, muscles: {}, equipment: 'peso corporal', note: 'Máxima distancia, aterriza estable', query: 'standing broad jump' },

  // Calistenia: variantes por nivel
  { id: 'cossack_squat', name: 'Sentadilla cossack', slot: 'sentadilla', category: 'basico', needs: [], avoidIf: ['rodilla', 'aductores'], level: 2, muscles: LEGS, equipment: 'peso corporal', note: 'De lado a lado, talón en el piso', query: 'cossack squat technique', perSide: true, cali: true },
  { id: 'assisted_pistol', name: 'Sentadilla a una pierna con apoyo', slot: 'sentadilla', category: 'basico', needs: [], avoidIf: ['rodilla', 'tobillo'], level: 2, muscles: LEGS, equipment: 'un marco o una silla', note: 'Ayúdate con las manos solo para subir', query: 'assisted pistol squat', perSide: true, cali: true },
  { id: 'pistol_squat', name: 'Sentadilla a una pierna (pistol)', slot: 'sentadilla', category: 'basico', needs: [], avoidIf: ['rodilla', 'tobillo', 'lumbar'], level: 3, muscles: LEGS, equipment: 'peso corporal', note: 'Baja lento; si pierdes el equilibrio, vuelve al apoyo', query: 'pistol squat technique', perSide: true, cali: true },
  { id: 'single_leg_rdl', name: 'Peso muerto a una pierna sin peso', slot: 'bisagra', category: 'basico', needs: [], avoidIf: ['lumbar'], level: 2, muscles: HINGE, equipment: 'peso corporal', note: 'Cadera cuadrada, espalda larga', query: 'bodyweight single leg rdl', perSide: true, cali: true },
  { id: 'single_leg_hip_thrust', name: 'Hip thrust a una pierna', slot: 'bisagra', category: 'basico', needs: [], avoidIf: [], level: 3, muscles: { gluteos: 1, isquios: 0.5 }, equipment: 'sofá o banco', note: 'Pausa arriba, cadera nivelada', query: 'single leg hip thrust bodyweight', perSide: true, cali: true },
  { id: 'decline_pushup', name: 'Flexiones con pies elevados', slot: 'empuje_h', category: 'basico', needs: [], avoidIf: ['muneca', 'hombro'], level: 2, muscles: PUSH, equipment: 'silla o banco', note: 'Cuerpo en línea, codos a 45°', query: 'decline push up technique', cali: true },
  { id: 'ring_pushup', name: 'Flexiones en anillas', slot: 'empuje_h', category: 'basico', needs: ['anillas'], avoidIf: ['hombro'], level: 2, muscles: PUSH, equipment: 'anillas o TRX', note: 'Anillas pegadas al cuerpo al bajar', query: 'ring push up technique', noLoad: true, cali: true },
  { id: 'archer_pushup', name: 'Flexiones arquero', slot: 'empuje_h', category: 'basico', needs: [], avoidIf: ['muneca', 'hombro', 'codo'], level: 3, muscles: PUSH, equipment: 'peso corporal', note: 'Un brazo empuja y el otro acompaña estirado', query: 'archer push up technique', perSide: true, cali: true },
  { id: 'pseudo_planche_pushup', name: 'Flexiones con manos a la cadera', slot: 'empuje_h', category: 'basico', needs: [], avoidIf: ['muneca', 'hombro', 'codo'], level: 3, muscles: PUSH, equipment: 'peso corporal', note: 'Hombros por delante de las manos', query: 'pseudo planche push up', cali: true },
  { id: 'incline_pike_pushup', name: 'Flexiones pica con manos elevadas', slot: 'empuje_v', category: 'basico', needs: [], avoidIf: ['hombro', 'cuello'], level: 1, muscles: OHP, equipment: 'mesa firme o banco', note: 'Cadera alta; cuanto más alto el apoyo, más fácil', query: 'incline pike push up', cali: true },
  { id: 'elevated_pike_pushup', name: 'Flexiones pica con pies elevados', slot: 'empuje_v', category: 'basico', needs: [], avoidIf: ['hombro', 'muneca', 'cuello'], level: 3, muscles: OHP, equipment: 'silla o banco', note: 'Baja la cabeza adelante de las manos', query: 'elevated pike push up', cali: true },
  { id: 'wall_hspu', name: 'Flexiones en parada de manos con pared', slot: 'empuje_v', category: 'basico', needs: [], avoidIf: ['hombro', 'muneca', 'cuello'], level: 3, muscles: OHP, equipment: 'una pared libre', note: 'Baja con control hasta rozar un cojín', query: 'wall handstand push up technique', cali: true },
  { id: 'scap_pullup', name: 'Dominadas escapulares', slot: 'jalon_v', category: 'basico', needs: ['barra_fija'], avoidIf: ['hombro'], level: 1, muscles: { espalda: 1 }, equipment: 'barra fija', note: 'Brazos rectos: baja los hombros y suelta', query: 'scapular pull up technique', noLoad: true, cali: true },
  { id: 'archer_pullup', name: 'Dominadas arquero', slot: 'jalon_v', category: 'basico', needs: ['barra_fija'], avoidIf: ['hombro', 'codo'], level: 3, muscles: PULL, equipment: 'barra fija', note: 'Sube hacia una mano, el otro brazo estirado', query: 'archer pull up technique', perSide: true, noLoad: true, cali: true },
  { id: 'ring_row', name: 'Remo en anillas', slot: 'remo', category: 'basico', needs: ['anillas'], avoidIf: [], level: 1, muscles: PULL, equipment: 'anillas o TRX', note: 'Más fácil cuanto más de pie estés', query: 'ring row technique', noLoad: true, stable: true, cali: true },
  { id: 'elevated_inverted_row', name: 'Remo invertido con pies elevados', slot: 'remo', category: 'basico', needs: ['barra_fija'], avoidIf: [], level: 2, muscles: PULL, equipment: 'barra baja o mesa firme y silla', note: 'Pecho a la barra, cuerpo recto', query: 'feet elevated inverted row', noLoad: true, cali: true },
  { id: 'tuck_front_row', name: 'Remo colgado agrupado', slot: 'remo', category: 'basico', needs: ['barra_fija'], avoidIf: ['hombro', 'codo', 'lumbar'], level: 3, muscles: PULL, equipment: 'barra fija', note: 'Rodillas al pecho, espalda paralela al piso', query: 'tuck front lever row', noLoad: true, cali: true },
  { id: 'chinup', name: 'Dominadas supinas', slot: 'biceps', category: 'accesorio', needs: ['barra_fija'], avoidIf: ['codo', 'hombro'], level: 2, muscles: { biceps: 1, espalda: 0.5 }, equipment: 'barra fija', note: 'Palmas hacia ti, baja completo', query: 'chin up technique', noLoad: true, cali: true },
  { id: 'floor_triceps_ext', name: 'Extensión de tríceps en el piso', slot: 'triceps', category: 'accesorio', needs: [], avoidIf: ['codo', 'hombro'], level: 2, muscles: { triceps: 1 }, equipment: 'peso corporal', note: 'Antebrazos apoyados, estira los codos', query: 'bodyweight triceps extension floor', cali: true },
  { id: 'ring_dip', name: 'Fondos en anillas', slot: 'triceps', category: 'accesorio', needs: ['anillas'], avoidIf: ['hombro', 'codo', 'pecho'], level: 3, muscles: { triceps: 1, pecho: 0.5 }, equipment: 'anillas', note: 'Gira las anillas hacia afuera arriba', query: 'ring dip technique', noLoad: true, cali: true },
  { id: 'hollow_hold', name: 'Hollow hold', slot: 'core', category: 'core', needs: [], avoidIf: ['lumbar', 'cuello'], level: 1, muscles: { core: 1 }, equipment: 'peso corporal', note: 'Zona lumbar pegada al piso; dobla las rodillas si se despega', query: 'hollow body hold', seconds: [20, 40], cali: true },
  { id: 'toes_to_bar', name: 'Pies a la barra', slot: 'core', category: 'core', needs: ['barra_fija'], avoidIf: ['lumbar', 'hombro'], level: 3, muscles: { core: 1 }, equipment: 'barra fija', note: 'Sin balanceo, baja lento', query: 'strict toes to bar', noLoad: true, cali: true },

  // Habilidades de calistenia: un paso por nivel
  { id: 'skill_wall_walk', name: 'Parada de manos, pecho a la pared', slot: 'habilidad', category: 'core', needs: [], avoidIf: ['hombro', 'muneca', 'cuello'], level: 1, muscles: {}, equipment: 'una pared libre', note: 'Camina con los pies hasta donde te sientas bien; baja antes de cansarte', query: 'chest to wall handstand hold', skill: 'parada', seconds: [15, 30] },
  { id: 'skill_wall_handstand', name: 'Parada de manos con talones en la pared', slot: 'habilidad', category: 'core', needs: [], avoidIf: ['hombro', 'muneca', 'cuello'], level: 2, muscles: {}, equipment: 'una pared libre', note: 'Empuja el piso y despega un pie a la vez', query: 'wall handstand balance drill', skill: 'parada', seconds: [20, 40] },
  { id: 'skill_handstand', name: 'Parada de manos libre', slot: 'habilidad', category: 'core', needs: [], avoidIf: ['hombro', 'muneca', 'cuello'], level: 3, muscles: {}, equipment: 'espacio libre', note: 'Corrige con los dedos; sal de lado si caes', query: 'freestanding handstand practice', skill: 'parada', seconds: [10, 30] },
  { id: 'skill_tuck_lsit', name: 'L-sit con rodillas dobladas', slot: 'habilidad', category: 'core', needs: [], avoidIf: ['muneca', 'lumbar'], level: 1, muscles: { core: 1 }, equipment: 'piso, paralelas o dos sillas firmes', note: 'Brazos rectos, hombros abajo', query: 'tuck l sit progression', skill: 'lsit', seconds: [10, 20] },
  { id: 'skill_one_leg_lsit', name: 'L-sit con una pierna estirada', slot: 'habilidad', category: 'core', needs: [], avoidIf: ['muneca', 'lumbar'], level: 2, muscles: { core: 1 }, equipment: 'piso, paralelas o dos sillas firmes', note: 'Cambia de pierna a la mitad', query: 'one leg l sit progression', skill: 'lsit', seconds: [10, 20] },
  { id: 'skill_lsit', name: 'L-sit', slot: 'habilidad', category: 'core', needs: [], avoidIf: ['muneca', 'lumbar'], level: 3, muscles: { core: 1 }, equipment: 'piso o paralelas', note: 'Rodillas rectas, puntas al frente', query: 'l sit hold technique', skill: 'lsit', seconds: [10, 20] },
  { id: 'skill_tuck_hang', name: 'Colgado con rodillas al pecho', slot: 'habilidad', category: 'core', needs: ['barra_fija'], avoidIf: ['hombro', 'codo', 'lumbar'], level: 1, muscles: { core: 1 }, equipment: 'barra fija', note: 'Hombros activos, sin balanceo', query: 'tuck hang hold', skill: 'front', noLoad: true, seconds: [10, 20] },
  { id: 'skill_tuck_front', name: 'Front lever agrupado', slot: 'habilidad', category: 'core', needs: ['barra_fija'], avoidIf: ['hombro', 'codo', 'lumbar'], level: 2, muscles: { core: 1 }, equipment: 'barra fija', note: 'Brazos rectos, espalda paralela al piso', query: 'tuck front lever hold', skill: 'front', noLoad: true, seconds: [8, 15] },
  { id: 'skill_one_leg_front', name: 'Front lever con una pierna', slot: 'habilidad', category: 'core', needs: ['barra_fija'], avoidIf: ['hombro', 'codo', 'lumbar'], level: 3, muscles: { core: 1 }, equipment: 'barra fija', note: 'Una pierna estirada y la otra al pecho', query: 'one leg front lever hold', skill: 'front', noLoad: true, seconds: [5, 12] },
  { id: 'skill_scap_pull', name: 'Tirón de hombros colgado', slot: 'habilidad', category: 'core', needs: ['barra_fija'], avoidIf: ['hombro', 'codo'], level: 1, muscles: {}, equipment: 'barra fija', note: 'Brazos rectos; sube el pecho juntando los omóplatos', query: 'scapular pull progression muscle up', skill: 'muscleup', noLoad: true },
  { id: 'skill_high_pull', name: 'Dominadas explosivas al pecho', slot: 'habilidad', category: 'core', needs: ['barra_fija'], avoidIf: ['hombro', 'codo'], level: 2, muscles: {}, equipment: 'barra fija', note: 'Pocas y rápidas; para cuando pierdas velocidad', query: 'explosive high pull ups', skill: 'muscleup', noLoad: true },
  { id: 'skill_muscleup_neg', name: 'Muscle-up, bajada lenta', slot: 'habilidad', category: 'core', needs: ['barra_fija'], avoidIf: ['hombro', 'codo', 'pecho', 'muneca'], level: 3, muscles: {}, equipment: 'barra fija', note: 'Sube con un salto o apoyo y baja en 5 segundos', query: 'negative muscle up', skill: 'muscleup', noLoad: true },

  // Funcional: potencia al empezar, cargar y moverse al final
  { id: 'kb_swing', name: 'Swing con pesa rusa', slot: 'potencia', category: 'potencia', needs: ['kettlebell'], avoidIf: ['lumbar', 'isquios'], level: 1, muscles: { gluteos: 0.5, isquios: 0.5 }, equipment: 'pesa rusa', note: 'Empuja con la cadera, no con los brazos', query: 'kettlebell swing technique' },
  { id: 'db_snatch', name: 'Arranque con mancuerna', slot: 'potencia', category: 'potencia', needs: ['mancuernas'], avoidIf: ['lumbar', 'hombro'], level: 2, muscles: { gluteos: 0.5, hombros: 0.5 }, equipment: 'mancuerna', note: 'Pegada al cuerpo, recibe con el brazo recto', query: 'dumbbell snatch technique', perSide: true },
  { id: 'db_thruster', name: 'Sentadilla y press con mancuernas', slot: 'potencia', category: 'potencia', needs: ['mancuernas'], avoidIf: ['hombro', 'rodilla'], level: 1, muscles: { cuadriceps: 0.5, hombros: 0.5 }, equipment: 'mancuernas', note: 'Un solo movimiento, liviano', query: 'dumbbell thruster technique' },
  { id: 'step_burpee', name: 'Burpee sin salto', slot: 'potencia', category: 'potencia', needs: [], avoidIf: ['muneca', 'hombro', 'lumbar'], level: 1, muscles: { pecho: 0.5 }, equipment: 'peso corporal', note: 'Un pie a la vez, a tu ritmo', query: 'no jump burpee' },
  { id: 'fast_chair_stand', name: 'Levantarte rápido de una silla', slot: 'potencia', category: 'potencia', needs: [], avoidIf: ['rodilla'], level: 1, muscles: { cuadriceps: 0.5 }, equipment: 'silla firme', note: 'Sube rápido y siéntate lento', query: 'sit to stand power exercise', stable: true },
  { id: 'farmer_carry', name: 'Caminata de granjero', slot: 'carga', category: 'core', needs: ['mancuernas'], avoidIf: [], level: 1, muscles: { core: 0.5 }, equipment: 'mancuernas pesadas', note: 'Alto, pasos cortos, sin inclinarte', query: 'farmer carry technique', seconds: [30, 45] },
  { id: 'kb_suitcase_carry', name: 'Caminata con una pesa rusa', slot: 'carga', category: 'core', needs: ['kettlebell'], avoidIf: [], level: 1, muscles: { core: 1 }, equipment: 'pesa rusa', note: 'Cambia de mano a la mitad', query: 'suitcase carry technique', seconds: [30, 45] },
  { id: 'bear_crawl', name: 'Caminata de oso', slot: 'carga', category: 'core', needs: [], avoidIf: ['muneca', 'hombro', 'cuello'], level: 1, muscles: { core: 1 }, equipment: 'peso corporal', note: 'Rodillas cerca del piso, pasos cortos', query: 'bear crawl technique', seconds: [20, 30] },
  { id: 'high_knee_march', name: 'Marcha con rodillas altas', slot: 'carga', category: 'core', needs: [], avoidIf: [], level: 1, muscles: { core: 0.5 }, equipment: 'peso corporal', note: 'Tronco alto, sube el ritmo poco a poco', query: 'high knee march exercise', stable: true, seconds: [30, 45] },

  // Para sumar al final
  { id: 'easy_cardio', name: 'Cardio suave', slot: 'cardio', category: 'core', needs: [], avoidIf: [], level: 1, muscles: {}, equipment: 'caminar rápido, bici, elíptica o lo que tengas', note: 'A un ritmo en el que puedas hablar', query: 'zone 2 cardio beginner', stable: true, seconds: [600, 900] },
  { id: 'interval_cardio', name: 'Cardio por intervalos', slot: 'cardio', category: 'core', needs: [], avoidIf: ['rodilla', 'tobillo', 'pantorrilla', 'isquios'], level: 2, muscles: {}, equipment: 'bici, remo, trote o lo que tengas', note: '1 minuto fuerte y 1 suave, sin llegar al máximo', query: 'interval cardio 1 minute on off', seconds: [600, 900] },
  { id: 'bal_tandem', name: 'Equilibrio con un pie delante del otro', slot: 'equilibrio', category: 'core', needs: [], avoidIf: [], level: 1, muscles: {}, equipment: 'una pared o silla firme al lado', note: 'Ten el apoyo a la mano; cambia de pie a la mitad', query: 'tandem stance balance exercise', stable: true, seconds: [20, 30] },
  { id: 'bal_one_leg', name: 'Equilibrio en un pie', slot: 'equilibrio', category: 'core', needs: [], avoidIf: ['tobillo', 'cadera', 'rodilla'], level: 1, muscles: {}, equipment: 'una pared o silla firme al lado', note: 'Apoya un dedo si lo necesitas', query: 'single leg stance balance exercise', stable: true, perSide: true, seconds: [15, 30] },
  { id: 'bal_walk', name: 'Caminar en línea, talón con punta', slot: 'equilibrio', category: 'core', needs: [], avoidIf: [], level: 1, muscles: {}, equipment: 'un pasillo con pared al lado', note: 'Paso a paso, mirando al frente', query: 'heel to toe walk balance exercise', stable: true, seconds: [20, 40] },
  { id: 'mob_hips', name: 'Movilidad de cadera 90/90', slot: 'movilidad', category: 'core', needs: [], avoidIf: ['cadera', 'rodilla'], level: 1, muscles: {}, equipment: 'piso', note: 'Gira de un lado a otro, sin forzar', query: '90 90 hip switch', seconds: [30, 45] },
  { id: 'mob_ankle', name: 'Movilidad de tobillo en la pared', slot: 'movilidad', category: 'core', needs: [], avoidIf: [], level: 1, muscles: {}, equipment: 'una pared', note: 'Rodilla hacia la pared, talón en el piso', query: 'ankle dorsiflexion wall mobility', perSide: true, seconds: [30, 45] },
  { id: 'mob_thoracic', name: 'Rotación de espalda acostado de lado', slot: 'movilidad', category: 'core', needs: [], avoidIf: [], level: 1, muscles: {}, equipment: 'piso', note: 'Abre el brazo y síguelo con la mirada', query: 'side lying thoracic rotation', perSide: true, seconds: [30, 45] },
  { id: 'mob_shoulders', name: 'Movilidad de hombros en la pared', slot: 'movilidad', category: 'core', needs: [], avoidIf: ['hombro'], level: 1, muscles: {}, equipment: 'una pared', note: 'Desliza los brazos hacia arriba sin arquear la espalda', query: 'wall slides shoulder mobility', seconds: [30, 45] },

  // Trabajo suave para volver a una zona
  { id: 're_shoulder_er', name: 'Rotación externa acostado de lado', slot: 'recuperacion', category: 'core', needs: [], avoidIf: [], level: 1, muscles: {}, equipment: 'botella pequeña o sin peso', note: 'Codo pegado al cuerpo', query: 'side lying external rotation', area: 'hombro', stable: true, perSide: true },
  { id: 're_shoulder_slide', name: 'Deslizar los brazos por la pared', slot: 'recuperacion', category: 'core', needs: [], avoidIf: [], level: 1, muscles: {}, equipment: 'una pared', note: 'Solo hasta donde sea cómodo', query: 'wall slides shoulder', area: 'hombro', stable: true },
  { id: 're_elbow_wrist_ext', name: 'Bajar la muñeca lento', slot: 'recuperacion', category: 'core', needs: [], avoidIf: [], level: 1, muscles: {}, equipment: 'botella pequeña o sin peso', note: 'Antebrazo apoyado; sube con ayuda y baja en 4 segundos', query: 'eccentric wrist extension', area: 'codo', stable: true, perSide: true },
  { id: 're_elbow_rotation', name: 'Girar el antebrazo', slot: 'recuperacion', category: 'core', needs: [], avoidIf: [], level: 1, muscles: {}, equipment: 'botella pequeña o sin peso', note: 'Codo doblado al costado', query: 'forearm pronation supination', area: 'codo', stable: true, perSide: true },
  { id: 're_wrist_flex', name: 'Doblar y estirar la muñeca', slot: 'recuperacion', category: 'core', needs: [], avoidIf: [], level: 1, muscles: {}, equipment: 'sin peso', note: 'Lento, sin forzar el final', query: 'wrist flexion extension mobility', area: 'muneca', stable: true, perSide: true },
  { id: 're_wrist_grip', name: 'Apretar una toalla', slot: 'recuperacion', category: 'core', needs: [], avoidIf: [], level: 1, muscles: {}, equipment: 'toalla enrollada', note: 'Aprieta 5 segundos y suelta', query: 'towel grip squeeze', area: 'muneca', stable: true, perSide: true },
  { id: 're_neck_chin', name: 'Llevar el mentón atrás', slot: 'recuperacion', category: 'core', needs: [], avoidIf: [], level: 1, muscles: {}, equipment: 'sin equipo', note: 'Como haciendo papada, sin bajar la cabeza', query: 'chin tuck exercise', area: 'cuello', stable: true },
  { id: 're_neck_iso', name: 'Empuje suave de cabeza con la mano', slot: 'recuperacion', category: 'core', needs: [], avoidIf: [], level: 1, muscles: {}, equipment: 'sin equipo', note: 'La cabeza no se mueve; empuja muy poco, 5 segundos', query: 'isometric neck exercise gentle', area: 'cuello', stable: true, perSide: true },
  { id: 're_back_birddog', name: 'Bird dog', slot: 'recuperacion', category: 'core', needs: [], avoidIf: [], level: 1, muscles: {}, equipment: 'piso', note: 'Brazo y pierna contrarios, espalda quieta', query: 'bird dog exercise', area: 'lumbar', stable: true, perSide: true },
  { id: 're_back_bridge', name: 'Puente de glúteo corto', slot: 'recuperacion', category: 'core', needs: [], avoidIf: [], level: 1, muscles: {}, equipment: 'piso', note: 'Sube solo hasta donde no moleste', query: 'glute bridge gentle', area: 'lumbar', stable: true },
  { id: 're_hip_clam', name: 'Almeja', slot: 'recuperacion', category: 'core', needs: [], avoidIf: [], level: 1, muscles: {}, equipment: 'piso', note: 'Pies juntos, abre la rodilla sin girar la cadera', query: 'clamshell exercise', area: 'cadera', stable: true, perSide: true },
  { id: 're_hip_abduction', name: 'Subir la pierna acostado de lado', slot: 'recuperacion', category: 'core', needs: [], avoidIf: [], level: 1, muscles: {}, equipment: 'piso', note: 'Pierna recta, sube poco', query: 'side lying hip abduction', area: 'cadera', stable: true, perSide: true },
  { id: 're_knee_slr', name: 'Elevación de pierna recta', slot: 'recuperacion', category: 'core', needs: [], avoidIf: [], level: 1, muscles: {}, equipment: 'piso', note: 'Aprieta el muslo antes de subir', query: 'straight leg raise exercise', area: 'rodilla', stable: true, perSide: true },
  { id: 're_knee_sit', name: 'Sentarte y pararte de una silla alta', slot: 'recuperacion', category: 'core', needs: [], avoidIf: [], level: 1, muscles: {}, equipment: 'silla firme', note: 'Baja lento; más alta es más fácil', query: 'sit to stand exercise', area: 'rodilla', stable: true },
  { id: 're_ankle_balance', name: 'Equilibrio en un pie', slot: 'recuperacion', category: 'core', needs: [], avoidIf: [], level: 1, muscles: {}, equipment: 'cerca de una pared', note: 'Apóyate con un dedo si lo necesitas', query: 'single leg balance ankle', area: 'tobillo', stable: true, perSide: true, seconds: [20, 40] },
  { id: 're_ankle_raise', name: 'Subir los talones con apoyo', slot: 'recuperacion', category: 'core', needs: [], avoidIf: [], level: 1, muscles: {}, equipment: 'cerca de una pared', note: 'Con los dos pies, sube y baja lento', query: 'double leg calf raise support', area: 'tobillo', stable: true },
  { id: 're_ham_bridge', name: 'Puente con talones lejos', slot: 'recuperacion', category: 'core', needs: [], avoidIf: [], level: 1, muscles: {}, equipment: 'piso', note: 'Rodillas a medio doblar, sube poco', query: 'long lever bridge hamstring', area: 'isquios', stable: true },
  { id: 're_ham_heel', name: 'Clavar los talones en el piso', slot: 'recuperacion', category: 'core', needs: [], avoidIf: [], level: 1, muscles: {}, equipment: 'piso', note: 'Acostado, empuja los talones 5 segundos', query: 'hamstring isometric heel dig', area: 'isquios', stable: true },
  { id: 're_quad_set', name: 'Apretar el muslo', slot: 'recuperacion', category: 'core', needs: [], avoidIf: [], level: 1, muscles: {}, equipment: 'toalla bajo la rodilla', note: 'Aprieta 5 segundos y suelta', query: 'quad set exercise', area: 'cuadriceps', stable: true, perSide: true },
  { id: 're_quad_slr', name: 'Subir la pierna estirada', slot: 'recuperacion', category: 'core', needs: [], avoidIf: [], level: 1, muscles: {}, equipment: 'piso', note: 'Rodilla recta, sin tirones', query: 'straight leg raise quad', area: 'cuadriceps', stable: true, perSide: true },
  { id: 're_calf_seated', name: 'Subir los talones sentado', slot: 'recuperacion', category: 'core', needs: [], avoidIf: [], level: 1, muscles: {}, equipment: 'silla', note: 'Sube y baja lento', query: 'seated calf raise bodyweight', area: 'pantorrilla', stable: true },
  { id: 're_calf_double', name: 'Subir los talones de pie con apoyo', slot: 'recuperacion', category: 'core', needs: [], avoidIf: [], level: 1, muscles: {}, equipment: 'cerca de una pared', note: 'Con los dos pies; pasa peso poco a poco', query: 'double leg calf raise', area: 'pantorrilla', stable: true },
  { id: 're_add_squeeze', name: 'Apretar un cojín entre las rodillas', slot: 'recuperacion', category: 'core', needs: [], avoidIf: [], level: 1, muscles: {}, equipment: 'cojín', note: 'Aprieta 5 segundos, sin dolor', query: 'adductor squeeze ball', area: 'aductores', stable: true },
  { id: 're_add_side', name: 'Subir la pierna de abajo, de lado', slot: 'recuperacion', category: 'core', needs: [], avoidIf: [], level: 1, muscles: {}, equipment: 'piso', note: 'Pierna de abajo recta, sube poco', query: 'side lying hip adduction', area: 'aductores', stable: true, perSide: true },
  { id: 're_chest_wall', name: 'Flexiones en la pared', slot: 'recuperacion', category: 'core', needs: [], avoidIf: [], level: 1, muscles: {}, equipment: 'una pared', note: 'Baja lento, rango cómodo', query: 'wall push up', area: 'pecho', stable: true },
  { id: 're_chest_press', name: 'Apretar las palmas al frente', slot: 'recuperacion', category: 'core', needs: [], avoidIf: [], level: 1, muscles: {}, equipment: 'sin equipo', note: 'Aprieta 5 segundos y suelta', query: 'isometric palm press chest', area: 'pecho', stable: true },
  { id: 're_biceps_iso', name: 'Empujar la mano contra la otra', slot: 'recuperacion', category: 'core', needs: [], avoidIf: [], level: 1, muscles: {}, equipment: 'sin equipo', note: 'Codo a 90°, 5 segundos sin mover', query: 'isometric biceps hold', area: 'biceps', stable: true, perSide: true },
  { id: 're_biceps_light', name: 'Doblar el codo sin peso', slot: 'recuperacion', category: 'core', needs: [], avoidIf: [], level: 1, muscles: {}, equipment: 'sin peso o botella pequeña', note: 'Lento, sobre todo al bajar', query: 'light biceps curl rehab', area: 'biceps', stable: true, perSide: true },
];

/**
 * Movements that ask the most of an area, beyond what each entry says in `avoidIf`. Rules, so a new
 * exercise is covered without listing it. The easy work of `recuperacion` is never taken out.
 */
const STRAIN: Partial<Record<Area, (e: CatalogEntry) => boolean>> = {
  codo: (e) =>
    /skull|dip|close|barbell_curl/.test(e.id) || (e.slot === 'triceps' && !e.stable && !e.needs.length),
  cuello: (e) => e.slot === 'empuje_v' && e.id !== 'landmine_press',
  cadera: (e) =>
    e.slot === 'salto' || (e.slot === 'sentadilla' && e.level > 1) || e.id === 'bulgarian_split_squat',
  rodilla: (e) => e.slot === 'salto',
  tobillo: (e) => e.slot === 'salto' || e.id === 'se_calf',
  isquios: (e) =>
    e.slot === 'salto' || e.id === 'nordic_curl' || (e.slot === 'bisagra' && (e.muscles.isquios ?? 0) >= 1),
  cuadriceps: (e) =>
    e.slot === 'salto' || (e.slot === 'sentadilla' && e.level > 1) || e.id === 'bulgarian_split_squat',
  pantorrilla: (e) => e.slot === 'salto' || e.id === 'se_calf',
  aductores: (e) =>
    e.slot === 'salto' || e.id === 'bulgarian_split_squat' || (e.slot === 'sentadilla' && e.level > 1),
  pecho: (e) => /^(bench_press|smith_bench_press|dips|pec_deck|se_chair_dip)$/.test(e.id),
  biceps: (e) => e.slot === 'biceps' && e.level > 1,
};
export const strains = (e: CatalogEntry, area: Area) => e.avoidIf.includes(area) || !!STRAIN[area]?.(e);

/** Muscles that train easier while the person gets back to an area. */
export const AREA_MUSCLES: Record<Area, string[]> = {
  hombro: ['hombros', 'pecho'],
  codo: ['biceps', 'triceps'],
  muneca: ['biceps', 'triceps'],
  cuello: ['hombros'],
  lumbar: ['espalda', 'isquios'],
  cadera: ['gluteos', 'cuadriceps'],
  rodilla: ['cuadriceps'],
  tobillo: ['pantorrillas'],
  isquios: ['isquios'],
  cuadriceps: ['cuadriceps'],
  pantorrilla: ['pantorrillas'],
  aductores: ['aductores', 'cuadriceps'],
  pecho: ['pecho'],
  biceps: ['biceps'],
};

/* ---------- Machines and exercises of the person ---------- */

/** What the person can say a machine does, in plain words. */
export const OWN_SLOTS: { slot: Slot; label: string }[] = [
  { slot: 'sentadilla', label: 'Empujar con las dos piernas' },
  { slot: 'una_pierna', label: 'Empujar con una pierna' },
  { slot: 'cuadriceps', label: 'Estirar la rodilla' },
  { slot: 'isquios', label: 'Doblar la rodilla' },
  { slot: 'bisagra', label: 'Glúteo: llevar la cadera al frente' },
  { slot: 'pantorrilla', label: 'Subir los talones' },
  { slot: 'empuje_h', label: 'Pecho: empujar al frente' },
  { slot: 'empuje_v', label: 'Hombro: empujar arriba' },
  { slot: 'jalon_v', label: 'Espalda: jalar hacia abajo' },
  { slot: 'remo', label: 'Espalda: jalar hacia ti' },
  { slot: 'hombro_lateral', label: 'Hombro: abrir los brazos a los lados' },
  { slot: 'hombro_posterior', label: 'Hombro: abrir los brazos hacia atrás' },
  { slot: 'biceps', label: 'Bíceps: doblar el codo' },
  { slot: 'triceps', label: 'Tríceps: estirar el codo' },
  { slot: 'core', label: 'Abdomen' },
  { slot: 'recuperacion', label: 'Recuperación: me lo mandó un profesional' },
];

const OWN_MUSCLES: Partial<Record<Slot, Record<string, number>>> = {
  sentadilla: LEGS,
  una_pierna: LEGS,
  cuadriceps: { cuadriceps: 1 },
  isquios: { isquios: 1 },
  bisagra: { gluteos: 1, isquios: 0.5 },
  pantorrilla: { pantorrillas: 1 },
  empuje_h: PUSH,
  empuje_v: OHP,
  jalon_v: PULL,
  remo: PULL,
  hombro_lateral: { hombros: 1 },
  hombro_posterior: { hombros: 1, espalda: 0.5 },
  biceps: { biceps: 1 },
  triceps: { triceps: 1 },
  core: { core: 1 },
};
const BIG: Slot[] = ['sentadilla', 'bisagra', 'empuje_h', 'empuje_v', 'jalon_v', 'remo'];

export interface OwnExercise {
  id: string;
  name: string;
  slot: string;
  /** Has a weight to write down. */
  kg: boolean;
  /** Taken out of the list. The name stays for what was already trained with it. */
  hidden?: boolean;
}

export const OWN = 'mia-';

/** An id nobody else has in this list, readable in an export. */
export function ownId(name: string, taken: readonly OwnExercise[]): string {
  const base =
    OWN +
    (name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 30) || 'maquina');
  let id = base;
  for (let n = 2; taken.some((m) => m.id === id); n++) id = `${base}-${n}`;
  return id;
}

export function ownEntry(m: OwnExercise): CatalogEntry {
  const slot = (OWN_SLOTS.find((s) => s.slot === m.slot)?.slot ?? 'core') as Slot;
  const big = BIG.includes(slot);
  return {
    id: m.id,
    name: m.name,
    slot,
    category: big ? 'basico' : slot === 'core' || slot === 'recuperacion' ? 'core' : 'accesorio',
    needs: [],
    avoidIf: [],
    level: 1,
    muscles: OWN_MUSCLES[slot] ?? {},
    equipment: m.kg ? 'tu máquina' : 'tu ejercicio',
    note: slot === 'recuperacion' ? 'Como te lo indicó tu profesional' : 'La agregaste tú',
    query: `${m.name} técnica`,
    stable: true,
    own: true,
    ...(m.kg ? (big ? { e1rm: true } : {}) : { noLoad: true }),
  };
}

export const CATALOG_BY_ID: Record<string, CatalogEntry> = Object.fromEntries(CATALOG.map((e) => [e.id, e]));

/** Common machines, as in most commercial gyms. */
const MACHINES: Equipment[] = [
  'jalon',
  'remo_maq',
  'pecho_maq',
  'contractora',
  'hombro_maq',
  'smith',
  'prensa',
  'extension',
  'femoral',
  'talones_maq',
];

/** What each answer to "¿Dónde entrenas?" includes. */
export const EQUIPMENT_SETS: Record<string, Equipment[]> = {
  gimnasio: ['barra', 'rack', 'mancuernas', 'banco', 'polea', ...MACHINES, 'barra_fija', 'paralelas'],
  basico: ['barra', 'rack', 'mancuernas', 'banco', 'barra_fija'],
  casa: ['mancuernas'],
  parque: ['barra_fija', 'paralelas'],
  nada: [],
};

export const EQUIPMENT_NAMES: Record<Equipment, string> = {
  barra: 'Barra y discos',
  rack: 'Rack o soporte',
  mancuernas: 'Mancuernas',
  kettlebell: 'Pesa rusa',
  banco: 'Banco',
  polea: 'Polea ajustable',
  jalon: 'Jalón al pecho',
  remo_maq: 'Remo sentado',
  pecho_maq: 'Press de pecho',
  contractora: 'Contractora',
  hombro_maq: 'Press de hombro',
  smith: 'Smith',
  prensa: 'Prensa de piernas',
  extension: 'Extensión de cuádriceps',
  femoral: 'Curl femoral',
  gluteo_maq: 'Hip thrust',
  talones_maq: 'Talones de pie',
  barra_fija: 'Barra de dominadas',
  paralelas: 'Paralelas',
  anillas: 'Anillas o TRX',
  bandas: 'Bandas elásticas',
};

/** How "Elijo lo que tengo" shows them. */
export const EQUIPMENT_GROUPS: { name: string; items: Equipment[] }[] = [
  { name: 'Pesas', items: ['mancuernas', 'barra', 'rack', 'banco', 'kettlebell'] },
  {
    name: 'Poleas y máquinas',
    items: [
      'polea',
      'jalon',
      'remo_maq',
      'pecho_maq',
      'contractora',
      'hombro_maq',
      'prensa',
      'extension',
      'femoral',
      'gluteo_maq',
      'talones_maq',
      'smith',
    ],
  },
  { name: 'Para colgarse y casa', items: ['barra_fija', 'paralelas', 'anillas', 'bandas'] },
];

/** Answers saved by 0.23.0 had one "machines" box, and the rack went with the bar. */
export function equipmentFromStored(list: readonly string[]): Equipment[] {
  const out = new Set<Equipment>();
  for (const x of list) {
    if (x === 'maquinas')
      MACHINES.filter((m) => m !== 'jalon' && m !== 'remo_maq').forEach((m) => out.add(m));
    else if ((EQUIPMENT as readonly string[]).includes(x)) out.add(x as Equipment);
  }
  if (list.includes('maquinas') && out.has('polea')) out.add('jalon').add('remo_maq');
  return [...out];
}

const yt = (q: string) =>
  `https://www.youtube.com/results?search_query=${q.trim().split(/\s+/).map(encodeURIComponent).join('+')}`;

const REST: Record<Exercise['category'], string> = {
  basico: '2-3 min',
  accesorio: '60-90 s',
  core: '60 s',
  salto: '90 s',
  potencia: '2 min',
};

/** The entry as an `Exercise` of `forja.program/1`. */
export function toExercise(e: CatalogEntry): Exercise {
  return {
    id: e.id,
    name: e.name,
    pattern: SLOT_NAMES[e.slot],
    category: e.category,
    equipment: e.equipment,
    query: e.query,
    rest: REST[e.category],
    note: e.note,
    muscles: e.muscles,
    ...(e.e1rm ? { e1rm: true } : {}),
    ...(e.bodyweightLoad ? { bodyweightLoad: true } : {}),
    videoUrl: yt(e.query),
  };
}

export const SLOT_NAMES: Record<Slot, string> = {
  sentadilla: 'Sentadilla',
  bisagra: 'Bisagra de cadera',
  una_pierna: 'Una pierna',
  cuadriceps: 'Cuádriceps',
  isquios: 'Isquios',
  pantorrilla: 'Pantorrilla',
  empuje_h: 'Empuje horizontal',
  empuje_v: 'Empuje vertical',
  jalon_v: 'Jalón vertical',
  remo: 'Remo',
  hombro_lateral: 'Hombro',
  hombro_posterior: 'Hombro posterior',
  biceps: 'Bíceps',
  triceps: 'Tríceps',
  core: 'Core',
  salto: 'Salto',
  potencia: 'Potencia',
  carga: 'Cargar y moverse',
  habilidad: 'Habilidad',
  recuperacion: 'Recuperación',
  movilidad: 'Movilidad',
  equilibrio: 'Equilibrio',
  cardio: 'Cardio',
};
