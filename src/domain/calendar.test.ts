import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  buildSchedule,
  buildTimeline,
  gymSessions,
  planFor,
  scheduleTypes,
  suggestedSlot,
  weekOf,
  weekSlots,
  type CalendarConfig,
} from './calendar';
import { dayKey, addDays, diffDays, isoWeekday } from './dates';
import { colombianHolidays, easter } from './holidays';

const program = JSON.parse(readFileSync('public/programa_macrociclo2.json', 'utf8'));
const base: CalendarConfig = {
  startDate: '2027-01-18',
  totalWeeks: 16,
  schedule: program.weeklySchedule,
  adjustments: [],
};

describe('dayKey local (Bogotá)', () => {
  it('a las 8 p. m. en Bogotá sigue siendo el mismo día (toISOString daría el siguiente)', () => {
    const d = new Date(2027, 0, 18, 20, 30); // 18 ene 2027 20:30 hora local
    expect(dayKey(d)).toBe('2027-01-18');
    expect(d.toISOString().slice(0, 10)).toBe('2027-01-19');
  });
  it('a las 23:59 también', () => {
    expect(dayKey(new Date(2027, 2, 8, 23, 59))).toBe('2027-03-08');
  });
  it('aritmética de días', () => {
    expect(addDays('2027-02-27', 2)).toBe('2027-03-01');
    expect(diffDays('2027-01-18', '2027-05-10')).toBe(112);
    expect(isoWeekday('2027-01-18')).toBe(1);
    expect(isoWeekday('2027-01-24')).toBe(7);
  });
});

describe('planFor – casos obligatorios', () => {
  const cases: [string, string][] = [
    ['2027-01-18', 'S1 A'],
    ['2027-01-19', 'kickboxing'],
    ['2027-01-20', 'S1 B'],
    ['2027-01-22', 'S1 C'],
    ['2027-01-23', 'rest'],
    ['2027-03-08', 'S8 A'],
    ['2027-05-07', 'S16 C'],
    ['2027-05-10', 'finished'],
    ['2027-01-15', 'preseason'],
  ];
  const fmt = (d: string, cfg = base) => {
    const p = planFor(d, cfg);
    return p.kind === 'gym' ? `S${p.week} ${p.day}` : p.kind;
  };
  for (const [d, exp] of cases) it(`${d} → ${exp}`, () => expect(fmt(d)).toBe(exp));

  it('2027-03-08 es la semana de descarga', () => {
    const p = planFor('2027-03-08', base);
    expect(p.kind).toBe('gym');
    if (p.kind === 'gym') expect(program.weeks[p.week - 1].deload).toBe(true);
  });

  it('con la semana 10 pausada: 2027-03-29 → S10 A', () => {
    const cfg: CalendarConfig = {
      ...base,
      adjustments: [{ kind: 'pause', monday: '2027-03-22', createdAt: 0 }],
    };
    expect(fmt('2027-03-29', cfg)).toBe('S10 A');
    expect(planFor('2027-03-22', cfg).kind).toBe('paused');
    expect(fmt('2027-05-14', cfg)).toBe('S16 C');
    expect(fmt('2027-05-17', cfg)).toBe('finished');
  });

  it('repetir la semana 3 corre el resto una semana', () => {
    const cfg: CalendarConfig = { ...base, adjustments: [{ kind: 'repeat', week: 3, createdAt: 0 }] };
    expect(fmt('2027-02-01', cfg)).toBe('S3 A');
    expect(fmt('2027-02-08', cfg)).toBe('S3 A');
    expect(fmt('2027-02-15', cfg)).toBe('S4 A');
    expect(buildTimeline(cfg)).toHaveLength(17);
  });

  it('insertar una descarga anticipada en el lunes 2027-02-15 corre el resto', () => {
    const cfg: CalendarConfig = {
      ...base,
      adjustments: [{ kind: 'deload', monday: '2027-02-15', createdAt: 0 }],
    };
    expect(fmt('2027-02-15', cfg)).toBe('S8 A');
    expect(fmt('2027-02-22', cfg)).toBe('S5 A');
    expect(gymSessions(cfg)).toHaveLength(51);
  });

  it('mover una sesión', () => {
    const cfg: CalendarConfig = {
      ...base,
      adjustments: [{ kind: 'move', from: '2027-03-22', to: '2027-03-23', createdAt: 0 }],
    };
    expect(fmt('2027-03-23', cfg)).toBe('S10 A');
    const p = planFor('2027-03-22', cfg);
    expect(p.kind).toBe('rest');
    if (p.kind === 'rest') expect(p.movedTo).toBe('2027-03-23');
  });

  it('hay 48 sesiones de gimnasio', () => {
    expect(gymSessions(base)).toHaveLength(48);
  });

  it('weekOf en pretemporada da días restantes', () => {
    expect(weekOf('2027-01-15', base)).toEqual({ status: 'preseason', daysUntil: 3 });
  });
});

describe('festivos de Colombia', () => {
  it('Pascua 2027 es el 28 de marzo', () => expect(easter(2027)).toBe('2027-03-28'));
  it('Semana Santa 2027 y Reyes', () => {
    const h = colombianHolidays(2027);
    for (const d of ['2027-01-11', '2027-03-22', '2027-03-25', '2027-03-26', '2027-05-10'])
      expect(h.has(d)).toBe(true);
  });
  it('planFor marca el festivo', () => {
    const p = planFor('2027-03-22', base);
    expect(p.holiday).toBe('San José');
  });
});

describe('semana flexible (v0.8)', () => {
  it('buildSchedule asigna A, B y C en orden y exige 3 días de gimnasio', () => {
    const sch = buildSchedule(['rest', 'gym', 'kickboxing', 'gym', 'rest', 'gym', 'rest'])!;
    expect(sch.filter((x) => x.type === 'gym').map((x) => [x.weekday, x.day])).toEqual([
      [2, 'A'],
      [4, 'B'],
      [6, 'C'],
    ]);
    expect(buildSchedule(['gym', 'gym', 'rest', 'rest', 'rest', 'rest', 'rest'])).toBeNull();
    expect(buildSchedule(['gym', 'gym', 'gym', 'gym', 'rest', 'rest', 'rest'])).toBeNull();
    expect(scheduleTypes(sch)).toEqual(['rest', 'gym', 'kickboxing', 'gym', 'rest', 'gym', 'rest']);
  });

  it('una semana tipo propia mueve las sesiones sin cambiar el programa', () => {
    const cfg = { ...base, schedule: buildSchedule(['rest', 'gym', 'rest', 'gym', 'rest', 'gym', 'rest'])! };
    expect(planFor('2027-01-18', cfg).kind).toBe('rest');
    expect(planFor('2027-01-19', cfg)).toMatchObject({ kind: 'gym', week: 1, day: 'A' });
    expect(planFor('2027-01-23', cfg)).toMatchObject({ kind: 'gym', week: 1, day: 'C' });
    expect(gymSessions(cfg)).toHaveLength(48);
  });

  it('antes de kickboxingFrom los días de kickboxing son descanso', () => {
    const cfg = { ...base, kickboxingFrom: '2027-01-25' };
    expect(planFor('2027-01-19', cfg).kind).toBe('rest');
    expect(planFor('2027-01-21', cfg).kind).toBe('rest');
    expect(planFor('2027-01-26', cfg).kind).toBe('kickboxing');
    expect(planFor('2027-01-19', base).kind).toBe('kickboxing');
  });

  it('weekSlots cuenta una sesión hecha cualquier día de su semana', () => {
    const sessions = [
      { id: 1, date: '2027-01-19', week: 1, day: 'A' as const, status: 'done' },
      { id: 2, date: '2027-01-21', week: 1, day: 'B' as const, status: 'open' },
    ];
    const slots = weekSlots('2027-01-21', base, sessions);
    expect(slots.map((x) => x.day)).toEqual(['A', 'B', 'C']);
    expect(slots[0]).toMatchObject({ doneId: 1, doneDate: '2027-01-19' });
    expect(slots[1]).toMatchObject({ openId: 2, doneId: undefined });
    expect(suggestedSlot(slots)?.day).toBe('B');
  });

  it('weekSlots ignora sesiones de otra semana y no reutiliza la misma dos veces', () => {
    const sessions = [
      { id: 1, date: '2027-01-15', week: 1, day: 'A' as const, status: 'done' },
      { id: 2, date: '2027-01-26', week: 1, day: 'A' as const, status: 'done' },
    ];
    const slots = weekSlots('2027-01-20', base, sessions);
    expect(slots.every((x) => !x.doneId)).toBe(true);
    expect(suggestedSlot(slots)?.day).toBe('A');
    const all = weekSlots('2027-01-20', base, [
      { id: 3, date: '2027-01-18', week: 1, day: 'A', status: 'done' },
      { id: 4, date: '2027-01-19', week: 1, day: 'B', status: 'done' },
      { id: 5, date: '2027-01-20', week: 1, day: 'C', status: 'done' },
    ]);
    expect(suggestedSlot(all)).toBeUndefined();
  });

  it('fuera del ciclo (pretemporada) no hay sesiones en la semana', () => {
    expect(weekSlots('2026-12-07', base, [])).toEqual([]);
  });
});
