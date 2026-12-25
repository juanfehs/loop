import type { Program } from '../data/programSchema';
import { estimateMinutes, type EffectiveRow } from '../domain/program';
import { alternatives, equipmentOf, loadOf, minutesOf, spanText } from './build';
import {
  CATALOG,
  CATALOG_BY_ID,
  OWN,
  ownEntry,
  SLOT_NAMES,
  toExercise,
  type CatalogEntry,
  type OwnExercise,
  type Slot,
} from './catalog';
import { warmupsFor } from './warmup';
import { storedAnswers, type Answers } from './answers';

/** What the rest of the app needs to know about a routine made by the builder. */

const EXTRA: Program['exercises'] = Object.fromEntries(CATALOG.map((e) => [e.id, toExercise(e)]));

/**
 * A built routine knows every exercise of the catalog, not only the ones it prescribes: a workout can
 * swap to any of them, and what was trained in an earlier routine keeps its name.
 * Routines saved by 0.23 carried the warm-up of the example program, with bands and jumps.
 */
export function withCatalog(
  p: Program,
  earlier: Program[] = [],
  machines: readonly OwnExercise[] = [],
): Program {
  if (!p.builder && !earlier.length && !machines.length) return p;
  const own = Object.fromEntries(machines.map((m) => [m.id, toExercise(ownEntry(m))]));
  const a = answersOf(p);
  const old = Object.assign({}, ...earlier.map((x) => x.exercises)) as Program['exercises'];
  for (const id of Object.keys(old)) if (old[id].main) old[id] = { ...old[id], main: undefined };
  return {
    ...p,
    // Their own go last: a machine renamed today has its new name everywhere.
    exercises: { ...(p.builder ? EXTRA : {}), ...old, ...p.exercises, ...own },
    warmups: p.builder
      ? warmupsFor([...(a?.avoid ?? []), ...(a?.recover ?? [])], p.warmups.rampSets)
      : p.warmups,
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

const SLOT_OF = Object.fromEntries(Object.entries(SLOT_NAMES).map(([k, v]) => [v, k])) as Record<
  string,
  Slot
>;

/** The catalog entry of an exercise, also when the person added it. */
export function entryOf(p: Program, id: string): CatalogEntry | undefined {
  const e = p.exercises[id];
  if (!id.startsWith(OWN) || !e) return CATALOG_BY_ID[id];
  return ownEntry({ id, name: e.name, slot: SLOT_OF[e.pattern] ?? 'core', kg: e.equipment === 'tu máquina' });
}

/**
 * What a workout can swap an exercise for: same movement, with the equipment and areas they told us,
 * and `mine`: the rest of the machines they added, in case they see it another way.
 */
export function swapOptions(p: Program, id: string, machines: readonly OwnExercise[] = []) {
  const a = answersOf(p);
  const own = machines.filter((m) => !m.hidden && m.id !== id).map(ownEntry);
  const cur = a && entryOf(p, id);
  const pattern = p.exercises[id]?.pattern;
  const same = cur
    ? alternatives(id, equipmentOf(a), [...a.avoid, ...a.recover], own).map(
        (e) => p.exercises[e.id] ?? toExercise(e),
      )
    : Object.values(p.exercises).filter((e) => e.pattern === pattern && e.id !== id && !e.id.startsWith(OWN));
  const mine = own.filter((m) => !same.some((e) => e.id === m.id)).map(toExercise);
  return { same, mine };
}

/** The row as it is trained with the swap: a band has no kilos, a machine does. */
export function rowWith(p: Program, row: EffectiveRow, id: string | undefined): EffectiveRow {
  const e = id && id !== row.exerciseId ? entryOf(p, id) : undefined;
  if (!e || (!e.own && !p.builder)) return row;
  const next = { ...row, load: loadOf(e), exercise: { ...row.exercise, bodyweightLoad: e.bodyweightLoad } };
  const head = `${row.sets}×`;
  if (e.seconds) {
    const text = spanText(e.seconds);
    return {
      ...next,
      raw: head + text + (row.perSide ? '/lado' : ''),
      reps: undefined,
      repsMin: undefined,
      repsMax: undefined,
      durationSec: text,
      durationMin: e.seconds[0],
      durationMax: e.seconds[1],
    };
  }
  if (row.durationMin === undefined || e.own) return next;
  // From time to repetitions.
  return {
    ...next,
    raw: `${head}8-12${row.perSide ? '/lado' : ''}`,
    reps: '8-12',
    repsMin: 8,
    repsMax: 12,
    durationSec: undefined,
    durationMin: undefined,
    durationMax: undefined,
  };
}

type Ex = Program['exercises'][string];

/** The lifts that stand for a day in summaries: the marked ones, or the compound lifts of a built routine. */
export const leads = (p: Program, e: Ex) => !!e.main || (!!p.builder && !!e.e1rm && e.category === 'basico');

/** Loaded with plates on a bar, so the warm-up ramp and the plate maths make sense. */
export const onBar = (p: Program, e: Ex) =>
  !!e.main || (!!p.builder && /^barra(?! fija| en)/.test(e.equipment));

/** Minutes a day takes: a built routine keeps the count it was made with, so both screens agree. */
export function dayMinutes(p: Program, rows: EffectiveRow[], overheadMin?: number): number {
  const known = rows.map((r) => {
    const entry = entryOf(p, r.exerciseId);
    const seconds: [number, number] | undefined =
      r.durationMin && r.durationMax ? [r.durationMin, r.durationMax] : undefined;
    return entry && { entry, sets: r.sets, seconds };
  });
  if (!p.builder || known.some((x) => !x)) return estimateMinutes(rows, overheadMin);
  return minutesOf(known.map((x) => x!));
}
