import { describe, expect, it } from 'vitest';
import {
  gainLevel,
  heatLevel,
  muscleGain,
  muscleStats,
  plannedDirectRange,
  volumeVerdict,
  type MSet,
} from './muscles';
import type { Exercise } from '../data/programSchema';

const ex = (muscles: Record<string, number>) => ({ muscles }) as unknown as Exercise;
const EX: Record<string, Exercise> = {
  curl: ex({ biceps: 1 }),
  row: ex({ espalda: 1, biceps: 0.5 }),
  ext: ex({ triceps: 1 }),
  clean: ex({}),
};

// Lunes 7 dic 2026; hoy martes 8.
const TODAY = '2026-12-08';
const sets = (date: string, exerciseId: string, n: number, extra: Partial<MSet> = {}): MSet[] =>
  Array.from({ length: n }, () => ({ date, exerciseId, rir: 1, ...extra }));

describe('muscleStats', () => {
  const data: MSet[] = [
    // 4 semanas completas antes de la actual: 30 nov, 23 nov, 16 nov, 9 nov.
    ...sets('2026-11-09', 'curl', 3, { kg: 12, reps: 10, e1rm: 16 }),
    ...sets('2026-11-11', 'row', 4),
    ...sets('2026-11-16', 'curl', 3),
    ...sets('2026-11-23', 'curl', 3),
    ...sets('2026-11-25', 'curl', 3),
    ...sets('2026-11-30', 'curl', 3, { kg: 14, reps: 10, e1rm: 18.7 }),
    // Semana actual.
    ...sets('2026-12-07', 'curl', 2),
    // No efectiva (RIR 6) y potencia sin músculos: no cuentan.
    ...sets('2026-12-07', 'ext', 3, { rir: 6 }),
    ...sets('2026-12-07', 'clean', 3),
  ];
  const all = muscleStats(data, EX, TODAY);
  const bi = all.find((m) => m.muscle === 'biceps')!;

  it('cuenta series fraccionales por semana (directo 1, indirecto 0.5)', () => {
    expect(bi.weekly.slice(-5)).toEqual([5, 3, 6, 3, 2]);
    expect(bi.thisWeek).toBe(2);
    // (5 + 3 + 6 + 3) / 4
    expect(bi.avg4).toBe(4.3);
    expect(bi.direct4).toBe(3.8);
    expect(bi.indirect4).toBe(0.5);
  });

  it('frecuencia = días con trabajo directo por semana', () => {
    // 1 + 1 + 2 + 1 días en las 4 completas
    expect(bi.freq4).toBe(1.3);
  });

  it('RIR medio y progreso del ejercicio', () => {
    expect(bi.rirAvg).toBe(1);
    const curl = bi.exercises.find((e) => e.exerciseId === 'curl')!;
    expect(curl.first?.kg).toBe(12);
    expect(curl.last?.date).toBe('2026-12-07');
    expect(bi.lastDate).toBe('2026-12-07');
  });

  it('las series con RIR > 4 no cuentan', () => {
    expect(all.find((m) => m.muscle === 'triceps')!.thisWeek).toBe(0);
  });

  it('cambio del e1RM entre la primera y la última sesión con carga', () => {
    const only = muscleStats(
      [...sets('2026-11-09', 'curl', 1, { e1rm: 16 }), ...sets('2026-11-30', 'curl', 1, { e1rm: 18 })],
      EX,
      TODAY,
    );
    expect(only.find((m) => m.muscle === 'biceps')!.exercises[0].changePct).toBe(12.5);
  });
});

describe('promedio de quien empieza', () => {
  it('no divide entre semanas en que aún no entrenabas', () => {
    const start = [
      ...sets('2026-11-23', 'curl', 6),
      ...sets('2026-11-30', 'curl', 8),
      ...sets('2026-11-30', 'row', 4),
    ];
    const bi = muscleStats(start, EX, TODAY).find((m) => m.muscle === 'biceps')!;
    // Dos semanas completas: 6 y 8 + 4 × 0.5.
    expect(bi.usual).toMatchObject({ weeks: 2, avg: 8, direct: 7, indirect: 1, freq: 1 });
    expect(bi.avg4).toBe(4);
  });

  it('solo con la semana en curso no hay promedio; sin nada, tampoco', () => {
    expect(muscleStats(sets(TODAY, 'curl', 3), EX, TODAY)[0].usual.weeks).toBe(0);
    expect(muscleStats([], EX, TODAY)[0].usual).toEqual({
      weeks: 0,
      avg: 0,
      direct: 0,
      indirect: 0,
      freq: 0,
    });
  });

  it('una pausa sí cuenta como semanas en cero', () => {
    const old = muscleStats([...sets('2026-10-19', 'curl', 9), ...sets('2026-11-30', 'curl', 8)], EX, TODAY);
    expect(old.find((m) => m.muscle === 'biceps')!.usual).toMatchObject({ weeks: 4, avg: 2 });
  });
});

describe('bandas y lectura', () => {
  it('lo que pide el programa va antes que la referencia general', () => {
    expect(volumeVerdict(7, [6, 8])).toMatch(/tu programa \(6-8\)/);
    expect(volumeVerdict(12, [6, 8])).toMatch(/referencia/);
    expect(volumeVerdict(3, [6, 8])).toMatch(/Pocas/);
  });

  it('el color cambia con cada serie, no por bandas', () => {
    expect([0, 10, 20, 30].map(heatLevel)).toEqual([0, 2.5, 4, 4]);
    expect(heatLevel(18)).toBeGreaterThan(heatLevel(12) + 0.5);
  });

  it('un músculo sube si suben más ejercicios directos de los que bajan', () => {
    const ex = {
      press: { muscles: { pecho: 1, triceps: 0.5 } },
      fondo: { muscles: { pecho: 1 }, bodyweightLoad: true },
      apertura: { muscles: { pecho: 1 } },
    };
    const row = (
      id: string,
      state: 'sube' | 'igual' | 'baja' | 'pocos',
      value: number,
      delta: number | null,
    ) => ({
      id,
      state,
      metric: '1rm' as const,
      value,
      delta,
    });
    const g = muscleGain(
      'pecho',
      [row('press', 'sube', 110, 10), row('fondo', 'sube', 20, 10), row('apertura', 'baja', 19, -1)],
      ex,
    );
    // El lastre no entra en el porcentaje: pasar de 10 a 20 kg no es doblar la fuerza.
    expect(g).toEqual({ state: 'sube', rated: 3, up: 2, down: 1, pct: 3 });
    expect(muscleGain('pecho', [row('press', 'pocos', 110, 10)], ex).state).toBe('pocos');
    // Sin nada con qué comparar no se dice que está estable.
    expect(muscleGain('pecho', [row('press', 'igual', 8, null)], ex).state).toBe('pocos');
    // De apoyo no cuenta: el tríceps no "sube" porque suba el press.
    expect(muscleGain('triceps', [row('press', 'sube', 110, 10)], ex).state).toBe('pocos');
    expect(muscleGain('pecho', [row('press', 'igual', 100, 0)], ex).state).toBe('igual');
    // Un cambio que no es claro no se pinta como uno que sí.
    expect([-30, 0, 30].map((pct) => gainLevel({ state: 'igual', pct }))).toEqual([1.5, 2, 2.5]);
    expect(gainLevel({ state: 'sube', pct: 2 })).toBe(3);
  });

  it('volumeVerdict nunca promete: describe', () => {
    expect(volumeVerdict(0, [10, 15])).toMatch(/Sin series/);
    expect(volumeVerdict(12, [10, 15])).toMatch(/tu programa/);
    expect(volumeVerdict(25, [10, 15])).toMatch(/rendimientos decrecientes/);
  });
  it('plannedDirectRange', () => {
    const weeks: { days: Record<string, { exerciseId: string; sets: number }[]> }[] = [
      { days: { A: [{ exerciseId: 'curl', sets: 3 }], B: [{ exerciseId: 'row', sets: 3 }] } },
      { days: { A: [{ exerciseId: 'curl', sets: 2 }] } },
    ];
    expect(plannedDirectRange(weeks, EX, 'biceps')).toEqual([2, 3]);
  });
});
