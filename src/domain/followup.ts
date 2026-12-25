import type { DayKey } from './dates';
import type { SuggestionDraft, SuggestionKind } from './progression';

/**
 * Qué pasó con lo que Loop sugirió: si lo aceptado salió, y qué dejar de ofrecer cuando la persona
 * ya dijo que no. Sin números inventados: si no hay una sesión después, no se sabe.
 */
export interface PastSuggestion {
  id?: number;
  kind: SuggestionKind;
  status: 'pendiente' | 'aceptada' | 'ignorada';
  exerciseId?: string;
  week: number;
  adjustment?: SuggestionDraft['adjustment'];
  sessionId?: number;
  createdAt: number;
  resolvedAt?: number;
}

export interface FollowSet {
  sessionId: number;
  date: DayKey;
  week: number;
  exerciseId: string;
  role: 'straight' | 'top' | 'backoff';
  reps?: number | null;
  kg?: number | null;
  rir?: number | null;
  broken?: boolean;
  targetReps?: number;
  targetKg?: number;
  targetRir?: [number, number];
  ts: number;
}

export interface Outcome {
  /** salio: completaste lo pedido · falto: no llegaste · otra: usaste otra carga. */
  result: 'salio' | 'falto' | 'otra';
  sessionId: number;
  date: DayKey;
  kg: number;
  done: number;
  total: number;
}

const RAISES: SuggestionKind[] = ['increase', 'accessory', 'week7'];
export const isRaise = (k: SuggestionKind) => RAISES.includes(k);

/** Media distancia entre dos cargas que se pueden armar: 90 kg y 200 lb (90.7) son la misma. */
const SAME_LOAD = 1.3;

/**
 * Cómo salió una sugerencia aceptada, en la primera sesión con esa carga. null: aún no hay sesión.
 * `sets`: las series reales del ciclo 2, sin las extra ni las sustituciones.
 */
export function outcomeOf(s: PastSuggestion, sets: FollowSet[]): Outcome | null {
  const a = s.adjustment;
  if (s.status !== 'aceptada' || !a || !s.resolvedAt) return null;
  const inRange = sets.filter(
    (x) =>
      x.exerciseId === a.exerciseId &&
      x.week >= a.fromWeek &&
      (a.toWeek === undefined || x.week <= a.toWeek) &&
      x.ts > s.resolvedAt! &&
      x.kg != null &&
      x.reps != null &&
      (!a.role || a.role === 'all' || x.role === a.role),
  );
  if (!inRange.length) return null;
  const first = inRange.reduce((m, x) => (x.ts < m.ts ? x : m));
  const mine = inRange.filter((x) => x.sessionId === first.sessionId);
  const withLoad = mine.filter((x) => {
    const asked = a.absoluteKg ?? x.targetKg;
    return asked === undefined || x.kg! >= asked - SAME_LOAD;
  });
  const at = { sessionId: first.sessionId, date: first.date };
  if (!withLoad.length)
    return { ...at, result: 'otra', kg: Math.max(...mine.map((x) => x.kg!)), done: 0, total: mine.length };
  const ok = withLoad.filter(
    (x) =>
      x.reps! >= (x.targetReps ?? 0) && !x.broken && !(x.rir === 0 && x.targetRir && x.targetRir[0] >= 1),
  );
  // Bajar la carga a mitad del ejercicio también dice que esa carga no salió.
  const good = ok.length * 2 > mine.length;
  return {
    ...at,
    result: good ? 'salio' : 'falto',
    kg: Math.max(...withLoad.map((x) => x.kg!)),
    done: ok.length,
    total: mine.length,
  };
}

export const REJECTIONS_TO_PAUSE = 2;
export const PAUSE_MS = 28 * 86_400_000;

/**
 * Ejercicios en los que Loop deja de sugerir subidas: dijiste que no dos veces seguidas. Dura 4 semanas
 * o hasta que lo reactives. Lo que protege (repetir, bajar, descargar) se sigue ofreciendo.
 */
export function pausedRaises(
  all: PastSuggestion[],
  now: number,
  resumed: Record<string, number> = {},
): Map<string, number> {
  const out = new Map<string, number>();
  const by = new Map<string, PastSuggestion[]>();
  for (const s of all)
    if (
      s.exerciseId &&
      isRaise(s.kind) &&
      s.status !== 'pendiente' &&
      (s.resolvedAt ?? 0) > (resumed[s.exerciseId] ?? 0)
    )
      by.set(s.exerciseId, [...(by.get(s.exerciseId) ?? []), s]);
  for (const [id, xs] of by) {
    const last = xs.sort((a, b) => b.resolvedAt! - a.resolvedAt!).slice(0, REJECTIONS_TO_PAUSE);
    if (last.length < REJECTIONS_TO_PAUSE || last.some((s) => s.status !== 'ignorada')) continue;
    const until = last[0].resolvedAt! + PAUSE_MS;
    if (until > now) out.set(id, until);
  }
  return out;
}

/** Una sugerencia sin responder cuya semana ya pasó: aceptarla no cambiaría nada. */
export function isExpired(s: PastSuggestion, week: number | undefined): boolean {
  if (week === undefined || s.status !== 'pendiente') return false;
  if (s.adjustment) return s.adjustment.toWeek !== undefined && s.adjustment.toWeek < week;
  return s.week < week;
}

/**
 * Un accesorio que subiste y no salió: volver a la carga de antes. En los básicos no hace falta, la subida
 * dura una semana y el plan ya tiene sus reglas para repetir y bajar.
 */
export function rollbackDraft(
  s: PastSuggestion,
  o: Outcome,
  name: string,
  before: number | undefined,
  nextWeek: number,
): SuggestionDraft | null {
  const now = s.adjustment?.absoluteKg;
  if (s.kind !== 'accessory' || o.result !== 'falto' || !now || !s.exerciseId) return null;
  const back = before !== undefined && before < now ? before : now - 2.5;
  if (back <= 0) return null;
  return {
    kind: 'decrease',
    exerciseId: s.exerciseId,
    week: nextWeek,
    text: `${name}: vuelve a ${back} kg y completa el rango antes de subir`,
    detail: `Con ${o.kg} kg completaste ${o.done} de ${o.total} series.`,
    adjustment: { exerciseId: s.exerciseId, fromWeek: nextWeek, absoluteKg: back },
  };
}
