import { beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { programSchema } from './programSchema';
import { db, type SetLog } from './db';
import {
  deleteSession,
  ensureMealTemplates,
  finishSession,
  logFood,
  moveSession,
  restoreSession,
  saveSet,
  setFoodKcal,
  startSession,
  uniqueFoods,
} from './repo';
import { effectiveRows } from '../domain/program';

const program = programSchema.parse(
  JSON.parse(readFileSync(new URL('../../public/programa_plantilla.json', import.meta.url), 'utf8')),
);

beforeEach(async () => {
  await db.foods.clear();
  await db.foodEntries.clear();
  await db.sessions.clear();
  await db.sets.clear();
  await db.suggestions.clear();
});

describe('plantillas de comida', () => {
  it('dos siembras a la vez no duplican la biblioteca', async () => {
    await Promise.all([ensureMealTemplates(program), ensureMealTemplates(program)]);
    expect(await db.foods.count()).toBe(program.mealTemplates.length);
  });

  it('uniqueFoods oculta plantillas repetidas sin tocar las comidas propias', () => {
    const foods = [
      { id: 1, source: 'plantilla', templateId: 'desayuno', name: 'Desayuno' },
      { id: 2, source: 'propio', name: 'Arepa' },
      { id: 3, source: 'plantilla', templateId: 'desayuno', name: 'Desayuno' },
      { id: 4, source: 'propio', name: 'Arepa' },
    ];
    expect(uniqueFoods(foods).map((f) => f.id)).toEqual([1, 2, 4]);
  });
});

describe('kcal de una comida', () => {
  it('setFoodKcal solo completa los registros que no tenían kcal', async () => {
    const id = await db.foods.add({
      name: 'Almuerzo',
      portion: '1 plato',
      proteinG: 45,
      source: 'propio',
      createdAt: 1,
    });
    await logFood('2026-12-05', id, 1);
    await logFood('2026-12-06', id, 0.5);
    const kept = await db.foodEntries.add({
      date: '2026-12-04',
      ts: 1,
      foodId: id,
      text: 'Almuerzo',
      qty: 1,
      proteinG: 45,
      kcal: 700,
    });
    expect(await setFoodKcal(id, 820)).toBe(2);
    const entries = await db.foodEntries.orderBy('date').toArray();
    expect(entries.map((e) => e.kcal)).toEqual([700, 820, 410]);
    expect((await db.foodEntries.get(kept))?.kcal).toBe(700);
    expect((await db.foods.get(id))?.kcal).toBe(820);
  });
});

describe('empezar una sesión', () => {
  it('dos llamadas a la vez crean una sola sesión', async () => {
    const [a, b] = await Promise.all([
      startSession('2026-12-08', 1, 'B'),
      startSession('2026-12-08', 1, 'B'),
    ]);
    expect(a).toBe(b);
    expect(await db.sessions.where('date').equals('2026-12-08').count()).toBe(1);
  });
});

const set = (sessionId: number, over: Partial<SetLog> = {}) =>
  saveSet({
    sessionId,
    date: '2026-12-08',
    week: 1,
    exerciseId: 'barbell_curl',
    rowIndex: 0,
    setIndex: 0,
    role: 'straight',
    reps: 10,
    kg: 30,
    rir: 2,
    ts: 1,
    ...over,
  });

describe('una serie por lugar de la sesión', () => {
  const planned = (sessionId: number, over: Partial<SetLog> = {}) => ({
    sessionId,
    date: '2026-12-08',
    week: 1,
    exerciseId: 'barbell_curl',
    rowIndex: 0,
    setIndex: 0,
    role: 'straight' as const,
    reps: 10,
    kg: 30,
    rir: 2,
    ts: 1,
    ...over,
  });

  it('una ráfaga de toques guarda una sola serie', async () => {
    const id = await startSession('2026-12-08', 1, 'C');
    const ids = await Promise.all(
      Array.from({ length: 20 }, (_, i) => saveSet(planned(id, { ts: i + 1 }), { keepExisting: true })),
    );
    expect(new Set(ids).size).toBe(1);
    expect(await db.sets.toArray()).toEqual([expect.objectContaining({ reps: 10, kg: 30, ts: 1 })]);
  });

  it('el toque de «como planeada» no pisa el peso real que ya estaba', async () => {
    const id = await startSession('2026-12-08', 1, 'C');
    const sid = await saveSet(planned(id, { kg: 35, reps: 8 }));
    const before = await db.sets.get(sid);
    expect(await saveSet(planned(id, { ts: 2 }), { keepExisting: true })).toBe(sid);
    expect(await db.sets.toArray()).toEqual([before]);
  });

  it('guardar otra vez desde la hoja corrige la misma serie: conserva identidad y hora', async () => {
    const id = await startSession('2026-12-08', 1, 'C');
    const sid = await saveSet(planned(id));
    const before = await db.sets.get(sid);
    expect(await saveSet(planned(id, { kg: 32.5, ts: 9 }))).toBe(sid);
    const all = await db.sets.toArray();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ kg: 32.5, ts: 1, uid: before!.uid, source: 'registrado' });
    expect(all[0].e1rm).toBeGreaterThan(before!.e1rm!);
  });

  it('otra serie, otro ejercicio y otra sesión siguen siendo filas distintas', async () => {
    const a = await startSession('2026-12-08', 1, 'C');
    await saveSet(planned(a));
    await saveSet(planned(a, { setIndex: 1 }));
    await saveSet(planned(a, { rowIndex: 1 }));
    await saveSet(planned(a + 1));
    await saveSet(planned(a, { setIndex: 4, extra: true }));
    expect(await db.sets.count()).toBe(5);
  });
});

describe('editar y borrar sesiones', () => {
  it('borrar quita la sesión, sus series y sus sugerencias pendientes; deshacer lo devuelve igual', async () => {
    const id = await startSession('2026-12-08', 1, 'C');
    await set(id);
    await set(id, { setIndex: 1 });
    const pending = await db.suggestions.add({
      kind: 'increase',
      status: 'pendiente',
      sessionId: id,
      week: 2,
      text: 'x',
      detail: '',
      createdAt: 1,
    });
    const accepted = await db.suggestions.add({
      kind: 'increase',
      status: 'aceptada',
      sessionId: id,
      week: 2,
      text: 'y',
      detail: '',
      createdAt: 1,
    });
    const before = await db.sets.toArray();

    const snap = await deleteSession(id);
    expect(snap?.sets).toHaveLength(2);
    expect(await db.sessions.get(id)).toBeUndefined();
    expect(await db.sets.count()).toBe(0);
    expect(await db.suggestions.get(pending)).toBeUndefined();
    // Lo que ya aceptaste se queda: se deshace en el Plan.
    expect((await db.suggestions.get(accepted))?.status).toBe('aceptada');

    await restoreSession(snap!);
    expect((await db.sessions.get(id))?.day).toBe('C');
    expect(await db.sets.toArray()).toEqual(before);
    expect((await db.suggestions.get(pending))?.status).toBe('pendiente');
  });

  it('nunca borra ni mueve una sesión importada del historial', async () => {
    const id = await db.sessions.add({
      date: '2026-11-30',
      week: 17,
      day: 'C',
      status: 'done',
      startedAt: 1,
      cycleId: 'macrociclo-1',
      source: 'plan_importado',
    });
    await set(id, { date: '2026-11-30', source: 'plan_importado', cycleId: 'macrociclo-1' });
    expect(await deleteSession(id)).toBeUndefined();
    await moveSession(id, '2026-12-04');
    expect((await db.sessions.get(id))?.date).toBe('2026-11-30');
    expect((await db.sets.toArray())[0].date).toBe('2026-11-30');
  });

  it('cambiar la fecha mueve la sesión y sus series', async () => {
    const id = await startSession('2026-12-08', 17, 'C', 'macrociclo-1');
    await set(id);
    await set(id, { setIndex: 1 });
    await moveSession(id, '2026-12-04');
    expect((await db.sessions.get(id))?.date).toBe('2026-12-04');
    expect((await db.sets.toArray()).map((x) => x.date)).toEqual(['2026-12-04', '2026-12-04']);
  });

  it('las series extra no cambian las reglas de progresión', async () => {
    const rows = effectiveRows(program, 1, 'A', []);
    const r = rows.find(
      (x) => x.exercise.main && !x.test && x.plannedKg !== undefined && x.load.type === 'kg',
    )!;
    const run = async (lastSet: 'ninguna' | 'extra' | 'planeada') => {
      await db.sessions.clear();
      await db.sets.clear();
      await db.suggestions.clear();
      const id = await startSession('2026-12-08', 1, 'A');
      for (const row of rows.filter((x) => x.exerciseId === r.exerciseId))
        for (let i = 0; i < row.sets; i++)
          await set(id, {
            exerciseId: row.exerciseId,
            rowIndex: row.index,
            setIndex: i,
            role: row.role,
            kg: row.plannedKg,
            reps: row.repsMin,
            targetReps: row.repsMin,
            rir:
              lastSet === 'planeada' && i === row.sets - 1 && row.index === r.index
                ? 0
                : (row.rirTarget?.[0] ?? 2),
          });
      if (lastSet === 'extra')
        await set(id, {
          exerciseId: r.exerciseId,
          rowIndex: r.index,
          setIndex: r.sets,
          role: r.role,
          kg: r.plannedKg,
          reps: r.repsMin,
          rir: 0,
          extra: true,
        });
      const out = await finishSession(program, id, 7);
      return out.filter((x) => x.exerciseId === r.exerciseId).map((x) => x.text);
    };
    const base = await run('ninguna');
    // Control: una serie del plan a RIR 0 sí cambia la regla.
    expect(await run('planeada')).not.toEqual(base);
    // La misma serie como extra no la cambia.
    expect(await run('extra')).toEqual(base);
  });
});

describe('sueño y check-in sincronizados', () => {
  it('registrar el sueño después del check-in lo actualiza y recalcula su puntaje', async () => {
    const { saveSleep } = await import('./repo');
    const { readiness } = await import('../domain/readiness');
    await db.checkins.clear();
    await db.dailyLogs.clear();
    const answers = {
      sleepH: 8,
      sleepQuality: 5,
      soreness: 1,
      stress: 1,
      motivation: 5,
      knee: 0,
      lowBack: 0,
      hardSparringYesterday: false,
    };
    const r0 = readiness(answers, { sleepTargetH: 7.5 });
    await db.checkins.put({
      date: '2026-12-10',
      answers,
      score: r0.score,
      color: r0.color,
      recommendation: r0.message,
      ts: 1,
    });
    await saveSleep('2026-12-10', { sleepH: 5, sleepQuality: 2 }, 7.5);
    const ck = (await db.checkins.get('2026-12-10'))!;
    expect(ck.answers.sleepH).toBe(5);
    expect(ck.answers.sleepQuality).toBe(2);
    expect(ck.score).toBeLessThan(r0.score);
    expect(ck.color).toBe('amarillo');
    expect((await db.dailyLogs.get('2026-12-10'))?.sleepH).toBe(5);
  });

  it('sin check-in ese día solo guarda el sueño', async () => {
    const { saveSleep } = await import('./repo');
    await db.checkins.clear();
    await db.dailyLogs.put({ date: '2026-12-11', weightKg: 82.5 });
    await saveSleep('2026-12-11', { sleepH: 7.2 }, 7.5);
    expect(await db.checkins.count()).toBe(0);
    expect(await db.dailyLogs.get('2026-12-11')).toMatchObject({ weightKg: 82.5, sleepH: 7.2 });
  });
});

describe('check-in de un toque', () => {
  const day = '2026-12-14';
  beforeEach(async () => {
    await db.checkins.clear();
    await db.dailyLogs.clear();
    await db.kickboxing.clear();
  });

  it('guarda un día normal sin inventar un registro de sueño', async () => {
    const { saveQuickCheckin } = await import('./repo');
    const row = await saveQuickCheckin(day, 7.5);
    expect(row).toMatchObject({ quick: true, sleepAssumed: true, score: 85, color: 'verde' });
    expect(await db.dailyLogs.get(day)).toBeUndefined();
  });

  it('usa el sueño y el sparring que ya registraste', async () => {
    const { saveQuickCheckin } = await import('./repo');
    await db.dailyLogs.put({ date: day, sleepH: 5 });
    await db.kickboxing.add({
      date: '2026-12-13',
      minutes: 60,
      rpe: 9,
      sparring: true,
      hardSparring: true,
      srpe: 540,
    });
    const row = await saveQuickCheckin(day, 7.5);
    expect(row?.answers).toMatchObject({ sleepH: 5, hardSparringYesterday: true });
    expect(row?.sleepAssumed).toBeUndefined();
    expect(row?.color).toBe('amarillo');
  });

  it('no pisa un check-in que ya hiciste, y deshacer solo borra el suyo', async () => {
    const { saveQuickCheckin, undoQuickCheckin } = await import('./repo');
    const row = (await saveQuickCheckin(day, 7.5))!;
    expect(await saveQuickCheckin(day, 7.5)).toBeUndefined();
    await db.checkins.put({ ...row, quick: undefined, score: 60, ts: row.ts + 1 });
    await undoQuickCheckin(row);
    expect((await db.checkins.get(day))?.score).toBe(60);
    await db.checkins.put(row);
    await undoQuickCheckin(row);
    expect(await db.checkins.get(day)).toBeUndefined();
  });

  it('registrar el sueño después lo vuelve real', async () => {
    const { saveQuickCheckin, saveSleep } = await import('./repo');
    await saveQuickCheckin(day, 7.5);
    await saveSleep(day, { sleepH: 6.5 }, 7.5);
    const row = await db.checkins.get(day);
    expect(row?.answers.sleepH).toBe(6.5);
    expect(row?.sleepAssumed).toBeUndefined();
  });
});
