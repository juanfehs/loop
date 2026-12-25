import type { Program } from '../data/programSchema';
import type { EffectiveRow } from '../domain/program';
import { alternatives, equipmentOf, loadOf } from './build';
import { CATALOG, CATALOG_BY_ID, toExercise } from './catalog';
import { warmupsFor } from './warmup';
import { storedAnswers, type Answers } from './answers';

/** What the rest of the app needs to know about a routine made by the builder. */

const EXTRA: Program['exercises'] = Object.fromEntries(CATALOG.map((e) => [e.id, toExercise(e)]));

/**
 * A built routine knows every exercise of the catalog, not only the ones it prescribes: a workout can
 * swap to any of them, and what was trained in an earlier routine keeps its name.
 * Routines saved by 0.23 carried the warm-up of the example program, with bands and jumps.
 */
export function withCatalog(p: Program, earlier: Program[] = []): Program {
  if (!p.builder && !earlier.length) return p;
  const old = Object.assign({}, ...earlier.map((x) => x.exercises)) as Program['exercises'];
  for (const id of Object.keys(old)) if (old[id].main) old[id] = { ...old[id], main: undefined };
  return {
    ...p,
    exercises: { ...(p.builder ? EXTRA : {}), ...old, ...p.exercises },
    warmups: p.builder ? warmupsFor(answersOf(p)?.avoid ?? [], p.warmups.rampSets) : p.warmups,
  };
}

export const answersOf = (p: Program): Answers | null => storedAnswers(p.builder?.answers);

/** Ids the plan prescribes in some week. */
export function plannedIds(p: Program): Set<string> {
  return new Set(
    p.weeks.flatMap((w) => Object.values(w.days).flatMap((d) => (d ?? []).map((r) => r.exerciseId))),
  );
}

/** The lifts whose strength is followed: the ones the program marks, or the ones with an estimated 1RM. */
export function keyLifts(p: Program) {
  const all = Object.values(p.exercises);
  const main = all.filter((e) => e.main);
  if (main.length) return main;
  const ids = plannedIds(p);
  return all.filter((e) => e.e1rm && ids.has(e.id));
}

/** False when a built routine does not know the person's weight: no goal per kilo is shown then. */
export const knowsWeight = (p: Program) => !p.builder || !!answersOf(p)?.weightKg;

/** What a workout can swap an exercise for: same movement, with the equipment and areas they told us. */
export function swapOptions(p: Program, id: string) {
  const a = answersOf(p);
  if (a && CATALOG_BY_ID[id])
    return alternatives(id, equipmentOf(a), a.avoid).map((e) => p.exercises[e.id] ?? toExercise(e));
  const pattern = p.exercises[id]?.pattern;
  return Object.values(p.exercises).filter((e) => e.pattern === pattern && e.id !== id);
}

/** The row as it is trained with the swap: a band has no kilos, a machine does. */
export function rowWith(row: EffectiveRow, id: string | undefined): EffectiveRow {
  const e = id && id !== row.exerciseId ? CATALOG_BY_ID[id] : undefined;
  if (!e || !CATALOG_BY_ID[row.exerciseId] || (row.load.type !== 'auto' && row.load.type !== 'bodyweight'))
    return row;
  return { ...row, load: loadOf(e), exercise: { ...row.exercise, bodyweightLoad: e.bodyweightLoad } };
}

type Ex = Program['exercises'][string];

/** The lifts that stand for a day in summaries: the marked ones, or the compound lifts of a built routine. */
export const leads = (p: Program, e: Ex) => !!e.main || (!!p.builder && !!e.e1rm && e.category === 'basico');

/** Loaded with plates on a bar, so the warm-up ramp and the plate maths make sense. */
export const onBar = (p: Program, e: Ex) =>
  !!e.main || (!!p.builder && /^barra(?! fija| en)/.test(e.equipment));
