import { z } from 'zod';
import { EQUIPMENT, equipmentFromStored } from './catalog';

/** What the person answers in "Crear mi rutina". Everything optional has a safe default. */

export const GOALS = ['musculo', 'fuerza', 'ambas', 'salud', 'deporte'] as const;
export const LEVELS = [1, 2, 3] as const;
export const MINUTES = [30, 45, 60, 75] as const;
export const PLACES = ['gimnasio', 'basico', 'casa', 'nada', 'elegir'] as const;
export const AREAS = ['hombro', 'rodilla', 'lumbar', 'muneca'] as const;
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
  /** ISO weekdays, 1 = Monday. Two to six. */
  weekdays: z.array(z.number().int().min(1).max(7)).min(2).max(6),
  minutes: z.union([z.literal(30), z.literal(45), z.literal(60), z.literal(75)]),
  place: z.enum(PLACES),
  /** Only with place = "elegir". */
  equipment: z.array(z.enum(EQUIPMENT)).default([]),
  sport: z.object({ name: z.string().max(40), weekdays: z.array(z.number().int().min(1).max(7)) }).optional(),
  avoid: z.array(z.enum(AREAS)).default([]),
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
  salud: 'Estar en forma y con salud',
  deporte: 'Rendir en mi deporte',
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
  nada: 'Sin equipo',
  elegir: 'Elijo lo que tengo',
};

export const AREA_NAMES: Record<Answers['avoid'][number], string> = {
  hombro: 'Hombro',
  rodilla: 'Rodilla',
  lumbar: 'Zona lumbar',
  muneca: 'Muñeca',
};

export const PRIORITY_NAMES: Record<NonNullable<Answers['priority']>, string> = {
  pecho: 'Pecho',
  espalda: 'Espalda',
  hombros: 'Hombros',
  brazos: 'Brazos',
  piernas: 'Piernas',
  gluteos: 'Glúteos',
};
