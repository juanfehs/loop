import { ofBlock } from './block';
import {
  db,
  type Checkin,
  type DailyLog,
  type FoodEntry,
  type SetLog,
  type Session,
  type Settings,
  type Suggestion,
} from './db';
import { writeVerbatim } from './changes';
import { templateUid } from './identity';
import { C2, cycleOf, isReal, SE, sourceOf } from './sources';
import type { DayId, Program } from './programSchema';
import { buildTimeline, mondayOfWeek, planFor, type CalendarConfig } from '../domain/calendar';
import { addDays, dayKey, keyToDate, type DayKey } from '../domain/dates';
import { effectiveRows, type LoadAdjustment } from '../domain/program';
import { e1rm } from '../domain/strength';
import { NORMAL_DAY, readiness } from '../domain/readiness';
import { weightTrend } from '../domain/body';
import { isRaise, outcomeOf, pausedRaises, rollbackDraft } from '../domain/followup';
import { followSets } from './followup';
import {
  evaluateSession,
  isDeload,
  nextRow,
  performanceRatio,
  shouldSuggestDeload,
  type LoggedSet,
  type SuggestionDraft,
} from '../domain/progression';

export async function getSettings(): Promise<Settings | undefined> {
  return db.settings.get('main');
}

export async function patchSettings(patch: Partial<Settings>) {
  const cur = await db.settings.get('main');
  if (!cur) return;
  await db.settings.put({ ...cur, ...patch });
}

export function calendarConfig(
  settings: Pick<Settings, 'startDate' | 'schedule' | 'kickboxingFrom'>,
  program: Program,
  adjustments: CalendarConfig['adjustments'],
): CalendarConfig {
  return {
    startDate: settings.startDate,
    totalWeeks: program.meta.weeks,
    schedule: settings.schedule ?? program.weeklySchedule,
    adjustments,
    kickboxingFrom: settings.kickboxingFrom,
  };
}

/* ---------- Registro diario ---------- */

/**
 * Guarda el sueño del día y, si ya hiciste el check-in ese día, lo actualiza con esas horas
 * (y la calidad, si la diste) y recalcula su puntaje: el check-in y el sueño dicen lo mismo.
 */
export async function saveSleep(
  date: DayKey,
  patch: Pick<DailyLog, 'sleepH' | 'sleepQuality' | 'bedTime' | 'wakeTime'>,
  sleepTargetH: number,
) {
  await db.transaction('rw', db.dailyLogs, db.checkins, async () => {
    const cur = (await db.dailyLogs.get(date)) ?? { date };
    await db.dailyLogs.put({ ...cur, ...patch, date });
    const ck = await db.checkins.get(date);
    if (!ck || patch.sleepH === undefined) return;
    const answers = {
      ...ck.answers,
      sleepH: patch.sleepH,
      ...(patch.sleepQuality ? { sleepQuality: patch.sleepQuality } : {}),
    };
    const r = readiness(answers, { sleepTargetH });
    await db.checkins.put({
      ...ck,
      answers,
      score: r.score,
      color: r.color,
      recommendation: r.message,
      sleepAssumed: undefined,
    });
  });
}

/**
 * Check-in de un toque: "Bien" es un día normal (NORMAL_DAY) con el sueño y el sparring que ya
 * registraste. Si hoy ya hay check-in no lo toca. Devuelve lo que guardó, para poder deshacerlo.
 */
export async function saveQuickCheckin(date: DayKey, sleepTargetH: number): Promise<Checkin | undefined> {
  return db.transaction('rw', db.dailyLogs, db.checkins, db.kickboxing, async () => {
    if (await db.checkins.get(date)) return undefined;
    const daily = await db.dailyLogs.get(date);
    const yesterday = await db.kickboxing.where('date').equals(addDays(date, -1)).toArray();
    const answers = {
      ...NORMAL_DAY,
      sleepH: daily?.sleepH ?? sleepTargetH,
      sleepQuality: daily?.sleepQuality ?? NORMAL_DAY.sleepQuality,
      hardSparringYesterday: yesterday.some((k) => k.hardSparring),
    };
    const r = readiness(answers, { sleepTargetH });
    const row: Checkin = {
      date,
      answers,
      score: r.score,
      color: r.color,
      recommendation: r.message,
      ts: Date.now(),
      quick: true,
      sleepAssumed: daily?.sleepH === undefined || undefined,
    };
    await db.checkins.put(row);
    return row;
  });
}

/** Deshace el check-in de un toque, solo si sigue siendo el mismo. */
export async function undoQuickCheckin(row: Checkin) {
  await db.transaction('rw', db.checkins, async () => {
    const cur = await db.checkins.get(row.date);
    if (cur?.quick && cur.ts === row.ts) await db.checkins.delete(row.date);
  });
}

export async function patchDaily(date: DayKey, patch: Partial<DailyLog>) {
  await db.transaction('rw', db.dailyLogs, async () => {
    const cur = (await db.dailyLogs.get(date)) ?? { date };
    await db.dailyLogs.put({ ...cur, ...patch, date });
  });
}

/** Suma agua y devuelve su marca de tiempo, para poder deshacer justo ese toque. */
export async function addWater(date: DayKey, ml: number): Promise<number> {
  return db.transaction('rw', db.dailyLogs, async () => {
    const cur = (await db.dailyLogs.get(date)) ?? { date };
    const events = cur.waterEvents ?? [];
    const ts = Math.max(Date.now(), ...events.map((e) => e.ts + 1));
    await db.dailyLogs.put({ ...cur, waterEvents: [...events, { ts, ml }] });
    return ts;
  });
}

/** Quita un registro de agua: el de `ts` o, sin ts, el último. */
export async function undoWater(date: DayKey, ts?: number) {
  await db.transaction('rw', db.dailyLogs, async () => {
    const cur = await db.dailyLogs.get(date);
    if (!cur?.waterEvents?.length) return;
    await db.dailyLogs.put({
      ...cur,
      waterEvents:
        ts === undefined ? cur.waterEvents.slice(0, -1) : cur.waterEvents.filter((e) => e.ts !== ts),
    });
  });
}

export const waterMl = (d?: DailyLog) => (d?.waterEvents ?? []).reduce((a, e) => a + e.ml, 0);

/**
 * Siembra la biblioteca con las plantillas de comida del programa (una sola vez).
 * En una transacción: si se llama dos veces a la vez, la segunda ve lo que sembró la primera.
 */
export async function ensureMealTemplates(program: Program) {
  await db.transaction('rw', db.foods, () => seedTemplates(program));
}

async function seedTemplates(program: Program) {
  const existing = await db.foods.where('source').equals('plantilla').toArray();
  const have = new Set(existing.map((f) => f.templateId));
  const toAdd = program.mealTemplates
    .filter((m) => !have.has(m.id))
    .map((m) => ({
      name: m.name,
      portion: m.items,
      proteinG: m.proteinG,
      source: 'plantilla' as const,
      templateId: m.id,
      favorite: true,
      createdAt: Date.now(),
      // Every device sows these on its own: the same identity on all of them.
      uid: templateUid(m.id),
    }));
  if (toAdd.length) await db.foods.bulkAdd(toAdd);
}

/**
 * Biblioteca sin plantillas repetidas (versiones anteriores podían sembrarlas dos veces).
 * Se queda con la primera de cada plantilla; no borra nada.
 */
export function uniqueFoods<T extends { id?: number; source?: string; templateId?: string }>(
  foods: T[],
): T[] {
  const seen = new Set<string>();
  return [...foods]
    .sort((a, b) => (a.id ?? 0) - (b.id ?? 0))
    .filter((f) => {
      if (f.source !== 'plantilla' || !f.templateId) return true;
      if (seen.has(f.templateId)) return false;
      seen.add(f.templateId);
      return true;
    });
}

export async function logFood(date: DayKey, foodId: number, qty = 1): Promise<number | undefined> {
  const f = await db.foods.get(foodId);
  if (!f) return undefined;
  return db.foodEntries.add({
    date,
    ts: Date.now(),
    foodId,
    text: f.name,
    qty,
    proteinG: Math.round(f.proteinG * qty * 10) / 10,
    kcal: f.kcal !== undefined ? Math.round(f.kcal * qty) : undefined,
  });
}

/** Guarda (o corrige) un plato estimado desde una descripción. Devuelve el id. */
export async function saveEstimatedFood(
  date: DayKey,
  e: { text: string; proteinG: number; kcal?: number; items: { key: string; qty: number }[]; veg: boolean },
  replaceId?: number,
): Promise<number> {
  const row = {
    date,
    text: e.text.trim(),
    qty: 1,
    proteinG: Math.round(e.proteinG),
    kcal: e.kcal !== undefined ? Math.round(e.kcal) : undefined,
    estimated: true,
    items: e.items,
    veg: e.veg || undefined,
  };
  if (replaceId !== undefined) {
    const prev = await db.foodEntries.get(replaceId);
    if (prev) {
      await db.foodEntries.put({ ...prev, ...row, id: replaceId });
      return replaceId;
    }
  }
  return db.foodEntries.add({
    ...row,
    ts: date === dayKey() ? Date.now() : keyToDate(date).getTime() + 3600e3 /* 13:00 */,
  });
}

/** Las descripciones que más repites (para registrarlas de nuevo en un toque). */
export function recentDescriptions(
  entries: { text: string; ts: number; estimated?: boolean; proteinG: number }[],
  max = 6,
) {
  const seen = new Map<string, { text: string; proteinG: number; ts: number; n: number }>();
  for (const e of entries) {
    if (!e.estimated) continue;
    const k = e.text.trim().toLowerCase();
    const prev = seen.get(k);
    if (!prev || e.ts > prev.ts)
      seen.set(k, { text: e.text.trim(), proteinG: e.proteinG, ts: e.ts, n: (prev?.n ?? 0) + 1 });
    else prev.n++;
  }
  return [...seen.values()].sort((a, b) => b.n - a.n || b.ts - a.ts).slice(0, max);
}

/* ---------- Peso corporal ---------- */

export async function weightPoints() {
  const logs = await db.dailyLogs.toArray();
  return logs.filter((l) => l.weightKg).map((l) => ({ date: l.date, kg: l.weightKg! }));
}

export async function trendOn(date: DayKey, fallback: number): Promise<number> {
  const pts = (await weightPoints()).filter((p) => p.date <= date);
  const t = weightTrend(pts, date);
  return t.length ? t[t.length - 1].trend : fallback;
}

/* ---------- Sesiones ---------- */

export async function activeSession(): Promise<Session | undefined> {
  const open = await db.sessions.where('status').anyOf('active', 'paused').toArray();
  // La que está en curso va antes que una en pausa, y la más reciente antes que una olvidada.
  return open.sort(
    (a, b) => Number(b.status === 'active') - Number(a.status === 'active') || b.startedAt - a.startedAt,
  )[0];
}

export async function startSession(
  date: DayKey,
  week: number,
  day: DayId,
  cycleId: string = C2,
): Promise<number> {
  // En una transacción: dos llamadas seguidas (doble toque, efecto repetido) no crean dos sesiones.
  return db.transaction('rw', [db.sessions, db.checkins], async () => {
    const existing = await db.sessions
      .where('date')
      .equals(date)
      .and((s) => s.week === week && s.day === day && s.status !== 'done' && cycleOf(s) === cycleId)
      .first();
    if (existing?.id) {
      if (existing.status === 'paused') await resumeSession(existing.id);
      return existing.id;
    }
    const ck = await db.checkins.get(date);
    return db.sessions.add({
      date,
      week,
      day,
      status: 'active',
      startedAt: Date.now(),
      readiness: ck?.score,
      warmupDone: [],
      cycleId,
      source: 'registrado',
    });
  });
}

export async function pauseSession(id: number) {
  await db.sessions.update(id, { status: 'paused', pausedAt: Date.now() });
}

export async function resumeSession(id: number) {
  const s = await db.sessions.get(id);
  if (!s) return;
  const extra = s.pausedAt ? Date.now() - s.pausedAt : 0;
  await db.sessions.update(id, {
    status: 'active',
    pausedAt: undefined,
    pausedMs: (s.pausedMs ?? 0) + extra,
  });
}

/** Solo lo que registraste en la app se edita o se borra; el historial importado no se toca. */
export const canEditSession = (s: Pick<Session, 'source'>) => sourceOf(s) === 'registrado';

export interface SessionSnapshot {
  session: Session;
  sets: SetLog[];
  suggestions: Suggestion[];
}

/**
 * Borra una sesión registrada, sus series y sus sugerencias pendientes, y devuelve una copia
 * para deshacer. Las sugerencias ya aceptadas o ignoradas se quedan (son decisiones tuyas y se
 * deshacen en el Plan). Nunca borra una sesión importada del ciclo 1.
 */
export async function deleteSession(id: number): Promise<SessionSnapshot | undefined> {
  return db.transaction('rw', [db.sessions, db.sets, db.suggestions], async () => {
    const session = await db.sessions.get(id);
    if (!session || !canEditSession(session)) return undefined;
    const sets = await db.sets.where('sessionId').equals(id).toArray();
    const suggestions = (await db.suggestions.where('sessionId').equals(id).toArray()).filter(
      (x) => x.status === 'pendiente',
    );
    await db.sets.bulkDelete(sets.map((x) => x.id!));
    await db.suggestions.bulkDelete(suggestions.map((x) => x.id!));
    await db.sessions.delete(id);
    return { session, sets, suggestions };
  });
}

/** Deshace deleteSession: vuelve a poner todo con los mismos ids. */
export async function restoreSession(snap: SessionSnapshot) {
  await db.transaction('rw', [db.sessions, db.sets, db.suggestions], async (tx) => {
    writeVerbatim(tx);
    await db.sessions.put(snap.session);
    if (snap.sets.length) await db.sets.bulkPut(snap.sets);
    if (snap.suggestions.length) await db.suggestions.bulkPut(snap.suggestions);
  });
}

/** Cambia la fecha de una sesión registrada y la de sus series (la semana del plan no cambia). */
export async function moveSession(id: number, date: DayKey) {
  await db.transaction('rw', [db.sessions, db.sets], async () => {
    const s = await db.sessions.get(id);
    if (!s || !canEditSession(s) || s.date === date) return;
    await db.sessions.update(id, { date });
    await db.sets.where('sessionId').equals(id).modify({ date });
  });
}

export function setE1rm(s: Pick<SetLog, 'kg' | 'reps' | 'rir' | 'bodyweightKg'>): number | null {
  if (!s.kg && !s.bodyweightKg) return null;
  const load = (s.kg ?? 0) + (s.bodyweightKg ?? 0);
  return e1rm(load, s.reps ?? 0, s.rir ?? 0);
}

/**
 * Guarda una serie. Cada lugar de la sesión (ejercicio y número de serie) tiene una sola: dos toques
 * seguidos llegan antes de que la pantalla se entere del primero, y sin esto la serie quedaba repetida.
 * Con keepExisting (el toque de «como planeada») gana la que ya está: puede tener el peso real.
 */
export async function saveSet(
  set: Omit<SetLog, 'id' | 'e1rm'> & { id?: number },
  { keepExisting = false }: { keepExisting?: boolean } = {},
): Promise<number> {
  return db.transaction('rw', [db.sets, db.sessions], async () => {
    // toArray y no un filtro de Dexie: el filtro lee fila por fila y en WebKit más que duplicaba la espera.
    const prev = set.id
      ? await db.sets.get(set.id)
      : (await db.sets.where('sessionId').equals(set.sessionId).toArray()).find(
          (x) => x.rowIndex === set.rowIndex && x.setIndex === set.setIndex,
        );
    if (prev && !set.id) {
      if (keepExisting) return prev.id!;
      set = { ...set, id: prev.id, ts: prev.ts };
    }
    if (!set.cycleId) {
      // Al corregir una serie se conserva su ciclo y su origen (antes se perdían y pasaba al ciclo 2).
      const s = prev?.cycleId ? undefined : await db.sessions.get(set.sessionId);
      set = {
        ...set,
        cycleId: prev?.cycleId ?? (s ? cycleOf(s) : C2),
        source: set.source ?? prev?.source ?? 'registrado',
      };
    }
    // Sin equipo: el kg es el de la mochila, no una carga de gimnasio; un 1RM estimado no tendría sentido.
    const e = set.cycleId === SE ? null : setE1rm(set);
    if (set.id) {
      await db.sets.put({ ...set, id: set.id, e1rm: e });
      return set.id;
    }
    return db.sets.add({ ...set, e1rm: e });
  });
}

/**
 * Última carga usada en un ejercicio (para pre-llenar accesorios). Respeta las sugerencias aceptadas:
 * con `week` (del ciclo 2), solo desde la semana en que empiezan. Lo estimado no cuenta.
 */
export async function lastLoadFor(exerciseId: string, week?: number): Promise<number | undefined> {
  const sets = (await db.sets.where('exerciseId').equals(exerciseId).sortBy('ts')).filter(isReal);
  const last = [...sets].reverse().find((s) => s.kg);
  const adjs = ofBlock(
    await db.loadAdjustments.where('exerciseId').equals(exerciseId).toArray(),
    await getSettings(),
  ).filter((a) => a.absoluteKg && (week === undefined || a.fromWeek <= week));
  const lastAdj = adjs.sort((a, b) => b.createdAt - a.createdAt)[0];
  const before = last && cycleOf(last) === C2 && last.week < (lastAdj?.fromWeek ?? 0);
  if (lastAdj && (!last || before || lastAdj.createdAt > last.ts)) return lastAdj.absoluteKg;
  return last?.kg ?? undefined;
}

/** Más de una hora sin anotar series: la sesión se quedó abierta y ya habías terminado. */
export const IDLE_MS = 60 * 60_000;

/**
 * Minutos de una sesión sin las pausas. Si quedó abierta, cuenta hasta la última serie: la duración
 * multiplica la carga, y una noche entera la dañaría por semanas. Sin series y muy larga, no se sabe.
 */
export function sessionMinutes(
  s: Pick<Session, 'startedAt' | 'pausedMs'>,
  endedAt: number,
  setTimes: number[],
): number | undefined {
  const active = endedAt - s.startedAt - (s.pausedMs ?? 0);
  const last = Math.max(...setTimes, s.startedAt);
  const idle = endedAt - last - (s.pausedMs ?? 0);
  if (idle <= IDLE_MS) return Math.max(1, Math.round(active / 60_000));
  return setTimes.length ? Math.max(1, Math.round((last - s.startedAt) / 60_000)) : undefined;
}

/** Cierra la sesión: guarda RPE, evalúa reglas y crea sugerencias. */
export async function finishSession(program: Program, sessionId: number, rpe: number, notes?: string) {
  const endedAt = Date.now();
  // En una transacción: un doble toque no la cierra dos veces ni repite sugerencias.
  const s = await db.transaction('rw', [db.sessions, db.sets], async () => {
    const cur = await db.sessions.get(sessionId);
    if (!cur || cur.status === 'done') return undefined;
    const times = (await db.sets.where('sessionId').equals(sessionId).toArray()).map((x) => x.ts);
    const durationMin = sessionMinutes(cur, endedAt, times);
    await db.sessions.update(sessionId, { status: 'done', endedAt, rpe, notes, durationMin });
    return cur;
  });
  if (!s) return [];
  // Las reglas de progresión son del ciclo 2: una sesión del ciclo 1 no genera sugerencias.
  if (cycleOf(s) !== C2) return [];

  const loadAdjs = ofBlock(await db.loadAdjustments.toArray(), await getSettings());
  // Las series extra no cuentan para las reglas: el plan se evalúa con las series que pide.
  const sets = (await db.sets.where('sessionId').equals(sessionId).toArray()).filter((x) => !x.extra);
  const logged: LoggedSet[] = sets.map((x) => ({
    rowIndex: x.rowIndex,
    setIndex: x.setIndex,
    exerciseId: x.plannedExerciseId ?? x.exerciseId,
    role: x.role,
    reps: x.reps,
    kg: x.kg,
    rir: x.rir,
    broken: x.broken,
    done: true,
    targetReps: x.targetReps,
  }));
  const prevSetsCache = new Map<string, LoggedSet[] | undefined>();
  for (const exId of ['incline_bench', 'overhead_press']) {
    const prevSessions = await db.sessions
      .where('status')
      .equals('done')
      .and((x) => x.id !== sessionId && x.date <= s.date && cycleOf(x) === C2)
      .sortBy('date');
    let found: LoggedSet[] | undefined;
    for (const ps of prevSessions.reverse()) {
      const st = await db.sets
        .where('sessionId')
        .equals(ps.id!)
        .and((x) => (x.plannedExerciseId ?? x.exerciseId) === exId)
        .toArray();
      if (st.length) {
        found = st.map((x) => ({ ...x, done: true, exerciseId: exId }));
        break;
      }
    }
    prevSetsCache.set(exId, found);
  }
  const now = Date.now();
  const settings = await getSettings();
  const past = await db.suggestions.toArray();
  // Si ya dijiste dos veces que no a subir un ejercicio, no insiste (ver domain/followup.ts).
  const paused = pausedRaises(past, now, settings?.raisesResumed);
  const drafts = evaluateSession(program, { week: s.week, day: s.day, sets: logged }, loadAdjs, (id) =>
    prevSetsCache.get(id),
  ).filter((d) => !(isRaise(d.kind) && d.exerciseId && paused.has(d.exerciseId)));
  drafts.push(...(await rollbacks(program, s, sets, ofBlock(past, settings))));

  // Descarga anticipada
  const ratios = await recentPerformanceRatios(program, 2, s.date);
  const colors = (
    await db.checkins.where('date').between(addDays(s.date, -1), s.date, true, true).sortBy('date')
  ).map((c) => c.color);
  const deloadReason = shouldSuggestDeload(ratios, colors.length === 2 ? colors : []);
  const out: Suggestion[] = drafts.map((d) => ({ ...d, status: 'pendiente', sessionId, createdAt: now }));
  if (deloadReason && s.week < 8) {
    out.push({
      kind: 'deload',
      status: 'pendiente',
      week: s.week + 1,
      text: 'Considera adelantar una semana de descarga',
      detail: deloadReason,
      sessionId,
      createdAt: now,
    });
  }
  // Evita duplicados pendientes del mismo tipo/ejercicio/semana
  const pending = ofBlock(await db.suggestions.where('status').equals('pendiente').toArray(), settings);
  const fresh = out.filter(
    (o) => !pending.some((p) => p.kind === o.kind && p.exerciseId === o.exerciseId && p.week === o.week),
  );
  if (fresh.length) await db.suggestions.bulkAdd(fresh);
  return fresh;
}

/** Accesorios que aceptaste subir y no salieron en esta sesión, la primera con esa carga. */
async function rollbacks(
  program: Program,
  session: Session,
  sets: SetLog[],
  past: Suggestion[],
): Promise<SuggestionDraft[]> {
  if (isDeload(program, session.week)) return [];
  const ids = new Set(sets.map((x) => x.exerciseId));
  const asked = past.filter(
    (p) => p.kind === 'accessory' && p.status === 'aceptada' && p.exerciseId && ids.has(p.exerciseId),
  );
  if (!asked.length) return [];
  const real = followSets(await db.sets.toArray(), await db.sessions.toArray());
  const out: SuggestionDraft[] = [];
  for (const p of asked) {
    const o = outcomeOf(p, real);
    const nxt = nextRow(program, [], session.week, p.exerciseId!, 'straight');
    if (!o || o.sessionId !== session.id || !nxt || out.some((d) => d.exerciseId === p.exerciseId)) continue;
    // La carga con la que salió la sugerencia: la de la sesión que la generó.
    const before = Math.max(
      0,
      ...real
        .filter((x) => x.sessionId === p.sessionId && x.exerciseId === p.exerciseId)
        .map((x) => x.kg ?? 0),
    );
    const d = rollbackDraft(
      p,
      o,
      program.exercises[p.exerciseId!]?.name ?? p.exerciseId!,
      before || undefined,
      nxt.week,
    );
    if (d) out.push({ ...d, day: nxt.day });
  }
  return out;
}

/** Ratio e1RM real / planeado del top set de básicos en las últimas sesiones (más reciente al final). */
export async function recentPerformanceRatios(
  program: Program,
  n: number,
  until: DayKey,
): Promise<(number | null)[]> {
  const sessions = (
    await db.sessions
      .where('status')
      .equals('done')
      .and((x) => x.date <= until && cycleOf(x) === C2)
      .sortBy('date')
  ).slice(-n);
  const loadAdjs = ofBlock(await db.loadAdjustments.toArray(), await getSettings());
  const out: (number | null)[] = [];
  for (const s of sessions) out.push(await sessionRatio(program, s, loadAdjs));
  return out;
}

export async function sessionRatio(
  program: Program,
  s: Session,
  loadAdjs: LoadAdjustment[],
): Promise<number | null> {
  const rows = effectiveRows(program, s.week, s.day, loadAdjs);
  const sets = await db.sets.where('sessionId').equals(s.id!).toArray();
  const ratios: number[] = [];
  for (const r of rows) {
    if (!r.exercise.main || r.test || r.plannedKg === undefined) continue;
    if (r.role === 'backoff') continue;
    const st = sets.filter((x) => x.rowIndex === r.index && !x.extra && x.kg !== null && x.reps);
    const best = st.sort((a, b) => (b.e1rm ?? 0) - (a.e1rm ?? 0))[0];
    if (!best) continue;
    const bw = best.bodyweightKg ?? 0;
    const ratio = performanceRatio(
      { kg: (best.kg ?? 0) + bw, reps: best.reps ?? 0, rir: best.rir ?? r.rirTarget?.[0] ?? 2 },
      { kg: r.plannedKg + bw, reps: r.repsMin ?? 1, rir: r.rirTarget?.[0] ?? 2 },
    );
    if (ratio) ratios.push(ratio);
  }
  if (!ratios.length) return null;
  return ratios.reduce((a, b) => a + b, 0) / ratios.length;
}

/* ---------- Sugerencias y ajustes ---------- */

const SUGGESTION_TABLES = [db.suggestions, db.loadAdjustments, db.calendarAdjustments, db.settings];

/** Acepta una sugerencia. En una transacción: un doble toque no suma la carga dos veces. */
export async function acceptSuggestion(program: Program, id: number) {
  await db.transaction('rw', SUGGESTION_TABLES, async () => {
    const s = await db.suggestions.get(id);
    if (!s || s.status !== 'pendiente') return;
    const patch: Partial<Suggestion> = { status: 'aceptada', resolvedAt: Date.now() };
    if (s.kind === 'deload') {
      const settings = await getSettings();
      const calAdjs = ofBlock(await db.calendarAdjustments.toArray(), settings);
      const cfg = calendarConfig(settings!, program, calAdjs);
      // Inserta la descarga el próximo lunes
      const today = dayKey();
      const tl = buildTimeline(cfg);
      const nextMonday = tl.map((t) => t.monday).find((m) => m > today) ?? addDays(today, 7);
      patch.calendarAdjustmentId = await db.calendarAdjustments.add({
        kind: 'deload',
        monday: nextMonday,
        createdAt: Date.now(),
        note: s.detail,
      });
    } else if (s.adjustment) {
      patch.loadAdjustmentId = await db.loadAdjustments.add({
        ...s.adjustment,
        reason: s.text,
        createdAt: Date.now(),
        suggestionId: id,
      });
    }
    await db.suggestions.update(id, patch);
  });
}

export async function ignoreSuggestion(id: number) {
  await db.transaction('rw', db.suggestions, async () => {
    const s = await db.suggestions.get(id);
    if (s?.status === 'pendiente')
      await db.suggestions.update(id, { status: 'ignorada', resolvedAt: Date.now() });
  });
}

export async function undoSuggestion(id: number) {
  await db.transaction('rw', SUGGESTION_TABLES, async () => {
    const s = await db.suggestions.get(id);
    if (!s) return;
    if (s.loadAdjustmentId) await db.loadAdjustments.delete(s.loadAdjustmentId);
    if (s.calendarAdjustmentId) await db.calendarAdjustments.delete(s.calendarAdjustmentId);
    await db.suggestions.update(id, {
      status: 'pendiente',
      resolvedAt: undefined,
      loadAdjustmentId: undefined,
      calendarAdjustmentId: undefined,
    });
  });
}

/* ---------- Récords ---------- */

export interface PR {
  exerciseId: string;
  e1rm: number;
  kg: number;
  reps: number;
  date: DayKey;
  week: number;
  setId: number;
}

export function bestBy(sets: SetLog[]): Map<string, PR> {
  const best = new Map<string, PR>();
  for (const s of sets) {
    if (!s.e1rm || !s.id || !isReal(s)) continue;
    const id = s.exerciseId;
    const cur = best.get(id);
    if (!cur || s.e1rm > cur.e1rm)
      best.set(id, {
        exerciseId: id,
        e1rm: s.e1rm,
        kg: s.kg ?? 0,
        reps: s.reps ?? 0,
        date: s.date,
        week: s.week,
        setId: s.id,
      });
  }
  return best;
}

/** Récords logrados en una sesión: e1RM mejor que todo lo anterior (y que la línea base del ciclo 1). */
export async function sessionPRs(
  program: Program,
  sessionId: number,
): Promise<{ exerciseId: string; e1rm: number; prev: number; kg: number; reps: number }[]> {
  const sets = await db.sets.where('sessionId').equals(sessionId).toArray();
  const s = await db.sessions.get(sessionId);
  if (!s) return [];
  const prevAll = await db.sets
    .where('ts')
    .below(Math.min(...sets.map((x) => x.ts), Date.now()))
    .toArray();
  const prevBest = bestBy(prevAll.filter((x) => x.sessionId !== sessionId));
  const now = bestBy(sets);
  const out: { exerciseId: string; e1rm: number; prev: number; kg: number; reps: number }[] = [];
  for (const [id, pr] of now) {
    const ex = program.exercises[id];
    if (!ex?.e1rm) continue;
    const base = program.baselinePRs.find((b) => b.exerciseId === id);
    const baseE = base
      ? (e1rm(
          base.kg +
            (base.loadType === 'bw_plus' ? (sets.find((x) => x.exerciseId === id)?.bodyweightKg ?? 0) : 0),
          Number(base.reps.split('-')[0]),
          0,
        ) ?? 0)
      : 0;
    const prev = Math.max(prevBest.get(id)?.e1rm ?? 0, baseE);
    if (pr.e1rm > prev + 0.01) out.push({ exerciseId: id, e1rm: pr.e1rm, prev, kg: pr.kg, reps: pr.reps });
  }
  return out;
}

export async function plannedMondayOf(program: Program, week: number) {
  const settings = await getSettings();
  const calAdjs = ofBlock(await db.calendarAdjustments.toArray(), settings);
  return mondayOfWeek(week, calendarConfig(settings!, program, calAdjs));
}

export async function planToday(program: Program, date = dayKey()) {
  const settings = await getSettings();
  const calAdjs = ofBlock(await db.calendarAdjustments.toArray(), settings);
  return planFor(date, calendarConfig(settings!, program, calAdjs));
}

/**
 * Pone las kcal de un alimento y completa SOLO los registros de ese alimento que no tenían kcal
 * (nunca cambia un valor que ya existía). Devuelve cuántos registros completó.
 */
export async function setFoodKcal(foodId: number, kcal: number): Promise<number> {
  return db.transaction('rw', [db.foods, db.foodEntries], async () => {
    await db.foods.update(foodId, { kcal });
    let n = 0;
    await db.foodEntries
      .where('foodId')
      .equals(foodId)
      .modify((e: FoodEntry) => {
        if (e.kcal === undefined || e.kcal === null) {
          e.kcal = Math.round(kcal * e.qty);
          n++;
        }
      });
    return n;
  });
}
