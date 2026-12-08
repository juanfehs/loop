import { z } from 'zod';
import type { DayId, Exercise, Prescription, Program } from './programSchema';
import { addDays, diffDays, type DayKey } from '../domain/dates';

/* ---------- Esquema del historial (loop.history/1) ---------- */

const loadSchema = z.object({
  type: z.enum(['kg', 'bw_plus', 'bodyweight', 'auto', 'none']),
  kg: z.number().optional(),
  text: z.string().optional(),
});

const itemSchema = z.object({
  exerciseId: z.string(),
  name: z.string(),
  manualName: z.string(),
  category: z.string(),
  role: z.enum(['straight', 'top', 'backoff']),
  raw: z.string(),
  sets: z.string().optional(),
  reps: z.string().optional(),
  durationSec: z.string().optional(),
  distanceM: z.string().optional(),
  minutes: z.number().optional(),
  perSide: z.boolean().optional(),
  load: loadSchema,
  rest: z.string(),
  note: z.string(),
  rpeTarget: z.tuple([z.number(), z.number()]).optional(),
});

const daySchema = z.object({
  day: z.enum(['A', 'B', 'C']),
  manualDay: z.string(),
  realWeekday: z.number().int().min(1).max(7),
  realWeekdayName: z.string(),
  name: z.string(),
  items: z.array(itemSchema),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export const historySchema = z.object({
  schema: z.literal('loop.history/1'),
  cycle: z.object({
    id: z.string(),
    title: z.string(),
    weeks: z.number().int(),
    startDate: z.string(),
    endDate: z.string(),
    startDateSource: z.string().optional(),
    schedule: z.string().optional(),
    sport: z.string().optional(),
    source: z.string().optional(),
    blocks: z.array(
      z.object({
        block: z.union([z.number(), z.string()]),
        weeks: z.tuple([z.number(), z.number()]),
        name: z.string(),
      }),
    ),
  }),
  exercisesNotInCycle2: z.record(
    z.object({ id: z.string(), name: z.string(), manualName: z.string(), category: z.string() }),
  ),
  weeks: z.array(
    z.object({
      week: z.number().int(),
      blockLabel: z.string(),
      name: z.string(),
      weekStart: z.string(),
      days: z.object({ A: daySchema, B: daySchema, C: daySchema }).partial(),
    }),
  ),
  reported: z.object({
    bodyMetrics: z.array(
      z.object({
        date: z.string(),
        weightKg: z.number().optional(),
        bodyFatPct: z.number().optional(),
        bodyFatMethod: z.string().optional(),
        approx: z.boolean().optional(),
      }),
    ),
    lifts: z.array(
      z.object({
        week: z.number(),
        date: z.string(),
        exerciseId: z.string(),
        kg: z.number(),
        reps: z.number().nullable(),
        loadType: z.string().optional(),
        note: z.string().optional(),
      }),
    ),
  }),
});
export type History = z.infer<typeof historySchema>;
export type HistoryItem = z.infer<typeof itemSchema>;

export { C1, C2 } from './sources';

export async function fetchHistory(): Promise<History> {
  const res = await fetch(`${import.meta.env.BASE_URL}historial_macrociclo1.json`, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`No se pudo cargar el historial (${res.status})`);
  const parsed = historySchema.safeParse(await res.json());
  if (!parsed.success) throw new Error(`El historial no es válido: ${parsed.error.issues[0]?.message}`);
  return parsed.data;
}

/* ---------- Traducción (conjunto pequeño y fijo del manual del ciclo 1) ---------- */

const NOTES: Record<string, string> = {
  'Jump the bar, shrug tall': 'Salta con la barra y encoge alto',
  'Elbows high and outside': 'Codos altos y hacia afuera',
  'Step down, no rebound': 'Baja caminando, sin rebote',
  'RPE 7, full depth': 'RPE 7, profundidad completa',
  'RPE 7, controlled eccentric': 'RPE 7, bajada controlada',
  'RPE 7, chest to bar': 'RPE 7, pecho a la barra',
  'Rotation – drive from hips': 'Rotación: el impulso sale de la cadera',
  'Elbows lifted, tall spine': 'Codos arriba, espalda alta',
  'Upright torso, full depth': 'Torso erguido, profundidad completa',
  'Stiff ankles, fast ground contact': 'Tobillos firmes, contacto rápido con el piso',
  'RPE 7, add load next time it’s easy': 'RPE 7; sube carga la próxima vez si se siente fácil',
  'RPE 7': 'RPE 7',
  'RPE 7, ribs down': 'RPE 7, costillas abajo',
  'RPE 7–8': 'RPE 7-8',
  'Full stretch to full contraction': 'Estiramiento completo a contracción completa',
  'Anti-rotation – resist the pull': 'Antirrotación: resiste el tirón',
  'Stick the landing': 'Clava el aterrizaje',
  'RPE 7 – brace before every rep': 'RPE 7: activa el core antes de cada rep',
  'RPE 7, full lockout': 'RPE 7, extensión completa arriba',
  'Tall posture, no shrugging': 'Postura alta, sin encoger los hombros',
  'Eccentric control, hamstring': 'Control en la bajada, isquiotibiales',
  'Anti-extension – brace, don’t sag': 'Antiextensión: core firme, sin hundir la cadera',
  'Full arm swing, jump for height': 'Balanceo completo de brazos, salta lo más alto posible',
  'RPE 7, same load, more reps': 'RPE 7, misma carga, más reps',
  'Rotation – high to low': 'Rotación: de arriba hacia abajo',
  'Add load vs. Week 1 if clean': 'Sube carga respecto a la semana 1 si sale limpio',
  'RPE 7–7.5': 'RPE 7-7.5',
  'Anti-extension – flat low back': 'Antiextensión: zona lumbar pegada al piso',
  'Anti-rotation': 'Antirrotación',
  'Pull to the rack with the arms, no catch': 'Tira hasta el rack con los brazos, sin recepción',
  'Knees under fast, partial-squat catch': 'Mete las rodillas rápido, recibe en media sentadilla',
  'RPE 7.5, full depth': 'RPE 7.5, profundidad completa',
  'RPE 7.5': 'RPE 7.5',
  'Technique focus, unrushed': 'Enfoque en técnica, sin afán',
  'Full pull mechanics, finish tall': 'Mecánica completa del tirón, termina alto',
  'Add load vs. Week 2 if clean': 'Sube carga respecto a la semana 2 si sale limpio',
  'RPE 7.5 – brace before every rep': 'RPE 7.5: activa el core antes de cada rep',
  'Anti-extension': 'Antiextensión',
  'Pull to the rack with the arms': 'Tira hasta el rack con los brazos',
  'RPE 8, same load, more reps': 'RPE 8, misma carga, más reps',
  'RPE 8': 'RPE 8',
  'RPE 8 – brace before every rep': 'RPE 8: activa el core antes de cada rep',
  'Add load vs. Week 3 if clean': 'Sube carga respecto a la semana 3 si sale limpio',
  'Bar mid-thigh, jump and catch quarter-squat':
    'Barra a mitad del muslo, salta y recibe en cuarto de sentadilla',
  Rotation: 'Rotación',
  'Technique focus, lighter than Monday': 'Enfoque en técnica, más suave que el día A',
  'RPE 7–8, add load from Block 1': 'RPE 7-8, sube carga respecto al bloque 1',
  'Dip 2 in, drive vertical, punch overhead': 'Flexiona 5 cm, empuja vertical y extiende arriba',
  'Tall posture': 'Postura alta',
  'Eccentric control': 'Control en la bajada',
  'Bar mid-thigh, jump and catch': 'Barra a mitad del muslo, salta y recibe',
  'Jump for height': 'Salta lo más alto posible',
  'Technique focus': 'Enfoque en técnica',
  'Dip, drive vertical, punch overhead': 'Flexiona, empuja vertical y extiende arriba',
  'Higher box if crisp': 'Cajón más alto si sale limpio',
  'RPE 9 – heaviest of the block': 'RPE 9: lo más pesado del bloque',
  'RPE 9': 'RPE 9',
  'Technique focus, keep it clean before Week 9': 'Enfoque en técnica, limpio antes de la semana 9',
  'Stick the landing – last power day before competition':
    'Clava el aterrizaje: último día de potencia antes de la competencia',
  'Light, fast, technique only': 'Suave, rápido, solo técnica',
  'RPE 6 – no grind, crisp reps': 'RPE 6: sin pelear las reps, reps limpias',
  'RPE 6': 'RPE 6',
  'Maintain explosiveness, full recovery': 'Mantén la explosividad, recuperación completa',
  'Conversational pace, blood flow only': 'Ritmo de conversación, solo para mover sangre',
  'RPE 6 – brace, crisp reps': 'RPE 6: core firme, reps limpias',
  'From the floor – chest up, bar close': 'Desde el piso: pecho arriba, barra pegada',
  'RPE 8 – elbows up, upright torso': 'RPE 8: codos arriba, torso erguido',
  'Moderate load, clean positions': 'Carga moderada, posiciones limpias',
  'Land and stick, no jump': 'Aterriza y frena, sin saltar',
  'Single-leg, controlled tempo': 'A una pierna, ritmo controlado',
  'From the floor – heaviest of the block': 'Desde el piso: lo más pesado del bloque',
  'RPE 8–9': 'RPE 8-9',
  'RPE 9 – brace before every rep': 'RPE 9: activa el core antes de cada rep',
  'From the floor – speed off the ground': 'Desde el piso: velocidad al despegar',
  'Maximum height, full recovery': 'Altura máxima, recuperación completa',
  'Bar speed priority': 'Prioridad: velocidad de la barra',
  'Moderate, sharp positions': 'Moderado, posiciones precisas',
  'Drive vertical, punch overhead': 'Empuja vertical y extiende arriba',
  'Maximum distance, full recovery': 'Distancia máxima, recuperación completa',
  'RPE 9 – heaviest of the macrocycle': 'RPE 9: lo más pesado del macrociclo',
  'Crisp positions, no grinding': 'Posiciones limpias, sin pelear las reps',
  'Full recovery': 'Recuperación completa',
  'Tall posture, finish the macrocycle clean': 'Postura alta, cierra el macrociclo limpio',
};

const LOAD_WORDS: Record<string, string> = {
  BW: 'peso corporal',
  'BW/assisted': 'peso corporal o asistido',
  'PVC/bar': 'PVC o barra',
  moderate: 'moderado',
  heavy: 'pesado',
  heavier: 'más pesado',
  heaviest: 'el más pesado',
  'autoreg.': 'autorregulado',
  cable: 'cable',
  light: 'suave',
};

/** Traduce una nota del manual; si no está en la lista, la deja como está. */
export function translateNote(n: string): string {
  return NOTES[n] ?? n;
}

/** Traduce el texto de carga (`moderate+`, `heavier++`, `BW/assisted`…). Los "+" se conservan. */
export function translateLoad(t: string): string {
  const m = t.match(/^(.*?)(\+*)$/);
  const base = m?.[1] ?? t;
  const plus = m?.[2] ?? '';
  return `${LOAD_WORDS[base] ?? base}${plus}`;
}

export const untranslatedNotes = (h: History) =>
  [
    ...new Set(h.weeks.flatMap((w) => Object.values(w.days).flatMap((d) => d!.items.map((i) => i.note)))),
  ].filter((n) => !(n in NOTES));

/* ---------- Conversión a la forma de un programa ---------- */

const low = (s?: string) => (s ? Number(s.split('-')[0]) : undefined);
const high = (s?: string) => (s ? Number(s.split('-').pop()) : undefined);

/** RIR estimado a partir del RPE objetivo: RIR = 10 − RPE mayor del rango. */
export function rirFromRpe(rpe?: [number, number]): number | undefined {
  if (!rpe) return undefined;
  return Math.max(0, Math.round((10 - Math.max(rpe[0], rpe[1])) * 2) / 2);
}

function rawEs(raw: string) {
  return raw.replace('/side', '/lado');
}

function toPrescription(it: HistoryItem): Prescription {
  const rir = rirFromRpe(it.rpeTarget);
  const durSec = it.minutes !== undefined ? it.minutes * 60 : low(it.durationSec);
  const loadType = it.load.type === 'none' ? 'auto' : it.load.type;
  const loadTextEs = it.load.text ? translateLoad(it.load.text) : undefined;
  return {
    exerciseId: it.exerciseId,
    label: it.name,
    role: it.role,
    raw: `${rawEs(it.raw)}${it.load.kg !== undefined ? ` · ${it.load.type === 'bw_plus' ? '+' : ''}${it.load.kg} kg` : loadTextEs ? ` · ${loadTextEs}` : ''}`,
    sets: low(it.sets) ?? 1,
    perSide: it.perSide,
    reps: it.reps,
    repsMin: low(it.reps),
    repsMax: high(it.reps),
    durationSec: it.minutes !== undefined ? String(it.minutes * 60) : it.durationSec,
    durationMin: durSec,
    durationMax: durSec,
    distanceM: it.distanceM,
    distanceMin: low(it.distanceM),
    distanceMax: high(it.distanceM),
    load: { type: loadType, kg: it.load.kg },
    rirTarget: rir !== undefined ? [rir, rir] : undefined,
    effortTarget: it.rpeTarget
      ? `RPE ${it.rpeTarget[0] === it.rpeTarget[1] ? it.rpeTarget[0] : it.rpeTarget.join('-')}`
      : undefined,
    note: [translateNote(it.note), loadTextEs && it.load.kg === undefined ? `Carga: ${loadTextEs}` : '']
      .filter(Boolean)
      .join(' · '),
    rest: it.rest === '—' ? '—' : it.rest.replace(/^(\d+)s$/, '$1 s'),
  };
}

const PATTERN: Record<string, string> = {
  potencia: 'Olímpico',
  salto: 'Salto',
  basico: 'Básico',
  accesorio: 'Accesorio',
  core: 'Core',
  movilidad: 'Movilidad',
  cardio: 'Cardio',
};

/**
 * Músculos de los ejercicios que solo estaban en el ciclo 1 (el historial no los trae). Misma
 * convención que el ciclo 2: 1 directo, 0.5 indirecto. Potencia, saltos, movilidad y cardio: ninguno.
 */
const C1_MUSCLES: Record<string, Record<string, number>> = {
  front_squat: { cuadriceps: 1, gluteos: 0.5 },
  goblet_squat: { cuadriceps: 1, gluteos: 0.5 },
  walking_lunges: { cuadriceps: 1, gluteos: 1 },
  farmer_walk: { core: 1 },
  dead_bug: { core: 1 },
  landmine_rotation: { core: 1 },
  cable_wood_chop: { core: 1 },
};

function extraExercise(e: History['exercisesNotInCycle2'][string]): Exercise {
  const category = (['potencia', 'salto', 'basico', 'accesorio', 'core'] as const).includes(
    e.category as 'core',
  )
    ? (e.category as Exercise['category'])
    : 'accesorio';
  const query = `${e.manualName} technique`;
  return {
    id: e.id,
    name: e.name,
    pattern: PATTERN[e.category] ?? 'Accesorio',
    category,
    equipment: '—',
    query,
    rest: '90 s',
    note: 'Ejercicio del ciclo 1.',
    muscles: C1_MUSCLES[e.id] ?? {},
    videoUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(query).replace(/%20/g, '+')}`,
  };
}

/**
 * Programa del ciclo 1 con la misma forma que el del ciclo 2, para reutilizar las vistas
 * (semana, sesión, modo entreno). Calentamientos, metas y reglas se toman del ciclo 2 porque
 * el historial no los trae.
 */
export function buildCycle1Program(h: History, c2: Program): Program {
  const exercises: Program['exercises'] = { ...c2.exercises };
  for (const e of Object.values(h.exercisesNotInCycle2)) exercises[e.id] = extraExercise(e);
  const blockNo = (label: string | number, i: number) => (typeof label === 'number' ? label : i + 1);
  const blocks = h.cycle.blocks.map((b, i) => ({
    block: blockNo(b.block, i),
    weeks: b.weeks,
    name: b.name,
    method: '',
    summary: [] as string[],
  }));
  const first = h.weeks[0].days;
  const tmpl = (d: DayId) => {
    const x = first[d]!;
    return {
      weekday: x.realWeekday,
      weekdayName: x.realWeekdayName,
      name: x.name,
      warmup: c2.dayTemplates[d].warmup,
      optionalCardio: false,
      optionalNeck: false,
    };
  };
  return {
    ...c2,
    meta: { ...c2.meta, title: h.cycle.title, weeks: h.cycle.weeks, defaultStartDate: h.cycle.startDate },
    baselinePRs: [],
    goals: [],
    bodyweightCheckpoints: [],
    blocks,
    dayTemplates: { A: tmpl('A'), B: tmpl('B'), C: tmpl('C') },
    weeklySchedule: [
      { weekday: first.A!.realWeekday, type: 'gym', day: 'A' },
      { weekday: first.B!.realWeekday, type: 'gym', day: 'B' },
      { weekday: first.C!.realWeekday, type: 'gym', day: 'C' },
    ],
    exercises,
    weeks: h.weeks.map((w) => {
      const blk = blocks.find((b) => w.week >= b.weeks[0] && w.week <= b.weeks[1]);
      return {
        week: w.week,
        block: blk?.block ?? 1,
        name: w.name,
        deload: /taper/i.test(w.name),
        test: false,
        dayNames: { A: w.days.A?.name, B: w.days.B?.name, C: w.days.C?.name },
        days: {
          A: (w.days.A?.items ?? []).map(toPrescription),
          B: (w.days.B?.items ?? []).map(toPrescription),
          C: (w.days.C?.items ?? []).map(toPrescription),
        },
      };
    }),
  };
}

/* ---------- Calendario del ciclo 1 ---------- */

export interface C1Day {
  week: number;
  day: DayId;
  date: DayKey;
  weekdayName: string;
  name: string;
}

/** Días del ciclo 1 con su fecha real, desplazados si se editó la fecha de inicio. */
export function cycle1Days(h: History, startDate: DayKey = h.cycle.startDate): C1Day[] {
  const shift = diffDays(h.cycle.startDate, startDate);
  const out: C1Day[] = [];
  for (const w of h.weeks)
    for (const d of ['A', 'B', 'C'] as const) {
      const x = w.days[d];
      if (x)
        out.push({
          week: w.week,
          day: d,
          date: addDays(x.date, shift),
          weekdayName: x.realWeekdayName,
          name: x.name,
        });
    }
  return out.sort((a, b) => (a.date < b.date ? -1 : 1));
}

export function cycle1End(h: History, startDate: DayKey = h.cycle.startDate): DayKey {
  return addDays(h.cycle.endDate, diffDays(h.cycle.startDate, startDate));
}
