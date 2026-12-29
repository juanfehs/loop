import { addDays, diffDays, isoWeekday, mondayOf, type DayKey } from './dates';
import { holidayName } from './holidays';
import type { DayId } from '../data/programSchema';

export type CalendarAdjustment =
  | { id?: number; kind: 'pause'; monday: DayKey; createdAt: number; note?: string }
  | { id?: number; kind: 'repeat'; week: number; createdAt: number; note?: string }
  | { id?: number; kind: 'move'; from: DayKey; to: DayKey; createdAt: number; note?: string }
  /** Inserta una semana de descarga (contenido de la semana 8) en ese lunes y corre el resto. */
  | { id?: number; kind: 'deload'; monday: DayKey; createdAt: number; note?: string };

export const DELOAD_WEEK = 8;

export interface ScheduleEntry {
  weekday: number;
  /** `kickboxing` = un día de otro deporte, sea cual sea. */
  type: 'gym' | 'kickboxing' | 'rest';
  day?: DayId;
  /** Cuál, si no es el principal (ver domain/sports.ts). */
  sport?: string;
}

export interface CalendarConfig {
  startDate: DayKey;
  totalWeeks: number;
  schedule: ScheduleEntry[];
  adjustments: CalendarAdjustment[];
  /** Antes de esta fecha los días de kickboxing cuentan como descanso (aún no empiezas). */
  kickboxingFrom?: DayKey;
}

export type DayType = ScheduleEntry['type'];

/**
 * Semana tipo a partir del tipo de cada día (índice 0 = lunes). Los días de gimnasio reciben
 * los días del programa en orden (A, B y C, o hasta F). Devuelve null si el número de días de
 * gimnasio no es el del programa.
 */
export function buildSchedule(
  types: DayType[],
  ids: DayId[] = ['A', 'B', 'C'],
  /** El deporte de cada día, si no es el principal. */
  sports: (string | undefined)[] = [],
): ScheduleEntry[] | null {
  if (types.length !== 7 || types.filter((t) => t === 'gym').length !== ids.length) return null;
  let i = 0;
  return types.map((type, k) =>
    type === 'gym'
      ? { weekday: k + 1, type, day: ids[i++] }
      : { weekday: k + 1, type, ...(type === 'kickboxing' && sports[k] ? { sport: sports[k] } : {}) },
  );
}

/** Tipo de cada día de la semana (lunes primero) según la semana tipo. */
export function scheduleTypes(schedule: ScheduleEntry[]): DayType[] {
  return Array.from({ length: 7 }, (_, k) => schedule.find((s) => s.weekday === k + 1)?.type ?? 'rest');
}

export type TimelineEntry =
  | { kind: 'week'; monday: DayKey; week: number; repeat: boolean; insertedDeload?: boolean }
  | { kind: 'paused'; monday: DayKey; note?: string };

/** Lista de semanas calendario (lunes) desde el inicio hasta la última semana del programa. */
export function buildTimeline(cfg: CalendarConfig): TimelineEntry[] {
  const start = mondayOf(cfg.startDate);
  const paused = new Map<DayKey, string | undefined>();
  for (const a of cfg.adjustments) if (a.kind === 'pause') paused.set(mondayOf(a.monday), a.note);
  const deloads = new Set<DayKey>();
  for (const a of cfg.adjustments) if (a.kind === 'deload') deloads.add(mondayOf(a.monday));
  const repeats = new Map<number, number>();
  for (const a of cfg.adjustments)
    if (a.kind === 'repeat') repeats.set(a.week, (repeats.get(a.week) ?? 0) + 1);

  const queue: { week: number; repeat: boolean }[] = [];
  for (let w = 1; w <= cfg.totalWeeks; w++) {
    queue.push({ week: w, repeat: false });
    for (let r = 0; r < (repeats.get(w) ?? 0); r++) queue.push({ week: w, repeat: true });
  }
  const out: TimelineEntry[] = [];
  let monday = start;
  let guard = 0;
  while (queue.length && guard++ < 200) {
    if (paused.has(monday)) out.push({ kind: 'paused', monday, note: paused.get(monday) });
    else if (deloads.has(monday))
      out.push({ kind: 'week', monday, week: DELOAD_WEEK, repeat: true, insertedDeload: true });
    else {
      const q = queue.shift()!;
      out.push({ kind: 'week', monday, week: q.week, repeat: q.repeat });
    }
    monday = addDays(monday, 7);
  }
  return out;
}

export type WeekStatus =
  | { status: 'preseason'; daysUntil: number }
  | {
      status: 'active';
      week: number;
      monday: DayKey;
      repeat: boolean;
      index: number;
      insertedDeload?: boolean;
    }
  | { status: 'paused'; monday: DayKey; index: number; note?: string }
  | { status: 'finished'; daysSince: number };

export function weekOf(date: DayKey, cfg: CalendarConfig, timeline = buildTimeline(cfg)): WeekStatus {
  const start = mondayOf(cfg.startDate);
  const dd = diffDays(start, date);
  if (dd < 0) return { status: 'preseason', daysUntil: -dd };
  const idx = Math.floor(dd / 7);
  const e = timeline[idx];
  if (!e) {
    const lastSunday = addDays(timeline[timeline.length - 1]?.monday ?? start, 6);
    return { status: 'finished', daysSince: diffDays(lastSunday, date) };
  }
  if (e.kind === 'paused') return { status: 'paused', monday: e.monday, index: idx, note: e.note };
  return {
    status: 'active',
    week: e.week,
    monday: e.monday,
    repeat: e.repeat,
    index: idx,
    insertedDeload: e.insertedDeload,
  };
}

export type DayPlan =
  | { kind: 'gym'; week: number; day: DayId; holiday?: string; movedFrom?: DayKey; repeat: boolean }
  | { kind: 'kickboxing'; week: number; holiday?: string; sport?: string }
  | { kind: 'rest'; week: number; holiday?: string; movedTo?: DayKey; kickboxingFrom?: DayKey }
  | { kind: 'paused'; holiday?: string; note?: string }
  | { kind: 'preseason'; daysUntil: number; holiday?: string }
  | { kind: 'finished'; holiday?: string };

function basePlan(date: DayKey, cfg: CalendarConfig, timeline: TimelineEntry[]): DayPlan {
  const holiday = holidayName(date);
  const ws = weekOf(date, cfg, timeline);
  if (ws.status === 'preseason') return { kind: 'preseason', daysUntil: ws.daysUntil, holiday };
  if (ws.status === 'finished') return { kind: 'finished', holiday };
  if (ws.status === 'paused') return { kind: 'paused', holiday, note: ws.note };
  const entry = cfg.schedule.find((s) => s.weekday === isoWeekday(date));
  if (!entry || entry.type === 'rest') return { kind: 'rest', week: ws.week, holiday };
  if (entry.type === 'kickboxing') {
    // La fecha de comienzo es del deporte principal.
    if (!entry.sport && cfg.kickboxingFrom && date < cfg.kickboxingFrom)
      return { kind: 'rest', week: ws.week, holiday, kickboxingFrom: cfg.kickboxingFrom };
    return { kind: 'kickboxing', week: ws.week, holiday, ...(entry.sport ? { sport: entry.sport } : {}) };
  }
  return { kind: 'gym', week: ws.week, day: entry.day!, holiday, repeat: ws.repeat };
}

type Move = Extract<CalendarAdjustment, { kind: 'move' }>;

/**
 * Los cambios de día que valen: de cada sesión, el último; y ninguno que caiga sobre otra sesión de
 * gimnasio (la taparía y desaparecería del plan): en ese caso la sesión se queda en su día.
 */
function validMoves(cfg: CalendarConfig, timeline: TimelineEntry[]): Move[] {
  const last = new Map<DayKey, Move>();
  for (const a of cfg.adjustments) if (a.kind === 'move') last.set(a.from, a);
  for (const m of last.values()) if (m.to === m.from) last.delete(m.from);
  // Quitar un cambio devuelve su sesión a su día, y eso puede ocupar el destino de otro: se repite.
  for (let again = true; again;) {
    again = false;
    const taken = new Set<DayKey>();
    for (const m of last.values()) {
      const free = !taken.has(m.to) && (last.has(m.to) || basePlan(m.to, cfg, timeline).kind !== 'gym');
      if (free) taken.add(m.to);
      else {
        last.delete(m.from);
        again = true;
      }
    }
  }
  return [...last.values()];
}

/** Plan de un día, incluidas las sesiones movidas. */
export function planFor(date: DayKey, cfg: CalendarConfig, timeline = buildTimeline(cfg)): DayPlan {
  const moves = validMoves(cfg, timeline);
  const incoming = moves.find((m) => m.to === date);
  if (incoming) {
    const orig = basePlan(incoming.from, cfg, timeline);
    if (orig.kind === 'gym') return { ...orig, holiday: holidayName(date), movedFrom: incoming.from };
  }
  const outgoing = moves.find((m) => m.from === date);
  const base = basePlan(date, cfg, timeline);
  if (outgoing && base.kind === 'gym')
    return { kind: 'rest', week: base.week, holiday: base.holiday, movedTo: outgoing.to };
  return base;
}

/** Todas las sesiones de gimnasio en orden cronológico con su fecha. */
export function gymSessions(
  cfg: CalendarConfig,
): { date: DayKey; week: number; day: DayId; repeat: boolean }[] {
  const tl = buildTimeline(cfg);
  if (!tl.length) return [];
  const out: { date: DayKey; week: number; day: DayId; repeat: boolean }[] = [];
  const first = tl[0].monday;
  const last = addDays(tl[tl.length - 1].monday, 6);
  const extraTo = cfg.adjustments.flatMap((a) => (a.kind === 'move' ? [a.to] : []));
  const end = extraTo.reduce((m, d) => (d > m ? d : m), last);
  for (let d = first; d <= end; d = addDays(d, 1)) {
    const p = planFor(d, cfg, tl);
    if (p.kind === 'gym') out.push({ date: d, week: p.week, day: p.day, repeat: p.repeat });
  }
  return out;
}

/** Próximo día de gimnasio después de `date` (excluido). */
export function nextGym(date: DayKey, cfg: CalendarConfig, horizon = 120) {
  const tl = buildTimeline(cfg);
  for (let i = 1; i <= horizon; i++) {
    const d = addDays(date, i);
    const p = planFor(d, cfg, tl);
    if (p.kind === 'gym') return { date: d, plan: p };
    if (p.kind === 'finished') return null;
  }
  return null;
}

/** Fecha (lunes) en que arranca una semana del programa. */
export function mondayOfWeek(week: number, cfg: CalendarConfig): DayKey | undefined {
  const e = buildTimeline(cfg).find((t) => t.kind === 'week' && t.week === week);
  return e?.monday;
}

/** Una sesión de la semana con su estado (hecha, abierta o pendiente). */
export interface WeekSlot {
  /** Fecha planeada (según la semana tipo); puedes hacerla cualquier día de la semana. */
  date: DayKey;
  week: number;
  day: DayId;
  repeat: boolean;
  doneId?: number;
  /** Fecha en que de verdad la hiciste. */
  doneDate?: DayKey;
  openId?: number;
}

/**
 * Sesiones de gimnasio de la semana (lunes a domingo) que contiene `date`, en orden.
 * Una sesión cuenta como hecha si registraste esa semana y ese día en cualquier fecha de la semana:
 * así entrenas los días que puedas, no los fijos.
 */
export function weekSlots(
  date: DayKey,
  cfg: CalendarConfig,
  sessions: { id?: number; date: DayKey; week: number; day: DayId; status: string }[],
): WeekSlot[] {
  const monday = mondayOf(date);
  const sunday = addDays(monday, 6);
  const used = new Set<number>();
  return gymSessions(cfg)
    .filter((g) => g.date >= monday && g.date <= sunday)
    .map((g) => {
      const mine = sessions.filter(
        (s) =>
          s.id &&
          !used.has(s.id) &&
          s.week === g.week &&
          s.day === g.day &&
          s.date >= monday &&
          s.date <= sunday,
      );
      const done = mine.find((s) => s.status === 'done');
      const open = mine.find((s) => s.status !== 'done');
      if (done?.id) used.add(done.id);
      if (open?.id) used.add(open.id);
      return { ...g, doneId: done?.id, doneDate: done?.date, openId: open?.id };
    });
}

/** La sesión que toca: la primera pendiente de la semana (en orden A → B → C). */
export function suggestedSlot(slots: WeekSlot[]): WeekSlot | undefined {
  return slots.find((s) => !s.doneId);
}
