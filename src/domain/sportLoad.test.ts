import { describe, expect, it } from 'vitest';
import { newSport, sportsOf } from './sports';
import { mainMuscles, muscleSport, sportFatigue, sportMuscles } from './sportLoad';
import { recoveryOf } from './stimulus';
import { MUSCLES } from './training';

const sports = sportsOf({ sportName: 'Kickboxing', moreSports: ['Squash', 'Caminata', 'Ajedrez'] });
const hour = (date: string, sport?: string, rpe = 7, minutes = 60) => ({ date, minutes, rpe, sport });

describe('lo que carga cada deporte', () => {
  it('reparte por nombre, en los dos idiomas', () => {
    const main = (n: string) => mainMuscles(newSport(n), 1)[0];
    for (const [es, en] of [
      ['Natación', 'Swimming'],
      ['Correr', 'Running'],
      ['Bicicleta', 'Cycling'],
      ['Caminata', 'Walking'],
      ['Fútbol', 'Football'],
      ['Baloncesto', 'Basketball'],
      ['Boxeo', 'Boxing'],
      ['Elíptica', 'Elliptical'],
      ['Remo', 'Rowing'],
      ['Escaladora', 'Stair climber'],
    ])
      expect(sportMuscles(newSport(es)), es).toEqual(sportMuscles(newSport(en)));
    expect(main('Squash')).toBe('cuadriceps');
    expect(main('Kickboxing')).toBe('hombros');
    expect(main('Escalada')).toBe('espalda');
    expect(main('Correr')).toBe('pantorrillas');
    // Uno que no se conoce no se adivina.
    expect(sportMuscles(newSport('Ajedrez'))).toEqual({});
    for (const n of ['Squash', 'Judo', 'Yoga', 'CrossFit', 'Cardio', 'Patinaje', 'Remo', 'Surf'])
      for (const [m, w] of Object.entries(sportMuscles(newSport(n)))) {
        expect(MUSCLES).toContain(m);
        expect(w).toBeGreaterThan(0);
        expect(w).toBeLessThanOrEqual(1);
      }
  });

  it('una hora dura de squash deja las piernas cargadas hoy y frescas pasado mañana', () => {
    const quads = (today: string) =>
      recoveryOf(sportFatigue([hour('2027-02-16', 'Squash')], today, sports).cuadriceps ?? 0);
    expect(quads('2027-02-15')).toBe('fresco');
    expect(quads('2027-02-16')).toBe('cargado');
    expect(quads('2027-02-17')).toBe('recuperando');
    expect(quads('2027-02-18')).toBe('fresco');
  });

  it('una caminata corta casi no carga; una muy larga tiene un tope', () => {
    const of = (min: number, rpe: number) =>
      sportFatigue([hour('2027-02-16', 'Caminata', rpe, min)], '2027-02-16', sports).pantorrillas;
    expect(recoveryOf(of(45, 3))).toBe('fresco');
    expect(recoveryOf(of(180, 4))).toBe('recuperando');
    expect(of(600, 5)).toBe(of(300, 5));
  });

  it('promedio de semanas completas, con la actual aparte', () => {
    const logs = [
      hour('2027-02-02', 'Squash'),
      hour('2027-02-09', 'Squash'),
      hour('2027-02-09'),
      hour('2027-02-16', 'Squash'),
      hour('2027-02-20', 'Squash'), // aún no llega
      hour('2027-02-16', 'Ajedrez'),
    ];
    const q = muscleSport(logs, sports, '2027-02-17')('cuadriceps');
    expect(q.weeks).toBe(2);
    expect(q.thisWeek).toBe(4);
    expect(q.avg).toBe((4 + 4 + 3) / 2);
    expect(q.by.map((x) => [x.sport.name, x.minutes])).toEqual([
      ['Squash', 180],
      ['Kickboxing', 60],
    ]);
    expect(q.last).toMatchObject({ date: '2027-02-16', sport: { name: 'Squash' } });
    // Quien ya hacía pesas tiene semanas sin deporte, y esas son un cero.
    expect(muscleSport(logs, sports, '2027-02-17', '2026-12-01')('cuadriceps').avg).toBe(11 / 4);
    expect(muscleSport([], sports, '2027-02-17')('pecho')).toMatchObject({ thisWeek: 0, avg: 0, by: [] });
  });
});
