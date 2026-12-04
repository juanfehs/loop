import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../data/db';
import { waterMl } from '../data/repo';
import { C2, cycleOf } from '../data/sources';
import { weightTrend, proteinTarget, waterTargetL } from '../domain/body';
import { addDays, type DayKey } from '../domain/dates';
import { planFor } from '../domain/calendar';
import { useCalendar, useProgram } from './context';

export function useDay(date: DayKey) {
  const daily = useLiveQuery(() => db.dailyLogs.get(date), [date]);
  const entries = useLiveQuery(() => db.foodEntries.where('date').equals(date).sortBy('ts'), [date]) ?? [];
  const checkin = useLiveQuery(() => db.checkins.get(date), [date]);
  const kick = useLiveQuery(() => db.kickboxing.where('date').equals(date).toArray(), [date]) ?? [];
  const yesterday = useLiveQuery(() => db.dailyLogs.get(addDays(date, -1)), [date]);
  const protein = entries.reduce((a, e) => a + e.proteinG, 0);
  return { daily, entries, checkin, kick, protein, water: waterMl(daily), yesterday };
}

export function useWeights() {
  return (
    useLiveQuery(
      async () =>
        (await db.dailyLogs.toArray())
          .filter((d) => d.weightKg)
          .map((d) => ({ date: d.date, kg: d.weightKg! })),
      [],
    ) ?? []
  );
}

export function useTrend(today: DayKey) {
  const program = useProgram();
  const pts = useWeights();
  return useMemo(() => {
    const t = weightTrend(pts, today);
    const cur = t.length ? t[t.length - 1].trend : program.athlete.startWeightKg;
    return { series: t, current: cur, hasData: t.length > 0 };
  }, [pts, today, program]);
}

export function useTargets(today: DayKey) {
  const program = useProgram();
  const cal = useCalendar();
  const { current } = useTrend(today);
  const kickToday = useLiveQuery(() => db.kickboxing.where('date').equals(today).count(), [today]) ?? 0;
  return useMemo(() => {
    const plan = cal ? planFor(today, cal.cfg, cal.timeline) : null;
    const gym = plan?.kind === 'gym';
    const kb = plan?.kind === 'kickboxing' || kickToday > 0;
    return {
      protein: proteinTarget(current, program.targets.proteinGPerKg),
      waterL: waterTargetL({ gym, kickboxing: kb }, program.targets),
      sleepH: program.targets.sleepH,
      plan,
    };
  }, [cal, today, current, program, kickToday]);
}

/**
 * Todos los datos. `sessions` y `sets` son SOLO del ciclo 2 (lo que usan el plan, los insights,
 * la revisión y las sugerencias); el historial de todos los ciclos va en `allSessions`/`allSets`.
 */
export function useAllData() {
  return useLiveQuery(async () => {
    const [allSessions, allSets, daily, food, checkins, kick, suggestions] = await Promise.all([
      db.sessions.toArray(),
      db.sets.toArray(),
      db.dailyLogs.toArray(),
      db.foodEntries.toArray(),
      db.checkins.toArray(),
      db.kickboxing.toArray(),
      db.suggestions.toArray(),
    ]);
    const sessions = allSessions.filter((s) => cycleOf(s) === C2);
    const sets = allSets.filter((s) => cycleOf(s) === C2);
    return { sessions, sets, allSessions, allSets, daily, food, checkins, kick, suggestions };
  }, []);
}
