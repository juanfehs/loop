import { beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { programSchema, type DayId } from './programSchema';
import { db, type Session, type SetLog } from './db';
import {
  acceptSuggestion,
  activeSession,
  addWater,
  finishSession,
  lastLoadFor,
  sessionMinutes,
  undoSuggestion,
  undoWater,
} from './repo';
import { C1, C2 } from './sources';
import { gymSessions, planFor, type CalendarAdjustment, type CalendarConfig } from '../domain/calendar';
import { weightRate, weightTrend } from '../domain/body';
import { addDays } from '../domain/dates';
import { effectiveRows } from '../domain/program';
import { evaluateSession } from '../domain/progression';

/** Lo que falló al intentar romper la app en la 0.20: cada caso se probó antes de corregirlo. */
const program = programSchema.parse(
  JSON.parse(readFileSync(new URL('../../public/programa_plantilla.json', import.meta.url), 'utf8')),
);
const MIN = 60_000;

beforeEach(async () => {
  for (const t of [db.sessions, db.sets, db.suggestions, db.loadAdjustments, db.dailyLogs]) await t.clear();
});

const session = (p: Partial<Session>) =>
  db.sessions.add({
    date: '2027-02-01',
    week: 3,
    day: 'A',
    status: 'active',
    startedAt: Date.now(),
    cycleId: C2,
    source: 'registrado',
    ...p,
  });
const set = (p: Partial<SetLog>): SetLog => ({
  sessionId: 1,
  date: '2027-02-01',
  week: 3,
  exerciseId: 'x',
  rowIndex: 0,
  setIndex: 0,
  role: 'straight',
  reps: 8,
  kg: 20,
  rir: 2,
  ts: 1,
  ...p,
});

describe('sugerencias', () => {
  it('aceptar con doble toque suma la carga una vez, y deshacer la quita', async () => {
    const id = await db.suggestions.add({
      kind: 'increase',
      status: 'pendiente',
      week: 4,
      text: 'x',
      detail: '',
      exerciseId: 'incline_bench',
      createdAt: 1,
      adjustment: { exerciseId: 'incline_bench', fromWeek: 4, toWeek: 4, deltaKg: 2.5, role: 'all' },
    });
    await Promise.all([acceptSuggestion(program, id), acceptSuggestion(program, id)]);
    expect(await db.loadAdjustments.count()).toBe(1);
    await undoSuggestion(id);
    expect(await db.loadAdjustments.count()).toBe(0);
  });

  const evaluate = (week: number, day: DayId, rir?: number) =>
    evaluateSession(
      program,
      {
        week,
        day,
        sets: effectiveRows(program, week, day, []).flatMap((r) =>
          Array.from({ length: r.sets }, (_, i) => ({
            rowIndex: r.index,
            setIndex: i,
            exerciseId: r.exerciseId,
            role: r.role,
            reps: r.repsMin,
            kg: r.plannedKg ?? 20,
            rir: rir ?? r.rirTarget?.[0] ?? null,
            done: true,
            targetReps: r.repsMin,
          })),
        ),
      },
      [],
      () => undefined,
    );
  const deloads = program.weeks.filter((w) => w.deload).map((w) => w.week);

  it('hacer la descarga como dice el plan no sugiere subir nada', () => {
    expect(deloads).toEqual([8]);
    for (const d of ['A', 'B', 'C'] as const) expect(evaluate(8, d)).toEqual([]);
  });

  it('ninguna sugerencia cambia la carga de la semana de descarga ni pasa del final', () => {
    for (let w = 1; w <= program.meta.weeks; w++)
      for (const d of ['A', 'B', 'C'] as const)
        for (const rir of [undefined, 0, 3, 4])
          for (const s of evaluate(w, d, rir)) {
            expect(s.week, `${w}${d} ${s.text}`).toBeLessThanOrEqual(program.meta.weeks);
            expect(deloads).not.toContain(s.adjustment?.fromWeek);
          }
  });

  it('el top set fácil de la semana 7 da una sola subida por ejercicio', () => {
    const up = evaluate(7, 'A', 3).filter((s) => s.kind === 'increase' || s.kind === 'week7');
    expect(up.length).toBeGreaterThan(0);
    expect(new Set(up.map((s) => s.exerciseId)).size).toBe(up.length);
  });
});

describe('carga que se propone en un accesorio', () => {
  it('no sale de una serie estimada', async () => {
    await db.sets.add(set({ kg: 99, source: 'plan_importado', cycleId: C1 }));
    expect(await lastLoadFor('x')).toBeUndefined();
  });

  it('una subida aceptada empieza en su semana, aunque entrenes la descarga en medio', async () => {
    await db.sets.add(set({ week: 7, ts: 100, cycleId: C2 }));
    await db.loadAdjustments.add({
      exerciseId: 'x',
      fromWeek: 9,
      absoluteKg: 22.5,
      reason: '',
      createdAt: 200,
    });
    expect(await lastLoadFor('x', 8)).toBe(20);
    await db.sets.add(set({ week: 8, ts: 300, cycleId: C2 }));
    expect(await lastLoadFor('x', 9)).toBe(22.5);
    await db.sets.add(set({ week: 9, ts: 400, kg: 21, cycleId: C2 }));
    expect(await lastLoadFor('x', 10)).toBe(21);
  });
});

describe('sesiones', () => {
  it('la duración no cuenta las horas en que quedó abierta', () => {
    const s = { startedAt: 0, pausedMs: 0 };
    expect(sessionMinutes(s, 70 * MIN, [60 * MIN])).toBe(70);
    expect(sessionMinutes(s, 14 * 60 * MIN, [10 * MIN, 60 * MIN])).toBe(60);
    // Con pausa larga después de la última serie, lo activo sí cuenta.
    expect(sessionMinutes({ startedAt: 0, pausedMs: 600 * MIN }, 670 * MIN, [60 * MIN])).toBe(70);
    // Sin series y abierta toda la noche: no se sabe.
    expect(sessionMinutes(s, 14 * 60 * MIN, [])).toBeUndefined();
  });

  it('terminar con doble toque no repite nada', async () => {
    const id = await session({ week: 1, startedAt: Date.now() - 50 * MIN });
    await Promise.all([finishSession(program, id, 7), finishSession(program, id, 3)]);
    expect((await db.sessions.get(id))!.rpe).toBe(7);
  });

  it('la sesión en curso va antes que una vieja en pausa', async () => {
    await session({ status: 'paused', startedAt: 1, date: '2027-01-20' });
    const now = await session({ startedAt: 2 });
    expect((await activeSession())!.id).toBe(now);
  });
});

describe('agua', () => {
  it('deshacer quita ese toque y no otro', async () => {
    const [a] = await Promise.all([addWater('2027-02-01', 600), addWater('2027-02-01', 250)]);
    await undoWater('2027-02-01', a);
    expect((await db.dailyLogs.get('2027-02-01'))!.waterEvents!.map((e) => e.ml)).toEqual([250]);
  });
});

describe('mover sesiones', () => {
  const cfg = (moves: [string, string][]): CalendarConfig => ({
    startDate: '2027-01-18',
    totalWeeks: 16,
    schedule: program.weeklySchedule,
    adjustments: moves.map(([from, to], i): CalendarAdjustment => ({ kind: 'move', from, to, createdAt: i })),
  });
  const week1 = (c: CalendarConfig) =>
    gymSessions(c)
      .filter((s) => s.week === 1)
      .map((s) => `${s.date.slice(-2)}${s.day}`);

  it('moverla dos veces la deja solo en el último día', () => {
    expect(
      week1(
        cfg([
          ['2027-01-18', '2027-01-19'],
          ['2027-01-18', '2027-01-21'],
        ]),
      ),
    ).toEqual(['20B', '21A', '22C']);
  });

  it('sobre un día con otra sesión no la tapa: se queda en su día', () => {
    const c = cfg([['2027-01-18', '2027-01-20']]);
    expect(week1(c)).toEqual(['18A', '20B', '22C']);
    expect(planFor('2027-01-20', c)).toMatchObject({ kind: 'gym', day: 'B' });
  });

  it('con cualquier par o trío de cambios, ninguna sesión se pierde ni se repite', () => {
    const gym = ['2027-01-18', '2027-01-20', '2027-01-22'];
    const to = Array.from({ length: 7 }, (_, i) => addDays('2027-01-18', i));
    const all: [string, string][] = gym.flatMap((g) => to.map((d): [string, string] => [g, d]));
    const names = (c: CalendarConfig) =>
      week1(c)
        .map((x) => x.slice(-1))
        .sort()
        .join('');
    const bad: string[] = [];
    for (const a of all)
      for (const b of all) {
        // De cada sesión vale el último cambio (los pares lo prueban): los tríos son de tres distintas.
        const third = a[0] === b[0] ? [] : all.filter((m) => m[0] !== a[0] && m[0] !== b[0]);
        for (const c of [undefined, ...third]) {
          const moves = c ? [a, b, c] : [a, b];
          if (names({ ...cfg(moves), totalWeeks: 2 }) !== 'ABC') bad.push(JSON.stringify(moves));
        }
      }
    expect(bad).toEqual([]);
  }, 30_000);

  it('si ese día se libera, sí', () => {
    expect(
      week1(
        cfg([
          ['2027-01-18', '2027-01-20'],
          ['2027-01-20', '2027-01-21'],
        ]),
      ),
    ).toEqual(['20A', '21B', '22C']);
  });
});

describe('ritmo de peso', () => {
  const days = (n: number, step = 1) =>
    Array.from({ length: n }, (_, i) => ({
      date: addDays('2027-01-01', i * step),
      kg: 80 + i * step * 0.05,
    }));
  it('sin pesarte hace semanas no dice "0": no se sabe', () => {
    expect(weightRate(weightTrend(days(20), '2027-01-20'))!.perWeek).toBeGreaterThan(0.1);
    // Unos días sin pesarte no lo aplanan.
    expect(weightRate(weightTrend(days(20), '2027-01-30'))!.perWeek).toBeGreaterThan(0.1);
    expect(weightRate(weightTrend(days(20), '2027-02-20'))).toBeNull();
  });
  it('con menos de 4 pesajes no hay ritmo', () => {
    expect(weightRate(weightTrend(days(1), '2027-01-14'))).toBeNull();
    expect(weightRate(weightTrend(days(3, 5), '2027-01-14'))).toBeNull();
  });
});
