import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dayIdsOf } from '../data/programSchema';
import { parseProgram } from '../data/userProgram';
import { effectiveRows, executionOrder, inOrder } from '../domain/program';
import { storedAnswers, STYLES, whyLine, type Answers } from './answers';
import { alternatives, buildProgram, equipmentOf } from './build';
import { AREA_MUSCLES, AREAS, CATALOG, CATALOG_BY_ID, OWN_SLOTS, ownEntry, ownId, SKILLS } from './catalog';
import { MACHINES, problems, rng, someone } from './people';
import { dayMinutes, rowWith, swapOptions, withCatalog } from './routine';

const template = parseProgram(JSON.parse(readFileSync('public/programa_plantilla.json', 'utf8')));
const build = (a: Answers) => buildProgram(a, template, '2027-01-06', MACHINES);
const plain = (x: Partial<Answers> = {}): Answers =>
  someone(rng(1), {
    goal: 'musculo',
    style: 'pesas',
    level: 2,
    weekdays: [1, 3, 5],
    minutes: 60,
    place: 'gimnasio',
    sport: undefined,
    skill: undefined,
    extras: [],
    avoid: [],
    recover: [],
    cleared: false,
    priority: undefined,
    own: [],
    stops: [],
    health: [],
    age: undefined,
    dose: 0,
    ...x,
  });
const week = (a: Answers) => build(a).program.weeks[2].days;
const idsOf = (a: Answers) => Object.keys(build(a).program.exercises);

describe('people of every kind', () => {
  // `scripts/everyone.ts` runs the whole grid (over 75,000 routines); this is a sample of it.
  it.each(STYLES)(
    '500 people who train "%s" get a routine that fits them',
    (style) => {
      const r = rng(100 + STYLES.indexOf(style));
      for (let i = 0; i < 500; i++) {
        const a = someone(r, { style });
        expect(problems(a, build(a)), JSON.stringify(a)).toEqual([]);
      }
    },
    30_000,
  );

  it('also after they change exercises and move days and exercises around', () => {
    const r = rng(9);
    const shuffle = <T>(xs: T[]) =>
      xs
        .map((x) => [r(), x] as const)
        .sort((x, y) => x[0] - y[0])
        .map((x) => x[1]);
    for (let i = 0; i < 200; i++) {
      const a = someone(r);
      const first = build(a);
      const p = first.program;
      const own = MACHINES.filter((m) => a.own.includes(m.id)).map(ownEntry);
      const swaps: Record<string, string> = {};
      for (const id of Object.values(first.picks)) {
        const other = alternatives(id, equipmentOf(a), [...a.avoid, ...a.recover], own);
        if (r() < 0.4 && other.length) swaps[id] = other[Math.floor(r() * other.length)].id;
      }
      const names = dayIdsOf(p).map((d) => p.dayTemplates[d]!.name);
      const dayOrder = shuffle(names);
      const changed = { ...a, swaps, dayOrder };
      const second = build(changed);
      const order = Object.fromEntries(
        dayIdsOf(second.program).map((d) => [
          second.program.dayTemplates[d]!.name,
          shuffle((second.program.weeks[2].days[d] ?? []).map((x) => x.exerciseId)),
        ]),
      );
      const last = build({ ...changed, order });
      // Someone may pick by hand an exercise that asks more time or sets, one with weights, or their own.
      expect(
        problems(changed, last).filter((x) => !/^. takes|^.: .* sets of|^not calis|^nothing for/.test(x)),
      ).toEqual([]);
      expect(dayIdsOf(last.program).map((d) => last.program.dayTemplates[d]!.name)).toEqual(dayOrder);
      for (const d of dayIdsOf(last.program))
        expect((last.program.weeks[2].days[d] ?? []).map((x) => x.exerciseId)).toEqual(
          order[last.program.dayTemplates[d]!.name],
        );
    }
  }, 30_000);
});

describe('calisthenics', () => {
  it('gets harder variants with experience', () => {
    const push = (level: 1 | 2 | 3) =>
      week(plain({ style: 'calistenia', place: 'parque', level })).A.map((r) => r.exerciseId);
    expect(push(1)).toContain('pushup');
    expect(push(3)).toContain('archer_pushup');
    expect(push(3)).not.toContain('pushup');
  });

  it.each(SKILLS)('practises "%s" first, with a step for each level', (skill) => {
    const steps = ([1, 2, 3] as const).map(
      (level) => week(plain({ style: 'calistenia', place: 'parque', skill, level })).A[0].exerciseId,
    );
    expect(steps.every((id) => CATALOG_BY_ID[id].skill === skill)).toBe(true);
    expect(new Set(steps).size).toBe(3);
  });

  it('says so when a skill cannot be practised', () => {
    const r = build(plain({ style: 'calistenia', place: 'nada', skill: 'front' }));
    expect(r.reasons.map((x) => x.id)).toContain('sin-habilidad');
  });
});

describe('getting back to an area', () => {
  it.each(AREAS)('%s: easy work after a professional said yes, none before', (area) => {
    const before = plain({ recover: [area], cleared: false });
    const after = { ...before, cleared: true };
    const own = (a: Answers) => idsOf(a).filter((id) => CATALOG_BY_ID[id].area === area);
    expect(own(before)).toEqual([]);
    expect(own(after)).toHaveLength(2);
    expect(build(before).reasons.map((x) => x.id)).toContain('descanso');
    expect(build(after).reasons.map((x) => x.id)).toContain('volver');
    const sets = (a: Answers) => AREA_MUSCLES[area].reduce((t, m) => t + (build(a).volume[m] ?? 0), 0);
    if (area !== 'aductores') expect(sets(after)).toBeLessThan(sets(plain()));
  });

  it('adds what their professional gave them', () => {
    const id = 'mia-recuperacion-libre';
    expect(idsOf(plain({ recover: ['rodilla'], cleared: true, own: [id] }))).toContain(id);
  });
});

describe('machines of the person', () => {
  it('uses them first, whatever the movement, and asks for kilos only when they have some', () => {
    for (const { slot } of OWN_SLOTS.filter((s) => s.slot !== 'recuperacion' && s.slot !== 'cuadriceps')) {
      const id = `mia-${slot}-kg`;
      const rows = Object.values(week(plain({ own: [id], minutes: 75 }))).flat();
      expect(rows.find((r) => r.exerciseId === id)?.load.type, slot).toBe('auto');
    }
  });

  it('are not picked for an area they look after, but can be chosen', () => {
    const a = plain({ own: ['mia-sentadilla-kg'], avoid: ['rodilla'] });
    expect(idsOf(a)).not.toContain('mia-sentadilla-kg');
    expect(idsOf({ ...a, swaps: { leg_press: 'mia-sentadilla-kg' } })).toContain('mia-sentadilla-kg');
  });

  it('count in calisthenics too, with or without kilos', () => {
    const a = plain({ style: 'calistenia', place: 'parque', own: ['mia-remo-kg'] });
    expect(idsOf(a)).toContain('mia-remo-kg');
  });

  it('get ids that never repeat', () => {
    const one = ownId('Máquina Ñ (vieja)', []);
    expect(one).toBe('mia-maquina-n-vieja');
    expect(ownId('maquina n vieja', [{ ...MACHINES[0], id: one, hidden: true }])).toBe(`${one}-2`);
    expect(ownId('💪', [])).toBe('mia-maquina');
  });

  it('are there to swap to during a workout, in a built routine and in the template', () => {
    const m = MACHINES.find((x) => x.id === 'mia-empuje_h-kg')!;
    const built = withCatalog(build(plain()).program, [], [m]);
    const push = built.weeks[2].days.A.find((r) => CATALOG_BY_ID[r.exerciseId].slot === 'empuje_h')!;
    expect(swapOptions(built, push.exerciseId, [m]).same[0].id).toBe(m.id);
    expect(swapOptions(built, push.exerciseId, [{ ...m, hidden: true }]).same[0].id).not.toBe(m.id);
    const other = withCatalog(template, [], [m]);
    expect(other.exercises[m.id].name).toBe(m.name);
    expect(swapOptions(other, 'back_squat', [m]).mine.map((x) => x.id)).toEqual([m.id]);
    const row = effectiveRows(other, 1, 'A', [])[0];
    expect(rowWith(other, row, m.id).load.type).toBe('auto');
  });

  it('a swap between time and repetitions changes what the set asks for', () => {
    const p = withCatalog(build(plain()).program);
    const row = { ...effectiveRows(p, 3, 'A', [])[0], exerciseId: 'dead_bug' };
    const held = rowWith(p, row, 'side_plank');
    expect([held.durationMin, held.repsMin]).toEqual([20, undefined]);
    const back = rowWith(p, { ...held, exerciseId: 'side_plank' }, 'dead_bug');
    expect([back.durationMin, back.repsMin]).toEqual([undefined, 8]);
  });
});

it('Hoy tells the same minutes as the screen where the routine was made', () => {
  const r = rng(5);
  for (let i = 0; i < 100; i++) {
    const a = someone(r);
    const { program, minutes } = build(a);
    const p = withCatalog(program, [], MACHINES);
    for (const d of dayIdsOf(p)) expect(dayMinutes(p, effectiveRows(p, 3, d, []))).toBe(minutes[d]);
  }
});

describe('order of a day in progress', () => {
  const days = (p: typeof template) =>
    p.weeks.flatMap((w) => dayIdsOf(p).map((d) => effectiveRows(p, w.week, d, [])));
  it('changes what comes first and never the place where a set is stored', () => {
    const r = rng(3);
    for (const rows of [...days(template), ...days(build(plain()).program)]) {
      const order = [...new Set(rows.map((x) => x.exerciseId))].sort(() => r() - 0.5);
      const plan = executionOrder(rows).flatMap((g) => g.slots);
      const mine = executionOrder(rows, order).flatMap((g) => g.slots);
      const key = (s: { rowIndex: number; setIndex: number }) => `${s.rowIndex}-${s.setIndex}`;
      expect(mine.map(key).sort()).toEqual(plan.map(key).sort());
      expect(executionOrder(rows, order)[0].rows[0]).toBe(inOrder(rows, order)[0].index);
      // Supersets, and a top set with its back-offs, are not split.
      expect(executionOrder(rows, order)).toHaveLength(executionOrder(rows).length);
    }
  });

  it('puts first the one chosen, and ignores exercises that are not there', () => {
    const rows = effectiveRows(build(plain()).program, 3, 'A', []);
    const ids = rows.map((x) => x.exerciseId);
    expect(inOrder(rows, ['nope', ids[2], ids[0], ids[1], ...ids.slice(3)])[0].exerciseId).toBe(ids[2]);
    expect(inOrder(rows, undefined)).toBe(rows);
  });
});

describe('motives and what stopped them', () => {
  it('each answer brings its tip, and tiredness fewer sets', () => {
    const r = build(plain({ stops: ['tiempo', 'cansancio'], minutes: 75 }));
    expect(r.reasons.map((x) => x.id)).toEqual(expect.arrayContaining(['freno-tiempo', 'freno-cansancio']));
    const sets = (x: typeof r) => Object.values(x.volume).reduce((t, v) => t + v, 0);
    expect(sets(r)).toBeLessThan(sets(build(plain({ minutes: 75 }))));
  });

  it('the motive stays out of the program file', () => {
    const r = build(plain({ why: ['mios'], whyText: 'jugar con mis hijos' }));
    expect(JSON.stringify(r.program)).not.toContain('jugar con mis hijos');
    expect(r.program.builder?.answers.why).toEqual([]);
  });

  it('reads well', () => {
    expect(whyLine({ why: ['fuerte', 'habito', 'mente'], whyText: '' })).toBe(
      'Sentirme fuerte, crear un hábito y despejar la mente',
    );
    expect(whyLine({ why: ['fuerte'], whyText: ' Por mí ' })).toBe('Por mí');
    expect(whyLine(undefined)).toBe('');
  });
});

it('reads the answers of a routine saved before all this', () => {
  const old = { goal: 'musculo', level: 1, weekdays: [1, 3], minutes: 45, place: 'casa', avoid: ['rodilla'] };
  const a = storedAnswers(old)!;
  expect([a.style, a.recover, a.own, a.order]).toEqual(['pesas', [], [], {}]);
  expect(problems(a, build(a))).toEqual([]);
});

it('every exercise id is unique and says what it is for', () => {
  expect(new Set(CATALOG.map((e) => e.id)).size).toBe(CATALOG.length);
  for (const e of CATALOG) expect(!!e.area).toBe(e.slot === 'recuperacion');
});

describe('any age and any goal', () => {
  const rows = (a: Answers) => Object.values(week(a)).flatMap((d) => d ?? []);
  /** From the text itself, which is what the person reads: "1×14-20 min", "2×30-45 s". */
  const minutesOf = (a: Answers, slot: string) =>
    rows(a)
      .filter((r) => CATALOG_BY_ID[r.exerciseId].slot === slot)
      .reduce((t, r) => {
        const [, top, unit] = r.raw.match(/-(\d+) (min|s)/)!;
        return t + (r.sets * Number(top)) / (unit === 's' ? 60 : 1);
      }, 0);

  it('teenagers get no maximal loads, no fat-loss plan and no protein goal from their weight', () => {
    const teen = plain({ age: 'joven', goal: 'grasa', level: 3, weightKg: 60, dose: 0 });
    const r = build(teen);
    expect(r.program.meta.title).not.toContain('grasa');
    expect(r.reasons.map((x) => x.id)).toContain('joven');
    expect(r.reasons.map((x) => x.id)).not.toContain('grasa');
    for (const goal of ['fuerza', 'ambas'] as const)
      for (const w of build(plain({ age: 'joven', goal, level: 3 })).program.weeks)
        for (const row of Object.values(w.days).flatMap((d) => d ?? []))
          if (row.rirTarget) {
            expect(row.rirTarget[0]).toBeGreaterThanOrEqual(2);
            expect(row.repsMin!).toBeGreaterThanOrEqual(6);
          }
  });

  it('from 65 on there is balance every day, first, and no jumps', () => {
    const a = plain({ age: 'mayor', goal: 'deporte', style: 'funcional', level: 3 });
    for (const d of Object.values(week(a)))
      if (d?.length) expect(CATALOG_BY_ID[d[0].exerciseId].slot).toBe('equilibrio');
    expect(rows(a).some((r) => ['salto', 'potencia'].includes(CATALOG_BY_ID[r.exerciseId].slot))).toBe(false);
  });

  it('without an age the plan is the one for adults', () => {
    const { age: _, ...rest } = plain();
    expect(build(rest).program.weeks).toEqual(build({ ...rest, age: 'adulto' }).program.weeks);
  });

  it('endurance trains more cardio than losing fat, and moving better more mobility than health', () => {
    expect(minutesOf(plain({ goal: 'resistencia' }), 'cardio')).toBeGreaterThan(
      minutesOf(plain({ goal: 'grasa' }), 'cardio'),
    );
    expect(minutesOf(plain({ goal: 'grasa' }), 'cardio')).toBeGreaterThan(0);
    expect(minutesOf(plain({ goal: 'movilidad' }), 'movilidad')).toBeGreaterThan(
      minutesOf(plain({ goal: 'salud', extras: ['movilidad'] }), 'movilidad'),
    );
  });

  it('less and more work change the weekly sets; a health answer never gets more', () => {
    const sets = (x: Partial<Answers>) => rows(plain({ minutes: 75, ...x })).reduce((t, r) => t + r.sets, 0);
    expect(sets({ dose: -1 })).toBeLessThan(sets({ dose: 0 }));
    expect(sets({ dose: 0 })).toBeLessThan(sets({ dose: 1 }));
    expect(sets({ dose: 1, health: ['articular'] })).toBe(sets({ dose: 0, health: ['articular'] }));
  });

  it('answers saved before 0.28 still open', () => {
    const { age: _, dose: __, ...old } = plain();
    expect(storedAnswers(old)?.dose).toBe(0);
  });
});
