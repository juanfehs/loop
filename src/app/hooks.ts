import { knowsWeight } from '../builder/routine';
import { ofBlock } from '../data/block';
import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type KickboxingLog } from '../data/db';
import { patchSettings, waterMl } from '../data/repo';
import { C2, cycleOf, isReal } from '../data/sources';
import { weightTrend, proteinTarget, waterTargetL } from '../domain/body';
import { energyModel, priorTdee, type EnergyModel } from '../domain/energy';
import { addDays, type DayKey } from '../domain/dates';
import { planFor } from '../domain/calendar';
import { isOf, sportBy, sportDays, type Sport } from '../domain/sports';
import { useCalendar, useProgram, useSettings, useSports } from './context';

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

export interface SportToday {
  sport: Sport;
  /** Lo que anotaste hoy de este deporte. */
  logs: KickboxingLog[];
  /** Toca hoy según tu semana. */
  scheduled: boolean;
  /** Dijiste "hoy también voy". */
  chosen: boolean;
  /** Vas hoy y aún no la anotas. */
  going: boolean;
}

/**
 * Tus otros deportes hoy. `going` si alguno falta por hacer; `sport`, el que falta (o el que ya hiciste);
 * `each`, uno por uno. `gymDone`: ya terminaste un entreno hoy, de cualquier programa.
 */
export function useClassToday(today: DayKey) {
  const settings = useSettings();
  const cal = useCalendar();
  const sports = useSports();
  const logs = useLiveQuery(() => db.kickboxing.where('date').equals(today).toArray(), [today]) ?? [];
  const gymDone =
    useLiveQuery(
      async () =>
        (await db.sessions.where('date').equals(today).toArray()).some(
          (s) => s.status === 'done' && isReal(s),
        ),
      [today],
    ) ?? false;
  const plan = sports.length && cal ? planFor(today, cal.cfg, cal.timeline) : null;
  const picked = settings?.sportToday === today ? (settings.sportsToday ?? ['']) : [];
  const each: SportToday[] = sports.map((sport) => {
    const mine = logs.filter((k) => isOf(sport, k.sport));
    const scheduled = plan?.kind === 'kickboxing' && isOf(sport, plan.sport);
    const chosen = picked.some((x) => isOf(sport, x || undefined));
    return { sport, logs: mine, scheduled, chosen, going: (scheduled || chosen) && !mine.length };
  });
  const lead = each.find((x) => x.going) ?? each.find((x) => x.logs.length) ?? each[0];
  return {
    sport: lead?.sport ?? sportBy(sports),
    on: sports.length > 0,
    each,
    logs,
    scheduled: each.some((x) => x.scheduled),
    chosen: each.some((x) => x.chosen),
    gymDone,
    going: each.some((x) => x.going),
  };
}

/** Decir que hoy vas (o ya no) a uno de tus deportes. */
export function goToday(today: DayKey, each: SportToday[], sport: Sport) {
  const now = each.filter((x) => (x.sport === sport ? !x.chosen : x.chosen)).map((x) => x.sport.tag ?? '');
  return patchSettings(
    now.length ? { sportToday: today, sportsToday: now } : { sportToday: undefined, sportsToday: undefined },
  );
}

export function useTargets(today: DayKey) {
  const program = useProgram();
  const cal = useCalendar();
  const { current, hasData } = useTrend(today);
  const going = useClassToday(today).going;
  const kickToday = useLiveQuery(() => db.kickboxing.where('date').equals(today).count(), [today]) ?? 0;
  return useMemo(() => {
    const plan = cal ? planFor(today, cal.cfg, cal.timeline) : null;
    const gym = plan?.kind === 'gym';
    const kb = plan?.kind === 'kickboxing' || kickToday > 0 || going;
    return {
      /** Sin saber tu peso no hay meta por kilo: no se inventa una. */
      protein: hasData || knowsWeight(program) ? proteinTarget(current, program.targets.proteinGPerKg) : null,
      waterL: waterTargetL({ gym, kickboxing: kb }, program.targets),
      sleepH: program.targets.sleepH,
      plan,
    };
  }, [cal, today, current, hasData, program, kickToday, going]);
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
    // Una serie corregida antes de la v0.15 pudo quedar sin ciclo: se lee el de su sesión (sin escribir nada).
    const cycleOfSession = new Map(allSessions.map((s) => [s.id, cycleOf(s)]));
    const fixed = allSets.map((x) =>
      x.cycleId ? x : { ...x, cycleId: cycleOfSession.get(x.sessionId) ?? cycleOf(x) },
    );
    const sessions = allSessions.filter((s) => cycleOf(s) === C2);
    const sets = fixed.filter((s) => cycleOf(s) === C2);
    const current = ofBlock(suggestions, await db.settings.get('main'));
    return {
      sessions,
      sets,
      allSessions,
      allSets: fixed,
      daily,
      food,
      checkins,
      kick,
      suggestions: current,
    };
  }, []);
}

/**
 * Modelo de gasto adaptativo con tus datos de los últimos 120 días (ver domain/energy.ts).
 * undefined mientras carga.
 */
export function useEnergy(today: DayKey): EnergyModel | undefined {
  const program = useProgram();
  const cal = useCalendar();
  const { current } = useTrend(today);
  const from = addDays(today, -119);
  const data = useLiveQuery(
    async () => ({
      daily: await db.dailyLogs.where('date').between(from, today, true, true).toArray(),
      entries: await db.foodEntries.where('date').between(from, today, true, true).toArray(),
      lastFat: (await db.dailyLogs.toArray())
        .filter((d) => d.fatPct)
        .sort((a, b) => (a.date < b.date ? -1 : 1))
        .pop(),
    }),
    [from, today],
  );
  return useMemo(() => {
    if (!data) return undefined;
    const schedule = cal?.cfg.schedule ?? program.weeklySchedule;
    const prior = priorTdee({
      weightKg: current,
      fatPct: data.lastFat?.fatPct ?? program.athlete.startBodyFatPct,
      gymPerWeek: schedule.filter((s) => s.type === 'gym').length,
      kickboxingPerWeek: sportDays(schedule, today, cal?.cfg.kickboxingFrom),
    });
    return energyModel({
      today,
      daily: data.daily,
      entries: data.entries,
      prior,
      surplus: program.targets.surplusKcal as [number, number],
    });
  }, [data, cal, program, current, today]);
}
