import { programSchema, type Program } from './programSchema';
import { historySchema, type History } from './history';
import { db, type UserFile } from './db';
import { takeCopy } from './safety';

/**
 * Programa e historial de cada persona.
 *
 * La app publica solo una plantilla sin datos de nadie (`programa_plantilla.json`). En la bienvenida
 * se ajustan sus cargas a las marcas que la persona escribe y el resultado se guarda en el dispositivo.
 * Quien ya tiene un programa propio (con su perfil, lesiones y cargas) lo importa desde un archivo.
 */

export async function fetchTemplate(): Promise<Program> {
  const res = await fetch(`${import.meta.env.BASE_URL}programa_plantilla.json`, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`No se pudo cargar el programa (${res.status})`);
  return parseProgram(await res.json());
}

export function parseProgram(json: unknown): Program {
  const parsed = programSchema.safeParse(json);
  if (!parsed.success) {
    const first = parsed.error.issues
      .slice(0, 3)
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join('; ');
    throw new Error(`El programa no es válido: ${first}`);
  }
  return parsed.data;
}

export function parseHistory(json: unknown): History {
  const parsed = historySchema.safeParse(json);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new Error(`El historial no es válido (${first.path.join('.')}: ${first.message}).`);
  }
  return parsed.data;
}

export async function saveUserFile(id: UserFile['id'], json: unknown, origin: UserFile['origin']) {
  if (await db.files.get(id)) await takeCopy('programa', { photos: false });
  await db.files.put({ id, json, origin, updatedAt: Date.now() });
}

export async function clearUserFile(id: UserFile['id']) {
  await takeCopy('programa', { photos: false });
  await db.files.delete(id);
}

/* ---------- Ajustar la plantilla a una persona ---------- */

/** Básicos que se preguntan en la bienvenida (todos opcionales). */
export const BASE_LIFTS = [
  { id: 'back_squat', label: 'Sentadilla trasera' },
  { id: 'bench_press', label: 'Press banca' },
  { id: 'deadlift', label: 'Peso muerto' },
] as const;

export interface Mark {
  kg: number;
  reps: number;
}

export interface PersonInput {
  weightKg: number;
  targetWeightKg: number;
  heightCm: number;
  /** Nombre del otro deporte; vacío = solo fuerza. */
  sport: string;
  /** Mejor serie reciente por ejercicio (kg × reps). */
  marks: Partial<Record<string, Mark>>;
}

/** e1RM de Epley, el mismo orden de magnitud que usa el resto de la app (hasta 12 reps). */
function e1rm(m: Mark) {
  if (!(m.kg > 0) || !(m.reps >= 1) || m.reps > 12) return null;
  return m.kg * (1 + m.reps / 30);
}

const firstReps = (r: string) => Number(r.match(/\d+/)?.[0] ?? 1);
const round = (kg: number, step: number) => Math.max(step, Math.round(kg / step) * step);
const fmt = (kg: number) => String(Number(kg.toFixed(2)));

/** Cambia la carga escrita en el texto del manual ("3×8 · 90 kg") por la nueva. */
function rewriteRaw(raw: string, oldKg: number, text: string) {
  const re = new RegExp(`\\+?${fmt(oldKg).replace('.', '\\.')}(\\.0)? ?kg`);
  return re.test(raw) ? raw.replace(re, text) : raw;
}

/**
 * Plantilla → programa de una persona.
 * - Cada carga en kg se multiplica por la razón entre la marca de la persona y la de referencia de la
 *   plantilla, en el mismo ejercicio o, si no la dio, el promedio de las que sí dio.
 * - Sin ninguna marca, las cargas pasan a "elige por RIR" y la app propone la de la sesión anterior.
 * - El lastre de la dominada se ajusta con el promedio; si no queda lastre, pasa a peso corporal.
 */
export function personalize(template: Program, input: PersonInput): Program {
  const p: Program = structuredClone(template);
  const step = p.meta.loadIncrementKg;

  const ratios: Record<string, number> = {};
  for (const b of template.baselinePRs) {
    if (b.loadType === 'bw_plus') continue;
    const mark = input.marks[b.exerciseId];
    const mine = mark && e1rm(mark);
    const ref = e1rm({ kg: b.kg, reps: firstReps(b.reps) });
    if (mine && ref) ratios[b.exerciseId] = mine / ref;
  }
  const given = Object.values(ratios);
  const avg = given.length ? given.reduce((a, b) => a + b, 0) / given.length : null;
  const ratioFor = (id: string) => ratios[id] ?? avg;

  for (const w of p.weeks) {
    for (const d of Object.keys(w.days) as (keyof typeof w.days)[]) {
      for (const r of w.days[d] ?? []) {
        if (r.load.type === 'kg' && r.load.kg != null) {
          const k = ratioFor(r.exerciseId);
          if (k != null) {
            const kg = round(r.load.kg * k, step);
            r.raw = rewriteRaw(r.raw, r.load.kg, `${fmt(kg)} kg`);
            r.load = { ...r.load, kg };
          } else {
            r.raw = rewriteRaw(r.raw, r.load.kg, 'carga por RIR');
            r.load = { type: 'auto' };
          }
        } else if (r.load.type === 'bw_plus' && r.load.kg != null) {
          // El lastre se ajusta con la fuerza general de la persona; sin marcas, peso corporal.
          const kg = avg != null ? Math.round((r.load.kg * avg) / step) * step : 0;
          if (kg > 0) {
            r.raw = rewriteRaw(r.raw, r.load.kg, `+${fmt(kg)} kg`);
            r.load = { ...r.load, kg };
          } else {
            r.raw = rewriteRaw(r.raw, r.load.kg, 'peso corporal');
            r.load = { type: 'bodyweight' };
          }
        }
      }
    }
  }

  p.baselinePRs = BASE_LIFTS.flatMap(({ id }) => {
    const m = input.marks[id];
    return m && e1rm(m)
      ? [{ exerciseId: id, kg: m.kg, reps: String(m.reps), source: 'Tu marca al empezar' }]
      : [];
  });
  p.goals = template.goals.flatMap((g) => {
    const k = ratios[g.exerciseId];
    return k != null ? [{ ...g, kg: round(g.kg * k, step) }] : [];
  });

  const { weightKg: w0, targetWeightKg: w1 } = input;
  const weeks = p.meta.weeks;
  p.bodyweightCheckpoints = template.bodyweightCheckpoints.map((c) => ({
    week: c.week,
    kg: Math.round((w0 + ((w1 - w0) * c.week) / weeks) * 10) / 10,
  }));
  const [lo, hi] = p.targets.proteinGPerKg;
  p.targets = { ...p.targets, proteinGDay: [Math.round(w0 * lo), Math.round(w0 * hi)] };
  p.athlete = {
    ...p.athlete,
    heightCm: input.heightCm,
    startWeightKg: w0,
    targetWeightKg: w1,
    sport: input.sport ? `${input.sport} + fuerza` : 'Fuerza',
    gym: '',
    history: [],
  };
  return programSchema.parse(p);
}

/* ---------- Importar cualquier archivo propio ---------- */

export type ImportedKind = 'program' | 'history' | 'export';

/**
 * Reconoce el archivo por su esquema: programa propio (forja.program/1), historial del ciclo 1
 * (loop.history/1) o exportación completa de Loop (loop.export/1, se devuelve para que la pantalla
 * pregunte si fusionar o reemplazar).
 */
export async function readOwnFile(text: string): Promise<{ kind: ImportedKind; json: unknown }> {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error('El archivo no es JSON.');
  }
  const schema = (json as { schema?: unknown } | null)?.schema;
  if (schema === 'forja.program/1') {
    await saveUserFile('program', parseProgram(json), 'importado');
    return { kind: 'program', json };
  }
  if (schema === 'loop.history/1') {
    await saveUserFile('history', parseHistory(json), 'importado');
    return { kind: 'history', json };
  }
  if (schema === 'loop.export/1') return { kind: 'export', json };
  throw new Error('No reconozco este archivo: debe ser un programa, un historial o una exportación de Loop.');
}
