import { describe, expect, it } from 'vitest';
import { pendingFrom, type Slot } from './planned';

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
