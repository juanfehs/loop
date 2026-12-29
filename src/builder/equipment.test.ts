import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseProgram } from '../data/userProgram';
import { dayIdsOf, programSchema } from '../data/programSchema';
import { effectiveRows } from '../domain/program';
import { AREAS, GOALS, storedAnswers, type Answers } from './answers';
import { alternatives, arrange, buildProgram, equipmentOf, splitFor } from './build';
import { CATALOG, CATALOG_BY_ID, EQUIPMENT, EQUIPMENT_GROUPS, type Equipment } from './catalog';
import { rng } from './people';
import { keyLifts, knowsWeight, rowWith, swapOptions, withCatalog } from './routine';

const template = parseProgram(JSON.parse(readFileSync('public/programa_plantilla.json', 'utf8')));
const TODAY = '2027-01-06';

const base: Answers = {
  goal: 'musculo',
  level: 1,
  weekdays: [1, 3, 5],
  minutes: 60,
  place: 'elegir',
  equipment: [],
  avoid: [],
  health: [],
  swaps: {},
  moreSports: [],
  style: 'pesas',
  extras: [],
  dose: 0,
  recover: [],
  cleared: false,
  own: [],
  why: [],
  whyText: '',
  stops: [],
  dayOrder: [],
  order: {},
};

// Thousands of routines: slower on a busy machine.
describe('any mix of equipment', { timeout: 30_000 }, () => {
  const r = rng(24);
  const pick = <T>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)];
  const some = <T>(xs: readonly T[], p: number) => xs.filter(() => r() < p);
  const people: Answers[] = Array.from({ length: 1000 }, () => {
    const p = r();
    return {
      ...base,
      // Moving better asks for gentle work, where body weight can be the first choice.
      goal: pick(GOALS.filter((g) => g !== 'movilidad')),
      level: pick([1, 2, 3] as const),
      weekdays: pick([
        [2, 5],
        [1, 3, 5],
        [1, 2, 4, 5],
        [1, 2, 3, 5, 6],
        [1, 2, 3, 4, 5, 6],
      ]),
      minutes: pick([30, 45, 60, 75] as const),
      equipment: some(EQUIPMENT, p),
      avoid: some(AREAS, 0.2),
      sport: r() < 0.4 ? { name: 'Fútbol', weekdays: some([1, 2, 3, 4, 5, 6, 7], 0.3) } : undefined,
    };
  });
  const plans = people.map((a) => ({ a, r: buildProgram(a, template, TODAY) }));

  it('builds a valid routine with only what the person has', () => {
    for (const { a, r } of plans) {
      expect(programSchema.safeParse(r.program).success).toBe(true);
      for (const d of dayIdsOf(r.program)) {
        const ids = (r.program.weeks[2].days[d] ?? []).map((x) => x.exerciseId);
        expect(ids.length).toBeGreaterThan(0);
        expect(new Set(ids).size).toBe(ids.length);
      }
      for (const id of Object.keys(r.program.exercises)) {
        const e = CATALOG_BY_ID[id];
        expect(e.needs.every((n) => a.equipment.includes(n))).toBe(true);
        expect(e.avoidIf.some((x) => a.avoid.includes(x))).toBe(false);
      }
    }
  });

  it('does not fall back to body weight when a loaded option of their level exists', () => {
    const free = ['una_pierna', 'core', 'salto', 'pantorrilla'];
    for (const { a, r } of plans)
      for (const id of Object.keys(r.program.exercises)) {
        const e = CATALOG_BY_ID[id];
        if (e.needs.length || free.includes(e.slot)) continue;
        const better = alternatives(id, a.equipment, a.avoid).filter(
          (x) =>
            !x.cali && x.needs.length && x.level <= a.level && !x.bodyweightLoad && x.category === e.category,
        );
        const inPlan = better.filter((x) => r.program.exercises[x.id]);
        // Only acceptable next to a loaded one of the same movement on the same day.
        expect(better.length === 0 || inPlan.length > 0, `${id} with ${a.equipment.join()}`).toBe(true);
      }
  });

  it('bands never ask for kilos; machines and weights do', () => {
    for (const { r } of plans)
      for (const d of dayIdsOf(r.program))
        for (const row of r.program.weeks[2].days[d] ?? []) {
          const e = CATALOG_BY_ID[row.exerciseId];
          const kilos = e.needs.length > 0 && !e.noLoad && !e.bodyweightLoad;
          expect(row.load.type).toBe(kilos ? 'auto' : 'bodyweight');
        }
  });
});

describe('equipment, single cases', () => {
  const build = (x: Partial<Answers>) => buildProgram({ ...base, ...x }, template, TODAY);
  const ids = (x: Partial<Answers>) => Object.keys(build(x).program.exercises);

  it('every piece of equipment is offered once and is used by some exercise', () => {
    expect(EQUIPMENT_GROUPS.flatMap((g) => g.items).sort()).toEqual([...EQUIPMENT].sort());
    for (const e of EQUIPMENT) expect(CATALOG.some((x) => x.needs.includes(e))).toBe(true);
  });

  it('a beginner in a machine-only gym trains with machines', () => {
    const eq: Equipment[] = [
      'jalon',
      'remo_maq',
      'pecho_maq',
      'hombro_maq',
      'prensa',
      'extension',
      'femoral',
    ];
    const out = ids({ equipment: eq });
    expect(out).toEqual(
      expect.arrayContaining([
        'leg_press',
        'machine_chest_press',
        'seated_cable_row',
        'neutral_lat_pulldown',
      ]),
    );
    expect(out).not.toContain('pushup');
  });

  it('one missing machine only takes that machine away', () => {
    const eq = equipmentOf({ ...base, place: 'gimnasio' });
    const without = ids({ equipment: eq.filter((e) => e !== 'prensa') });
    expect(ids({ equipment: eq })).toContain('leg_press');
    expect(without).not.toContain('leg_press');
    expect(without).toContain('goblet_squat');
  });

  it('a barbell without a rack never prescribes squats or bench on it', () => {
    const out = ids({ level: 3, equipment: ['barra', 'banco'] });
    expect(out).not.toContain('back_squat');
    expect(out).not.toContain('bench_press');
  });

  it('keeps the exercise the person chose, every week, and can go back', () => {
    const first = build({ place: 'gimnasio' });
    const id = first.program.weeks[2].days.A[0].exerciseId;
    const other = alternatives(id, equipmentOf({ ...base, place: 'gimnasio' }), [])[0].id;
    const swapped = build({ place: 'gimnasio', swaps: { [id]: other } });
    for (const w of swapped.program.weeks) expect(w.days.A[0].exerciseId).toBe(other);
    expect(swapped.picks[`A:${other}`]).toBe(id);
    expect(build({ place: 'gimnasio', swaps: {} }).program).toEqual(first.program);
  });

  it('warms up without equipment or jumps, also in a routine saved by 0.23', () => {
    for (const avoid of [[], ['rodilla'], ['hombro', 'muneca'], [...AREAS]] as Answers['avoid'][]) {
      const { program } = build({ avoid });
      const text = JSON.stringify([program.warmups.A, program.warmups.B, program.warmups.cooldown]);
      expect(text).not.toMatch(/banda|band |salto|cuerda|pull-up|barra/i);
      if (avoid.includes('rodilla')) expect(text).not.toMatch(/sentadilla/i);
      if (avoid.includes('muneca')) expect(text).not.toMatch(/flexiones|cuadrupedia/i);
      if (avoid.includes('lumbar')) expect(text).not.toMatch(/bisagra/i);
      expect(withCatalog({ ...program, warmups: template.warmups }).warmups).toEqual(program.warmups);
    }
    expect(withCatalog(template).warmups).toEqual(template.warmups);
  });

  it('ignores a swap that no longer fits the equipment', () => {
    const r = build({ equipment: ['mancuernas'], swaps: { goblet_squat: 'leg_press' } });
    expect(Object.keys(r.program.exercises)).not.toContain('leg_press');
  });

  it('reads the answers saved by 0.23: "machines" means the machines of a gym', () => {
    const a = storedAnswers({ ...base, swaps: undefined, equipment: ['maquinas', 'polea', 'barra'] })!;
    expect(a.equipment).toEqual(expect.arrayContaining(['prensa', 'pecho_maq', 'jalon', 'polea', 'barra']));
    expect(storedAnswers({ goal: 'otra' })).toBeNull();
  });
});

describe('legs and the other sport', () => {
  it('moves legs away from the sport when some order allows it', () => {
    const plan = splitFor(4);
    const days = [1, 2, 4, 5];
    const out = arrange(plan, days, [2, 5]);
    expect(days.filter((_, i) => out[i].lower)).toEqual([1, 4]);
    expect(arrange(plan, days, [])).toBe(plan);
  });

  it('says so when it cannot be avoided', () => {
    const r = buildProgram(
      { ...base, place: 'gimnasio', weekdays: [1, 3, 5], sport: { name: 'Fútbol', weekdays: [1, 3, 5] } },
      template,
      TODAY,
    );
    expect(r.reasons.find((x) => x.id === 'dias-deporte')?.title).toMatch(/cae con tu fútbol/);
  });
});

describe('what the app knows about a built routine', () => {
  const built = withCatalog(buildProgram({ ...base, place: 'gimnasio' }, template, TODAY).program);

  it('follows the strength of the lifts it prescribes, not of the whole catalog', () => {
    const lifts = keyLifts(built).map((e) => e.id);
    expect(lifts.length).toBeGreaterThan(2);
    const planned = new Set(
      built.weeks[2].days.A.concat(built.weeks[2].days.B, built.weeks[2].days.C ?? []).map(
        (r) => r.exerciseId,
      ),
    );
    expect(lifts.every((id) => planned.has(id))).toBe(true);
    const none = withCatalog(buildProgram({ ...base, place: 'nada' }, template, TODAY).program);
    expect(keyLifts(none)).toEqual([]);
  });

  it('offers a swap in the workout for nearly every exercise of a gym', () => {
    const ids = [...new Set(built.weeks[2].days.A.map((r) => r.exerciseId))];
    for (const id of ids) expect(swapOptions(built, id).same.length, id).toBeGreaterThan(0);
  });

  it('a swap to a band hides the kilos and to a machine asks for them', () => {
    const row = effectiveRows(built, 3, 'A', []).find((r) => r.load.type === 'auto')!;
    expect(rowWith(built, row, undefined)).toBe(row);
    expect(rowWith(built, row, 'band_row').load.type).toBe('bodyweight');
    expect(rowWith(built, { ...row, load: { type: 'bodyweight' } }, 'pec_deck').load.type).toBe('auto');
  });

  it('has no protein goal without a weight, and uses it when given', () => {
    expect(knowsWeight(built)).toBe(false);
    const p = buildProgram({ ...base, weightKg: 60 }, template, TODAY).program;
    expect(knowsWeight(p)).toBe(true);
    expect(p.targets.proteinGDay[0]).toBe(Math.round(60 * p.targets.proteinGPerKg[0]));
    expect(knowsWeight(template)).toBe(true);
  });
});
