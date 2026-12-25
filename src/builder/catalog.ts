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
  'bandas',
] as const;
export type Equipment = (typeof EQUIPMENT)[number];

/** Areas from the "¿Algo que evitar?" question. They only remove or swap exercises. */
export type Area = 'hombro' | 'rodilla' | 'lumbar' | 'muneca';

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
  | 'salto';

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
  { id: 'side_plank', name: 'Plancha lateral', slot: 'core', category: 'core', needs: [], avoidIf: ['hombro'], level: 1, muscles: { core: 1 }, equipment: 'peso corporal', note: 'Cuerpo en línea, cadera arriba', query: 'side plank', perSide: true, stable: true },

  // Saltos (solo para rendir en un deporte)
  { id: 'box_jump', name: 'Salto al cajón', slot: 'salto', category: 'salto', needs: [], avoidIf: ['rodilla'], level: 1, muscles: {}, equipment: 'cajón firme', note: 'Cae suave y baja caminando', query: 'box jump technique' },
  { id: 'broad_jump', name: 'Salto largo', slot: 'salto', category: 'salto', needs: [], avoidIf: ['rodilla'], level: 1, muscles: {}, equipment: 'peso corporal', note: 'Máxima distancia, aterriza estable', query: 'standing broad jump' },
];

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
  { name: 'Para colgarse y casa', items: ['barra_fija', 'paralelas', 'bandas'] },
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

const yt = (q: string) => `https://www.youtube.com/results?search_query=${q.trim().split(/\s+/).join('+')}`;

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
};
