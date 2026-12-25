import { beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { programSchema } from './programSchema';
import { db, defaultSettings } from './db';
import { followUps, resumeRaises } from './followup';
import { acceptSuggestion, finishSession, ignoreSuggestion, lastLoadFor } from './repo';
import { C2, SE } from './sources';
import { effectiveRows } from '../domain/program';

/** Sugerir, probar y aprender, de punta a punta y con la base de datos. */
const program = programSchema.parse(
  JSON.parse(readFileSync(new URL('../../public/programa_plantilla.json', import.meta.url), 'utf8')),
);
/** Un accesorio con carga libre que se repite cada semana. */
const row = effectiveRows(program, 3, 'A', []).find(
  (r) =>
    r.exercise.category === 'accesorio' &&
    r.load.type === 'auto' &&
    r.repsMax &&
    effectiveRows(program, 4, 'A', []).some((x) => x.exerciseId === r.exerciseId),
)!;
const EX = row.exerciseId;

beforeEach(async () => {
  for (const t of [db.sessions, db.sets, db.suggestions, db.loadAdjustments, db.checkins, db.settings])
    await t.clear();
  await db.settings.put(defaultSettings('2027-01-18', 180, 80));
});

const wait = () => new Promise((r) => setTimeout(r, 3));

/** Una sesión con solo ese accesorio: todas las series con esas repeticiones y carga. */
async function train(week: number, reps: number, kg: number, cycleId = C2) {
  await wait();
  const id = await db.sessions.add({
    date: `2027-02-${String(week).padStart(2, '0')}`,
    week,
    day: 'A',
    status: 'active',
    startedAt: Date.now(),
    cycleId,
    source: 'registrado',
  });
  const r = effectiveRows(program, week, 'A', []).find((x) => x.exerciseId === EX)!;
  for (let i = 0; i < r.sets; i++)
    await db.sets.add({
      sessionId: id,
      cycleId,
      source: 'registrado',
      date: `2027-02-${String(week).padStart(2, '0')}`,
      week,
      exerciseId: EX,
      rowIndex: r.index,
      setIndex: i,
      role: r.role,
      reps: reps === Infinity ? r.repsMax! : reps,
      kg,
      rir: r.rirTarget?.[0] ?? 1,
      targetReps: r.repsMin,
      targetRir: r.rirTarget,
      ts: Date.now() + i,
    });
  await wait();
  await finishSession(program, id, 7);
  await wait();
  const mine = (await db.suggestions.where('sessionId').equals(id).toArray()).filter(
    (s) => s.exerciseId === EX,
  );
  return { id, mine };
}

describe('sugerir, probar y aprender', () => {
  it('una subida que no salió propone volver, y aceptarla cambia la carga de la próxima vez', async () => {
    const a = await train(3, Infinity, 20);
    expect(a.mine.map((s) => s.kind)).toEqual(['accessory']);
    await acceptSuggestion(program, a.mine[0].id!);
    expect(await lastLoadFor(EX, 4)).toBe(22.5);
    expect((await followUps()).list[0].outcome).toBeNull();

    const b = await train(4, 1, 22.5);
    expect(b.mine).toHaveLength(1);
    expect(b.mine[0]).toMatchObject({ kind: 'decrease', adjustment: { absoluteKg: 20 } });
    expect((await followUps()).list[0].outcome).toMatchObject({ result: 'falto', sessionId: b.id });
    await acceptSuggestion(program, b.mine[0].id!);
    expect(await lastLoadFor(EX, 5)).toBe(20);

    // Solo se propone una vez: después de la primera sesión ya no se juzga.
    expect((await train(5, 1, 22.5)).mine).toEqual([]);
  });

  it('una subida que salió se cuenta como buena y no propone volver', async () => {
    const a = await train(3, Infinity, 20);
    await acceptSuggestion(program, a.mine[0].id!);
    const b = await train(4, row.repsMin!, 22.5);
    expect(b.mine).toEqual([]);
    expect((await followUps()).list[0].outcome).toMatchObject({ result: 'salio', kg: 22.5 });
  });

  it('dos "no" seguidos dejan de ofrecerla, y reactivarla la trae de vuelta', async () => {
    for (const w of [3, 4]) {
      const s = await train(w, Infinity, 20);
      expect(s.mine).toHaveLength(1);
      await ignoreSuggestion(s.mine[0].id!);
    }
    expect((await followUps()).paused.has(EX)).toBe(true);
    expect((await train(5, Infinity, 20)).mine).toEqual([]);
    await resumeRaises(EX);
    expect((await followUps()).paused.size).toBe(0);
    expect((await train(6, Infinity, 20)).mine).toHaveLength(1);
  });

  it('un entreno sin equipo no juzga una sugerencia del ciclo', async () => {
    const a = await train(3, Infinity, 20);
    await acceptSuggestion(program, a.mine[0].id!);
    await train(4, 1, 22.5, SE);
    expect((await followUps()).list[0].outcome).toBeNull();
  });
});
