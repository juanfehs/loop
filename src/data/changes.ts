import type {
  DBCore,
  DBCoreMutateRequest,
  DBCoreMutateResponse,
  DBCoreTable,
  Middleware,
  Transaction,
} from 'dexie';
import type { OutboxEntry } from './db';
import { naturalKey, newUid } from './identity';

/**
 * Change tracking, in one place, under every write in the app.
 *
 * 1. Marks rows: `uid` when they are created and `updatedAt` when something really changes. A screen that
 *    saves a row without its `uid` does not lose it.
 * 2. Once there is an account, records each change in the outbox inside the same transaction: either both
 *    are saved or neither is. Without an account the outbox stays empty.
 *
 * Uses Dexie promises (`.then`), not `async`: a native await would leave Dexie's transaction zone.
 */

/** Tables whose numeric id repeats across devices: they need a `uid`. */
export const UID_TABLES: ReadonlySet<string> = new Set([
  'sessions',
  'sets',
  'foods',
  'foodEntries',
  'kickboxing',
  'calendarAdjustments',
  'loadAdjustments',
  'suggestions',
]);
/** Tables whose key already means the same on every device (a date, a name). */
export const KEYED_TABLES: ReadonlySet<string> = new Set([
  'settings',
  'dailyLogs',
  'checkins',
  'cycles',
  'files',
]);
/** Fields that belong to this device and never leave it. */
export const DEVICE_FIELDS: Readonly<Record<string, readonly string[]>> = {
  settings: ['backup', 'lastBackupAt', 'lastExportAt', 'demoLoaded'],
};
const BOOKKEEPING = new Set(['id', 'uid', 'updatedAt']);

type Row = Record<string, unknown>;
const tracked = (t: string) => UID_TABLES.has(t) || KEYED_TABLES.has(t);

const verbatim = new WeakSet<object>();
/**
 * Inside this transaction rows are written exactly as they come: restoring a copy or a backup must not
 * look like an edit made now.
 */
export function writeVerbatim(tx: Transaction) {
  verbatim.add((tx as unknown as { idbtrans: object }).idbtrans);
}

/** Fields that differ between two versions of a row, without the bookkeeping. */
export function changedFields(before: Row | undefined, after: Row): string[] {
  const keys = new Set([...Object.keys(before ?? {}), ...Object.keys(after)]);
  return [...keys].filter(
    (k) => !BOOKKEEPING.has(k) && JSON.stringify(before?.[k]) !== JSON.stringify(after[k]),
  );
}

function mark(table: string, row: Row, before: Row | undefined, now: number): Row {
  const out = { ...row };
  if (UID_TABLES.has(table) && !out.uid) {
    // An old row keeps the identity it had before this edit, so an earlier backup still matches it.
    const uid = before ? (before.uid ?? naturalKey(table, before)) : newUid();
    if (uid) out.uid = uid;
  }
  // `files` writes its own date: when the program was imported or adjusted.
  if (table !== 'files') {
    const at = !before || changedFields(before, out).length ? now : before.updatedAt;
    if (at === undefined) delete out.updatedAt;
    else out.updatedAt = at;
  }
  return out;
}

function entriesFor(
  table: string,
  op: OutboxEntry['op'],
  rows: { before?: Row; after?: Row; key: unknown }[],
  at: number,
): OutboxEntry[] {
  const skip = new Set(DEVICE_FIELDS[table] ?? []);
  return rows.flatMap(({ before, after, key }): OutboxEntry[] => {
    const row = after ?? before;
    if (!row || row.demo) return [];
    const uid = UID_TABLES.has(table) ? (row.uid as string | undefined) : String(key);
    if (!uid) return [];
    if (op === 'del') return [{ table, uid, op, at }];
    const fields = changedFields(before, after!).filter((f) => !skip.has(f));
    return fields.length ? [{ table, uid, op, fields, at }] : [];
  });
}

function trackTable(core: DBCore, down: DBCoreTable): DBCoreTable {
  const { primaryKey } = down.schema;
  const capturing = new WeakMap<object, PromiseLike<boolean>>();
  const isOn = (trans: DBCoreMutateRequest['trans']) => {
    let on = capturing.get(trans);
    if (!on) {
      on = core
        .table('syncState')
        .get({ trans, key: 'main' })
        .then((s: { on?: boolean } | undefined) => !!s?.on);
      capturing.set(trans, on);
    }
    return on;
  };
  const record = (
    req: DBCoreMutateRequest,
    res: DBCoreMutateResponse,
    op: OutboxEntry['op'],
    rows: { before?: Row; after?: Row; key: unknown }[],
  ) => {
    const ok = rows.filter((_, i) => !res.failures[i]);
    const values = entriesFor(down.name, op, ok, Date.now());
    if (!values.length) return res;
    return core
      .table('outbox')
      .mutate({ type: 'add', trans: req.trans, values })
      .then(() => res);
  };

  const mutate = (req: DBCoreMutateRequest): PromiseLike<DBCoreMutateResponse> => {
    if ((req.trans as unknown as IDBTransaction).mode === 'versionchange') return down.mutate(req);
    return isOn(req.trans).then((on) => {
      if (req.type === 'deleteRange') {
        if (!on) return down.mutate(req);
        return down
          .query({
            trans: req.trans,
            values: true,
            query: { index: primaryKey, range: req.range },
            limit: Infinity,
          })
          .then(({ result }) =>
            down.mutate(req).then((res) =>
              record(
                req,
                res,
                'del',
                result.map((before: Row) => ({ before, key: primaryKey.extractKey!(before) })),
              ),
            ),
          );
      }
      if (req.type === 'delete') {
        if (!on) return down.mutate(req);
        return down.getMany({ trans: req.trans, keys: req.keys }).then((old) =>
          down.mutate(req).then((res) =>
            record(
              req,
              res,
              'del',
              req.keys.map((key, i) => ({ before: old[i], key })),
            ),
          ),
        );
      }

      const write = (before: (Row | undefined)[]) => {
        const now = Date.now();
        const values = verbatim.has(req.trans)
          ? req.values
          : req.values.map((v: Row, i) => mark(down.name, v, before[i], now));
        return down.mutate({ ...req, values } as DBCoreMutateRequest).then((res) =>
          on
            ? record(
                req,
                res,
                'put',
                values.map((after: Row, i) => ({
                  before: before[i],
                  after,
                  key: primaryKey.extractKey!(after),
                })),
              )
            : res,
        );
      };
      if (req.type === 'add' || (verbatim.has(req.trans) && !on)) return write([]);
      // A put replaces the whole row: read what was there to keep its identity and see what changed.
      const keys = req.keys ?? req.values.map((v) => primaryKey.extractKey!(v));
      const known = keys.flatMap((key, i) => (key === undefined ? [] : [{ key, i }]));
      if (!known.length) return write([]);
      return down.getMany({ trans: req.trans, keys: known.map((k) => k.key) }).then((rows) => {
        const before: (Row | undefined)[] = [];
        known.forEach(({ i }, n) => (before[i] = rows[n]));
        return write(before);
      });
    });
  };
  return { ...down, mutate: mutate as DBCoreTable['mutate'] };
}

export const changeTracking: Middleware<DBCore> = {
  stack: 'dbcore',
  name: 'loop-changes',
  create: (core) => ({
    ...core,
    transaction: (stores, mode, options) =>
      core.transaction(
        mode === 'readwrite' && stores.some(tracked)
          ? [...new Set([...stores, 'outbox', 'syncState'])]
          : stores,
        mode,
        options,
      ),
    table: (name) => (tracked(name) ? trackTable(core, core.table(name)) : core.table(name)),
  }),
};
