import { describe, expect, it } from 'vitest';
import { naturalKey } from '../data/identity';
import { kickAvailability } from './availability';
import { buildSchedule, planFor, type CalendarConfig } from './calendar';
import { impacts, type DayFacts } from './impacts';
import { addDays } from './dates';
import {
  isOf,
  newSport,
  onlyMySports,
  paceText,
  sessionLine,
  sportBy,
  sportDays,
  sportKind,
  sportsOf,
  sportsText,
} from './sports';

const both = sportsOf({ moreSports: ['Squash'] });

describe('varios deportes', () => {
  it('sin nada guardado sigue siendo Kickboxing; vacío es solo fuerza', () => {
    expect(sportsOf(undefined).map((x) => x.name)).toEqual(['Kickboxing']);
    expect(sportsOf({ sportName: '', moreSports: ['Squash'] })).toEqual([]);
    expect(both.map((x) => [x.name, x.tag, x.icon])).toEqual([
      ['Kickboxing', undefined, 'glove'],
      ['Squash', 'Squash', 'racket'],
    ]);
    expect(sportsText(both)).toBe('Kickboxing y squash');
  });

  it('no repite un deporte escrito de otra forma', () => {
    expect(sportsOf({ sportName: 'Pádel', moreSports: ['padel', ' ', 'Yoga'] }).map((x) => x.name)).toEqual([
      'Pádel',
      'Yoga',
    ]);
  });

  it('sabe de qué clase es cada uno', () => {
    expect(['Muay thai', 'Jiu jitsu', 'Defensa personal'].map(sportKind)).toEqual(Array(3).fill('combate'));
    expect(['Squash', 'Tenis', 'Pádel', 'Pickleball'].map(sportKind)).toEqual(Array(4).fill('raqueta'));
    expect(['Fútbol', 'Yoga', 'Running'].map(sportKind)).toEqual(Array(3).fill('otro'));
  });

  it('cada deporte pide lo suyo', () => {
    const detail = (n: string) => newSport(n).detail;
    expect(['Kickboxing', 'Boxing', 'Judo'].map(detail)).toEqual(Array(3).fill('rondas'));
    expect(['Squash', 'Table tennis', 'Pádel'].map(detail)).toEqual(Array(3).fill('juegos'));
    expect(['Fútbol', 'Football', 'Basketball', 'Voleibol'].map(detail)).toEqual(Array(4).fill('marcador'));
    expect(['Correr', 'Running', 'Bicicleta', 'Cycling', 'Caminata', 'Hiking'].map(detail)).toEqual(
      Array(6).fill('km'),
    );
    expect(['Natación', 'Swimming'].map(detail)).toEqual(['m', 'm']);
    expect(['Yoga', 'Pilates', 'CrossFit', 'Baile'].map(detail)).toEqual(Array(4).fill(null));
  });

  it('una línea por sesión, con el resultado o la distancia', () => {
    const k = { minutes: 45, rpe: 7 };
    expect(sessionLine(k)).toBe('45 min · RPE 7');
    expect(sessionLine({ ...k, won: 3, lost: 0 })).toBe('45 min · RPE 7 · 3-0');
    expect(sessionLine({ ...k, km: 1.5, sport: newSport('Natación') })).toBe('45 min · RPE 7 · 1500 m');
    expect(sessionLine({ ...k, km: 8.2, sport: newSport('Correr') })).toBe('45 min · RPE 7 · 8,2 km');
    expect(sessionLine({ ...k, sparring: true, hardSparring: true })).toMatch(/sparring fuerte$/);
    expect(paceText(newSport('Correr'), 27, 5)).toBe('5:24 min/km');
    expect(paceText(newSport('Bicicleta'), 60, 24.5)).toBe('24,5 km/h');
    expect(paceText(newSport('Correr'), 27, NaN)).toBeNull();
  });

  it('lo anotado antes, sin nombre, es del principal', () => {
    expect(isOf(both[0], undefined)).toBe(true);
    expect(isOf(both[1], undefined)).toBe(false);
    expect(isOf(both[1], 'squash')).toBe(true);
    // Un deporte que ya quitaste conserva su nombre en lo anotado.
    expect(sportBy(both, 'Yoga').name).toBe('Yoga');
  });

  it('cada día de la semana sabe cuál toca, y la fecha de comienzo es solo del principal', () => {
    const schedule = buildSchedule(
      ['gym', 'kickboxing', 'gym', 'kickboxing', 'gym', 'rest', 'rest'],
      ['A', 'B', 'C'],
      [undefined, undefined, undefined, 'Squash'],
    )!;
    expect(schedule[1]).toEqual({ weekday: 2, type: 'kickboxing' });
    const cfg: CalendarConfig = {
      startDate: '2027-01-04',
      totalWeeks: 8,
      schedule,
      adjustments: [],
      kickboxingFrom: '2027-02-01',
    };
    expect(planFor('2027-01-05', cfg).kind).toBe('rest');
    expect(planFor('2027-01-07', cfg)).toMatchObject({ kind: 'kickboxing', sport: 'Squash' });
    expect(sportDays(schedule, '2027-01-10', cfg.kickboxingFrom)).toBe(1);
    expect(sportDays(schedule, '2027-02-10', cfg.kickboxingFrom)).toBe(2);
    expect(sportDays(schedule, '2027-02-10', undefined, both[1])).toBe(1);
    // Sin squash en la lista, su día pasa a descanso y el de kickboxing se queda.
    expect(onlyMySports(schedule, both.slice(0, 1)).map((e) => e.type)).toEqual([
      'gym',
      'kickboxing',
      'gym',
      'rest',
      'gym',
      'rest',
      'rest',
    ]);
  });

  it('dos deportes el mismo día son dos registros, también al juntar copias', () => {
    const k = naturalKey('kickboxing', { date: '2027-01-05' });
    expect(k).toBe('sport:2027-01-05');
    expect(naturalKey('kickboxing', { date: '2027-01-05', sport: 'Squash' })).not.toBe(k);
  });

  it('el aviso de la rodilla habla del deporte de hoy', () => {
    const o = {
      checkin: { score: 80, knee: 5, lowBack: 0 },
      fatigue: {},
      sessionMuscles: [],
      gymYesterday: false,
    };
    expect(kickAvailability({ ...o, sport: 'raqueta' })!.parts[1].text).toMatch(/zancadas/);
    expect(kickAvailability({ ...o, sport: 'raqueta' })!.hint).not.toMatch(/sparring/);
    expect(kickAvailability({ ...o, sport: 'combate' })!.parts[1].text).toMatch(/patadas/);
  });

  it('compara tus días después de cada deporte por separado', () => {
    const today = '2027-03-10';
    const days = new Map<string, DayFacts>();
    for (let i = 0; i < 40; i++) {
      const sports = i % 4 === 0 ? [''] : i % 4 === 2 ? ['Squash'] : [];
      days.set(addDays(today, -i), {
        kick: sports.length > 0,
        sports,
        hardSparring: false,
        body: 60 + (i % 7),
      });
    }
    const rows = impacts(days, today, { sleepTarget: 7.5, sport: 'x', sports: both });
    const of = (id: string) => rows.find((r) => r.id === id && r.outcome === 'cuerpo')!;
    expect(of('deporte').label).toBe('Kickboxing el día antes');
    expect(of('deporte:squash').nYes).toBe(10);
  });
});
