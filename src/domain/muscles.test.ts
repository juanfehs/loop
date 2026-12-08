import { describe, expect, it } from 'vitest';
import { muscleStats, plannedDirectRange, setBand, volumeVerdict, type MSet } from './muscles';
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

describe('bandas y lectura', () => {
  it('setBand', () => {
    expect([0, 0.5, 4.9, 5, 9.9, 10, 19.9, 20].map(setBand)).toEqual([0, 1, 1, 2, 2, 3, 3, 4]);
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
