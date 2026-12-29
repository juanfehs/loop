import { z } from 'zod';
import { AREAS, EQUIPMENT, equipmentFromStored, SKILLS } from './catalog';

export { AREAS, SKILLS };

/** What the person answers in "Crear mi rutina". Everything optional has a safe default. */

export const GOALS = [
  'musculo',
  'fuerza',
  'ambas',
  'grasa',
  'resistencia',
  'salud',
  'movilidad',
  'deporte',
] as const;
/** Only the groups that change the plan. Without an answer, the plan is the one for adults. */
export const AGES = ['joven', 'adulto', 'mayor'] as const;
/** Less or more work than what Loop proposes. */
export const DOSES = [-1, 0, 1] as const;
export const LEVELS = [1, 2, 3] as const;
export const MINUTES = [20, 30, 45, 60, 75] as const;
export const PLACES = ['gimnasio', 'basico', 'casa', 'parque', 'nada', 'elegir'] as const;
/** The kind of training. Decides the exercises and the shape of each day; the goal, the dose. */
export const STYLES = ['pesas', 'calistenia', 'funcional', 'suave'] as const;
export const EXTRAS = ['cardio', 'movilidad'] as const;
/** Why the person wants to train. Shown back to them; it never changes the plan. */
export const WHYS = ['energia', 'mente', 'salud', 'fuerte', 'verme', 'habito', 'deporte', 'mios'] as const;
/** What made them stop before. Each one brings a tip, and tiredness also fewer sets. */
export const STOPS = [
  'tiempo',
  'aburrimiento',
  'cansancio',
  'perdido',
  'resultados',
  'olvido',
  'dolor',
] as const;
export const PRIORITIES = ['pecho', 'espalda', 'hombros', 'brazos', 'piernas', 'gluteos'] as const;
/**
 * Health questions. They follow the topics of the PAR-Q+ (Warburton et al., 2011), in Loop's own
 * words. A "yes" never blocks: it makes the plan gentler and asks the person to talk to a
 * professional first. Loop does not diagnose anything.
 */
export const HEALTH_QUESTIONS = [
  { id: 'corazon', text: '¿Un médico te ha dicho que tienes una condición del corazón o presión alta?' },
  { id: 'pecho', text: '¿Sientes dolor en el pecho en reposo, en tu día a día o al hacer ejercicio?' },
  { id: 'mareo', text: '¿En el último año te has desmayado o perdido el equilibrio por mareo?' },
  { id: 'cronica', text: '¿Tienes otra condición crónica diagnosticada, o tomas medicamentos para una?' },
  {
    id: 'articular',
    text: '¿Tienes un problema de huesos, articulaciones o músculos que empeora con la actividad?',
  },
  { id: 'supervision', text: '¿Te han dicho que solo hagas ejercicio con supervisión médica?' },
  { id: 'embarazo', text: '¿Estás embarazada o tuviste un bebé hace menos de 6 meses?' },
] as const;

export type HealthId = (typeof HEALTH_QUESTIONS)[number]['id'];

/** Answers that ask to see a doctor before training, not only a gentler plan. */
export const SEE_DOCTOR_FIRST: HealthId[] = ['pecho', 'mareo', 'supervision'];

export const answersSchema = z.object({
  goal: z.enum(GOALS),
  level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  age: z.enum(AGES).optional(),
  /** ISO weekdays, 1 = Monday. One to six. */
  weekdays: z.array(z.number().int().min(1).max(7)).min(1).max(6),
  minutes: z.union([z.literal(20), z.literal(30), z.literal(45), z.literal(60), z.literal(75)]),
  place: z.enum(PLACES),
  /** Only with place = "elegir". */
  equipment: z.array(z.enum(EQUIPMENT)).default([]),
  sport: z.object({ name: z.string().max(40), weekdays: z.array(z.number().int().min(1).max(7)) }).optional(),
  /** Any other sport they do, on top of the first one. */
  moreSports: z
    .array(z.object({ name: z.string().max(40), weekdays: z.array(z.number().int().min(1).max(7)) }))
    .max(5)
    .default([]),
  style: z.enum(STYLES).default('pesas'),
  /** Only with style = "calistenia". */
  skill: z.enum(SKILLS).optional(),
  extras: z.array(z.enum(EXTRAS)).default([]),
  dose: z.union([z.literal(-1), z.literal(0), z.literal(1)]).default(0),
  avoid: z.array(z.enum(AREAS)).default([]),
  /** Areas they are getting back to after an injury. They count as `avoid` too. */
  recover: z.array(z.enum(AREAS)).default([]),
  /** A professional saw it and said they can move it. Without that, the area only rests. */
  cleared: z.boolean().default(false),
  /** Ids of their own machines and exercises to count on. */
  own: z.array(z.string()).default([]),
  why: z.array(z.enum(WHYS)).default([]),
  whyText: z.string().max(120).default(''),
  stops: z.array(z.enum(STOPS)).default([]),
  /** Names of the days, in the order the person wants them. */
  dayOrder: z.array(z.string()).default([]),
  /** Day name → its exercises, in the order the person wants them. */
  order: z.record(z.array(z.string())).default({}),
  priority: z.enum(PRIORITIES).optional(),
  /** Only for the protein goal. Without it, no goal is shown. */
  weightKg: z.number().min(30).max(250).optional(),
  /** Exercises the person changed for another one in the preview: chosen by Loop → chosen by them. */
  swaps: z.record(z.string()).default({}),
  health: z.array(z.enum(HEALTH_QUESTIONS.map((q) => q.id) as [HealthId, ...HealthId[]])).default([]),
});

export type Answers = z.infer<typeof answersSchema>;
/** What the screens pass: fields with a default may be missing. */
export type AnswersInput = z.input<typeof answersSchema>;

/** The answers kept with a routine, to start the next one from them. Null if they cannot be read. */
export function storedAnswers(raw: Record<string, unknown> | undefined): Answers | null {
  if (!raw) return null;
  const equipment = Array.isArray(raw.equipment) ? equipmentFromStored(raw.equipment.map(String)) : [];
  const r = answersSchema.safeParse({ ...raw, equipment, health: [] });
  return r.success ? r.data : null;
}

export const GOAL_NAMES: Record<Answers['goal'], string> = {
  musculo: 'Ganar músculo',
  fuerza: 'Ganar fuerza',
  ambas: 'Músculo y fuerza',
  grasa: 'Bajar grasa',
  resistencia: 'Mejorar mi resistencia',
  salud: 'Estar en forma y con salud',
  movilidad: 'Moverme mejor',
  deporte: 'Rendir en mi deporte',
};

export const AGE_NAMES: Record<NonNullable<Answers['age']>, string> = {
  joven: '13 a 17',
  adulto: '18 a 64',
  mayor: '65 o más',
};

export const DOSE_NAMES: Record<Answers['dose'], string> = {
  [-1]: 'Menos',
  0: 'Recomendado',
  1: 'Más',
};

export const LEVEL_NAMES: Record<Answers['level'], string> = {
  1: 'Empiezo o volví hace poco',
  2: 'Entre 6 meses y 2 años',
  3: 'Más de 2 años',
};

export const PLACE_NAMES: Record<Answers['place'], string> = {
  gimnasio: 'Gimnasio completo',
  basico: 'Gimnasio básico (barras, mancuernas y banco)',
  casa: 'Casa con mancuernas',
  parque: 'Parque con barras',
  nada: 'Sin equipo',
  elegir: 'Elijo lo que tengo',
};

export const AREA_NAMES: Record<Answers['avoid'][number], string> = {
  hombro: 'Hombro',
  codo: 'Codo',
  muneca: 'Muñeca',
  cuello: 'Cuello',
  lumbar: 'Zona lumbar',
  cadera: 'Cadera',
  rodilla: 'Rodilla',
  tobillo: 'Tobillo',
  isquios: 'Isquios',
  cuadriceps: 'Cuádriceps',
  pantorrilla: 'Pantorrilla',
  aductores: 'Aductores',
  pecho: 'Pecho',
  biceps: 'Bíceps',
};

export const PRIORITY_NAMES: Record<NonNullable<Answers['priority']>, string> = {
  pecho: 'Pecho',
  espalda: 'Espalda',
  hombros: 'Hombros',
  brazos: 'Brazos',
  piernas: 'Piernas',
  gluteos: 'Glúteos',
};

export const STYLE_NAMES: Record<Answers['style'], string> = {
  pesas: 'Pesas y máquinas',
  calistenia: 'Calistenia',
  funcional: 'Funcional',
  suave: 'Suave y movilidad',
};

export const EXTRA_NAMES: Record<Answers['extras'][number], string> = {
  cardio: 'Cardio',
  movilidad: 'Movilidad',
};

export const SKILL_NAMES: Record<NonNullable<Answers['skill']>, string> = {
  parada: 'Parada de manos',
  lsit: 'L-sit',
  front: 'Front lever',
  muscleup: 'Muscle-up',
};

export const WHY_NAMES: Record<Answers['why'][number], string> = {
  energia: 'Tener más energía',
  mente: 'Despejar la mente',
  salud: 'Cuidar mi salud',
  fuerte: 'Sentirme fuerte',
  verme: 'Verme como quiero',
  habito: 'Crear un hábito',
  deporte: 'Rendir en mi deporte',
  mios: 'Estar bien para los míos',
};

export const STOP_NAMES: Record<Answers['stops'][number], string> = {
  tiempo: 'Falta de tiempo',
  aburrimiento: 'Me aburría',
  cansancio: 'Terminaba sin energía',
  perdido: 'No sabía qué hacer',
  resultados: 'No veía resultados',
  olvido: 'Se me iba pasando',
  dolor: 'Dolor o una lesión',
};

/** "Sentirme fuerte y crear un hábito", or their own words when they wrote some. */
export function whyLine(m: { why?: readonly string[]; whyText?: string } | undefined): string {
  if (m?.whyText?.trim()) return m.whyText.trim();
  const names = (m?.why ?? []).map((w) => WHY_NAMES[w as Answers['why'][number]]).filter(Boolean);
  const low = names.map((x, i) => (i ? x[0].toLowerCase() + x.slice(1) : x));
  return low.length < 2 ? (low[0] ?? '') : `${low.slice(0, -1).join(', ')} y ${low[low.length - 1]}`;
}
