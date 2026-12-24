import { beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import Dexie from 'dexie';
import { programSchema } from './programSchema';
import { db, DB_VERSION, LoopDB, TABLES } from './db';
import { buildCycle1Program, cycle1Days, historySchema, untranslatedNotes } from './history';
import { confirmRow, correctRow, importCycle1, moveCycle1Start, undoCycle1Import } from './cycles';
import { C1, isReal } from './sources';
import { bestBy } from './repo';

const read = (f: string) => JSON.parse(readFileSync(new URL(`../../public/${f}`, import.meta.url), 'utf8'));
const program = programSchema.parse(read('programa_plantilla.json'));
const history = historySchema.parse(
  JSON.parse(readFileSync(new URL('./fixtures/historial_ejemplo.json', import.meta.url), 'utf8')),
);
const p1 = buildCycle1Program(history, program);
const AFTER = '2026-12-20'; // después del final del ciclo 1: se importa todo
const TODAY = '2026-12-04'; // viernes de la semana 17

beforeEach(async () => {
  await Promise.all(TABLES.map((t) => db.table(t).clear()));
});

describe('historial del ciclo 1', () => {
  it('trae 17 semanas y 51 sesiones con todas las notas traducidas', () => {
    expect(history.weeks).toHaveLength(17);
    expect(cycle1Days(history)).toHaveLength(51);
    expect(untranslatedNotes(history)).toEqual([]);
  });

  it('el programa del ciclo 2 no cambia al construir el del ciclo 1', () => {
    const fresh = programSchema.parse(read('programa_plantilla.json'));
    expect(program).toEqual(fresh);
  });
});

describe('importación del ciclo 1', () => {
  it('crea exactamente 51 sesiones y no duplica al importar otra vez', async () => {
    const r = await importCycle1(history, p1, AFTER);
    expect(r.sessions).toBe(51);
    const again = await importCycle1(history, p1, AFTER);
    expect(again).toEqual({ sessions: 0, sets: 0, bodyMetrics: 0, lifts: 0 });
    expect(await db.sessions.where('cycleId').equals(C1).count()).toBe(51);
    expect(await db.sets.count()).toBe(r.sets + r.lifts);
    expect(await db.dailyLogs.count()).toBe(r.bodyMetrics);
  });

  it('las cargas en kg coinciden con el JSON (excepto el inclinado reportado de la semana 14)', async () => {
    await importCycle1(history, p1, AFTER);
    const sessions = await db.sessions.where('cycleId').equals(C1).toArray();
    const sets = await db.sets.where('cycleId').equals(C1).toArray();
    let checked = 0;
    for (const w of history.weeks)
      for (const [d, day] of Object.entries(w.days)) {
        const s = sessions.find((x) => x.week === w.week && x.day === d)!;
        expect(s.source).toBe('plan_importado');
        for (const it of day!.items) {
          if (it.load.type !== 'kg' || it.load.kg === undefined) continue;
          const mine = sets.filter(
            (x) => x.sessionId === s.id && x.exerciseId === it.exerciseId && x.rowIndex >= 0,
          );
          const reported = mine.some((x) => x.source === 'reportado');
          if (reported) continue;
          expect(mine.map((x) => x.kg)).toContain(it.load.kg);
          checked++;
        }
      }
    expect(checked).toBeGreaterThan(50);
  });

  it('el inclinado de la semana 14 usa lo reportado y lo demás queda por confirmar', async () => {
    await importCycle1(history, p1, AFTER);
    const sets = await db.sets.where('cycleId').equals(C1).toArray();
    const w14 = sets.filter((s) => s.week === 14 && s.exerciseId === 'incline_bench' && s.rowIndex >= 0);
    expect(w14.length).toBeGreaterThan(0);
    for (const s of w14) expect([s.kg, s.reps, s.source]).toEqual([50, 5, 'reportado']);
    const later = sets.filter(
      (s) => s.week >= 10 && s.exerciseId === 'incline_bench' && s.source === 'plan_importado',
    );
    for (const s of later) expect(s.unverified).toBe(true);
    for (const s of sets.filter((x) => x.exerciseId === 'overhead_press' && x.source === 'plan_importado'))
      expect(s.unverified).toBe(true);
  });

  it('lo estimado no cuenta para récords; lo reportado sí', async () => {
    await importCycle1(history, p1, AFTER);
    const sets = await db.sets.toArray();
    for (const pr of bestBy(sets).values()) {
      const s = sets.find((x) => x.id === pr.setId)!;
      expect(isReal(s)).toBe(true);
      expect(s.source).not.toBe('plan_importado');
    }
  });

  it('con fecha de hoy (viernes S17) la sesión de hoy queda abierta para registrarla', async () => {
    const r = await importCycle1(history, p1, TODAY);
    expect(r.sessions).toBe(50);
    expect(await db.sessions.where('date').equals(TODAY).count()).toBe(0);
  });

  it('las mediciones nunca sobrescriben un registro propio', async () => {
    const m = history.reported.bodyMetrics[0];
    await db.dailyLogs.put({ date: m.date, weightKg: 90, sleepH: 8 });
    await importCycle1(history, p1, AFTER);
    expect(await db.dailyLogs.get(m.date)).toEqual({
      date: m.date,
      weightKg: 90,
      sleepH: 8,
      updatedAt: expect.any(Number),
    });
  });

  it('confirmar y corregir pasan las series a confirmadas', async () => {
    await importCycle1(history, p1, AFTER);
    const s = (await db.sets.where('source').equals('plan_importado').first())!;
    await confirmRow(s.sessionId, s.rowIndex);
    expect((await db.sets.get(s.id!))!.source).toBe('confirmado');
    await correctRow(s.sessionId, s.rowIndex, { kg: 100, reps: 5, rir: 2 });
    const after = (await db.sets.get(s.id!))!;
    expect([after.kg, after.reps, after.rir, after.source]).toEqual([100, 5, 2, 'confirmado']);
  });

  it('deshacer borra solo lo importado y conserva lo registrado en la app', async () => {
    const own = await db.sessions.add({
      date: '2026-11-02',
      week: 2,
      day: 'A',
      status: 'done',
      startedAt: 1,
      cycleId: 'macrociclo-2',
      source: 'registrado',
    });
    await db.sets.add({
      sessionId: own,
      date: '2026-11-02',
      week: 2,
      exerciseId: 'back_squat',
      rowIndex: 0,
      setIndex: 0,
      role: 'straight',
      kg: 100,
      reps: 5,
      rir: 2,
      ts: 1,
      cycleId: 'macrociclo-2',
      source: 'registrado',
    });
    await db.dailyLogs.put({ date: '2026-11-03', weightKg: 82 });
    await importCycle1(history, p1, AFTER);
    await undoCycle1Import();
    expect(await db.sessions.count()).toBe(1);
    expect(await db.sets.count()).toBe(1);
    expect(await db.dailyLogs.toArray()).toEqual([
      { date: '2026-11-03', weightKg: 82, updatedAt: expect.any(Number) },
    ]);
    expect(await db.cycles.count()).toBe(0);
  });

  it('mover la fecha de inicio corre sesiones y series', async () => {
    await importCycle1(history, p1, AFTER);
    const before = (await db.sessions.where('cycleId').equals(C1).sortBy('date'))[0];
    await moveCycle1Start(history, '2026-08-17');
    const after = (await db.sessions.where('cycleId').equals(C1).sortBy('date'))[0];
    expect(after.date).toBe('2026-08-' + String(Number(before.date.slice(8)) + 7).padStart(2, '0'));
    expect((await db.cycles.get(C1))!.startDate).toBe('2026-08-17');
  });
});

describe('migración de v0.6.0 (Dexie v1) a v0.7.0', () => {
  it('conserva todos los datos y solo agrega cycleId y source', async () => {
    const name = 'loop-migracion';
    const old = new Dexie(name);
    old.version(1).stores({
      settings: 'id',
      calendarAdjustments: '++id, kind, demo',
      loadAdjustments: '++id, exerciseId, demo',
      suggestions: '++id, status, sessionId, createdAt, demo',
      sessions: '++id, date, status, [week+day], demo',
      sets: '++id, sessionId, exerciseId, date, ts, demo',
      dailyLogs: 'date, demo',
      foods: '++id, name, barcode, favorite, source, demo',
      foodEntries: '++id, date, foodId, ts, demo',
      checkins: 'date, demo',
      kickboxing: '++id, date, demo',
      photos: '++id, date, pose, demo',
      backups: '++id, ts',
    });
    // Fixture con la forma de los datos de v0.6.0.
    const fixture = {
      settings: [{ id: 'app', onboarded: true, startDate: '2027-01-18', theme: 'system' }],
      sessions: [
        { id: 1, date: '2026-12-01', week: 1, day: 'A', status: 'done', startedAt: 1, endedAt: 2, rpe: 8 },
      ],
      sets: [
        {
          id: 1,
          sessionId: 1,
          date: '2026-12-01',
          week: 1,
          exerciseId: 'back_squat',
          rowIndex: 0,
          setIndex: 0,
          role: 'straight',
          kg: 100,
          reps: 5,
          rir: 2,
          e1rm: 133.3,
          ts: 5,
        },
      ],
      dailyLogs: [{ date: '2026-12-01', weightKg: 82.4, sleepH: 7.5, waterEvents: [{ ts: 1, ml: 500 }] }],
      foodEntries: [{ id: 1, date: '2026-12-01', name: 'Huevos', proteinG: 18, ts: 3 }],
      checkins: [{ date: '2026-12-01', score: 80, answers: { sleepH: 7.5 } }],
      kickboxing: [{ id: 1, date: '2026-12-02', minutes: 60, rpe: 7 }],
    };
    for (const [t, rows] of Object.entries(fixture)) await old.table(t).bulkAdd(rows);
    old.close();

    const neu = new LoopDB(name);
    await neu.open();
    expect(neu.verno).toBe(DB_VERSION);
    expect(await neu.settings.toArray()).toEqual(fixture.settings);
    expect(await neu.sessions.toArray()).toEqual([
      { ...fixture.sessions[0], cycleId: 'macrociclo-2', source: 'registrado' },
    ]);
    expect(await neu.sets.toArray()).toEqual([
      { ...fixture.sets[0], cycleId: 'macrociclo-2', source: 'registrado' },
    ]);
    expect(await neu.dailyLogs.toArray()).toEqual(fixture.dailyLogs);
    expect(await neu.foodEntries.toArray()).toEqual(fixture.foodEntries);
    expect(await neu.checkins.toArray()).toEqual(fixture.checkins);
    expect(await neu.kickboxing.toArray()).toEqual(fixture.kickboxing);
    expect(await neu.cycles.count()).toBe(0);
    expect(await neu.sets.where('cycleId').equals('macrociclo-2').count()).toBe(1);
    neu.close();
  });
});
