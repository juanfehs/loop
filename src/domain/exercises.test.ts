import { describe, expect, it } from 'vitest';
import { addDays } from './dates';
import { byState, countStates, exerciseProgress, metricOf, versusLast, type ESet } from './exercises';
import { e1rm } from './strength';

const TODAY = '2027-03-10';
const EX = { press: {}, dominada: { bodyweightLoad: true }, plancha: {}, lateral: {}, flexion: {} };
/** Un entreno por semana, del más viejo al más nuevo; el último, ayer. */
const weekly = (id: string, xs: Partial<ESet>[]): ESet[] =>
  xs.map((x, i) => ({ exerciseId: id, date: addDays(TODAY, -1 - 7 * (xs.length - 1 - i)), ...x }));
const kg = (load: number, reps = 5) => ({ kg: load, reps, rir: 2, e1rm: e1rm(load, reps, 2) });
const one = (sets: ESet[]) => exerciseProgress(sets, EX, TODAY)[0];

describe('progreso por ejercicio', () => {
  it('con peso sigue el 1RM estimado y dice cuándo sube', () => {
    const p = one(weekly('press', [kg(80), kg(82.5), kg(85), kg(87.5), kg(90)]));
    expect(p).toMatchObject({ metric: '1rm', state: 'sube', record: true });
    expect(p.value).toBeCloseTo(e1rm(90, 5, 2)!);
    expect(p.delta).toBeCloseTo(e1rm(90, 5, 2)! - e1rm(80, 5, 2)!);
  });

  it('baja, y lo que solo varía no se llama progreso', () => {
    expect(one(weekly('press', [kg(90), kg(87.5), kg(85), kg(82.5)])).state).toBe('baja');
    expect(one(weekly('press', [kg(80), kg(85), kg(77.5), kg(85), kg(80), kg(82.5)])).state).toBe('igual');
  });

  it('con menos de 4 entrenos no concluye', () => {
    const p = one(weekly('press', [kg(80), kg(85), kg(90)]));
    expect(p.state).toBe('pocos');
    expect(p.points).toHaveLength(3);
  });

  it('sin peso sigue repeticiones, por tiempo segundos y a muchas repeticiones la carga', () => {
    expect(one(weekly('flexion', [{ reps: 8 }, { reps: 10 }, { reps: 11 }, { reps: 13 }]))).toMatchObject({
      metric: 'reps',
      state: 'sube',
      value: 13,
    });
    expect(one(weekly('plancha', [{ seconds: 30 }, { seconds: 45 }])).metric).toBe('tiempo');
    expect(one(weekly('lateral', [kg(8, 15), kg(9, 15)]))).toMatchObject({ metric: 'carga', value: 9 });
    expect(metricOf([])).toBe('reps');
  });

  it('si el plan cambió las repeticiones, hacer menos no es bajar', () => {
    const down = [15, 13, 12, 10].map((reps) => ({ reps, targetReps: 10 }));
    expect(one(weekly('flexion', down)).state).toBe('baja');
    const asked = down.map((s) => ({ ...s, targetReps: s.reps }));
    expect(one(weekly('flexion', asked))).toMatchObject({ state: 'igual', delta: null, value: 10 });
  });

  it('en la dominada muestra el lastre, sin el peso corporal', () => {
    const s = { kg: 20, reps: 5, rir: 0, bodyweightKg: 80, e1rm: e1rm(100, 5, 0) };
    expect(one(weekly('dominada', [s])).value).toBeCloseTo(e1rm(100, 5, 0)! - 80);
  });

  it('cada día cuenta su mejor serie, y el récord es del último solo si supera a todos', () => {
    const p = one([
      ...weekly('press', [kg(100), kg(90)]),
      { exerciseId: 'press', date: addDays(TODAY, -1), ...kg(95) },
    ]);
    expect(p.days.map((d) => d.sets.length)).toEqual([1, 2]);
    expect(p.points[1].v).toBeCloseTo(e1rm(95, 5, 2)!);
    expect(p.record).toBe(false);
    expect(p.best?.date).toBe(addDays(TODAY, -8));
    // Igualar la mejor marca no es un récord.
    expect(one(weekly('press', [kg(90), kg(90)])).record).toBe(false);
  });

  it('un ejercicio que no se hace hace más de 6 meses sigue en la lista, sin opinar', () => {
    const p = one(weekly('press', [kg(80), kg(85)]).map((s) => ({ ...s, date: addDays(s.date, -300) })));
    expect(p).toMatchObject({ state: 'pocos', delta: null });
    expect(p.value).toBeCloseTo(e1rm(85, 5, 2)!);
  });

  it('ordena por estado y cuenta', () => {
    const list = exerciseProgress(
      [
        ...weekly('flexion', [{ reps: 8 }]),
        ...weekly('press', [kg(90), kg(87.5), kg(85), kg(82.5)]),
        ...weekly('lateral', [kg(8, 15), kg(9, 15), kg(10, 15), kg(11, 15)]),
      ],
      EX,
      TODAY,
    ).sort(byState);
    expect(list.map((x) => x.id)).toEqual(['lateral', 'press', 'flexion']);
    expect(countStates(list)).toEqual({ sube: 1, igual: 0, baja: 1, pocos: 1 });
  });
});

describe('contra la última vez', () => {
  const D = addDays(TODAY, -1);

  it('compara la mejor serie con la del entreno anterior, y solo lo de ese día', () => {
    const sets = [
      ...weekly('press', [kg(90), kg(80), kg(82.5)]),
      { exerciseId: 'press', date: D, ...kg(70) },
      { exerciseId: 'plancha', date: addDays(D, -7), seconds: 40 },
    ];
    const [x, ...rest] = versusLast(sets, EX, D);
    expect(rest).toEqual([]);
    expect(x.id).toBe('press');
    expect(x.prev?.date).toBe(addDays(D, -7));
    expect(x.delta).toBeCloseTo(e1rm(82.5, 5, 2)! - e1rm(80, 5, 2)!);
  });

  it('la primera vez no se compara, ni si el plan pedía otras repeticiones', () => {
    expect(versusLast(weekly('press', [kg(80)]), EX, D)[0]).toMatchObject({ prev: null, delta: null });
    const [x] = versusLast(
      weekly('flexion', [
        { reps: 15, targetReps: 15 },
        { reps: 10, targetReps: 10 },
      ]),
      EX,
      D,
    );
    expect(x.prev?.v).toBe(15);
    expect(x.delta).toBeNull();
  });

  it('un entreno viejo se compara con el de antes, no con los de después', () => {
    const [x] = versusLast(weekly('press', [kg(80), kg(85), kg(100)]), EX, addDays(D, -7));
    expect(x.delta).toBeCloseTo(e1rm(85, 5, 2)! - e1rm(80, 5, 2)!);
  });
});
