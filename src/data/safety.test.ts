import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db, DB_VERSION, TABLES } from './db';
import { createV3Device, exampleRows, readRows } from './fixtures/device';
import {
  copiesDb,
  KEEP,
  listCopies,
  openAsIs,
  PHOTOS_TIMEOUT_MS,
  prepareDatabase,
  SafetyCopyError,
  takeCopy,
} from './safety';
import { exportAsIs, exportCopy, importAll, parseExport, restoreCopy } from './dataio';

const ALL = Object.keys(exampleRows());
/** The example as `readRows` returns it (photo bytes instead of a file). */
const expected = async () => {
  const r = exampleRows();
  r.photos = r.photos.map((p) => ({ ...p, blob: [1, 2, 3, 250] }));
  return r;
};

beforeEach(async () => {
  vi.restoreAllMocks();
  await db.delete();
  await copiesDb.delete();
  await copiesDb.open();
});

describe('updating the database from Loop 0.16', () => {
  it('covers every table that existed', () => {
    expect(ALL.sort()).toEqual([...TABLES].sort());
  });

  it('copies everything before touching it, and the update rewrites no row', async () => {
    await createV3Device(exampleRows());
    expect(await prepareDatabase()).toBe('copied');

    const raw = (await openAsIs())!;
    expect(raw.verno).toBe(3); // still not updated: the copy came first
    raw.close();

    await db.open();
    expect(db.verno).toBe(DB_VERSION);
    expect(await readRows(db, ALL)).toEqual(await expected());
    expect(await db.outbox.count()).toBe(0);

    const [copy] = await listCopies();
    expect(copy).toMatchObject({ reason: 'actualizar', fromVersion: 3, toVersion: DB_VERSION });
    expect(copy.counts).toMatchObject({ sessions: 2, sets: 3, photos: 1, files: 1 });
  });

  it('if the copy cannot be saved, the database stays as it was', async () => {
    await createV3Device(exampleRows());
    vi.spyOn(copiesDb.bodies, 'add').mockRejectedValue(new Error('QuotaExceededError'));
    await expect(prepareDatabase()).rejects.toThrow(SafetyCopyError);
    const raw = (await openAsIs())!;
    expect(raw.verno).toBe(3);
    expect(await readRows(raw, ALL)).toEqual(await expected());
    raw.close();
    expect(await listCopies()).toHaveLength(0);
    // The way out: a file with everything, without updating.
    const file = parseExport(JSON.parse(JSON.stringify(await exportAsIs())));
    expect(file.tables.sets).toHaveLength(3);
    expect(file.tables.photos).toHaveLength(1);
    expect(JSON.stringify(file)).not.toContain('TOKEN');
  });

  it('a copy that did not save every row is not accepted', async () => {
    await createV3Device(exampleRows());
    const get = copiesDb.bodies.get.bind(copiesDb.bodies);
    vi.spyOn(copiesDb.bodies, 'get').mockImplementation((async (id: number) => {
      const b = (await get(id))!;
      return { ...b, tables: { ...b.tables, sets: b.tables.sets.slice(1) } };
    }) as never);
    await expect(prepareDatabase()).rejects.toThrow(/incompleta en sets: 2 de 3/);
    expect(await copiesDb.copies.count()).toBe(0);
  });

  it('if reading the photos never ends, it does not wait forever: it copies the rest', async () => {
    await createV3Device(exampleRows());
    vi.spyOn(Blob.prototype, 'arrayBuffer').mockReturnValue(new Promise(() => undefined));
    const wait = globalThis.setTimeout;
    vi.spyOn(globalThis, 'setTimeout').mockImplementation(((fn: () => void, ms?: number) =>
      wait(fn, ms === PHOTOS_TIMEOUT_MS ? 1 : ms)) as never);
    expect(await prepareDatabase()).toBe('copied');
    expect((await listCopies())[0]).toMatchObject({ photosLeftOut: 1, counts: { sets: 3, photos: 0 } });
    // Replacing does touch the photos, so without them there is no copy and no change.
    await db.open();
    await expect(takeCopy('reemplazar')).rejects.toThrow(/tardaron demasiado/);
  });

  it('without room for the photos, it copies the rest and says so', async () => {
    await createV3Device(exampleRows());
    const add = copiesDb.bodies.add.bind(copiesDb.bodies);
    vi.spyOn(copiesDb.bodies, 'add').mockImplementation(((b: { tables: { photos: unknown[] } }) =>
      b.tables.photos.length ? Promise.reject(new Error('QuotaExceededError')) : add(b as never)) as never);
    expect(await prepareDatabase()).toBe('copied');
    expect((await listCopies())[0]).toMatchObject({ photosLeftOut: 1, counts: { sets: 3, photos: 0 } });
  });

  it('opening again after a failed update keeps one copy per version jump', async () => {
    await createV3Device(exampleRows());
    await prepareDatabase();
    await prepareDatabase();
    expect(await listCopies()).toHaveLength(1);
  });

  it('a new device, or one already updated, makes no copy', async () => {
    expect(await prepareDatabase()).toBe('new');
    expect(await openAsIs()).toBeNull(); // looking did not create it
    await db.open();
    db.close();
    expect(await prepareDatabase()).toBe('current');
    expect(await listCopies()).toHaveLength(0);
    await db.open();
  });
});

describe('copies before bulk operations', () => {
  beforeEach(async () => {
    await db.open();
  });
  const fill = async () => {
    const rows = exampleRows();
    for (const t of ALL) await db.table(t).bulkAdd(rows[t]);
  };

  it('going back to a copy leaves everything as it was, photos included', async () => {
    await fill();
    const before = await readRows(db, ALL);
    await takeCopy('importar');
    await db.sets.clear();
    await db.photos.clear();
    await db.sessions.update(7, { notes: 'x' });
    await db.settings.update('main', { backup: { repo: 'r', tokenPlain: 'NEW', includePhotos: true } });
    const [copy] = await listCopies();
    await restoreCopy(copy);
    const after = await readRows(db, ALL);
    // The GitHub connection is the one the device has now.
    expect((after.settings[0].backup as { tokenPlain: string }).tokenPlain).toBe('NEW');
    delete after.settings[0].backup;
    delete before.settings[0].backup;
    expect(after).toEqual(before);
    expect((await listCopies())[0].reason).toBe('recuperar'); // and going back can be undone
  });

  it('a copy can be saved as a normal Loop file, without the token', async () => {
    await fill();
    await takeCopy('importar');
    const file = parseExport(JSON.parse(JSON.stringify(await exportCopy((await listCopies())[0]))));
    expect(file.tables.sets).toHaveLength(3);
    expect(file.tables.photos).toHaveLength(1);
    expect(JSON.stringify(file)).not.toContain('TOKEN');
  });

  it('importing does nothing if the copy fails', async () => {
    await fill();
    const file = parseExport({
      schema: 'loop.export/1',
      exportedAt: '',
      app: '0.16.0',
      includesPhotos: false,
      tables: { dailyLogs: [{ date: '2026-12-01', weightKg: 1 }] },
    });
    vi.spyOn(copiesDb.bodies, 'add').mockRejectedValue(new Error('full'));
    for (const mode of ['merge', 'replace'] as const)
      await expect(importAll(file, mode)).rejects.toThrow(SafetyCopyError);
    expect(await db.sets.count()).toBe(3);
    expect(await db.dailyLogs.get('2026-12-01')).toBeUndefined();
  });

  it('replacing with a file without photos keeps the photos here', async () => {
    await fill();
    await importAll(
      parseExport({
        schema: 'loop.export/1',
        exportedAt: '',
        app: '0.16.0',
        includesPhotos: false,
        tables: { photos: [] },
      }),
      'replace',
    );
    expect(await db.sessions.count()).toBe(0);
    expect(await db.photos.count()).toBe(1);
    expect(await db.files.count()).toBe(1);
  });

  it(`keeps the last ${KEEP}, and never removes the one from an update`, async () => {
    await fill();
    await takeCopy('actualizar', { toVersion: 99 });
    for (let i = 0; i < KEEP + 3; i++) await takeCopy('importar');
    const all = await listCopies();
    expect(all.filter((c) => c.reason === 'importar')).toHaveLength(KEEP);
    expect(all.filter((c) => c.reason === 'actualizar')).toHaveLength(1);
    expect(await copiesDb.bodies.count()).toBe(KEEP + 1);
  });

  it('with nothing recorded there is nothing to copy', async () => {
    await db.settings.put(exampleRows().settings[0] as never);
    expect(await takeCopy('importar')).toBeUndefined();
  });
});
