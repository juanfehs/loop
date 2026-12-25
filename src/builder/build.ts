import { warmupsFor } from './warmup';
import { addDays, isoWeekday, mondayOf, WEEKDAYS, type DayKey } from '../domain/dates';
import { MUSCLES } from '../domain/training';
import { DAY_IDS, programSchema, type DayId, type Prescription, type Program } from '../data/programSchema';
import { answersSchema, GOAL_NAMES, SEE_DOCTOR_FIRST, type Answers, type AnswersInput } from './answers';
import {
  CATALOG,
  CATALOG_BY_ID,
  EQUIPMENT_SETS,
  toExercise,
  type Area,
  type CatalogEntry,
  type Equipment,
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

export function splitName(days: number): string {
  if (days <= 3) return 'cuerpo completo';
  if (days === 4) return 'torso y pierna';
  if (days === 5) return 'torso, pierna, empuje y tirón';
  return 'empuje, tirón y pierna';
}

function permutations<T>(xs: T[]): T[][] {
  if (xs.length < 2) return [xs];
  return xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((r) => [x, ...r]));
}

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
  if (gentle) return 6;
  const base = { 1: 8, 2: 12, 3: 15 }[a.level];
  if (a.goal === 'salud') return Math.min(base, 8);
  if (a.goal === 'fuerza') return base - 2;
  return base;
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

export function equipmentOf(a: Answers): Equipment[] {
  return a.place === 'elegir' ? [...a.equipment] : EQUIPMENT_SETS[a.place];
}

/** Slots where body weight is as good a choice as a machine. In the rest, loads come first. */
const BODYWEIGHT_IS_FINE: Slot[] = ['una_pierna', 'core', 'salto', 'pantorrilla'];

const possible = (e: CatalogEntry, eq: readonly Equipment[], avoid: readonly Area[]) =>
  e.needs.every((n) => eq.includes(n)) && !e.avoidIf.some((x) => avoid.includes(x));
const loaded = (e: CatalogEntry) => e.needs.length > 0;

/** Everything the person could do instead of an exercise: same movement, their equipment and areas. */
export function alternatives(id: string, eq: readonly Equipment[], avoid: readonly Area[]): CatalogEntry[] {
  const cur = CATALOG_BY_ID[id];
  return cur ? CATALOG.filter((e) => e.slot === cur.slot && e.id !== id && possible(e, eq, avoid)) : [];
}

/** Candidates for a slot, best first. A gentle plan prefers the steady options. */
export function candidates(slot: Slot, eq: Equipment[], avoid: Area[], level: number, gentle: boolean) {
  const all = CATALOG.filter((e) => e.slot === slot && possible(e, eq, avoid));
  let list = all.filter((e) => e.level <= level);
  // Better a lift one step above, starting light, than leaving a bar unused or the movement out.
  // Pull-ups and dips move the whole body, so they only come in when there is nothing else.
  if (!gentle && !BODYWEIGHT_IS_FINE.includes(slot) && !list.some(loaded))
    list = [
      ...all.filter((e) => loaded(e) && e.level === level + 1 && (!e.bodyweightLoad || !list.length)),
      ...list,
    ];
  return gentle ? [...list.filter((e) => e.stable), ...list.filter((e) => !e.stable)] : list;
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
}

const shrink = (r: Row | undefined) => (r ? (r.sets--, true) : false);
const drop = (rows: Row[], r: Row | undefined) => (r ? (rows.splice(rows.indexOf(r), 1), true) : false);
const rowMinutes = (r: Row) =>
  r.sets * SET_MIN[r.entry.category] * (r.entry.perSide ? 1.4 : 1) * (r.entry.needs.length ? 1 : 0.8);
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

/**
 * Turns the answers into a program. `template` supplies what the builder does not decide
 * (warm-ups, nutrition targets, meal ideas), and `today` the start date.
 */
export function buildProgram(input: AnswersInput, template: Program, today: DayKey): BuildResult {
  const a = answersSchema.parse(input);
  const gentle = a.health.length > 0;
  const seeDoctor = a.health.some((h) => SEE_DOCTOR_FIRST.includes(h));
  const level = gentle ? 1 : a.level;
  const eq = equipmentOf(a);
  const weekdays = [...new Set(a.weekdays)].sort((x, y) => x - y);
  const n = weekdays.length;
  const sport = a.sport?.name.trim() ? a.sport.weekdays : [];
  const plan = arrange(splitFor(n), weekdays, sport);
  const legsOnSport = weekdays.filter((d, i) => sport.includes(d) && plan[i].lower);
  const strength = a.goal === 'fuerza' || a.goal === 'ambas';

  // 1. Pick an exercise for every slot.
  const days: Row[][] = plan.map((d) => {
    const rows: Row[] = [];
    const slots: DayPlanSlot[] =
      a.goal === 'deporte' && d.lower && !gentle ? [{ slot: 'salto' }, ...d.slots] : d.slots;
    slots.forEach((sl, order) => {
      const list = candidates(sl.slot, eq, a.avoid, level, gentle);
      if (!list.length) return;
      const free = (e: CatalogEntry | undefined) => !!e && !rows.some((r) => r.entry.id === e.id);
      // The second day repeats the main lift before falling back to a much lighter one.
      const second = list[1] && (loaded(list[1]) || !loaded(list[0]) || BODYWEIGHT_IS_FINE.includes(sl.slot));
      let pick = sl.alt && second ? list[1] : list[0];
      const picked = pick.id;
      const mine = CATALOG_BY_ID[a.swaps[picked]];
      if (mine && mine.slot === sl.slot && possible(mine, eq, a.avoid) && free(mine)) pick = mine;
      if (!free(pick)) {
        const other = list.find(free);
        if (!other) return;
        pick = other;
      }
      const base = pick.category === 'basico' ? 3 : 2;
      rows.push({
        entry: pick,
        picked,
        sets: pick.category === 'salto' ? 3 : base,
        optional: !!sl.optional,
        order,
      });
    });
    return rows;
  });

  // 2. Fill each muscle toward its weekly target, inside the per-session cap and the minutes.
  const target = weeklyTarget(a, gentle);
  const targets: Record<string, number> = Object.fromEntries(
    TRACKED.map((m) => [
      m,
      m === 'core' || m === 'pantorrillas' ? Math.min(6, Math.ceil(target / 2)) : target,
    ]),
  );
  if (a.priority && !gentle)
    for (const m of PRIORITY_MUSCLES[a.priority]) targets[m] = Math.min(20, target + 4);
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
            r.entry.category !== 'salto' &&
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
    const over = () => dayMinutes(rows) > budget;
    const byLast = () => [...rows].sort((x, y) => y.order - x.order);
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
          byLast().find((r) => !r.optional && r !== rows[0]),
        ),
      () => shrink(byLast().find((r) => r.sets > 1)),
    ];
    for (const step of steps) while (over() && step());
  }

  // 4. Too much for one muscle (overlapping lifts): take sets back from the rows that train it.
  for (let guard = 0; guard < 200; guard++) {
    const v = volumeOf(days);
    const m = TRACKED.find((x) => (v[x] ?? 0) > targets[x] * 1.3 + 1);
    if (!m) break;
    const r = days
      .flat()
      .filter((x) => (x.entry.muscles[m] ?? 0) > 0 && x.sets > 2)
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

  // 6. Write the program.
  const ids = DAY_IDS.slice(0, n) as DayId[];
  const exercises: Program['exercises'] = {};
  for (const rows of days) for (const r of rows) exercises[r.entry.id] = toExercise(r.entry);

  const weeks: Program['weeks'] = [];
  for (let w = 1; w <= BLOCK_WEEKS; w++) {
    const dayRows: Program['weeks'][number]['days'] = { A: [], B: [], C: [] };
    ids.forEach((id, di) => {
      dayRows[id] = days[di].map((r, i) => prescribe(r, i, w, a.goal, strength, gentle));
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
    if (sportDays.has(wd)) return { weekday: wd, type: 'kickboxing' as const };
    return { weekday: wd, type: 'rest' as const };
  });

  const volume = volumeOf(days);
  const minutes = Object.fromEntries(ids.map((id, di) => [id, Math.round(dayMinutes(days[di]))]));
  const reasons = reasonsFor(a, {
    gentle,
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
      title: `${GOAL_NAMES[a.goal]}: ${n} días de ${splitName(n)}`,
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
      sport: a.sport?.name.trim() ?? '',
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
        method: blockMethod(a.goal, strength, gentle),
        summary: blockSummary(strength, gentle, a.goal),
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
    warmups: warmupsFor(a.avoid, template.warmups.rampSets),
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
        then: 'Sube 2.5 kg o la siguiente mancuerna y vuelve al mínimo del rango',
      },
      {
        when: 'Fallas el mínimo de repeticiones dos sesiones seguidas',
        then: 'Baja la carga y vuelve a construir',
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
      // Health answers stay out of the file: only their effect is kept.
      answers: { ...a, health: [] },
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
  return e.bodyweightLoad || e.noLoad || !e.needs.length ? { type: 'bodyweight' } : { type: 'auto' };
}

type Rir = [number, number];

function prescribe(
  r: Row,
  i: number,
  week: number,
  goal: Answers['goal'],
  strength: boolean,
  gentle: boolean,
): Prescription {
  const e = r.entry;
  const deload = week === DELOAD_AT;
  const sets = deload ? Math.max(1, Math.ceil(r.sets / 2)) : week === 1 ? Math.max(1, r.sets - 1) : r.sets;
  const firstMain = i === 0 || (i === 1 && r.entry.category === 'basico' && goal === 'deporte');

  let reps: [number, number];
  let rir: Rir;
  if (e.category === 'salto') {
    reps = [3, 5];
    rir = [3, 4];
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
  } else if (e.category === 'basico') {
    reps = goal === 'salud' ? [8, 12] : [6, 10];
    rir = week <= 4 ? [2, 3] : [1, 2];
  } else {
    reps = goal === 'salud' ? [10, 15] : [10, 15];
    rir = week <= 4 ? [1, 2] : [0, 1];
  }
  if (week === 1 && !deload) rir = [rir[0] + 1, rir[1] + 1];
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

function blockMethod(goal: Answers['goal'], strength: boolean, gentle: boolean) {
  if (gentle)
    return 'Series de 10 a 15 repeticiones lejos del fallo (RIR 3-4). Sube la carga solo cuando todo se sienta fácil.';
  const main = strength
    ? 'El primer ejercicio del día va pesado, de 3 a 6 repeticiones; el resto, de 6 a 15.'
    : goal === 'salud'
      ? 'Series de 8 a 15 repeticiones.'
      : 'Básicos de 6 a 10 repeticiones y accesorios de 10 a 15.';
  return `${main} Semana 1 de reentrada, más lejos del fallo. Doble progresión: primero repeticiones, luego carga.`;
}

function blockSummary(strength: boolean, gentle: boolean, goal: Answers['goal']) {
  if (gentle) return ['10-15 reps · RIR 3-4', 'Suave', 'Sube cuando sea fácil'];
  if (strength) return ['3-6 reps en el primero', 'RIR 1-3', 'Doble progresión'];
  return [goal === 'salud' ? '8-15 reps' : '6-15 reps', 'RIR 0-3', 'Doble progresión'];
}

/* ---------- Why ---------- */

function reasonsFor(
  a: Answers,
  c: {
    gentle: boolean;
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
  out.push(REASONS.volumen(c.target, a.level));
  out.push(REASONS.frecuencia(c.n));
  if (c.strength && !c.gentle) out.push(REASONS.pesado());
  else out.push(REASONS.rango());
  out.push(REASONS.esfuerzo(c.gentle));
  if (c.budget <= 45 || a.level === 1) out.push(REASONS.corto(c.budget, a.level));
  if (a.avoid.length) out.push(REASONS.evitar(a.avoid));
  if (a.goal === 'deporte' && !c.gentle) out.push(REASONS.deporte());
  if (a.sport?.name.trim() && a.sport.weekdays.length)
    out.push(REASONS.diasDeporte(a.sport.name.trim(), c.legsOnSport));
  out.push(REASONS.descarga());
  return out;
}
