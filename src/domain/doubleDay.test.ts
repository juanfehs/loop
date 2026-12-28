import { describe, expect, it } from 'vitest';
import { cardioToday, doubleDayTips } from './doubleDay';

const day = { hardSparring: false, sport: 'kickboxing', cardio: true };
const cardio = { classToday: false, sport: 'kickboxing', prescription: '20-30 min bici' };

describe('día con pesas y clase', () => {
  it('pesas primero, con separación y sin cardio extra', () => {
    const t = doubleDayTips({ ...day, gym: 'pendiente', clase: 'pendiente' });
    expect(t[0]).toMatch(/Primero las pesas.*3 horas/);
    expect(t[1]).toMatch(/sin cardio extra/);
    expect(doubleDayTips({ ...day, cardio: false, gym: 'pendiente', clase: 'pendiente' })).toHaveLength(1);
  });

  it('con las pesas hechas habla de la clase; con la clase hecha, de las pesas', () => {
    expect(doubleDayTips({ ...day, gym: 'hecho', clase: 'pendiente' })[0]).toMatch(/antes de la clase/);
    expect(doubleDayTips({ ...day, gym: 'pendiente', clase: 'hecha' })[0]).toMatch(/3 horas/);
    expect(doubleDayTips({ ...day, hardSparring: true, gym: 'pendiente', clase: 'hecha' })[0]).toMatch(
      /quita 1 serie/,
    );
  });

  it('con una sola de las dos, o las dos hechas, no dice nada', () => {
    expect(doubleDayTips({ ...day, gym: null, clase: 'pendiente' })).toEqual([]);
    expect(doubleDayTips({ ...day, gym: 'pendiente', clase: null })).toEqual([]);
    expect(doubleDayTips({ ...day, gym: 'hecho', clase: 'hecha' })).toEqual([]);
  });

  it('el cardio opcional se salta con clase o si dormiste poco', () => {
    expect(cardioToday(cardio)).toBe('20-30 min bici');
    expect(cardioToday({ ...cardio, classToday: true })).toMatch(/no hace falta/);
    expect(cardioToday({ ...cardio, sleepH: 5.5 })).toMatch(/dormiste menos de 6 h/);
    expect(cardioToday({ ...cardio, sleepH: 6 })).toBe('20-30 min bici');
  });
});
