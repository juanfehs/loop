import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AREAS, GOALS, type Answers as FullAnswers, type AnswersInput } from './answers';
import { buildProgram, candidates, equipmentOf } from './build';
import { CATALOG_BY_ID } from './catalog';
import { parseProgram } from '../data/userProgram';
import { dayIdsOf, programSchema } from '../data/programSchema';

const template = parseProgram(JSON.parse(readFileSync('public/programa_plantilla.json', 'utf8')));
type Answers = AnswersInput & Pick<FullAnswers, 'avoid' | 'health' | 'equipment'>;
const TODAY = '2026-12-25';

const DAYS: Record<number, number[]> = {
  1: [3],
  2: [2, 5],
  3: [1, 3, 5],
  4: [1, 2, 4, 5],
  5: [1, 2, 3, 5, 6],
  6: [1, 2, 3, 4, 5, 6],
};
const PLACES = ['gimnasio', 'basico', 'casa', 'nada'] as const;
const MINUTES = [20, 30, 45, 60, 75] as const;

/**
 * Every goal × level × number of days × minutes × place. Areas to avoid and health
 * answers rotate through their variants, so each one appears with every other answer many times.
 */
function everyAnswer(): Answers[] {
  const avoids: Answers['avoid'][] = [[], ['rodilla'], ['hombro', 'lumbar'], [...AREAS], ['muneca']];
  const healths: Answers['health'][] = [[], [], ['articular'], ['pecho']];
  const out: Answers[] = [];
  let i = 0;
  for (const goal of GOALS)
    for (const level of [1, 2, 3] as const)
      for (const n of [1, 2, 3, 4, 5, 6])
        for (const minutes of MINUTES)
          for (const place of PLACES) {
            out.push({
              goal,
              level,
              weekdays: DAYS[n],
              minutes,
              place,
              equipment: [],
              avoid: avoids[i % 5],
              health: healths[i % 4],
            });
            i++;
          }
  return out;
}

// Thousands of routines: slower on a busy machine.
describe('routine builder, over every combination of answers', { timeout: 30_000 }, () => {
  const all = everyAnswer().map((a) => ({ a, r: buildProgram(a, template, TODAY) }));

  it(`builds a valid 8-week program with a deload for all ${all.length} combinations`, () => {
    for (const { a, r } of all) {
      expect(programSchema.safeParse(r.program).success).toBe(true);
      expect(r.program.meta.weeks).toBe(8);
      expect(r.program.weeks.find((w) => w.week === 8)?.deload).toBe(true);
      expect(dayIdsOf(r.program)).toHaveLength(a.weekdays.length);
    }
  });

  it('fits the minutes chosen, warm-up included', () => {
    for (const { a, r } of all)
      for (const m of Object.values(r.minutes)) expect(m).toBeLessThanOrEqual(a.minutes + 1);
  });

  it('uses only the equipment the person has and nothing marked for an area they avoid', () => {
    for (const { a, r } of all) {
      const eq = equipmentOf(a);
      for (const id of Object.keys(r.program.exercises)) {
        const e = CATALOG_BY_ID[id];
        expect(e.needs.every((n) => eq.includes(n))).toBe(true);
        expect(e.avoidIf.some((x) => a.avoid.includes(x))).toBe(false);
      }
    }
  });

  it('never puts more than 10 fractional sets of one muscle in one session', () => {
    for (const { r } of all) {
      const w = r.program.weeks[2];
      for (const d of dayIdsOf(r.program)) {
        const v: Record<string, number> = {};
        for (const row of w.days[d] ?? [])
          for (const [m, k] of Object.entries(r.program.exercises[row.exerciseId].muscles))
            v[m] = (v[m] ?? 0) + row.sets * k;
        for (const x of Object.values(v)) expect(x).toBeLessThanOrEqual(10);
      }
    }
  });

  it('gives each day at least one lift and keeps the same exercises every week', () => {
    for (const { r } of all)
      for (const d of dayIdsOf(r.program)) {
        const first = (r.program.weeks[0].days[d] ?? []).map((x) => x.exerciseId);
        expect(first.length).toBeGreaterThan(0);
        for (const w of r.program.weeks) expect((w.days[d] ?? []).map((x) => x.exerciseId)).toEqual(first);
      }
  });

  it('a health "yes" keeps every set at least 3 reps from failure and adds no jumps', () => {
    for (const { a, r } of all.filter((x) => x.a.health.length)) {
      expect(r.gentle).toBe(true);
      expect(r.seeDoctor).toBe(a.health.includes('pecho'));
      for (const w of r.program.weeks)
        for (const d of dayIdsOf(r.program))
          for (const row of w.days[d] ?? []) {
            if (r.program.exercises[row.exerciseId].category !== 'core')
              expect(row.rirTarget![0]).toBeGreaterThanOrEqual(3);
            expect(r.program.exercises[row.exerciseId].category).not.toBe('salto');
          }
    }
  });

  it('the deload halves the sets and keeps 4 reps in reserve', () => {
    for (const { r } of all.slice(0, 50))
      for (const d of dayIdsOf(r.program)) {
        const normal = r.program.weeks[2].days[d] ?? [];
        (r.program.weeks[7].days[d] ?? []).forEach((row, i) => {
          expect(row.sets).toBe(Math.max(1, Math.ceil(normal[i].sets / 2)));
          if (row.repsMin) expect(row.rirTarget).toEqual([4, 4]);
        });
      }
  });
});

describe('routine builder, single cases', () => {
  const base: Answers = {
    goal: 'musculo',
    level: 2,
    weekdays: [1, 3, 5],
    minutes: 60,
    place: 'gimnasio',
    equipment: [],
    avoid: [],
    health: [],
  };

  it('is deterministic', () => {
    expect(buildProgram(base, template, TODAY).program).toEqual(buildProgram(base, template, TODAY).program);
  });

  it('lands each big muscle near its weekly target in a gym with time', () => {
    const r = buildProgram(base, template, TODAY);
    for (const m of ['pecho', 'espalda', 'cuadriceps', 'isquios', 'hombros'])
      expect(r.volume[m]).toBeGreaterThanOrEqual(8);
  });

  it('gives the prioritized muscle more sets', () => {
    const plain = buildProgram({ ...base, minutes: 75 }, template, TODAY).volume.espalda;
    const more = buildProgram({ ...base, minutes: 75, priority: 'espalda' }, template, TODAY).volume.espalda;
    expect(more).toBeGreaterThan(plain);
  });

  it('strength puts the first lift of the day at 3 to 6 reps', () => {
    const r = buildProgram({ ...base, goal: 'fuerza' }, template, TODAY);
    const first = r.program.weeks[2].days.A[0];
    expect(first.repsMin).toBeGreaterThanOrEqual(3);
    expect(first.repsMax).toBeLessThanOrEqual(6);
    expect(r.reasons.map((x) => x.id)).toContain('pesado');
  });

  it('plans the week around two sports', () => {
    const r = buildProgram(
      {
        ...base,
        sport: { name: 'Kickboxing', weekdays: [2] },
        moreSports: [{ name: 'Squash', weekdays: [4, 5] }],
      },
      template,
      TODAY,
    );
    const at = (wd: number) => r.program.weeklySchedule.find((e) => e.weekday === wd);
    expect(at(2)).toEqual({ weekday: 2, type: 'kickboxing' });
    expect(at(4)).toEqual({ weekday: 4, type: 'kickboxing', sport: 'Squash' });
    // Friday is a gym day: the gym stays.
    expect(at(5)?.type).toBe('gym');
    expect(r.reasons.find((x) => x.id === 'dias-deporte')?.title).toContain('kickboxing / squash');
  });

  it('keeps sport days on the week plan and leaves gym days for the gym', () => {
    const r = buildProgram({ ...base, sport: { name: 'Squash', weekdays: [2, 4, 5] } }, template, TODAY);
    const types = r.program.weeklySchedule.map((x) => x.type);
    expect(types).toEqual(['gym', 'kickboxing', 'gym', 'kickboxing', 'gym', 'rest', 'rest']);
  });

  it('asks to see a doctor first for chest pain, and keeps health answers out of the file', () => {
    const r = buildProgram({ ...base, health: ['pecho'] }, template, TODAY);
    expect(r.seeDoctor).toBe(true);
    expect(r.reasons[0].id).toBe('medico');
    expect(JSON.stringify(r.program)).not.toContain('pecho"]');
    expect((r.program.builder!.answers as { health: unknown[] }).health).toEqual([]);
  });

  it('starts on the next Monday', () => {
    expect(buildProgram(base, template, '2026-12-25').program.meta.defaultStartDate).toBe('2026-12-28');
    expect(buildProgram(base, template, '2026-12-28').program.meta.defaultStartDate).toBe('2026-12-28');
  });

  it('with no equipment, every slot still has a choice', () => {
    for (const slot of ['sentadilla', 'bisagra', 'empuje_h', 'remo', 'core'] as const)
      expect(candidates(slot, [], ['hombro', 'rodilla', 'lumbar', 'muneca'], 1, true).length).toBeGreaterThan(
        0,
      );
  });
});
