import { changedFields } from './changes';
import { identify } from './identity';

/**
 * Combining a file with what is on the device, without overwriting or repeating anything.
 *
 * Rows are matched by identity (`identity.ts`), never by numeric id: session 12 in the file can be a
 * different workout from session 12 here. When both sides have the same row with different content, the
 * latest known edit wins; if there is no way to know, the device's stays. Nothing is ever deleted.
 *
 * This file only decides. `importAll` in `dataio.ts` writes the plan in one transaction.
 */

export type Row = Record<string, unknown>;
export type Tables = Partial<Record<string, Row[]>>;

export interface Tally {
  /** Rows only the file had. */
  added: number;
  /** Rows on both sides where the file's edit was newer, or filled in something missing. */
  updated: number;
  /** Rows that were already here, equal. */
  same: number;
  /** Rows on both sides, different, where the device's stays. */
  kept: number;
  /** Rows of the file with nothing to attach to (a set without its session) and demo data. */
  skipped: number;
}

export interface MergePlan {
  /** New rows, still with the file's ids. */
  adds: Record<string, Row[]>;
  /** Rows to replace here: `row` has the file's references, `id` is this device's key. */
  puts: Record<string, { id: unknown; row: Row }[]>;
  /** For each table, the file's id → this device's id. New rows are filled in when they are written. */
  ids: Record<string, Map<number, number>>;
  tally: Record<string, Tally>;
}

const num = (v: unknown) => (typeof v === 'number' ? v : 0);
const newer = (a: Row, b: Row) => num(a.updatedAt) > num(b.updatedAt);
const json = (v: unknown) => JSON.stringify(v);

/** References to other rows: their numbers differ between devices, so they are not a difference. */
const REFS = new Set(['sessionId', 'foodId', 'suggestionId', 'loadAdjustmentId', 'calendarAdjustmentId']);
const differs = (a: Row, b: Row) => changedFields(a, b).some((f) => !REFS.has(f));

const BODY = ['weightKg', 'fatPct', 'fatMethod'];
const ESTIMATE_MARKS = ['approx', 'importedFrom'];

/** Two versions of the same day. Different fields both stay; drinks add up. */
export function mergeDay(here: Row, file: Row): { row: Row; conflict: boolean } {
  const row: Row = { ...here };
  let conflict = false;
  const fileWins = newer(file, here);
  const skip = new Set(['date', 'updatedAt', 'waterEvents', 'demo', ...ESTIMATE_MARKS]);

  // An imported, approximate measurement never mixes with a real one, and the real one wins.
  const hasBody = (r: Row) => BODY.some((k) => r[k] !== undefined);
  if (hasBody(here) && hasBody(file) && !!here.approx !== !!file.approx) {
    for (const k of BODY) skip.add(k);
    if (here.approx) for (const k of [...BODY, ...ESTIMATE_MARKS]) row[k] = file[k];
  } else if (!hasBody(here) && hasBody(file)) for (const k of ESTIMATE_MARKS) row[k] = file[k];

  for (const [k, v] of Object.entries(file)) {
    if (skip.has(k) || v === undefined || json(v) === json(here[k])) continue;
    if (here[k] === undefined || fileWins) row[k] = v;
    else conflict = true;
  }
  type Drink = { ts: number; ml: number };
  const drinks = [...((here.waterEvents as Drink[]) ?? [])];
  for (const e of (file.waterEvents as Drink[]) ?? [])
    if (!drinks.some((x) => x.ts === e.ts && x.ml === e.ml)) drinks.push(e);
  if (drinks.length) row.waterEvents = drinks.sort((a, b) => a.ts - b.ts);

  for (const k of Object.keys(row)) if (row[k] === undefined) delete row[k];
  const at = Math.max(num(here.updatedAt), num(file.updatedAt));
  if (at) row.updatedAt = at;
  return { row, conflict };
}

export function planMerge(here: Tables, file: Tables): MergePlan {
  const plan: MergePlan = { adds: {}, puts: {}, ids: {}, tally: {} };
  const local = (t: string) => here[t] ?? [];
  const tally = (t: string) => (plan.tally[t] ??= { added: 0, updated: 0, same: 0, kept: 0, skipped: 0 });
  const idsOf = (t: string) => (plan.ids[t] ??= new Map());
  /** The file's rows that count: demo data stays out. */
  const incoming = (t: string) =>
    (file[t] ?? []).filter((r) => {
      if (r.demo) tally(t).skipped++;
      return !r.demo;
    });

  const add = (t: string, row: Row, uid?: string) => {
    (plan.adds[t] ??= []).push(uid ? { ...row, uid } : row);
    tally(t).added++;
  };
  const put = (t: string, id: unknown, row: Row) => {
    (plan.puts[t] ??= []).push({ id, row });
    tally(t).updated++;
  };
  /** Same row on both sides: replace, keep or nothing to do. */
  const settle = (t: string, mine: Row, theirs: Row, uid?: string, locked = false) => {
    if (typeof theirs.id === 'number') idsOf(t).set(theirs.id, mine.id as number);
    if (!differs(mine, theirs)) tally(t).same++;
    else if (!locked && newer(theirs, mine)) put(t, mine.id, uid ? { ...theirs, uid } : theirs);
    else tally(t).kept++;
  };

  const index = (t: string, sessions?: { mine: Map<number, string>; theirs: Map<number, string> }) => {
    const mineIds = identify(t, local(t), sessions?.mine);
    const theirs = identify(t, file[t] ?? [], sessions?.theirs);
    const byUid = new Map(local(t).map((r) => [mineIds.get(r.id as number), r]));
    return { mineIds, theirs, byUid };
  };

  /* Sessions */
  const S = index('sessions');
  const busy = local('sessions').some((s) => s.status !== 'done');
  for (const r of incoming('sessions')) {
    const uid = S.theirs.get(r.id as number)!;
    const mine = S.byUid.get(uid);
    // A workout in progress is never touched.
    if (mine) settle('sessions', mine, r, uid, mine.status !== 'done');
    else if (busy && r.status !== 'done') {
      // Only one workout can be open: the file's comes in as finished, with all its sets.
      const last = Math.max(
        num(r.startedAt),
        ...(file.sets ?? []).filter((x) => x.sessionId === r.id).map((x) => num(x.ts)),
      );
      add('sessions', { ...r, status: 'done', endedAt: r.endedAt ?? last, pausedAt: undefined }, uid);
    } else add('sessions', r, uid);
  }

  /* Sets, always inside their session */
  const X = index('sets', { mine: S.mineIds, theirs: S.theirs });
  const theirSessions = new Set((file.sessions ?? []).filter((s) => !s.demo).map((s) => s.id));
  const matched = new Set<unknown>();
  const rest: Row[] = [];
  const sets = incoming('sets');
  for (const r of sets) {
    const mine = X.byUid.get(X.theirs.get(r.id as number));
    if (mine) {
      matched.add(mine.id);
      settle('sets', mine, r, X.mineIds.get(mine.id as number));
    } else rest.push(r);
  }
  const slots = new Map<string, Row>();
  for (const m of local('sets'))
    if (!matched.has(m.id)) slots.set(`${m.sessionId}:${m.rowIndex}.${m.setIndex}`, m);
  for (const r of rest) {
    if (!theirSessions.has(r.sessionId as number)) {
      tally('sets').skipped++;
      continue;
    }
    const sessionHere = idsOf('sessions').get(r.sessionId as number);
    // Same place in the same workout with another exercise: one set that was changed, not two.
    const slot = `${sessionHere}:${r.rowIndex}.${r.setIndex}`;
    const mine = sessionHere === undefined ? undefined : slots.get(slot);
    if (mine) {
      slots.delete(slot);
      settle('sets', mine, r, X.mineIds.get(mine.id as number));
    } else add('sets', r, X.theirs.get(r.id as number));
  }

  /* Foods, meals and the other sport */
  const F = index('foods');
  for (const r of incoming('foods')) {
    const uid = F.theirs.get(r.id as number)!;
    // Old versions could sow a meal template twice: a repeated one is not brought in again.
    const mine = F.byUid.get(uid) ?? (r.templateId ? F.byUid.get(uid.split('#')[0]) : undefined);
    if (mine) settle('foods', mine, r, F.mineIds.get(mine.id as number));
    else add('foods', r, uid);
  }
  for (const t of ['foodEntries', 'kickboxing']) {
    const I = index(t);
    for (const r of incoming(t)) {
      const uid = I.theirs.get(r.id as number)!;
      const mine = I.byUid.get(uid);
      if (mine) settle(t, mine, r, uid);
      else add(t, r, uid);
    }
  }

  /* Suggestions and the plan adjustments they created */
  const G = index('suggestions');
  const linked = {
    loadAdjustments: 'loadAdjustmentId',
    calendarAdjustments: 'calendarAdjustmentId',
  } as const;
  /** For a suggestion of the file: its row here, and whether the file's version comes in. */
  const fate = new Map<unknown, { mine?: Row; comesIn: boolean }>();
  for (const r of incoming('suggestions')) {
    const uid = G.theirs.get(r.id as number)!;
    const mine =
      G.byUid.get(uid) ??
      (r.status === 'pendiente'
        ? local('suggestions').find(
            (l) =>
              l.status === 'pendiente' &&
              l.kind === r.kind &&
              l.exerciseId === r.exerciseId &&
              l.week === r.week,
          )
        : undefined);
    if (!mine) {
      fate.set(r.id, { comesIn: true });
      add('suggestions', r, uid);
      continue;
    }
    // If it was accepted here, its adjustment is already in the plan: undoing it is done here too.
    const applied = Object.values(linked).some((k) => mine[k] !== undefined);
    const locked = applied && r.status !== 'aceptada';
    fate.set(r.id, { mine, comesIn: !locked && differs(mine, r) && newer(r, mine) });
    settle('suggestions', mine, r, G.mineIds.get(mine.id as number), locked);
  }
  for (const [t, key] of Object.entries(linked)) {
    const A = index(t);
    for (const r of incoming(t)) {
      const uid = A.theirs.get(r.id as number)!;
      const mine = A.byUid.get(uid);
      if (mine) {
        settle(t, mine, r, uid);
        continue;
      }
      const from =
        r.suggestionId ?? (file.suggestions ?? []).find((s) => s[key] !== undefined && s[key] === r.id)?.id;
      const f = from === undefined ? undefined : fate.get(from);
      const already = f?.mine?.[key];
      if (already !== undefined) {
        // Accepted on both devices: one adjustment, or the load would go up twice.
        idsOf(t).set(r.id as number, already as number);
        tally(t).same++;
      } else if (f && !f.comesIn) tally(t).kept++;
      else add(t, r, uid);
    }
  }

  /* Tables with a key of their own */
  const days = new Map(local('dailyLogs').map((d) => [d.date, d]));
  for (const r of incoming('dailyLogs')) {
    const mine = days.get(r.date);
    if (!mine) {
      add('dailyLogs', r);
      continue;
    }
    const { row, conflict } = mergeDay(mine, r);
    if (changedFields(mine, row).length) put('dailyLogs', r.date, row);
    else tally('dailyLogs')[conflict ? 'kept' : 'same']++;
  }
  for (const [t, key] of [
    ['checkins', 'date'],
    ['cycles', 'id'],
  ] as const) {
    const byKey = new Map(local(t).map((r) => [r[key], r]));
    for (const r of incoming(t)) {
      const mine = byKey.get(r[key]);
      if (!mine) add(t, r);
      else if (!differs(mine, r)) tally(t).same++;
      else if (newer(r, mine)) put(t, r[key], r);
      else tally(t).kept++;
    }
  }
  const files = new Map(local('files').map((r) => [r.id, r]));
  for (const r of incoming('files')) {
    const mine = files.get(r.id);
    if (!mine) add('files', r);
    else if (json(mine.json) === json(r.json)) tally('files').same++;
    // A program someone imported beats the template a new phone adjusted on the welcome screen.
    // Between two of their own programs (imported or built here), the newest one.
    else if (
      mine.origin !== r.origin && (mine.origin === 'plantilla' || r.origin === 'plantilla')
        ? mine.origin === 'plantilla'
        : newer(r, mine)
    )
      put('files', r.id, r);
    else tally('files').kept++;
  }

  /* Photos have no edits: the same day, pose and size is the same photo */
  const photoKey = (p: Row) => `${p.date}|${p.pose}|${(p.blob as Blob).size}`;
  const have = new Set(local('photos').map(photoKey));
  for (const r of incoming('photos')) {
    if (have.has(photoKey(r))) tally('photos').same++;
    else add('photos', r);
  }

  if (!local('settings').length) for (const r of incoming('settings')) add('settings', r);
  return plan;
}
