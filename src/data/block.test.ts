import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildProgram } from '../builder/build';
import type { AnswersInput } from '../builder/answers';
import { currentBlock, isPastBlock, ofBlock, startBlock } from './block';
import { db, defaultSettings } from './db';
import { exportAll, importAll, parseExport } from './dataio';
import { finishSession, lastLoadFor, saveSet, startSession, planToday } from './repo';
import { listCopies } from './safety';
import { C2, cycleOf, SE } from './sources';
import { parseProgram } from './userProgram';

const template = parseProgram(JSON.parse(readFileSync('public/programa_plantilla.json', 'utf8')));
const answers: AnswersInput = {
  goal: 'musculo',
  level: 1,
  weekdays: [1, 3, 5],
  minutes: 45,
  place: 'gimnasio',
  equipment: [],
  avoid: [],
  health: [],
};
const first = buildProgram(answers, template, '2027-01-06').program;
const second = buildProgram({ ...answers, weekdays: [2, 4] }, template, '2027-03-08').program;
const lift = first.weeks[0].days.A[0].exerciseId;
const at = (d: string) => vi.setSystemTime(new Date(`${d}T09:00:00-05:00`));

async function train(date: string, week: number, kg: number, cycle = C2) {
  at(date);
  const id = await startSession(date, week, 'A', cycle);
  for (const setIndex of [0, 1])
    await saveSet({
      sessionId: id,
      cycleId: cycle,
      date,
      week,
      exerciseId: lift,
      rowIndex: 0,
      setIndex,
      role: 'straight',
      reps: 8,
      kg,
      rir: 2,
      ts: Date.now(),
    });
  await finishSession(first, id, 7);
  return id;
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  at('2027-01-10');
  await Promise.all(db.tables.map((t) => t.clear()));
  await db.files.put({ id: 'program', json: first, origin: 'creador', updatedAt: Date.now() });
  await db.settings.put({ ...defaultSettings('2027-01-11'), onboarded: true });
});

describe('starting another routine', () => {
  it('files what was trained, changes no number, and starts clean', async () => {
    await train('2027-01-11', 1, 40);
    await train('2027-01-18', 2, 45);
    const away = await train('2027-01-20', 1, 0, SE);
    await db.loadAdjustments.add({
      exerciseId: lift,
      fromWeek: 1,
      absoluteKg: 90,
      reason: 'x',
      createdAt: Date.now(),
    });
    await db.calendarAdjustments.add({ kind: 'pause', monday: '2027-03-08', createdAt: Date.now() });
    const setsBefore = await db.sets.toArray();
    const copies = (await listCopies()).length;

    at('2027-03-08');
    await startBlock(second, first, { startDate: '2027-03-08' });

    const setsAfter = await db.sets.toArray();
    const numbers = (xs: typeof setsBefore) =>
      xs.map((s) => [s.id, s.sessionId, s.date, s.kg, s.reps, s.rir, s.e1rm]);
    expect(numbers(setsAfter)).toEqual(numbers(setsBefore));
    const sessions = await db.sessions.toArray();
    expect(sessions).toHaveLength(3);
    expect(sessions.filter((s) => isPastBlock(s.cycleId))).toHaveLength(2);
    expect(cycleOf(sessions.find((s) => s.id === away)!)).toBe(SE);
    expect(setsAfter.filter((s) => isPastBlock(s.cycleId))).toHaveLength(4);
    expect(await currentBlock()).toEqual({ workouts: 0, open: false });

    // The old program is kept next to the new one, and a copy was made before.
    const files = await db.files.toArray();
    expect(files.map((f) => f.id).sort()).toEqual(['program', 'program:bloque-2027-01-11']);
    expect(files.find((f) => f.id.startsWith('program:'))!.json).toEqual(first);
    expect((await db.cycles.toArray())[0]).toMatchObject({ id: 'bloque-2027-01-11', endDate: '2027-01-18' });
    expect((await listCopies()).length).toBe(copies + 1);

    // Old adjustments stay but do nothing: not the 90 kg, not the paused week.
    expect(await db.loadAdjustments.count()).toBe(1);
    expect(await lastLoadFor(lift, 1)).toBe(45);
    at('2027-03-09');
    expect((await planToday(second)).kind).toBe('gym');
    const s = await db.settings.get('main');
    expect(ofBlock(await db.loadAdjustments.toArray(), s)).toEqual([]);
  });

  it('can be done again and again, one filed block each time', async () => {
    await train('2027-01-11', 1, 40);
    at('2027-01-12');
    await startBlock(second, first, { startDate: '2027-01-11' });
    await train('2027-01-13', 1, 42);
    at('2027-01-14');
    await startBlock(first, second, { startDate: '2027-01-18' });
    // Nothing trained since: there is nothing to file.
    await startBlock(second, first, { startDate: '2027-01-18' });
    expect((await db.cycles.toArray()).map((c) => c.id)).toEqual([
      'bloque-2027-01-11',
      'bloque-2027-01-11-2',
    ]);
    expect(await db.sets.count()).toBe(4);
  });

  it('refuses with a workout open and leaves everything as it was', async () => {
    at('2027-01-11');
    await startSession('2027-01-11', 1, 'A');
    await expect(startBlock(second, first, { startDate: '2027-01-18' })).rejects.toThrow(/entreno abierto/);
    expect((await db.files.get('program'))!.json).toEqual(first);
    expect(await db.cycles.count()).toBe(0);
  });

  it('undoes everything if a step fails', async () => {
    await train('2027-01-11', 1, 40);
    const spy = vi.spyOn(db.settings, 'put').mockRejectedValueOnce(new Error('disk'));
    await expect(startBlock(second, first, { startDate: '2027-01-18' })).rejects.toThrow('disk');
    spy.mockRestore();
    expect((await db.files.get('program'))!.json).toEqual(first);
    expect((await db.sessions.toArray()).every((s) => cycleOf(s) === C2)).toBe(true);
    expect(await db.files.count()).toBe(1);
  });

  it('a backup made before does not bring the workouts back twice', async () => {
    await train('2027-01-11', 1, 40);
    // Rows from before the database had identities.
    await db.sessions.toCollection().modify((s) => void delete s.uid);
    await db.sets.toCollection().modify((s) => void delete s.uid);
    const before = parseExport(JSON.parse(JSON.stringify(await exportAll({ includePhotos: false }))));
    at('2027-03-08');
    await startBlock(second, first, { startDate: '2027-03-08' });
    await importAll(before, 'merge');
    expect(await db.sessions.count()).toBe(1);
    expect(await db.sets.count()).toBe(2);
    expect((await db.sessions.toArray())[0].cycleId).toBe('bloque-2027-01-11');
    expect((await db.files.get('program'))!.json).toEqual(second);
  });

  it('travels whole in an export and comes back the same', async () => {
    await train('2027-01-11', 1, 40);
    at('2027-03-08');
    await startBlock(second, first, { startDate: '2027-03-08' });
    const file = parseExport(JSON.parse(JSON.stringify(await exportAll({ includePhotos: false }))));
    const was = {
      sessions: await db.sessions.toArray(),
      files: await db.files.toArray(),
      cycles: await db.cycles.toArray(),
    };
    await Promise.all(db.tables.map((t) => t.clear()));
    await importAll(file, 'replace');
    expect({
      sessions: await db.sessions.toArray(),
      files: await db.files.toArray(),
      cycles: await db.cycles.toArray(),
    }).toEqual(was);
  });
});
