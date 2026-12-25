import { describe, expect, it } from 'vitest';
import { bestOfLast, pendingFrom, setText, type Slot } from './planned';

// Dos ejercicios alternados (superserie) y uno suelto.
const slots: Slot[] = [
  [0, 0],
  [1, 0],
  [0, 1],
  [1, 1],
  [2, 0],
].map(([rowIndex, setIndex]) => ({ rowIndex, setIndex }));
const done =
  (...at: number[]) =>
  (s: Slot) =>
    at.includes(slots.indexOf(s));

describe('la siguiente serie', () => {
  it('sigue el orden de la sesión, también en una superserie', () => {
    expect(pendingFrom(slots, done(), 0)).toBe(slots[0]);
    expect(pendingFrom(slots, done(0), 0)).toBe(slots[1]);
    expect(pendingFrom(slots, done(0, 1), 1)).toBe(slots[2]);
  });

  it('si saltaste un ejercicio, vuelve a lo que dejaste pendiente', () => {
    expect(pendingFrom(slots, done(4), 4)).toBe(slots[0]);
    expect(pendingFrom(slots, done(0, 2, 4), 4)).toBe(slots[1]);
  });

  it('termina cuando están todas', () => {
    expect(pendingFrom(slots, done(0, 1, 2, 3, 4), 2)).toBeUndefined();
    expect(pendingFrom([], () => false, 0)).toBeUndefined();
  });
});

describe('la última vez', () => {
  const set = (date: string, kg: number | null, reps: number) => ({ date, kg, reps });

  it('es la mejor serie del último día, no la mejor de siempre', () => {
    const sets = [set('2027-02-01', 100, 5), set('2027-02-08', 90, 5), set('2027-02-08', 95, 3)];
    expect(bestOfLast(sets)).toBe(sets[2]);
    expect(bestOfLast([set('2027-02-08', 90, 5), set('2027-02-08', 90, 6)])?.reps).toBe(6);
    expect(bestOfLast([])).toBeUndefined();
  });

  it('se lee igual con carga, sin carga, por tiempo o por distancia', () => {
    expect(setText({ kg: 47.5, reps: 5 })).toBe('47.5 kg × 5');
    expect(setText({ kg: 0, reps: 1 })).toBe('1 repetición');
    expect(setText({ kg: null, reps: 8 })).toBe('8 repeticiones');
    expect(setText({ seconds: 30 })).toBe('30 s');
    expect(setText({ seconds: 660 })).toBe('11 min');
    expect(setText({ seconds: 150 })).toBe('2 min 30 s');
    expect(setText({ kg: 24, meters: 20 })).toBe('24 kg · 20 m');
  });
});
