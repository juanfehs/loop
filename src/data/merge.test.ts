import { beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { db, TABLES } from './db';
import { writeVerbatim } from './changes';
import { importCycle1 } from './cycles';
import { exportAll, importAll, parseExport, previewMerge, type ExportFile } from './dataio';
import { exampleRows, readRows, type Rows } from './fixtures/device';
import { buildCycle1Program, historySchema } from './history';
import { mergeDay } from './merge';
import { programSchema } from './programSchema';
import { acceptSuggestion, ensureMealTemplates } from './repo';

const program = programSchema.parse(
  JSON.parse(readFileSync(new URL('../../public/programa_plantilla.json', import.meta.url), 'utf8')),
);
const history = historySchema.parse(
  JSON.parse(readFileSync(new URL('./fixtures/historial_ejemplo.json', import.meta.url), 'utf8')),
);
const DATA = TABLES.filter((t) => t !== 'backups');

/** The database plays one phone at a time: this wipes it and puts these rows, as they are. */
async function device(rows: Rows) {
  await db.transaction(
    'rw',
    TABLES.map((t) => db.table(t)),
    async (tx) => {
      writeVerbatim(tx);
      for (const t of TABLES) {
        await db.table(t).clear();
        if (rows[t]?.length) await db.table(t).bulkAdd(rows[t]);
      }
    },
  );
}
const save = async (): Promise<ExportFile> =>
  parseExport(JSON.parse(JSON.stringify(await exportAll({ includePhotos: true }))));
const all = () => readRows(db, DATA);
/** Workouts with their sets, without numeric ids: what a person would see. */
async function workouts() {
  const sets = await db.sets.toArray();
  return (await db.sessions.toArray())
    .map((s) => ({
      when: s.startedAt,
      day: s.day,
      sets: sets
        .filter((x) => x.sessionId === s.id)
        .map((x) => `${x.exerciseId} ${x.rowIndex}.${x.setIndex} ${x.kg}x${x.reps}`)
        .sort(),
    }))
    .sort((a, b) => a.when - b.when);
}

beforeEach(async () => {
  await device({});
});

describe('combining a file', () => {
  it('two phones that used the same numbers for different workouts keep both', async () => {
    const other = exampleRows();
    other.sessions[0] = { ...other.sessions[0], startedAt: 90_000, date: '2026-11-20', day: 'C' };
    other.sessions.length = 1;
    other.sets = other.sets.slice(0, 2).map((s) => ({ ...s, kg: 99, date: '2026-11-20' }));
    await device(other);
    const file = await save();
    await device(exampleRows());
    const before = await workouts();

    const tally = await importAll(file, 'merge');
    expect(tally?.sessions).toMatchObject({ added: 1, updated: 0 });
    const after = await workouts();
    expect(after).toHaveLength(3);
    expect(after.slice(0, 2)).toEqual(before);
    expect(after[2].sets).toEqual(['back_squat 0.0 99x8', 'back_squat 0.1 99x7']);
  });

  it('importing its own backup, once or twice, changes nothing', async () => {
    await device(exampleRows());
    const before = await all();
    const file = await save();
    for (let i = 0; i < 2; i++) {
      const tally = (await importAll(file, 'merge'))!;
      for (const [t, n] of Object.entries(tally))
        expect([t, n.added, n.updated, n.kept]).toEqual([t, 0, 0, 0]);
    }
    expect(await all()).toEqual(before);
  });

  it('an old backup does not undo later edits, and brings back what is missing', async () => {
    await device(exampleRows());
    const file = await save();
    await db.sets.update(21, { kg: 80 });
    await db.sets.delete(22);
    await db.foodEntries.update(1, { text: 'Arepa con queso', proteinG: 14 });
    const tally = (await importAll(file, 'merge'))!;
    expect(tally.sets).toMatchObject({ added: 1, kept: 1, updated: 0 });
    expect(tally.foodEntries).toMatchObject({ added: 0, kept: 1 });
    expect((await db.sets.get(21))?.kg).toBe(80);
    expect(await db.sets.where('sessionId').equals(7).count()).toBe(2);
    expect(await db.foodEntries.count()).toBe(2);
  });

  it('a later edit made on the other phone comes in', async () => {
    await device(exampleRows());
    await db.sets.update(21, { kg: 85 });
    await db.sessions.update(7, { notes: 'desde el otro' });
    const file = await save();
    await device(exampleRows());
    const tally = (await importAll(file, 'merge'))!;
    expect(tally.sets).toMatchObject({ updated: 1, added: 0 });
    expect((await db.sets.get(21))?.kg).toBe(85);
    expect((await db.sessions.get(7))?.notes).toBe('desde el otro');
    // It keeps the date of the edit, not the date of the import: a third phone must be able to compare.
    const edited = file.tables.sets!.find((s) => s.id === 21)!.updatedAt;
    expect(edited).toBeGreaterThan(0);
    expect((await db.sets.get(21))?.updatedAt).toBe(edited);
  });

  it('never touches the workout in progress, nor opens a second one', async () => {
    await device(exampleRows());
    await db.sessions.update(9, { status: 'done', endedAt: 9999 });
    const finished = await save();
    await device(exampleRows());
    await importAll(finished, 'merge');
    expect((await db.sessions.get(9))?.status).toBe('paused');

    const other = exampleRows();
    other.sessions = [{ ...other.sessions[1], startedAt: 70_000, status: 'active' }];
    other.sets = other.sets.slice(2).map((s) => ({ ...s, ts: 71_000 }));
    other.suggestions = other.loadAdjustments = [];
    await device(other);
    const open = await save();
    await device(exampleRows());
    await importAll(open, 'merge');
    const came = (await db.sessions.toArray()).find((s) => s.startedAt === 70_000)!;
    expect(came).toMatchObject({ status: 'done', endedAt: 71_000 });
    expect(await db.sets.where('sessionId').equals(came.id!).count()).toBe(1);
    expect(await db.sessions.where('status').anyOf('active', 'paused').count()).toBe(1);
  });

  it('a set whose exercise was changed is one set, not two', async () => {
    await device(exampleRows());
    const file = await save();
    await db.sets.update(21, { exerciseId: 'front_squat' });
    await importAll(file, 'merge');
    expect(await db.sets.where('sessionId').equals(7).count()).toBe(2);
    expect((await db.sets.get(21))?.exerciseId).toBe('front_squat');
  });

  it('meals point to the right food, and references stay inside this phone', async () => {
    const other = exampleRows();
    other.foods = [{ ...other.foods[1], id: 1, name: 'Ajiaco', createdAt: 77 }];
    other.foodEntries = [{ ...other.foodEntries[0], id: 1, foodId: 1, text: 'Ajiaco', ts: 78 }];
    other.sessions = other.sets = other.suggestions = other.loadAdjustments = [];
    await device(other);
    const file = await save();
    await device(exampleRows());
    await importAll(file, 'merge');
    const meal = (await db.foodEntries.toArray()).find((e) => e.text === 'Ajiaco')!;
    expect((await db.foods.get(meal.foodId!))?.name).toBe('Ajiaco');
    expect((await db.foods.get(1))?.name).toBe('Avena');
  });

  it('a suggestion accepted on both phones raises the load once', async () => {
    const base = exampleRows();
    base.loadAdjustments = [];
    base.suggestions = [
      {
        ...base.suggestions[0],
        status: 'pendiente',
        loadAdjustmentId: undefined,
        adjustment: { exerciseId: 'back_squat', fromWeek: 3, deltaKg: 2.5 },
      },
    ];
    await device(base);
    await acceptSuggestion(program, 5);
    const file = await save();
    await device(base);
    await acceptSuggestion(program, 5);
    await importAll(file, 'merge');
    expect(await db.loadAdjustments.count()).toBe(1);

    // The same when the other phone accepted it later, so its version of the suggestion comes in.
    const mine = await save();
    const later = JSON.parse(JSON.stringify(file)) as ExportFile;
    for (const s of later.tables.suggestions!) s.updatedAt = Date.now() + 60_000;
    for (const a of later.tables.loadAdjustments!) Object.assign(a, { createdAt: 1, uid: 'other', id: 40 });
    for (const s of later.tables.suggestions!) Object.assign(s, { loadAdjustmentId: 40, resolvedAt: 1 });
    await importAll(mine, 'replace');
    const [before] = await db.loadAdjustments.toArray();
    expect((await importAll(later, 'merge'))?.suggestions.updated).toBe(1);
    expect(await db.loadAdjustments.toArray()).toEqual([before]);
    expect((await db.suggestions.get(5))?.loadAdjustmentId).toBe(before.id);

    // Accepted only on the other phone: the suggestion and its adjustment come in linked.
    await device({ ...base, suggestions: [{ ...base.suggestions[0], updatedAt: 1 }] });
    await importAll(file, 'merge');
    const [adj] = await db.loadAdjustments.toArray();
    const s = (await db.suggestions.get(5))!;
    expect(s).toMatchObject({ status: 'aceptada', loadAdjustmentId: adj.id });
  });

  it('a new suggestion comes in with its adjustment, each pointing at the other', async () => {
    await device(exampleRows());
    const file = await save();
    const mine = exampleRows();
    mine.suggestions = [
      { ...mine.suggestions[0], createdAt: 1, loadAdjustmentId: undefined, status: 'ignorada' },
    ];
    mine.loadAdjustments = [];
    await device(mine);
    await importAll(file, 'merge');
    const [adj] = await db.loadAdjustments.toArray();
    const s = (await db.suggestions.get(adj.suggestionId!))!;
    expect(s).toMatchObject({ createdAt: 2100, loadAdjustmentId: adj.id, sessionId: 7 });
  });

  it('cycle 1 and meal templates, created on each phone, are not repeated', async () => {
    const p1 = buildCycle1Program(history, program);
    const seed = async () => {
      await device({});
      await ensureMealTemplates(program);
      await importCycle1(history, p1, '2026-12-20');
    };
    await seed();
    const file = await save();
    await seed();
    const n = { s: await db.sessions.count(), x: await db.sets.count(), f: await db.foods.count() };
    expect(n.s).toBeGreaterThan(40);
    const tally = (await importAll(file, 'merge'))!;
    expect([tally.sessions.added, tally.sets.added, tally.foods.added]).toEqual([0, 0, 0]);
    expect({ s: await db.sessions.count(), x: await db.sets.count(), f: await db.foods.count() }).toEqual(n);
  });

  it('cycle 1 imported by Loop 0.16, without identity, also matches', async () => {
    const p1 = buildCycle1Program(history, program);
    await importCycle1(history, p1, '2026-12-20');
    const file = await save();
    const old = JSON.parse(JSON.stringify(file)) as ExportFile;
    for (const rows of Object.values(old.tables))
      for (const r of rows as Record<string, unknown>[]) {
        delete r.uid;
        delete r.updatedAt;
      }
    const tally = (await importAll(old, 'merge'))!;
    expect(tally.sessions).toMatchObject({ added: 0, kept: 0, updated: 0 });
    expect(tally.sets).toMatchObject({ added: 0, kept: 0, updated: 0 });
  });

  it('an imported program beats the template of a new phone, whatever the dates', async () => {
    await device(exampleRows());
    const file = await save();
    const fresh = [{ id: 'program', json: { schema: 'template' }, origin: 'plantilla', updatedAt: 999 }];
    await device({ files: fresh });
    await importAll(file, 'merge');
    expect((await db.files.get('program'))?.origin).toBe('importado');
    // And the other way round, the template of the file does not replace it.
    await device({ files: fresh });
    const template = await save();
    await device(exampleRows());
    await importAll(template, 'merge');
    expect((await db.files.get('program'))?.origin).toBe('importado');
  });

  it('demo data and sets without a workout stay out, and are counted', async () => {
    const other = exampleRows();
    other.sessions.push({ ...other.sessions[0], id: 50, startedAt: 1, demo: 1 });
    other.sets.push({ ...other.sets[0], id: 51, sessionId: 777 });
    await device(other);
    const file = await save();
    await device(exampleRows());
    const tally = (await importAll(file, 'merge'))!;
    expect(tally.sessions).toMatchObject({ added: 0, skipped: 1 });
    expect(tally.sets).toMatchObject({ added: 0, skipped: 1 });
  });

  it('the preview says exactly what combining does, and writes nothing', async () => {
    const other = exampleRows();
    other.sessions[0] = { ...other.sessions[0], startedAt: 90_000 };
    await device(other);
    const file = await save();
    await device(exampleRows());
    const before = await all();
    const preview = await previewMerge(file);
    expect(await all()).toEqual(before);
    expect(await importAll(file, 'merge')).toEqual(preview);
  });
});

describe('the same day on two phones', () => {
  const day = (x: object) => ({ date: '2026-11-02', ...x });
  it('different fields both stay and drinks add up', () => {
    const { row, conflict } = mergeDay(
      day({ weightKg: 70, waterEvents: [{ ts: 1, ml: 500 }], updatedAt: 9 }),
      day({
        sleepH: 7,
        waterEvents: [
          { ts: 1, ml: 500 },
          { ts: 0, ml: 250 },
        ],
        updatedAt: 5,
      }),
    );
    expect(conflict).toBe(false);
    expect(row).toEqual(
      day({
        weightKg: 70,
        sleepH: 7,
        waterEvents: [
          { ts: 0, ml: 250 },
          { ts: 1, ml: 500 },
        ],
        updatedAt: 9,
      }),
    );
  });
  it('the same field: the latest edit wins and, if unknown, this phone', () => {
    expect(
      mergeDay(day({ weightKg: 70, updatedAt: 1 }), day({ weightKg: 71, updatedAt: 2 })).row.weightKg,
    ).toBe(71);
    const r = mergeDay(day({ weightKg: 70 }), day({ weightKg: 71 }));
    expect([r.row.weightKg, r.conflict]).toEqual([70, true]);
  });
  it('a real weight never becomes approximate, and it replaces an approximate one', () => {
    const approx = day({ weightKg: 68, fatPct: 15, fatMethod: 'espejo', approx: true, importedFrom: 'c1' });
    const real = day({ weightKg: 70 });
    expect(mergeDay(real, approx).row).toEqual(real);
    expect(mergeDay(approx, real).row).toEqual(real);
    expect(mergeDay(day({ sleepH: 7 }), approx).row).toEqual({ ...approx, sleepH: 7 });
  });
});

describe('any two phones that drift apart', () => {
  /** Small deterministic generator, so a failure can be repeated. */
  const rng = (seed: number) => () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };

  it('end up with every workout of both, once, and combining again changes nothing', async () => {
    for (let seed = 1; seed <= 25; seed++) {
      const r = rng(seed);
      let clock = 1_000_000 + seed;
      const drift = async (label: string) => {
        for (let i = 0; i < 8; i++) {
          clock += 1 + Math.floor(r() * 1000);
          const p = r();
          if (p < 0.5) {
            const sessionId = await db.sessions.add({
              date: '2026-12-01',
              week: 6,
              day: 'A',
              status: 'done',
              startedAt: clock,
              notes: label,
              cycleId: 'macrociclo-2',
              source: 'registrado',
            });
            for (let k = 0; k < 1 + Math.floor(r() * 3); k++)
              await db.sets.add({
                sessionId,
                date: '2026-12-01',
                week: 6,
                exerciseId: 'back_squat',
                rowIndex: 0,
                setIndex: k,
                role: 'straight',
                kg: Math.floor(r() * 100),
                reps: 5,
                ts: clock + k,
              });
          } else if (p < 0.7) await db.sets.update(21, { kg: Math.floor(r() * 100) });
          else if (p < 0.85)
            await db.dailyLogs.put({
              ...(await db.dailyLogs.get('2026-11-03'))!,
              [r() < 0.5 ? 'weightKg' : 'waistCm']: 60 + Math.floor(r() * 30),
            });
          else await db.foodEntries.add({ date: '2026-12-01', ts: clock, text: label, qty: 1, proteinG: 5 });
        }
      };
      await device(exampleRows());
      await drift('A');
      const a = await save();
      const wa = await workouts();
      await device(exampleRows());
      await drift('B');
      const wb = await workouts();
      const mealsB = await db.foodEntries.count();

      await importAll(a, 'merge');
      const merged = await workouts();
      const starts = merged.map((w) => w.when);
      expect(new Set(starts).size, `seed ${seed}`).toBe(starts.length);
      expect(starts, `seed ${seed}`).toEqual(
        [...new Set([...wa, ...wb].map((w) => w.when))].sort((x, y) => x - y),
      );
      for (const w of [...wa, ...wb].filter((w) => w.when > 1_000_000))
        expect(merged, `seed ${seed}`).toContainEqual(w);
      expect(await db.foodEntries.count()).toBe(mealsB + a.tables.foodEntries!.length - 2);
      const ids = new Set((await db.sessions.toArray()).map((s) => s.id));
      expect((await db.sets.toArray()).every((x) => ids.has(x.sessionId))).toBe(true);

      const once = await all();
      await importAll(a, 'merge');
      expect(await all(), `seed ${seed}`).toEqual(once);
    }
  }, 60_000);
});
