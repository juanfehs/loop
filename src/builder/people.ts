import type { Program } from '../data/programSchema';
import { dayIdsOf } from '../data/programSchema';
import {
  AGES,
  AREAS,
  DOSES,
  EXTRAS,
  GOALS,
  HEALTH_QUESTIONS,
  LEVELS,
  MINUTES,
  PLACES,
  PRIORITIES,
  SKILLS,
  STOPS,
  STYLES,
  WHYS,
  type Answers,
} from './answers';
import { equipmentOf, type BuildResult } from './build';
import {
  AREA_MUSCLES,
  CATALOG_BY_ID,
  EQUIPMENT,
  OWN_SLOTS,
  ownEntry,
  strains,
  type OwnExercise,
} from './catalog';

/** Only for tests and `scripts/`: made-up people, and what must be true of the routine of any of them. */

/** Repeatable random numbers, so a failure can be run again. */
export function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One machine for each movement a person can name, with and without kilos. */
export const MACHINES: OwnExercise[] = OWN_SLOTS.flatMap(({ slot, label }) =>
  [true, false].map((kg) => ({ id: `mia-${slot}-${kg ? 'kg' : 'libre'}`, name: `${label} ${kg}`, slot, kg })),
);

export const DAYS = [[3], [2, 5], [1, 3, 5], [1, 2, 4, 5], [1, 2, 3, 5, 6], [1, 2, 3, 4, 5, 6]];

/** Someone at random. What is given in `fixed` stays. */
export function someone(r: () => number, fixed: Partial<Answers> = {}): Answers {
  const pick = <T>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)];
  const some = <T>(xs: readonly T[], p: number) => xs.filter(() => r() < p);
  const own = r() < 0.4 ? some(MACHINES, 0.15) : [];
  return {
    goal: pick(GOALS),
    style: pick(STYLES),
    level: pick(LEVELS),
    weekdays: pick(DAYS),
    minutes: pick(MINUTES),
    place: pick(PLACES),
    equipment: some(EQUIPMENT, r()),
    sport: r() < 0.3 ? { name: 'Fútbol', weekdays: some([1, 2, 3, 4, 5, 6, 7], 0.3) } : undefined,
    moreSports: [],
    skill: r() < 0.5 ? pick(SKILLS) : undefined,
    age: pick([...AGES, undefined]),
    dose: pick(DOSES),
    extras: some(EXTRAS, 0.4),
    avoid: r() < 0.5 ? some(AREAS, 0.15) : [],
    recover: r() < 0.4 ? some(AREAS, 0.12) : [],
    cleared: r() < 0.6,
    priority: r() < 0.4 ? pick(PRIORITIES) : undefined,
    own: own.map((m) => m.id),
    why: some(WHYS, 0.2),
    whyText: '',
    stops: some(STOPS, 0.2),
    health: r() < 0.25 ? [pick(HEALTH_QUESTIONS).id] : [],
    swaps: {},
    dayOrder: [],
    order: {},
    ...fixed,
  };
}

/** Everything wrong with a routine for these answers. Empty = fine. `buildProgram` checks the schema. */
export function problems(a: Answers, r: BuildResult): string[] {
  const out: string[] = [];
  const p: Program = r.program;
  const own = Object.fromEntries(MACHINES.map((m) => [m.id, ownEntry(m)]));
  const entry = (id: string) => CATALOG_BY_ID[id] ?? own[id];
  const eq = equipmentOf(a);
  const avoid = [...a.avoid, ...a.recover];
  const back = a.cleared ? a.recover : [];
  const days = dayIdsOf(p);
  if (days.length !== a.weekdays.length) out.push('days');
  const ids = Object.keys(p.exercises);
  for (const id of ids) {
    const e = entry(id);
    if (!e) out.push(`unknown ${id}`);
    else {
      if (!e.needs.every((n) => eq.includes(n))) out.push(`equipment ${id}`);
      if (avoid.some((x) => strains(e, x))) out.push(`strains ${id}`);
      if (e.own && !a.own.includes(id)) out.push(`own ${id}`);
      if (e.area && !back.includes(e.area)) out.push(`recovery without a yes ${id}`);
      if (
        a.style === 'calistenia' &&
        e.needs.some((n) => !['barra_fija', 'paralelas', 'anillas', 'bandas'].includes(n))
      )
        out.push(`not calisthenics ${id}`);
    }
  }
  // Every area gets some work in the week, when there are days for it.
  const asked = a.own.filter((id) => own[id]?.slot === 'recuperacion').length;
  const room = days.length * (a.minutes <= 30 ? 1 : 2);
  if (asked + back.length <= room)
    for (const x of back) if (!ids.some((id) => entry(id)?.area === x)) out.push(`nothing for ${x}`);
  const slots = ids.map((id) => entry(id)?.slot);
  if (a.age === 'mayor') {
    if (slots.some((x) => x === 'salto' || x === 'potencia')) out.push('jump or power for an older person');
    if (!slots.includes('equilibrio') && !back.length) out.push('no balance');
  }
  const goalBrings: Answers['extras'] =
    a.goal === 'movilidad'
      ? ['movilidad']
      : a.goal === 'resistencia' || (a.goal === 'grasa' && a.age !== 'joven')
        ? ['cardio']
        : [];
  for (const x of new Set([...a.extras, ...goalBrings]))
    if (!ids.some((id) => entry(id)?.slot === x) && !r.reasons.some((q) => q.id === 'no-cabe'))
      out.push(`${x} missing without a word`);
  for (const [d, m] of Object.entries(r.minutes)) if (m > a.minutes + 1) out.push(`${d} takes ${m} min`);
  const soft =
    r.gentle || a.style === 'suave' || a.goal === 'movilidad' || (a.age === 'mayor' && a.level === 1);
  const margin = a.age === 'joven' || a.age === 'mayor';
  const first = days.map((d) => (p.weeks[0].days[d] ?? []).map((x) => x.exerciseId).join());
  // The weeks that differ: the first, both halves of the block and the deload.
  for (const w of p.weeks.filter((x) => [1, 3, 6, 8].includes(x.week)))
    days.forEach((d, i) => {
      const rows = w.days[d] ?? [];
      if (!rows.length) out.push(`empty ${d}`);
      if (new Set(rows.map((x) => x.exerciseId)).size !== rows.length) out.push(`repeated in ${d}`);
      if (rows.map((x) => x.exerciseId).join() !== first[i]) out.push(`week ${w.week} differs`);
      const v: Record<string, number> = {};
      for (const row of rows) {
        const e = entry(row.exerciseId);
        const timed = row.durationMin !== undefined;
        if (timed === (row.repsMin !== undefined)) out.push(`neither time nor reps ${e.id}`);
        if (/NaN|undefined|null/.test(row.raw)) out.push(`text ${row.raw}`);
        const kilos = (e.own ? !e.noLoad : e.needs.length > 0) && !e.noLoad && !e.bodyweightLoad;
        if ((row.load.type === 'auto') !== kilos) out.push(`load ${e.id}`);
        if (soft && e.slot === 'salto') out.push('jump');
        const careful = soft || a.recover.some((x) => AREA_MUSCLES[x].some((m) => e.muscles[m] === 1));
        if (margin && !timed && (row.rirTarget![0] < 2 || row.repsMin! < 3)) out.push(`no margin ${e.id}`);
        if (careful && !timed && e.category !== 'core' && row.rirTarget![0] < 3)
          out.push(`too close to failure ${e.id}`);
        for (const [m, k] of Object.entries(e.muscles)) v[m] = (v[m] ?? 0) + row.sets * k;
      }
      for (const [m, x] of Object.entries(v)) if (x > 10) out.push(`${d}: ${x} sets of ${m}`);
    });
  if (/undefined|NaN/.test(JSON.stringify([r.reasons, p.meta.title]))) out.push('text of the reasons');
  return [...new Set(out)];
}
