import { describe, expect, it } from 'vitest';
import { addDays } from './dates';
import { niceTicks, trendSlots, trendSummary } from './trend';

const today = '2027-03-03'; // miércoles
const run = (from: number, to: number, v: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => ({ date: addDays(today, from + i), v }));

describe('tendencias', () => {
  it('un tramo por día; lo que no se registró queda vacío, no en cero', () => {
    const s = trendSlots([{ date: today, v: 7 }], today, 'semana');
    expect(s).toHaveLength(7);
    expect(s[6]).toEqual({ from: today, v: 7 });
    expect(s[5].v).toBeNull();
    expect(trendSlots([], today, 'mes')).toHaveLength(28);
  });

  it('en 26 semanas agrupa de lunes a domingo y quita lo vacío del principio', () => {
    const s = trendSlots(
      [
        { date: '2027-03-01', v: 6 },
        { date: today, v: 8 },
      ],
      today,
      'semestre',
    );
    expect(s).toHaveLength(8);
    expect(s[7]).toEqual({ from: '2027-03-01', v: 7 });
    expect(trendSlots(run(-180, 0, 1), today, 'semestre')).toHaveLength(26);
  });

  it('compara el promedio con el periodo anterior solo si hay registros en los dos', () => {
    const pts = [...run(-13, -7, 6), ...run(-6, 0, 8)];
    expect(trendSummary(pts, today, 'semana', 'media')).toMatchObject({ value: 8, n: 7, delta: 2 });
    expect(trendSummary(run(-7, 0, 8), today, 'semana', 'media').delta).toBeNull();
    expect(trendSummary([], today, 'mes', 'media')).toMatchObject({ value: null, n: 0, delta: null });
  });

  it('para el peso o la fuerza cuenta lo último contra lo primero de la ventana', () => {
    const pts = [
      { date: today, v: 81 },
      { date: addDays(today, -20), v: 80 },
      { date: addDays(today, -60), v: 70 },
    ];
    expect(trendSummary(pts, today, 'mes', 'ultimo')).toMatchObject({
      value: 81,
      n: 2,
      delta: 1,
      since: addDays(today, -20),
    });
    expect(trendSummary(pts.slice(0, 1), today, 'mes', 'ultimo').delta).toBeNull();
  });

  it('un cambio solo es claro si supera la variación normal', () => {
    const wave = (from: number, to: number, v: number) =>
      run(from, to, v).map((p, i) => ({ ...p, v: v + (i % 2 ? 1 : -1) }));
    const week = (a: number, b: number) => [...wave(-13, -7, a), ...wave(-6, 0, b)];
    expect(trendSummary(week(6, 6.4), today, 'semana', 'media').clear).toBe(false);
    expect(trendSummary(week(6, 9), today, 'semana', 'media').clear).toBe(true);
    const lift = (vs: number[]) => vs.map((v, i) => ({ date: addDays(today, (i - 5) * 5), v }));
    expect(trendSummary(lift([100, 102, 104, 106, 108, 110]), today, 'mes', 'ultimo').clear).toBe(true);
    expect(trendSummary(lift([100, 108, 101, 107, 100, 103]), today, 'mes', 'ultimo').clear).toBe(false);
  });

  it('marcas redondas dentro del rango', () => {
    expect(niceTicks(0, 9)).toEqual([0, 3, 6, 9]);
    expect(niceTicks(0, 160)).toEqual([0, 50, 100, 150]);
    expect(niceTicks(78.9, 81.2)).toEqual([79, 80, 81]);
    expect(niceTicks(5, 5)).toEqual([5]);
  });
});
