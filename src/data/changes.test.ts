import { beforeEach, describe, expect, it } from 'vitest';
import { db, defaultSettings, TABLES, type Session } from './db';
import { writeVerbatim } from './changes';

const session = (x: Partial<Session> = {}): Session => ({
  date: '2026-11-02',
  week: 2,
  day: 'A',
  status: 'done',
  startedAt: 1000,
  ...x,
});

beforeEach(async () => {
  for (const t of [...TABLES, 'outbox', 'syncState']) await db.table(t).clear();
  await db.outbox.clear();
});

/** Puts a row as an older version would have left it. */
const raw = (table: string, row: object) =>
  db.transaction('rw', db.table(table), async (tx) => {
    writeVerbatim(tx);
    return db.table(table).put(row);
  });

describe('marks on rows', () => {
  it('a new row gets a uid and a date, and keeps its uid when a screen saves it without one', async () => {
    const id = await db.sessions.add(session());
    const a = (await db.sessions.get(id))!;
    expect(a.uid).toMatch(/^[0-9a-f-]{32,36}$/);
    expect(a.updatedAt).toBeGreaterThan(0);
    await db.sessions.put({ ...session({ rpe: 8 }), id });
    expect(await db.sessions.get(id)).toMatchObject({ uid: a.uid, rpe: 8 });
  });

  it('two new rows never share a uid', async () => {
    await db.sessions.bulkAdd([session(), session()]);
    const [a, b] = await db.sessions.toArray();
    expect(a.uid).not.toBe(b.uid);
  });

  it('saving without changing anything is not an edit', async () => {
    await raw('dailyLogs', { date: '2026-11-02', weightKg: 70, updatedAt: 5 });
    await db.dailyLogs.put({ date: '2026-11-02', weightKg: 70 });
    expect((await db.dailyLogs.get('2026-11-02'))?.updatedAt).toBe(5);
    await db.dailyLogs.update('2026-11-02', { weightKg: 71 });
    expect((await db.dailyLogs.get('2026-11-02'))?.updatedAt).toBeGreaterThan(5);
  });

  it('an old row that is edited keeps the identity it had before the edit', async () => {
    const id = (await raw('foodEntries', {
      date: '2026-11-02',
      ts: 9,
      text: 'Arepa',
      qty: 1,
      proteinG: 5,
    })) as number;
    await db.foodEntries.update(id, { text: 'Arepa con queso' });
    expect((await db.foodEntries.get(id))?.uid).toBe('meal:2026-11-02:9:Arepa');
  });
});

describe('outbox', () => {
  const on = () => db.syncState.put({ id: 'main', on: true });
  const list = async () => (await db.outbox.toArray()).map(({ n: _n, at: _at, ...e }) => e);

  it('stays empty while there is no account', async () => {
    const id = await db.sessions.add(session());
    await db.sessions.update(id, { rpe: 7 });
    await db.sessions.delete(id);
    expect(await db.outbox.count()).toBe(0);
  });

  it('records what changed, whichever way it was written', async () => {
    await on();
    const id = await db.sessions.add(session());
    const { uid } = (await db.sessions.get(id))!;
    await db.outbox.clear();
    await db.sessions.update(id, { rpe: 7 });
    await db.sessions.where('date').equals('2026-11-02').modify({ notes: 'n' });
    await db.sessions.put({ ...(await db.sessions.get(id))!, rpe: 8 });
    await db.sessions.put((await db.sessions.get(id))!); // nothing changed
    await db.dailyLogs.put({ date: '2026-11-02', sleepH: 7 });
    expect(await list()).toEqual([
      { table: 'sessions', uid, op: 'put', fields: ['rpe'] },
      { table: 'sessions', uid, op: 'put', fields: ['notes'] },
      { table: 'sessions', uid, op: 'put', fields: ['rpe'] },
      { table: 'dailyLogs', uid: '2026-11-02', op: 'put', fields: ['date', 'sleepH'] },
    ]);
  });

  it('records deletes one by one, also when a whole table or a range goes', async () => {
    await on();
    await db.sessions.bulkAdd([session(), session({ week: 3 }), session({ week: 4 }), session({ week: 5 })]);
    const uids = (await db.sessions.toArray()).map((s) => s.uid);
    const [first] = await db.sessions.toArray();
    await db.outbox.clear();
    await db.sessions.delete(first.id!);
    await db.sessions.filter((s) => s.week === 3).delete();
    await db.sessions.clear();
    const l = await list();
    expect(l.every((e) => e.op === 'del')).toBe(true);
    expect(l.map((e) => e.uid)).toEqual(uids);
  });

  it('the change and its record are saved together or not at all', async () => {
    await on();
    await db.outbox.clear();
    await expect(
      db.transaction('rw', db.sessions, async () => {
        await db.sessions.add(session());
        throw new Error('stop');
      }),
    ).rejects.toThrow('stop');
    expect(await db.sessions.count()).toBe(0);
    expect(await db.outbox.count()).toBe(0);
  });

  it('demo data and what belongs to the device never go in', async () => {
    await on();
    await db.settings.put({ ...defaultSettings('2026-10-26'), onboarded: true });
    await db.outbox.clear();
    await db.sessions.add(session({ demo: 1 }));
    await db.settings.update('main', {
      lastBackupAt: 1,
      demoLoaded: true,
      backup: { repo: 'r', tokenPlain: 'TOKEN', includePhotos: false },
    });
    await db.backups.add({ ts: 1, target: 'archivo', bytes: 1, result: 'ok' });
    expect(await list()).toEqual([]);
    await db.settings.update('main', { heightCm: 180, lastBackupAt: 2 });
    expect(await list()).toEqual([{ table: 'settings', uid: 'main', op: 'put', fields: ['heightCm'] }]);
  });
});
