import { warmupsFor } from './warmup';
import { addDays, isoWeekday, mondayOf, WEEKDAYS, type DayKey } from '../domain/dates';
import { byOrder } from '../domain/program';
import { MUSCLES } from '../domain/training';
import { DAY_IDS, programSchema, type DayId, type Prescription, type Program } from '../data/programSchema';
import {
  answersSchema,
  GOAL_NAMES,
  SEE_DOCTOR_FIRST,
  STYLE_NAMES,
  type Answers,
  type AnswersInput,
} from './answers';
import {
  AREA_MUSCLES,
  CATALOG,
  CATALOG_BY_ID,
  EQUIPMENT_SETS,
  ownEntry,
  strains,
  toExercise,
  type Area,
  type CatalogEntry,
  type Equipment,
  type OwnExercise,
  type Slot,
} from './catalog';
import { REASONS, type Reason } from './reasons';

/**
 * The routine builder: answers → a full `forja.program/1`.
 *
 * Deterministic on purpose: the same answers always give the same plan, so every rule can be
 * tested. Each number comes from `docs/phase-2-design.md` and the sources in `reasons.ts`.
 */

export const BUILDER_VERSION = 1;
export const BLOCK_WEEKS = 8;
export const DELOAD_AT = 8;

/** Minutes a set takes with its rest, by kind. */
const SET_MIN = { basico: 3, accesorio: 2, core: 1.5, salto: 1.5, potencia: 2.5 } as const;
const WARMUP_MIN = 6;
/** No more than this many fractional sets for one muscle in one session (Remmert et al., 2026). */
const SESSION_CAP = 10;
const maxSets = (e: CatalogEntry) => (e.category === 'basico' ? 5 : 4);

type DayPlanSlot = { slot: Slot; alt?: boolean; optional?: boolean };
type DayPlan = { name: string; warmup: 'A' | 'B'; slots: DayPlanSlot[]; lower: boolean };

const s = (slot: Slot, o: Partial<DayPlanSlot> = {}): DayPlanSlot => ({ slot, ...o });

// Full-body days: each one covers the whole body with a different main lift.
const FB_A: DayPlan = {
  name: 'Cuerpo completo A',
  warmup: 'A',
  lower: true,
  slots: [
    s('sentadilla'),
    s('empuje_h'),
    s('jalon_v'),
    s('bisagra'),
    s('hombro_lateral', { optional: true }),
    s('biceps', { optional: true }),
    s('core', { optional: true }),
  ],
};
const FB_B: DayPlan = {
  name: 'Cuerpo completo B',
  warmup: 'B',
  lower: true,
  slots: [
    s('bisagra', { alt: true }),
    s('empuje_v'),
    s('remo'),
    s('una_pierna'),
    s('triceps', { optional: true }),
    s('pantorrilla', { optional: true }),
    s('core', { alt: true, optional: true }),
  ],
};
const FB_C: DayPlan = {
  name: 'Cuerpo completo C',
  warmup: 'A',
  lower: true,
  slots: [
    s('sentadilla', { alt: true }),
    s('empuje_h', { alt: true }),
    s('remo', { alt: true }),
    s('isquios'),
    s('hombro_posterior', { optional: true }),
    s('biceps', { alt: true, optional: true }),
    s('triceps', { alt: true, optional: true }),
  ],
};
const UPPER_1: DayPlan = {
  name: 'Torso A',
  warmup: 'B',
  lower: false,
  slots: [
    s('empuje_h'),
    s('jalon_v'),
    s('empuje_v'),
    s('remo'),
    s('hombro_lateral', { optional: true }),
    s('biceps', { optional: true }),
    s('triceps', { optional: true }),
  ],
};
const LOWER_1: DayPlan = {
  name: 'Pierna A',
  warmup: 'A',
  lower: true,
  slots: [
    s('sentadilla'),
    s('bisagra'),
    s('una_pierna'),
    s('isquios', { optional: true }),
    s('pantorrilla', { optional: true }),
    s('core', { optional: true }),
  ],
};
const UPPER_2: DayPlan = {
  name: 'Torso B',
  warmup: 'B',
  lower: false,
  slots: [
    s('empuje_h', { alt: true }),
    s('remo', { alt: true }),
    s('empuje_v', { alt: true }),
    s('jalon_v', { alt: true }),
    s('hombro_posterior', { optional: true }),
    s('biceps', { alt: true, optional: true }),
    s('triceps', { alt: true, optional: true }),
  ],
};
const LOWER_2: DayPlan = {
  name: 'Pierna B',
  warmup: 'A',
  lower: true,
  slots: [
    s('bisagra', { alt: true }),
    s('sentadilla', { alt: true }),
    s('cuadriceps', { optional: true }),
    s('isquios', { alt: true, optional: true }),
    s('pantorrilla', { optional: true }),
    s('core', { alt: true, optional: true }),
  ],
};
const PUSH: DayPlan = {
  name: 'Empuje',
  warmup: 'B',
  lower: false,
  slots: [
    s('empuje_h'),
    s('empuje_v'),
    s('empuje_h', { alt: true }),
    s('hombro_lateral'),
    s('triceps'),
    s('triceps', { alt: true, optional: true }),
  ],
};
const PULL: DayPlan = {
  name: 'Tirón',
  warmup: 'B',
  lower: false,
  slots: [
    s('jalon_v'),
    s('remo'),
    s('remo', { alt: true }),
    s('hombro_posterior'),
    s('biceps'),
    s('biceps', { alt: true, optional: true }),
  ],
};
const LEGS: DayPlan = {
  name: 'Pierna',
  warmup: 'A',
  lower: true,
  slots: [
    s('sentadilla'),
    s('bisagra'),
    s('una_pierna'),
    s('isquios', { optional: true }),
    s('pantorrilla', { optional: true }),
    s('core', { optional: true }),
  ],
};
const named = (p: DayPlan, name: string, alt = false): DayPlan => ({
  ...p,
  name,
  slots: alt ? p.slots.map((x) => ({ ...x, alt: !x.alt })) : p.slots,
});

export function splitFor(days: number): DayPlan[] {
  switch (days) {
    case 1:
      return [FB_A];
    case 2:
      return [FB_A, FB_B];
    case 3:
      return [FB_A, FB_B, FB_C];
    case 4:
      return [UPPER_1, LOWER_1, UPPER_2, LOWER_2];
    case 5:
      return [UPPER_1, LOWER_1, PUSH, PULL, LOWER_2];
    default:
      return [
        named(PUSH, 'Empuje A'),
        named(PULL, 'Tirón A'),
        named(LEGS, 'Pierna A'),
        named(PUSH, 'Empuje B', true),
        named(PULL, 'Tirón B', true),
        named(LEGS, 'Pierna B', true),
      ];
  }
}

/** Whole-body days for the styles that do not split it, as many as needed. */
const FULL_BODY = [FB_A, FB_B, FB_C, named(FB_A, '', true), named(FB_B, '', true), named(FB_C, '', true)];

/** The days of a routine, by kind of training. Names are unique inside a routine. */
export function planFor(days: number, style: Answers['style'], skill: boolean): DayPlan[] {
  if (style === 'pesas') return splitFor(days);
  if (style === 'calistenia')
    return splitFor(days).map((d) =>
      skill && (days <= 3 || !d.lower) ? { ...d, slots: [s('habilidad'), ...d.slots] } : d,
    );
  return FULL_BODY.slice(0, days).map((d, i) => {
    const main = d.slots.filter((x) => !x.optional);
    return {
      ...d,
      name: `${style === 'funcional' ? 'Funcional' : 'Suave'} ${DAY_IDS[i]}`,
      slots:
        style === 'funcional'
          ? [
              s('potencia', { alt: i % 2 === 1 }),
              ...main,
              s('carga', { alt: i % 2 === 1 }),
              s('core', { alt: i % 2 === 1, optional: true }),
            ]
          : [...main, s('core', { alt: i % 2 === 1, optional: true })],
    };
  });
}

export function splitName(days: number, style: Answers['style'] = 'pesas'): string {
  if (style === 'funcional' || style === 'suave') return 'cuerpo completo';
  if (days <= 3) return 'cuerpo completo';
  if (days === 4) return 'torso y pierna';
  if (days === 5) return 'torso, pierna, empuje y tirón';
  return 'empuje, tirón y pierna';
}

function permutations<T>(xs: T[]): T[][] {
  if (xs.length < 2) return [xs];
  return xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((r) => [x, ...r]));
}

/** Their other sports, the main one first, without the empty ones. */
export const sportsIn = (a: Answers) =>
  (a.sport?.name.trim() ? [a.sport, ...a.moreSports] : [])
    .map((s) => ({ name: s.name.trim(), weekdays: s.weekdays }))
    .filter((s) => s.name);

/**
 * Which session goes on each gym day. With another sport, legs move away from its days and, if it
 * can be, from the day before. Without one, the order of the split stays. Ties keep that order too.
 */
export function arrange(plan: DayPlan[], weekdays: number[], sport: number[]): DayPlan[] {
  if (!sport.length || plan.every((d) => d.lower)) return plan;
  const cost = (order: DayPlan[]) =>
    order.reduce((t, d, i) => {
      const day = weekdays[i];
      const nextIsGym = weekdays[i + 1] === day + 1;
      return (
        t +
        (d.lower && sport.includes(day) ? 100 : 0) +
        (d.lower && sport.includes((day % 7) + 1) ? 10 : 0) +
        // Two leg days, or two upper days, in a row.
        (nextIsGym && order[i + 1].lower === d.lower ? 3 : 0) +
        Math.abs(plan.indexOf(d) - i) * 0.1
      );
    }, 0);
  return permutations(plan).reduce((best, x) => (cost(x) < cost(best) ? x : best), plan);
}

/**
 * Water for a routine made here: 2 L a day, the general reference for adults (EFSA, 2010), and not
 * the amounts of the template, which belong to one person. The person does not see it as a rule.
 */
const GENERAL_WATER = { waterLBase: 2, waterLGymBonus: 0.5, waterLKickboxingBonus: 0.5, waterLMax: 3 };

/* ---------- Volume ---------- */

/** Weekly fractional sets per muscle, before the time budget. */
export function weeklyTarget(a: Answers, gentle: boolean): number {
  const by = 3 * (a.dose ?? 0);
  // Asking for more does not make a gentle plan harder.
  if (gentle) return 6 + Math.min(0, by) / 1.5;
  const cap = { joven: 10, adulto: 15, mayor: 12 }[a.age ?? 'adulto'];
  const base = Math.min(cap, { 1: 8, 2: 12, 3: 15 }[a.level]) + by;
  const sets =
    a.goal === 'salud' || a.goal === 'resistencia'
      ? Math.min(base, 8 + by)
      : a.goal === 'fuerza'
        ? base - 2
        : base;
  // Too much is why they stopped before: start lower.
  return Math.max(4, a.stops?.includes('cansancio') ? Math.max(6 + Math.min(0, by), sets - 2) : sets);
}

const PRIORITY_MUSCLES: Record<NonNullable<Answers['priority']>, string[]> = {
  pecho: ['pecho'],
  espalda: ['espalda'],
  hombros: ['hombros'],
  brazos: ['biceps', 'triceps'],
  piernas: ['cuadriceps', 'isquios'],
  gluteos: ['gluteos'],
};

/** Muscles that are counted toward the weekly targets. */
const TRACKED = MUSCLES.filter((m) => m !== 'aductores');

/* ---------- Choosing exercises ---------- */

export function equipmentOf(a: Pick<Answers, 'place' | 'equipment'>): Equipment[] {
  return a.place === 'elegir' ? [...a.equipment] : EQUIPMENT_SETS[a.place];
}

/** Slots where body weight is as good a choice as a machine. In the rest, loads come first. */
const BODYWEIGHT_IS_FINE: Slot[] = ['una_pierna', 'core', 'salto', 'pantorrilla', 'potencia', 'carga'];

const possible = (e: CatalogEntry, eq: readonly Equipment[], avoid: readonly Area[]) =>
  e.needs.every((n) => eq.includes(n)) && !avoid.some((x) => strains(e, x));
const loaded = (e: CatalogEntry) => e.needs.length > 0 || (!!e.own && !e.noLoad);

/** Trains one of these areas directly. */
const trains = (e: CatalogEntry, areas: readonly Area[]) =>
  areas.some((x) => AREA_MUSCLES[x].some((m) => e.muscles[m] === 1));

/** Everything the person could do instead of an exercise: same movement, their equipment and areas. */
export function alternatives(
  id: string,
  eq: readonly Equipment[],
  avoid: readonly Area[],
  own: readonly CatalogEntry[] = [],
): CatalogEntry[] {
  const cur = CATALOG_BY_ID[id] ?? own.find((e) => e.id === id);
  if (!cur) return [];
  return [...own, ...CATALOG].filter(
    (e) =>
      e.slot === cur.slot &&
      e.id !== id &&
      possible(e, eq, avoid) &&
      (e.own || e.area === cur.area) &&
      (!cur.skill || e.skill === cur.skill),
  );
}

/** Bars, rings and bands: what calisthenics can use. Weights stay out. */
const CALISTHENICS: Equipment[] = ['barra_fija', 'paralelas', 'anillas', 'bandas'];
/** Free weights and the like come first in a functional routine. */
const FREE: Equipment[] = ['barra', 'rack', 'mancuernas', 'kettlebell', 'banco', ...CALISTHENICS];

/** Candidates for a slot, best first. A gentle plan prefers the steady options. */
export function candidates(
  slot: Slot,
  eq: readonly Equipment[],
  avoid: readonly Area[],
  level: number,
  gentle: boolean,
  style: Answers['style'] = 'pesas',
  own: readonly CatalogEntry[] = [],
): CatalogEntry[] {
  // Their own machines go first, except where they would work an area they look after: then it is theirs to pick.
  const mine = own.filter((e) => e.slot === slot && !trains(e, avoid));
  return [...mine, ...fromCatalog(slot, eq, avoid, level, gentle, style)];
}

function fromCatalog(
  slot: Slot,
  eq: readonly Equipment[],
  avoid: readonly Area[],
  level: number,
  gentle: boolean,
  style: Answers['style'],
) {
  const all = CATALOG.filter(
    (e) => e.slot === slot && possible(e, eq, avoid) && (style === 'calistenia' || !e.cali),
  );
  if (style === 'calistenia') {
    // The hardest variant they can do, on a bar or the floor before a band.
    const band = (e: CatalogEntry) => e.needs.length === 1 && e.needs[0] === 'bandas';
    const rank = (e: CatalogEntry) => (gentle && !e.stable ? 100 : 0) + (band(e) ? 10 : 0) - e.level;
    return all
      .filter((e) => e.level <= level && e.needs.every((n) => CALISTHENICS.includes(n)))
      .sort((x, y) => rank(x) - rank(y));
  }
  let list = all.filter((e) => e.level <= level);
  // Better a lift one step above, starting light, than leaving a bar unused or the movement out.
  // Pull-ups and dips move the whole body, so they only come in when there is nothing else.
  if (!gentle && !BODYWEIGHT_IS_FINE.includes(slot) && !list.some(loaded))
    list = [
      ...all.filter((e) => loaded(e) && e.level === level + 1 && (!e.bodyweightLoad || !list.length)),
      ...list,
    ];
  const first = (test: (e: CatalogEntry) => boolean) => [
    ...list.filter(test),
    ...list.filter((e) => !test(e)),
  ];
  if (gentle) return first((e) => !!e.stable);
  return style === 'funcional' ? first((e) => loaded(e) && e.needs.every((n) => FREE.includes(n))) : list;
}

/* ---------- Building ---------- */

export interface BuildResult {
  program: Program;
  reasons: Reason[];
  /** Weekly fractional sets per muscle in a normal week. */
  volume: Record<string, number>;
  /** Estimated minutes of each day, warm-up included. */
  minutes: Record<string, number>;
  gentle: boolean;
  seeDoctor: boolean;
  /** `day:exercise` → what Loop had picked there, to change it or go back. */
  picks: Record<string, string>;
}

interface Row {
  entry: CatalogEntry;
  /** What Loop picks without the person's change. */
  picked: string;
  sets: number;
  optional: boolean;
  /** Order of the slot in the day: lower = more important. */
  order: number;
  /** Cardio, mobility or work for an area: outside the count of sets, and trimmed on its own. */
  extra?: boolean;
  /** Trains an area they are getting back to: far from failure. */
  soft?: boolean;
  /** Seconds, when they are not the ones of the exercise. */
  seconds?: [number, number];
}

const shrink = (r: Row | undefined) => (r ? (r.sets--, true) : false);
const drop = (rows: Row[], r: Row | undefined) => (r ? (rows.splice(rows.indexOf(r), 1), true) : false);
const secondsOf = (r: Row) => r.seconds ?? r.entry.seconds;
const rowMinutes = (r: Row) =>
  r.entry.slot === 'cardio'
    ? secondsOf(r)![1] / 60
    : r.entry.slot === 'movilidad' || r.entry.slot === 'equilibrio'
      ? r.sets * (r.entry.perSide ? 2 : 1)
      : setMinutes(r);
const setMinutes = (r: Row) =>
  r.sets * SET_MIN[r.entry.category] * (r.entry.perSide ? 1.4 : 1) * (r.entry.needs.length ? 1 : 0.8);
/** Minutes of a day of a built routine, counted the same way as when it was made. */
export const minutesOf = (rows: { entry: CatalogEntry; sets: number; seconds?: [number, number] }[]) =>
  Math.round(dayMinutes(rows as Row[]));
const dayMinutes = (rows: Row[]) => WARMUP_MIN + rows.reduce((t, r) => t + rowMinutes(r), 0);

function volumeOf(days: Row[][]) {
  const v: Record<string, number> = {};
  for (const rows of days)
    for (const r of rows)
      for (const [m, k] of Object.entries(r.entry.muscles)) v[m] = (v[m] ?? 0) + r.sets * k;
  return v;
}
function dayVolume(rows: Row[], muscle: string) {
  return rows.reduce((t, r) => t + r.sets * (r.entry.muscles[muscle] ?? 0), 0);
}

/** What the goal and the age bring with them, on top of what the person chose. */
function complete(a: Answers): Answers {
  const teen = a.age === 'joven';
  // Someone who is still growing gets no plan built around losing fat, nor numbers about weight.
  const goal = teen && a.goal === 'grasa' ? 'salud' : a.goal;
  const more: Answers['extras'] =
    goal === 'grasa' || goal === 'resistencia' ? ['cardio'] : goal === 'movilidad' ? ['movilidad'] : [];
  return {
    ...a,
    goal,
    extras: [...new Set([...a.extras, ...more])],
    ...(teen ? { weightKg: undefined } : {}),
  };
}

/**
 * Turns the answers into a program. `template` supplies what the builder does not decide
 * (warm-ups, nutrition targets, meal ideas), and `today` the start date.
 */
export function buildProgram(
  input: AnswersInput,
  template: Program,
  today: DayKey,
  machines: readonly OwnExercise[] = [],
): BuildResult {
  const given = answersSchema.parse(input);
  const a = complete(given);
  const senior = a.age === 'mayor';
  /** Teenagers and older people: no maximal loads and always some repetitions in reserve. */
  const margin = senior || a.age === 'joven';
  const own = machines.filter((m) => !m.hidden && a.own.includes(m.id)).map(ownEntry);
  // Getting back to an area starts by looking after it; the easy work comes once someone has seen it.
  const avoid = [...new Set([...a.avoid, ...a.recover])];
  const back = a.cleared ? a.recover : [];
  const gentle = a.health.length > 0;
  const seeDoctor = a.health.some((h) => SEE_DOCTOR_FIRST.includes(h));
  /** Prescribed like a gentle plan, for health or because they asked for it. */
  const soft = gentle || a.style === 'suave' || a.goal === 'movilidad' || (senior && a.level === 1);
  const level = soft ? 1 : senior ? Math.min(2, a.level) : a.level;
  const eq = equipmentOf(a);
  const weekdays = [...new Set(a.weekdays)].sort((x, y) => x - y);
  const n = weekdays.length;
  const sports = sportsIn(a);
  const sport = [...new Set(sports.flatMap((s) => s.weekdays))];
  const base = planFor(n, a.style, !!a.skill && !gentle).map((d) =>
    senior ? { ...d, slots: d.slots.filter((x) => x.slot !== 'potencia') } : d,
  );
  const mineFirst = a.dayOrder.map((x) => base.find((d) => d.name === x)).filter((d) => !!d);
  const plan =
    mineFirst.length === n && new Set(mineFirst).size === n ? mineFirst : arrange(base, weekdays, sport);
  const legsOnSport = weekdays.filter((d, i) => sport.includes(d) && plan[i].lower);
  const strength = (a.goal === 'fuerza' || a.goal === 'ambas') && !soft && !margin;

  const possibleSwap = (e: CatalogEntry | undefined, for_: CatalogEntry) =>
    !!e && alternatives(for_.id, eq, avoid, own).some((x) => x.id === e.id);
  /** What the person picked instead, when it still fits. */
  const swapped = (pick: CatalogEntry, free: (e: CatalogEntry) => boolean) => {
    const id = a.swaps[pick.id];
    const mine = CATALOG_BY_ID[id] ?? own.find((e) => e.id === id);
    return possibleSwap(mine, pick) && free(mine!) ? mine! : pick;
  };

  // Work added after the lifts: easy work for an area, cardio and mobility.
  const endurance = a.goal === 'resistencia';
  const cardioMin = (
    back.length
      ? { 20: 3, 30: 6, 45: 8, 60: 12, 75: 18 }
      : endurance
        ? { 20: 7, 30: 12, 45: 20, 60: 28, 75: 35 }
        : { 20: 4, 30: 6, 45: 10, 60: 15, 75: 20 }
  )[a.minutes];
  const rehabADay = a.minutes <= 30 ? 1 : 2;
  const cardioSeconds: [number, number] = [Math.round(cardioMin * 0.7) * 60, cardioMin * 60];
  const extra = (e: CatalogEntry, sets: number, seconds?: [number, number]): Row => ({
    entry: e,
    picked: e.id,
    sets,
    optional: false,
    order: 100,
    extra: true,
    seconds,
  });
  const turn = <T>(xs: T[], di: number, count: number) =>
    Array.from({ length: Math.min(count, xs.length) }, (_, k) => xs[(di * count + k) % xs.length]);
  const ownRehab = own.filter((e) => e.slot === 'recuperacion');
  const perArea = back.map((x) => CATALOG.filter((e) => e.area === x));
  // One exercise of each area before the second one of any.
  const rehab = [...ownRehab, ...perArea.map((x) => x[0]), ...perArea.map((x) => x[1])];
  const mobility = CATALOG.filter((e) => e.slot === 'movilidad' && possible(e, eq, avoid));
  const balance = senior ? CATALOG.filter((e) => e.slot === 'equilibrio' && possible(e, eq, avoid)) : [];
  const moving = a.goal === 'movilidad';
  const wantsMobility = a.extras.includes('movilidad') || a.style === 'suave';

  function extrasFor(di: number): Row[] {
    const out: Row[] = [];
    const add = (e: CatalogEntry, sets: number, seconds?: [number, number]) => {
      const e2 = swapped(e, (x) => !out.some((r) => r.entry.id === x.id));
      if (!out.some((r) => r.entry.id === e2.id)) out.push({ ...extra(e2, sets, seconds), picked: e.id });
    };
    for (const e of turn(rehab, di, rehabADay)) add(e, 2);
    if (a.extras.includes('cardio')) {
      const hard = CATALOG_BY_ID.interval_cardio;
      const intervals = di === 1 && level >= 2 && !senior && !back.length && possible(hard, eq, avoid);
      add(intervals ? hard : CATALOG_BY_ID.easy_cardio, 1, cardioSeconds);
    }
    if (wantsMobility)
      for (const e of turn(mobility, di, moving && a.minutes > 20 ? 3 : 2)) add(e, moving ? 2 : 1);
    for (const e of turn(balance, di, a.minutes <= 30 ? 1 : 2)) add(e, 1);
    // They never take more than 40 % of the time, or 60 % when cardio or mobility is the goal.
    // Work for an area is the last to go.
    const time = () => out.reduce((t, r) => t + rowMinutes(r), 0);
    const last = (slot: Slot, keep: number) => {
      const xs = out.filter((r) => r.entry.slot === slot);
      return xs.length > keep ? xs[xs.length - 1] : undefined;
    };
    while (time() > (a.minutes - WARMUP_MIN) * (endurance || moving ? 0.6 : 0.4)) {
      const r = last('movilidad', 1) ?? last('equilibrio', 1) ?? last('movilidad', 0) ?? last('cardio', 0);
      if (!drop(out, r)) break;
    }
    return out;
  }

  // 1. Pick an exercise for every slot.
  const days: Row[][] = plan.map((d, di) => {
    const rows: Row[] = [];
    const slots: DayPlanSlot[] =
      a.goal === 'deporte' && d.lower && !soft && !senior && a.style !== 'funcional'
        ? [{ slot: 'salto' }, ...d.slots]
        : d.slots;
    slots.forEach((sl, order) => {
      const list =
        sl.slot === 'habilidad'
          ? CATALOG.filter((e) => e.skill === a.skill && e.level <= level && possible(e, eq, avoid)).reverse()
          : candidates(sl.slot, eq, avoid, level, soft || senior, a.style, own);
      if (!list.length) return;
      const free = (e: CatalogEntry | undefined) => !!e && !rows.some((r) => r.entry.id === e.id);
      // The second day repeats the main lift before falling back to a much lighter one.
      const second = list[1] && (loaded(list[1]) || !loaded(list[0]) || BODYWEIGHT_IS_FINE.includes(sl.slot));
      let pick = sl.alt && second ? list[1] : list[0];
      const picked = pick.id;
      pick = swapped(pick, free);
      if (!free(pick)) {
        const other = list.find(free);
        if (!other) return;
        pick = other;
      }
      const easy = trains(pick, a.recover);
      const start = pick.category === 'basico' && !easy ? 3 : 2;
      rows.push({
        entry: pick,
        picked,
        sets: ['salto', 'potencia', 'habilidad'].includes(pick.slot) ? 3 : start,
        optional: !!sl.optional,
        order,
        // Easy too while nobody has seen it.
        soft: easy,
      });
    });
    const extras = extrasFor(di).filter((r) => !rows.some((x) => x.entry.id === r.entry.id));
    rows.push(...extras.filter((r) => r.entry.slot !== 'equilibrio'));
    // Balance goes first, before getting tired.
    rows.unshift(...extras.filter((r) => r.entry.slot === 'equilibrio'));
    // Nothing fits (many areas at once, no equipment): easy movement is still a day.
    if (!rows.length) rows.push(extra(CATALOG_BY_ID.easy_cardio, 1, cardioSeconds));
    return rows;
  });

  // 2. Fill each muscle toward its weekly target, inside the per-session cap and the minutes.
  const target = weeklyTarget(a, soft);
  const small = (m: string) => m === 'core' || m === 'pantorrillas';
  const dose = (m: string) => (small(m) ? Math.min(6, Math.ceil(target / 2)) : target);
  const targets: Record<string, number> = Object.fromEntries(TRACKED.map((m) => [m, dose(m)]));
  if (a.priority && !gentle)
    for (const m of PRIORITY_MUSCLES[a.priority]) targets[m] = Math.min(20, target + 4);
  // An area on its way back takes half, whatever the priority says.
  const resting = new Set(a.recover.flatMap((x) => AREA_MUSCLES[x]));
  for (const m of resting) if (targets[m]) targets[m] = Math.max(2, Math.round(dose(m) / 2));
  const budget = a.minutes;
  const roomFor = (r: Row, v: Record<string, number>) =>
    Object.entries(r.entry.muscles).every(
      ([m, k]) => k < 1 || targets[m] === undefined || (v[m] ?? 0) + k <= targets[m] * 1.15,
    );

  for (let guard = 0; guard < 400; guard++) {
    const v = volumeOf(days);
    // The muscle furthest below its target that some day can still take.
    const needs = TRACKED.filter((m) => (v[m] ?? 0) < targets[m]).sort(
      (x, y) => (v[x] ?? 0) / targets[x] - (v[y] ?? 0) / targets[y],
    );
    let added = false;
    for (const m of needs) {
      // Best row: trains it directly, has room, and its day still fits the minutes.
      const options = days
        .flatMap((rows, di) => rows.map((r) => ({ r, di })))
        .filter(
          ({ r, di }) =>
            (r.entry.muscles[m] ?? 0) === 1 &&
            !r.extra &&
            !['salto', 'potencia', 'habilidad'].includes(r.entry.slot) &&
            r.sets < maxSets(r.entry) &&
            roomFor(r, v) &&
            dayVolume(days[di], m) + 1 <= SESSION_CAP &&
            dayMinutes(days[di]) + SET_MIN[r.entry.category] <= budget,
        )
        // Spread sets: the day with less of this muscle first, then the row with fewer sets.
        .sort((x, y) => dayVolume(days[x.di], m) - dayVolume(days[y.di], m) || x.r.sets - y.r.sets);
      if (options.length) {
        options[0].r.sets++;
        added = true;
        break;
      }
    }
    if (!added) break;
  }

  // 3. Over the time budget, in this order: optional rows down to 1 set, then out; other rows
  // down to 2 sets, then out from the end of the day; never the first lift of the day.
  for (const rows of days) {
    const lifts = () => rows.filter((r) => !r.extra);
    const over = () => dayMinutes(rows) > budget;
    const byLast = () => lifts().sort((x, y) => y.order - x.order);
    const steps: (() => boolean)[] = [
      () => shrink(byLast().find((r) => r.optional && r.sets > 1)),
      () =>
        drop(
          rows,
          byLast().find((r) => r.optional),
        ),
      () => shrink(byLast().find((r) => !r.optional && r.sets > 2)),
      () =>
        drop(
          rows,
          byLast().find((r) => !r.optional && r !== lifts()[0]),
        ),
      () => shrink(byLast().find((r) => r.sets > 1)),
    ];
    for (const step of steps) while (over() && step());
  }

  // 4. Too much for one muscle (overlapping lifts): take sets back from the rows that train it.
  for (let guard = 0; guard < 200; guard++) {
    const v = volumeOf(days);
    const m = TRACKED.find((x) => (v[x] ?? 0) > (resting.has(x) ? targets[x] : targets[x] * 1.3 + 1));
    if (!m) break;
    const r = days
      .flat()
      .filter((x) => !x.extra && (x.entry.muscles[m] ?? 0) > 0 && x.sets > 2)
      .sort((x, y) => y.sets - x.sets)[0];
    if (!r) break;
    r.sets--;
  }

  // 5. The per-session cap holds even where the starting sets already passed it.
  for (const rows of days)
    for (let guard = 0; guard < 100; guard++) {
      const m = TRACKED.find((x) => dayVolume(rows, x) > SESSION_CAP);
      if (!m) break;
      const r = rows
        .filter((x) => (x.entry.muscles[m] ?? 0) > 0 && x.sets > 1)
        .sort((x, y) => y.sets - x.sets)[0];
      if (!r) break;
      r.sets--;
    }

  // 6. The order the person gave each day. What they never placed stays after its neighbour.
  plan.forEach((d, di) => {
    if (a.order[d.name]) days[di] = byOrder(days[di], a.order[d.name], (r) => r.entry.id);
  });

  // 7. Write the program.
  const ids = DAY_IDS.slice(0, n) as DayId[];
  const exercises: Program['exercises'] = {};
  for (const rows of days) for (const r of rows) exercises[r.entry.id] = toExercise(r.entry);

  const weeks: Program['weeks'] = [];
  for (let w = 1; w <= BLOCK_WEEKS; w++) {
    const dayRows: Program['weeks'][number]['days'] = { A: [], B: [], C: [] };
    ids.forEach((id, di) => {
      dayRows[id] = days[di].map((r) =>
        prescribe(r, r === days[di].find(isLift), w, a, strength, soft || !!r.soft),
      );
    });
    weeks.push({
      week: w,
      block: w === DELOAD_AT ? 2 : 1,
      name: w === DELOAD_AT ? 'Descarga' : w === 1 ? 'Reentrada' : w <= 4 ? 'Construir' : 'Apretar',
      deload: w === DELOAD_AT,
      test: false,
      days: dayRows,
    });
  }

  const dayTemplates = {} as Program['dayTemplates'];
  ids.forEach((id, di) => {
    const wd = weekdays[di];
    (dayTemplates as Record<string, unknown>)[id] = {
      weekday: wd,
      weekdayName: WEEKDAYS[wd - 1],
      name: plan[di].name,
      warmup: plan[di].warmup,
      optionalCardio: false,
      optionalNeck: false,
    };
  });

  const sportDays = new Set(sport.filter((d) => !weekdays.includes(d)));
  const weeklySchedule: Program['weeklySchedule'] = Array.from({ length: 7 }, (_, k) => {
    const wd = k + 1;
    const gi = weekdays.indexOf(wd);
    if (gi >= 0) return { weekday: wd, type: 'gym' as const, day: ids[gi] };
    if (sportDays.has(wd)) {
      const i = sports.findIndex((s) => s.weekdays.includes(wd));
      return { weekday: wd, type: 'kickboxing' as const, ...(i > 0 ? { sport: sports[i].name } : {}) };
    }
    return { weekday: wd, type: 'rest' as const };
  });

  const volume = volumeOf(days);
  const minutes = Object.fromEntries(ids.map((id, di) => [id, Math.round(dayMinutes(days[di]))]));
  const has = (slot: Slot) => days.flat().some((r) => r.entry.slot === slot);
  const reasons = reasonsFor(a, {
    avoid,
    back,
    soft,
    cardioMin: has('cardio') ? cardioMin : 0,
    left: [
      ...(a.extras.includes('cardio') && !has('cardio') ? ['cardio' as const] : []),
      ...(a.extras.includes('movilidad') && !has('movilidad') ? ['movilidad' as const] : []),
    ],
    skill: has('habilidad'),
    gentle,
    margin,
    balance: has('equilibrio'),
    seeDoctor,
    n,
    target,
    strength,
    budget,
    legsOnSport: legsOnSport.length > 0,
  });
  const start = isoWeekday(today) === 1 ? today : addDays(mondayOf(today), 7);
  const lowSets = Math.round(Math.min(...TRACKED.map((m) => volume[m] ?? 0)));
  const highSets = Math.round(Math.max(...TRACKED.map((m) => volume[m] ?? 0)));

  const program: Program = {
    ...structuredClone(template),
    meta: {
      title: `${a.style === 'pesas' ? GOAL_NAMES[a.goal] : STYLE_NAMES[a.style]}: ${n} ${n === 1 ? 'día' : 'días'} de ${splitName(n, a.style)}`,
      weeks: BLOCK_WEEKS,
      daysPerWeek: n,
      language: 'es',
      defaultStartDate: start,
      weightUnit: 'kg',
      barKg: template.meta.barKg,
      loadIncrementKg: template.meta.loadIncrementKg,
    },
    athlete: {
      ...template.athlete,
      ...(a.weightKg ? { startWeightKg: a.weightKg, targetWeightKg: a.weightKg } : {}),
      sport: sportsIn(a)
        .map((s) => s.name)
        .join(' + '),
      gym: '',
      history: [],
    },
    baselinePRs: [],
    goals: [],
    bodyweightCheckpoints: [],
    blocks: [
      {
        block: 1,
        weeks: [1, DELOAD_AT - 1],
        name: GOAL_NAMES[a.goal],
        method: blockMethod(a, strength, soft),
        summary: blockSummary(a, strength, soft),
      },
      {
        block: 2,
        weeks: [DELOAD_AT, DELOAD_AT],
        name: 'Descarga',
        method: 'La mitad de las series, lejos del fallo. Sirve para llegar con energía al siguiente bloque.',
        summary: ['Mitad de series', 'RIR 4', 'Recuperar'],
      },
    ],
    dayTemplates,
    weeklySchedule,
    warmups: warmupsFor(avoid, template.warmups.rampSets),
    optional: {
      cardio: { ...template.optional.cardio, days: [], skipWeeks: [DELOAD_AT] },
      neck: { ...template.optional.neck, days: [] },
    },
    targets: {
      ...template.targets,
      ...GENERAL_WATER,
      ...(a.weightKg
        ? {
            proteinGDay: template.targets.proteinGPerKg.map((g) => Math.round(g * a.weightKg!)) as [
              number,
              number,
            ],
          }
        : {}),
      weeklyHardSetsPerMuscle: [lowSets, Math.max(lowSets, highSets)],
    },
    progressionRules: [
      {
        when: 'Llegas al tope de repeticiones en todas las series con el RIR indicado',
        then:
          a.style === 'calistenia'
            ? 'Cambia el ejercicio por la variante siguiente y vuelve al mínimo del rango'
            : 'Sube 2.5 kg o la siguiente mancuerna y vuelve al mínimo del rango',
      },
      {
        when: 'Fallas el mínimo de repeticiones dos sesiones seguidas',
        then:
          a.style === 'calistenia'
            ? 'Vuelve a la variante anterior y construye desde ahí'
            : 'Baja la carga y vuelve a construir',
      },
      {
        when: 'Dos sesiones seguidas mucho más débil, mal sueño o dolor articular',
        then: 'Adelanta la semana de descarga',
      },
      { when: 'Algo duele (no solo cansancio)', then: 'Cambia el ejercicio por su alternativa o sáltalo' },
    ],
    exercises,
    weeks,
    builder: {
      version: BUILDER_VERSION,
      createdAt: today,
      // Health answers stay out of the file: only their effect is kept. The motive lives in the settings.
      answers: { ...given, health: [], why: [], whyText: '' },
      gentle,
      reasons,
    },
  };
  const picks = Object.fromEntries(
    days.flatMap((rows, di) => rows.map((r) => [`${ids[di]}:${r.entry.id}`, r.picked])),
  );
  return { program: programSchema.parse(program), reasons, volume, minutes, gentle, seeDoctor, picks };
}

/* ---------- Prescriptions ---------- */

/** Weights the person picks by effort, or body weight when there is no number to write down. */
export function loadOf(e: CatalogEntry): Prescription['load'] {
  return e.bodyweightLoad || e.noLoad || !loaded(e) ? { type: 'bodyweight' } : { type: 'auto' };
}

type Rir = [number, number];

/** Counts as a lift: jumps, power, skills and what comes after them do not. */
const isLift = (r: Row) =>
  !r.extra &&
  !['salto', 'potencia', 'habilidad', 'carga'].includes(r.entry.slot) &&
  r.entry.category === 'basico';

export const spanText = ([lo, hi]: [number, number]) =>
  hi >= 120 ? `${lo / 60 === hi / 60 ? '' : `${lo / 60}-`}${hi / 60} min` : `${lo}-${hi} s`;

const TIMED_EFFORT: Partial<Record<Slot, string>> = {
  habilidad: 'con buena forma',
  cardio: 'a tu ritmo',
  movilidad: 'sin forzar',
  equilibrio: 'con un apoyo cerca',
};

function prescribe(
  r: Row,
  firstMain: boolean,
  week: number,
  a: Answers,
  strength: boolean,
  gentle: boolean,
): Prescription {
  const e = r.entry;
  const goal = a.goal;
  const deload = week === DELOAD_AT;
  const sets = deload
    ? Math.max(1, Math.ceil(r.sets / 2))
    : week === 1 && !r.extra
      ? Math.max(1, r.sets - 1)
      : r.sets;
  const time = secondsOf(r);
  if (time) {
    const text = spanText(time);
    const effort = TIMED_EFFORT[e.slot] ?? 'sin llegar al fallo';
    return {
      exerciseId: e.id,
      label: e.name,
      role: 'straight',
      raw: `${sets}×${text}${e.perSide ? '/lado' : ''} · ${effort}`,
      sets,
      perSide: !!e.perSide,
      durationSec: text,
      durationMin: time[0],
      durationMax: time[1],
      load: loadOf(e),
      effortTarget: effort,
    };
  }

  let reps: [number, number];
  let rir: Rir;
  if (e.category === 'salto' || e.slot === 'habilidad') {
    reps = [3, 5];
    rir = [3, 4];
  } else if (e.slot === 'potencia') {
    reps = [5, 8];
    rir = [3, 4];
  } else if (e.slot === 'recuperacion') {
    reps = [10, 15];
    rir = [4, 5];
  } else if (e.category === 'core') {
    reps = [8, 12];
    rir = [2, 3];
  } else if (gentle) {
    reps = [10, 15];
    rir = [3, 4];
  } else if (e.category === 'basico' && strength && firstMain && !e.bodyweightLoad) {
    // Heavy main lift: about 80 % of 1RM or more (Currier et al., 2023).
    reps = week <= 4 ? [4, 6] : [3, 5];
    rir = week <= 4 ? [2, 3] : [1, 2];
  } else if (e.category === 'basico' && a.style === 'calistenia') {
    // The variant sets the difficulty, so the range is wide.
    reps = strength ? [4, 8] : [5, 12];
    rir = week <= 4 ? [2, 3] : [1, 2];
  } else if (e.category === 'basico') {
    reps = goal === 'salud' ? [8, 12] : [6, 10];
    rir = week <= 4 ? [2, 3] : [1, 2];
  } else {
    reps = goal === 'salud' ? [10, 15] : [10, 15];
    rir = week <= 4 ? [1, 2] : [0, 1];
  }
  // Teenagers and older people keep a margin all the way.
  if ((a.age === 'joven' || a.age === 'mayor') && rir[0] < 2) rir = [2, 3];
  if (week === 1 && e.slot !== 'recuperacion') rir = [rir[0] + 1, rir[1] + 1];
  if (deload) rir = [4, 4];

  const repsText = reps[0] === reps[1] ? `${reps[0]}` : `${reps[0]}-${reps[1]}`;
  const rirText = rir[0] === rir[1] ? `RIR ${rir[0]}` : `RIR ${rir[0]}-${rir[1]}`;
  const side = e.perSide ? '/lado' : '';
  const load: Prescription['load'] = loadOf(e);
  return {
    exerciseId: e.id,
    label: e.name,
    role: 'straight',
    raw: `${sets}×${repsText}${side} · ${rirText}`,
    sets,
    ...(e.perSide ? { perSide: true } : { perSide: false }),
    reps: repsText,
    repsMin: reps[0],
    repsMax: reps[1],
    load,
    rirTarget: rir,
    effortTarget: rirText,
  };
}

function blockMethod({ goal, style }: Answers, strength: boolean, gentle: boolean) {
  if (style === 'calistenia' && !gentle)
    return `Series de ${strength ? '4 a 8' : '5 a 12'} repeticiones con tu peso. Semana 1 de reentrada, más lejos del fallo. Cuando llegues al tope, pasa a la variante siguiente.`;
  if (gentle)
    return 'Series de 10 a 15 repeticiones lejos del fallo (RIR 3-4). Sube la carga solo cuando todo se sienta fácil.';
  const main = strength
    ? 'El primer ejercicio del día va pesado, de 3 a 6 repeticiones; el resto, de 6 a 15.'
    : goal === 'salud'
      ? 'Series de 8 a 15 repeticiones.'
      : 'Básicos de 6 a 10 repeticiones y accesorios de 10 a 15.';
  return `${main} Semana 1 de reentrada, más lejos del fallo. Doble progresión: primero repeticiones, luego carga.`;
}

function blockSummary({ goal, style, age }: Answers, strength: boolean, gentle: boolean) {
  const rir = age === 'joven' || age === 'mayor' ? 'RIR 2-3' : undefined;
  if (gentle) return ['10-15 reps · RIR 3-4', 'Suave', 'Sube cuando sea fácil'];
  if (style === 'calistenia')
    return [strength ? '4-8 reps' : '5-12 reps', rir ?? 'RIR 1-3', 'Variante siguiente al llegar al tope'];
  if (strength) return ['3-6 reps en el primero', 'RIR 1-3', 'Doble progresión'];
  return [goal === 'salud' ? '8-15 reps' : '6-15 reps', rir ?? 'RIR 0-3', 'Doble progresión'];
}

/* ---------- Why ---------- */

function reasonsFor(
  a: Answers,
  c: {
    avoid: Area[];
    back: Area[];
    soft: boolean;
    cardioMin: number;
    left: Answers['extras'];
    skill: boolean;
    gentle: boolean;
    margin: boolean;
    balance: boolean;
    seeDoctor: boolean;
    n: number;
    target: number;
    strength: boolean;
    budget: number;
    legsOnSport: boolean;
  },
): Reason[] {
  const out: Reason[] = [];
  if (c.seeDoctor) out.push(REASONS.medico());
  else if (c.gentle) out.push(REASONS.suave());
  if (a.age === 'joven') out.push(REASONS.joven());
  if (a.age === 'mayor') out.push(REASONS.mayor(c.balance));
  if (a.goal === 'grasa' && c.cardioMin) out.push(REASONS.grasa());
  if (a.goal === 'resistencia') out.push(REASONS.resistencia());
  out.push(REASONS.volumen(c.target, a.level));
  out.push(REASONS.frecuencia(c.n));
  if (a.style === 'funcional') out.push(REASONS.funcional());
  if (a.style === 'suave' || a.goal === 'movilidad') out.push(REASONS.movimiento());
  if (a.style === 'calistenia') out.push(REASONS.calistenia());
  else if (c.strength) out.push(REASONS.pesado());
  else if (!c.soft) out.push(REASONS.rango());
  if (a.style === 'calistenia' && a.skill)
    out.push(c.skill ? REASONS.habilidad(a.skill) : REASONS.sinHabilidad(a.skill));
  out.push(REASONS.esfuerzo(c.soft, c.margin));
  if (c.budget <= 45 || a.level === 1) out.push(REASONS.corto(c.budget, a.level));
  if (c.back.length) out.push(REASONS.volver(c.back));
  else if (a.recover.length) out.push(REASONS.descanso(a.recover));
  const care = c.avoid.filter((x) => !a.recover.includes(x));
  if (care.length) out.push(REASONS.evitar(care));
  if (c.cardioMin) out.push(REASONS.cardio(c.cardioMin));
  if (c.left.length) out.push(REASONS.noCabe(c.left, c.budget));
  if (a.goal === 'deporte' && !c.soft && a.age !== 'mayor' && a.style !== 'funcional')
    out.push(REASONS.deporte());
  const busy = sportsIn(a).filter((s) => s.weekdays.length);
  if (busy.length) out.push(REASONS.diasDeporte(busy.map((s) => s.name).join(' / '), c.legsOnSport));
  for (const x of a.stops) out.push(REASONS.freno(x));
  out.push(REASONS.descarga());
  return out;
}
