import type { Table } from 'dexie';
import Dexie from 'dexie';

/** Structure of the database in Loop 0.16 (v3), written out so later changes cannot alter the test. */
export const V3: Record<string, string> = {
  settings: 'id',
  calendarAdjustments: '++id, kind, demo',
  loadAdjustments: '++id, exerciseId, demo',
  suggestions: '++id, status, sessionId, createdAt, demo',
  sessions: '++id, date, status, [week+day], demo, cycleId',
  sets: '++id, sessionId, exerciseId, date, ts, demo, cycleId, source',
  dailyLogs: 'date, demo',
  foods: '++id, name, barcode, favorite, source, demo',
  foodEntries: '++id, date, foodId, ts, demo',
  checkins: 'date, demo',
  kickboxing: '++id, date, demo',
  photos: '++id, date, pose, demo',
  backups: '++id, ts',
  cycles: 'id',
  files: 'id',
};

export type Rows = Record<string, Record<string, unknown>[]>;

/** Made-up data with a bit of everything: a finished workout, an open one, days, meals and a plan change. */
export function exampleRows(): Rows {
  return {
    settings: [
      {
        id: 'main',
        onboarded: true,
        startDate: '2026-10-26',
        heightCm: 175,
        targetWeightKg: 75,
        barKg: 20,
        plates: [20, 10, 5],
        gymTime: '06:30',
        kickboxingTime: '18:00',
        theme: 'dark',
        sound: true,
        backup: { owner: 'example', repo: 'loop-data', tokenPlain: 'TOKEN', includePhotos: false },
        createdAt: 1,
      },
    ],
    sessions: [
      {
        id: 7,
        date: '2026-11-02',
        week: 2,
        day: 'A',
        status: 'done',
        startedAt: 1000,
        endedAt: 2000,
        cycleId: 'macrociclo-2',
        source: 'registrado',
        substitutions: { 3: 'bench_press' },
      },
      {
        id: 9,
        date: '2026-11-04',
        week: 2,
        day: 'B',
        status: 'paused',
        startedAt: 5000,
        cycleId: 'macrociclo-2',
        source: 'registrado',
      },
    ],
    sets: [
      { id: 21, sessionId: 7, exerciseId: 'back_squat', rowIndex: 0, setIndex: 0, kg: 60, reps: 8, ts: 1100 },
      { id: 22, sessionId: 7, exerciseId: 'back_squat', rowIndex: 0, setIndex: 1, kg: 60, reps: 7, ts: 1200 },
      {
        id: 23,
        sessionId: 9,
        exerciseId: 'bench_press',
        rowIndex: 0,
        setIndex: 0,
        kg: 40,
        reps: 8,
        ts: 5100,
      },
    ].map((s) => ({
      ...s,
      date: s.sessionId === 7 ? '2026-11-02' : '2026-11-04',
      week: 2,
      role: 'straight',
      cycleId: 'macrociclo-2',
      source: 'registrado',
    })),
    dailyLogs: [
      { date: '2026-11-02', weightKg: 70.4, waterEvents: [{ ts: 1300, ml: 500 }] },
      { date: '2026-11-03', sleepH: 7 },
    ],
    foods: [
      {
        id: 1,
        name: 'Avena',
        portion: '1 taza',
        proteinG: 10,
        source: 'plantilla',
        templateId: 'avena',
        createdAt: 3,
      },
      { id: 2, name: 'Arepa', portion: '1 und', proteinG: 5, source: 'propio', createdAt: 4 },
    ],
    foodEntries: [
      { id: 1, date: '2026-11-02', ts: 1400, foodId: 2, text: 'Arepa', qty: 2, proteinG: 10 },
      { id: 2, date: '2026-11-02', ts: 1400, foodId: 2, text: 'Arepa', qty: 1, proteinG: 5 },
    ],
    checkins: [{ date: '2026-11-02', answers: { knee: 1 }, score: 80, color: 'verde', ts: 900 }],
    kickboxing: [{ id: 4, date: '2026-11-03', minutes: 60, rpe: 7, sparring: false, srpe: 420 }],
    suggestions: [
      {
        id: 5,
        kind: 'increase',
        status: 'aceptada',
        exerciseId: 'back_squat',
        week: 3,
        text: 't',
        detail: 'd',
        sessionId: 7,
        loadAdjustmentId: 3,
        createdAt: 2100,
      },
    ],
    loadAdjustments: [
      {
        id: 3,
        exerciseId: 'back_squat',
        fromWeek: 3,
        deltaKg: 2.5,
        reason: 't',
        createdAt: 2200,
        suggestionId: 5,
      },
    ],
    calendarAdjustments: [{ id: 1, kind: 'pause', monday: '2026-11-09', createdAt: 9 }],
    photos: [
      {
        id: 1,
        date: '2026-11-02',
        pose: 'frente',
        blob: new Blob([new Uint8Array([1, 2, 3, 250])], { type: 'image/jpeg' }),
      },
    ],
    backups: [{ id: 1, ts: 10, target: 'archivo', bytes: 5, result: 'ok' }],
    cycles: [
      {
        id: 'macrociclo-1',
        title: 'c1',
        startDate: '2026-08-10',
        endDate: '2026-12-13',
        status: 'completed',
        source: 'x',
      },
    ],
    files: [{ id: 'program', json: { schema: 'x', big: [1, 2, 3] }, origin: 'importado', updatedAt: 50 }],
  };
}

/** Leaves the device as Loop 0.16 would: same name, version 3 and these rows. */
export async function createV3Device(rows: Rows, name = 'loop') {
  const old = new Dexie(name);
  old.version(3).stores(V3);
  await old.open();
  for (const [t, r] of Object.entries(rows)) await (old.table(t) as Table).bulkAdd(r);
  old.close();
}

export async function readRows(d: Dexie, tables: string[]): Promise<Rows> {
  const out: Rows = {};
  for (const t of tables)
    out[t] = await Promise.all(
      (await d.table(t).toArray()).map(async (r) =>
        r.blob ? { ...r, blob: [...new Uint8Array(await r.blob.arrayBuffer())] } : r,
      ),
    );
  return out;
}
