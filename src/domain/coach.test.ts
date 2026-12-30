import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { programSchema } from '../data/programSchema';
import { coachToday, type CoachInput } from './coach';
import type { WeekSlot } from './calendar';
import {
  muscleFatigue,
  overlapWithFatigue,
  recoveryOf,
  stimLevel,
  topMuscles,
  volumeOfRows,
  weekStimulus,
} from './stimulus';

const program = programSchema.parse(
  JSON.parse(readFileSync(new URL('../../public/programa_plantilla.json', import.meta.url), 'utf8')),
);
const ex = program.exercises;
const rowsOf = (day: 'A' | 'B' | 'C', week = 2) =>
  program.weeks
    .find((w) => w.week === week)!
    .days[day].map((r) => ({ exerciseId: r.exerciseId, sets: r.sets ?? 0 }));

describe('estímulo de la semana', () => {
  it('lo hecho se compara con el plan de la semana, músculo por músculo', () => {
    const planned = [...rowsOf('A'), ...rowsOf('B'), ...rowsOf('C')];
    const sets = [
      ...Array.from({ length: 4 }, () => ({ date: '2026-12-07', exerciseId: 'back_squat', rir: 2 })),
      // RIR 5: no es una serie efectiva
      { date: '2026-12-07', exerciseId: 'back_squat', rir: 5 },
      // de la semana anterior: no cuenta
      { date: '2026-12-06', exerciseId: 'back_squat', rir: 2 },
    ];
    const w = weekStimulus({
      monday: '2026-12-07',
      sets,
      plannedRows: planned,
      pendingRows: [...rowsOf('B'), ...rowsOf('C')],
      exercises: ex,
    });
    const quads = w.find((m) => m.muscle === 'cuadriceps')!;
    expect(quads.done).toBe(4);
    expect(quads.planned).toBe(10);
    expect(quads.pending).toBe(6);
    expect(stimLevel(quads)).toBe(2);
    expect(stimLevel(w.find((m) => m.muscle === 'pecho')!)).toBe(0);
  });

  it('niveles: nada, poco, la mitad, casi y completo', () => {
    expect(stimLevel({ done: 0, pct: 0 })).toBe(0);
    expect(stimLevel({ done: 1, pct: 0.1 })).toBe(1);
    expect(stimLevel({ done: 5, pct: 0.5 })).toBe(2);
    expect(stimLevel({ done: 8, pct: 0.8 })).toBe(3);
    expect(stimLevel({ done: 10, pct: 1 })).toBe(4);
  });
});

describe('recuperación', () => {
  const squats = (date: string, n: number) =>
    Array.from({ length: n }, () => ({ date, exerciseId: 'back_squat', rir: 2 }));

  it('series de ayer pesan la mitad y las de hace 3 días ya no cuentan', () => {
    const f = muscleFatigue([...squats('2026-12-09', 4), ...squats('2026-12-07', 8)], '2026-12-10', ex);
    expect(f.cuadriceps).toBeCloseTo(2);
    expect(recoveryOf(f.cuadriceps)).toBe('recuperando');
    expect(recoveryOf(muscleFatigue(squats('2026-12-08', 4), '2026-12-10', ex).cuadriceps)).toBe('fresco');
    expect(recoveryOf(muscleFatigue(squats('2026-12-10', 4), '2026-12-10', ex).cuadriceps)).toBe('cargado');
  });

  it('la sesión C (cadena posterior) cae sobre isquios cargados, la B menos', () => {
    const f = muscleFatigue(
      Array.from({ length: 6 }, () => ({ date: '2026-12-09', exerciseId: 'deadlift', rir: 2 })),
      '2026-12-10',
      ex,
    );
    expect(overlapWithFatigue(rowsOf('C'), f, ex)).toBeGreaterThan(overlapWithFatigue(rowsOf('B'), f, ex));
    expect([...topMuscles(rowsOf('C'), ex, 2)].sort()).toEqual(['gluteos', 'isquios']);
    expect(topMuscles(rowsOf('A'), ex, 4)).toEqual(
      expect.arrayContaining(['cuadriceps', 'pecho', 'espalda']),
    );
  });
});

const slot = (day: 'A' | 'B' | 'C', date: string, extra: Partial<WeekSlot> = {}): WeekSlot => ({
  date,
  week: 1,
  day,
  repeat: false,
  ...extra,
});

const base = (o: Partial<CoachInput>): CoachInput => ({
  today: '2026-12-09',
  slots: [slot('A', '2026-12-07'), slot('B', '2026-12-09'), slot('C', '2026-12-11')],
  gymDates: [],
  sleepTarget: 7.5,
  prevWeekMissed: [],
  fatigue: {},
  sessionVolume: {
    A: volumeOfRows(rowsOf('A'), ex),
    B: volumeOfRows(rowsOf('B'), ex),
    C: volumeOfRows(rowsOf('C'), ex),
  },
  rules: program.progressionRules,
  ...o,
});

describe('qué hacer hoy', () => {
  it('fuera del ciclo no recomienda nada', () => {
    expect(coachToday(base({ slots: [] }))).toBeUndefined();
  });

  it('sin entrenar ayer: entrena la primera pendiente (sigue el orden)', () => {
    const r = coachToday(base({}))!;
    expect(r.verdict).toBe('entrena');
    expect(r.slot?.day).toBe('A');
    expect(r.title).toBe('Entrena hoy: Día A');
  });

  it('si ayer entrenaste, hoy descansa citando la regla del programa', () => {
    const r = coachToday(
      base({
        slots: [
          slot('A', '2026-12-07', { doneId: 1, doneDate: '2026-12-08' }),
          slot('B', '2026-12-09'),
          slot('C', '2026-12-11'),
        ],
        gymDates: ['2026-12-08'],
      }),
    )!;
    expect(r.verdict).toBe('descansa');
    expect(r.advice[0].text).toContain('nunca juntes dos días de gimnasio seguidos');
    expect(r.advice[0].source).toBe('programa');
  });

  it('con una sesión empezada, dice que la continúes', () => {
    const r = coachToday(
      base({
        slots: [slot('A', '2026-12-07', { openId: 5 }), slot('B', '2026-12-09'), slot('C', '2026-12-11')],
      }),
    )!;
    expect(r.title).toBe('Continúa el Día A');
    expect(r.slot?.openId).toBe(5);
  });

  it('semana completa y ya entrenaste hoy', () => {
    const done = (d: 'A' | 'B' | 'C', date: string, id: number) =>
      slot(d, date, { doneId: id, doneDate: date });
    expect(
      coachToday(
        base({ slots: [done('A', '2026-12-07', 1), done('B', '2026-12-09', 2), done('C', '2026-12-11', 3)] }),
      )!.verdict,
    ).toBe('hecho');
    const r = coachToday(
      base({ slots: [done('A', '2026-12-09', 1), slot('B', '2026-12-09'), slot('C', '2026-12-11')] }),
    )!;
    expect(r.title).toBe('Ya entrenaste hoy');
    expect(r.slot?.day).toBe('B');
  });

  it('urgencia: 3 pendientes el viernes no caben sin juntar días', () => {
    const r = coachToday(base({ today: '2026-12-11' }))!;
    expect(r.advice.map((a) => a.id)).toContain('urgente');
    const ok = coachToday(base({ today: '2026-12-07' }))!;
    expect(ok.advice.map((a) => a.id)).toContain('holgura');
  });

  it('si la siguiente cae sobre músculos con series recientes, propone otra pendiente', () => {
    const fatigue = muscleFatigue(
      Array.from({ length: 8 }, () => ({ date: '2026-12-07', exerciseId: 'back_squat', rir: 1 })),
      '2026-12-08',
      ex,
    );
    const r = coachToday(base({ today: '2026-12-08', fatigue }))!;
    expect(r.advice.find((a) => a.id === 'recuperacion')).toBeTruthy();
    expect(r.slot?.day).toBe('C');
  });

  it('el deporte cuenta: avisa si dejó algo a medias y cambia el orden solo si quedó cargado', () => {
    const at = (quads: number) =>
      coachToday(
        base({
          today: '2026-12-08',
          sport: { load: { cuadriceps: quads, gluteos: quads }, names: ['squash'] },
        }),
      )!;
    const tip = (r: ReturnType<typeof at>) => r.advice.find((a) => a.id === 'recuperacion')?.text;
    expect(tip(at(0.5))).toBeUndefined();
    expect(at(2).slot?.day).toBe('A');
    expect(tip(at(2))).toMatch(/^Hay carga reciente de squash en .*cuádriceps.*: calienta bien/);
    expect(at(5).slot?.day).not.toBe('A');
    expect(tip(at(5))).toMatch(/carga reciente de squash .*usa menos esos músculos/);
  });

  it('check-in rojo: entrena suave; sparring duro: regla del programa', () => {
    const r = coachToday(base({ checkin: { color: 'rojo', hardSparringYesterday: true } }))!;
    expect(r.verdict).toBe('suave');
    expect(r.advice.find((a) => a.id === 'sparring')?.text).toMatch(/quita 1 serie/);
    // Sin check-in también cuenta el que quedó anotado en la clase de ayer.
    const logged = coachToday(base({ hardSparringYesterday: true }))!;
    expect(logged.advice.some((a) => a.id === 'sparring')).toBe(true);
  });

  it('dormir menos de la meta se dice; dormir bien no', () => {
    expect(coachToday(base({ sleepH: 6 }))!.advice.some((a) => a.id === 'sueño')).toBe(true);
    expect(coachToday(base({ sleepH: 8 }))!.advice.some((a) => a.id === 'sueño')).toBe(false);
  });

  it('sesión perdida la semana pasada: cita la regla del programa', () => {
    const r = coachToday(base({ prevWeekMissed: ['C'] }))!;
    expect(r.advice.find((a) => a.id === 'perdida')?.text).toMatch(/Haz solo los básicos/);
  });
});
