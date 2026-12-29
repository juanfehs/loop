import { weeklyTarget } from '../../builder/build';
import { answersOf, keyLifts, knowsWeight } from '../../builder/routine';
import { useMemo } from 'react';
import {
  useCalendar,
  useCycle1,
  useLoadAdjustments,
  useProgram,
  useSports,
  useToday,
  useTakesCreatine,
} from '../../app/context';
import { useAllData, useTrend } from '../../app/hooks';
import { bodyweightOn, dayFacts, loadEntries, sessionsWithoutLoad, weekMonitor } from '../../data/analytics';
import { cycleOf, isReal, SE } from '../../data/sources';
import { withSinEquipo } from '../../data/sinEquipo';
import { analyze, trends, type AnalysisInput } from '../../domain/analysis';
import { gymSessions, weekOf } from '../../domain/calendar';
import { impacts as impactsOf } from '../../domain/impacts';
import { effectiveRows } from '../../domain/program';
import { isOf, sportDays, sportsText } from '../../domain/sports';
import { plannedVolume } from '../../domain/training';
import { dayIdsOf } from '../../data/programSchema';

/** Arma la entrada del analista con tus datos reales y corre el análisis (en el dispositivo). */
export function useAnalysis() {
  const program = useProgram();
  const c1 = useCycle1();
  const cal = useCalendar();
  const adjs = useLoadAdjustments();
  const today = useToday();
  const sports = useSports();
  const sport = sportsText(sports) || 'Otro deporte';
  const data = useAllData();
  const { current: bodyweight, hasData: hasWeights } = useTrend(today);
  const takesCreatine = useTakesCreatine();
  return useMemo(() => {
    if (!data || !cal) return null;
    const exercises = withSinEquipo(c1?.program.exercises ?? program.exercises);
    const all = Object.values(program.exercises);
    // Volumen que el plan da en lo que queda del ciclo 2.
    const ws = weekOf(today, cal.cfg, cal.timeline);
    const fromWeek = ws.status === 'active' ? ws.week : ws.status === 'finished' ? null : 1;
    let planAhead: Record<string, number> | null = null;
    if (fromWeek !== null) {
      const weeks = program.weeks.filter((w) => w.week >= fromWeek);
      if (weeks.length) {
        const sum: Record<string, number> = {};
        for (const w of weeks) {
          const rows = dayIdsOf(program).flatMap((d) =>
            effectiveRows(program, w.week, d, adjs).map((r) => ({ exerciseId: r.exerciseId, sets: r.sets })),
          );
          for (const [m, v] of Object.entries(plannedVolume(rows, program.exercises)))
            sum[m] = (sum[m] ?? 0) + v;
        }
        planAhead = Object.fromEntries(Object.entries(sum).map(([m, v]) => [m, v / weeks.length]));
      }
    }
    const answers = answersOf(program);
    const noWeight = !hasWeights && !knowsWeight(program);
    const bwFallback = program.athlete.startWeightKg;
    const facts = dayFacts(program, data, adjs, {
      proteinMin: (d) =>
        noWeight ? Infinity : bodyweightOn(data.daily, d, bwFallback) * program.targets.proteinGPerKg[0],
      waterL: program.targets.waterLBase,
    });
    const impacts = impactsOf(facts, today, { sleepTarget: program.targets.sleepH[0], sport, sports });
    const input: AnalysisInput = {
      today,
      exercises,
      mainIds: keyLifts(program).map((e) => e.id),
      powerIds: all.filter((e) => e.category === 'potencia' && e.e1rm).map((e) => e.id),
      jumpIds: all.filter((e) => e.category === 'salto').map((e) => e.id),
      sets: data.allSets
        .filter((s) => isReal(s))
        .map((s) => ({
          date: s.date,
          exerciseId: s.exerciseId,
          rir: s.rir,
          kg: s.kg,
          reps: s.reps,
          e1rm: s.e1rm,
          meters: s.meters,
        })),
      planned: gymSessions(cal.cfg)
        .filter((s) => s.date < today)
        .map((s) => ({ date: s.date, week: s.week, day: s.day })),
      done: data.sessions
        .filter((s) => s.status === 'done' && isReal(s))
        .map((s) => ({ date: s.date, week: s.week, day: s.day })),
      lastStrength: data.allSessions
        .filter((s) => s.status === 'done' && isReal(s) && s.date <= today)
        .reduce<string | undefined>((m, s) => (!m || s.date > m ? s.date : m), undefined),
      sinEquipo: data.allSessions
        .filter((s) => s.status === 'done' && cycleOf(s) === SE)
        .map((s) => ({ date: s.date })),
      daily: data.daily,
      food: data.food,
      checkins: data.checkins,
      kick: data.kick,
      loads: loadEntries(data),
      bodyweight,
      proteinPerKg: program.targets.proteinGPerKg,
      sleepTarget: program.targets.sleepH,
      built: answers ? { sets: weeklyTarget(answers, !!program.builder?.gentle) } : undefined,
      noCreatine: !takesCreatine,
      noWeight,
      weightGainKgPerMonth: program.targets.weightGainKgPerMonth,
      planAhead,
      sports: sports.map((x) => ({
        name: x.name,
        perWeek: sportDays(cal.cfg.schedule, today, cal.cfg.kickboxingFrom, x),
        dates: data.kick.filter((k) => isOf(x, k.sport)).map((k) => k.date),
      })),
      impacts,
      unrated: sessionsWithoutLoad(data, today),
    };
    return { analysis: analyze(input), trends: trends(input), monitor: weekMonitor(data, today), impacts };
  }, [data, cal, program, c1, adjs, today, bodyweight, hasWeights, takesCreatine, sports, sport]);
}

const SEEN_KEY = 'loop.analisis.vistos';
export const findingKey = (f: { id: string; title: string }) => `${f.id}|${f.title}`;

/** Lo que ya viste (para marcar "Nuevo"). Guardado solo en este dispositivo. */
export function seenFindings(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
}

export function markSeen(keys: string[]) {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(keys.slice(0, 200)));
  } catch {
    /* sin almacenamiento: no pasa nada */
  }
}
