import { takeCopy } from './safety';
import {
  db,
  TABLES,
  type Checkin,
  type DailyLog,
  type FoodEntry,
  type KickboxingLog,
  type SetLog,
} from './db';
import type { Program } from './programSchema';
import { addDays, dayKey, isoWeekday, mondayOf, type DayKey } from '../domain/dates';
import { effectiveRows } from '../domain/program';
import { readiness } from '../domain/readiness';
import { sRPE } from '../domain/training';
import { setE1rm } from './repo';
import { repsLow } from '../domain/strength';

/** PRNG determinista para que la demo sea reproducible. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Horas ficticias de acostarse y levantarse que cuadran con lo dormido. */
function bedAndWake(sleepH: number, r: number) {
  const hhmm = (min: number) => {
    const t = ((Math.round(min) % 1440) + 1440) % 1440;
    return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
  };
  const wake = 6 * 60 + 30 + Math.round((r - 0.5) * 6) * 10;
  return { bedTime: hhmm(wake - sleepH * 60), wakeTime: hhmm(wake) };
}

export async function hasRealData() {
  for (const t of TABLES) {
    if (t === 'settings' || t === 'backups' || t === 'files') continue;
    const n = await db
      .table(t)
      .filter((r: { demo?: 1 }) => !r.demo)
      .count();
    if (n > 0) return true;
  }
  return false;
}

/**
 * Genera 6 semanas ficticias y los días de esta hasta ayer: peso subiendo ~0.12 kg/semana con ruido,
 * sesiones con RIR variados, algunas noches cortas y proteína entre 130 y 175 g.
 * Todo queda marcado con demo: 1. No pisa días que ya tengan registros reales.
 */
export async function loadDemo(program: Program, today = dayKey(), currentWeek = 7) {
  await takeCopy('demo', { photos: false });
  const rnd = mulberry32(42);
  const pick = <T>(a: T[]) => a[Math.floor(rnd() * a.length)];
  const clock = mulberry32(7);
  const start = addDays(mondayOf(today), -42);
  const startKg = program.athlete.startWeightKg;
  const existingDaily = new Set(await db.dailyLogs.toCollection().primaryKeys());
  const existingCheck = new Set(await db.checkins.toCollection().primaryKeys());
  const daily: DailyLog[] = [];
  const checkins: Checkin[] = [];
  const food: FoodEntry[] = [];
  const kick: KickboxingLog[] = [];
  let hardYesterday = false;

  for (let i = 0; i < 49; i++) {
    const date: DayKey = addDays(start, i);
    if (date >= today) break;
    const wd = isoWeekday(date);
    const shortNight = rnd() < 0.18;
    const sleepH = Math.round((shortNight ? 5.5 + rnd() * 1.2 : 7 + rnd() * 1.8) * 4) / 4;
    const kg = Math.round((startKg + (i / 7) * 0.12 + (rnd() - 0.5) * 0.8) * 10) / 10;
    if (!existingDaily.has(date)) {
      const d: DailyLog = {
        date,
        demo: 1,
        ...bedAndWake(sleepH, clock()),
        sleepH,
        sleepQuality: shortNight ? pick([2, 3]) : pick([3, 4, 4, 5]),
        creatine: rnd() < 0.9,
        waterEvents: Array.from({ length: 4 + Math.floor(rnd() * 4) }, (_, k) => ({
          ts: new Date(`${date}T08:00`).getTime() + k * 7200_000,
          ml: pick([250, 500, 500, 750]),
        })),
      };
      if (rnd() < 0.75) d.weightKg = kg;
      if (i % 14 === 6) d.waistCm = Math.round((81 + i * 0.01 + (rnd() - 0.5) * 0.6) * 10) / 10;
      if (i % 21 === 6) {
        d.fatPct = Math.round((12 + (rnd() - 0.5)) * 10) / 10;
        d.fatMethod = 'espejo';
      }
      daily.push(d);
    }
    if (!existingCheck.has(date)) {
      const answers = {
        sleepH,
        sleepQuality: shortNight ? 2 : pick([3, 4, 5]),
        soreness: pick([1, 2, 2, 3, 4]),
        stress: pick([1, 2, 2, 3, 4]),
        motivation: pick([2, 3, 4, 4, 5]),
        knee: pick([0, 0, 0, 1, 2, 4]),
        lowBack: pick([0, 0, 1, 1, 2]),
        hardSparringYesterday: hardYesterday,
      };
      const r = readiness(answers);
      checkins.push({
        date,
        demo: 1,
        answers,
        score: r.score,
        color: r.color,
        recommendation: r.message,
        ts: new Date(`${date}T06:40`).getTime(),
      });
    }
    const target = 130 + rnd() * 45;
    const total = program.mealTemplates.reduce((a, m) => a + m.proteinG, 0);
    program.mealTemplates.forEach((m, k) => {
      food.push({
        date,
        demo: 1,
        ts: new Date(`${date}T07:00`).getTime() + k * 3 * 3600_000,
        meal: m.name,
        text: m.name,
        qty: 1,
        proteinG: Math.round((m.proteinG * target) / total),
      });
    });
    hardYesterday = false;
    if (wd === 2 || wd === 4) {
      const sparring = rnd() < 0.5;
      const hard = sparring && rnd() < 0.4;
      const minutes = 75;
      const rpe = hard ? 8 : pick([5, 6, 7]);
      kick.push({ date, demo: 1, minutes, rpe, sparring, hardSparring: hard, srpe: sRPE(minutes, rpe) });
      hardYesterday = hard;
    }
  }

  await db.transaction(
    'rw',
    [db.dailyLogs, db.checkins, db.foodEntries, db.kickboxing, db.sessions, db.sets, db.settings],
    async () => {
      await db.dailyLogs.bulkAdd(daily);
      await db.checkins.bulkAdd(checkins);
      await db.foodEntries.bulkAdd(food);
      await db.kickboxing.bulkAdd(kick);
      for (let w = 0; w < 7; w++) {
        const monday = addDays(start, w * 7);
        // Esta semana lleva el número que dice el plan; las de antes, los anteriores.
        const week = Math.max(7, currentWeek) - 6 + w;
        for (const [off, day] of [
          [0, 'A'],
          [2, 'B'],
          [4, 'C'],
        ] as const) {
          const date = addDays(monday, off);
          if (date >= today) continue;
          const startedAt = new Date(`${date}T06:30`).getTime();
          const durationMin = 70 + Math.floor(rnd() * 25);
          const ch = checkins.find((c) => c.date === date);
          const sessionId = await db.sessions.add({
            date,
            demo: 1,
            week,
            day,
            status: 'done',
            startedAt,
            endedAt: startedAt + durationMin * 60_000,
            durationMin,
            rpe: pick([6, 7, 7, 8, 8, 9]),
            readiness: ch?.score,
          });
          const bw = daily.filter((d) => d.date <= date && d.weightKg).pop()?.weightKg ?? startKg;
          const sets: SetLog[] = [];
          for (const r of effectiveRows(program, week, day, [])) {
            const reps = r.repsMin ?? repsLow(r.reps);
            if (!reps) continue;
            for (let s = 0; s < r.sets; s++) {
              const [lo, hi] = r.rirTarget ?? [1, 3];
              const rir = Math.max(
                0,
                Math.min(5, Math.round(lo + rnd() * (hi - lo + 1) - 0.5 + (rnd() < 0.15 ? 1 : 0))),
              );
              const kgv =
                r.load.type === 'kg' || r.load.type === 'bw_plus' ? (r.plannedKg ?? r.load.kg ?? null) : null;
              const set: SetLog = {
                sessionId,
                demo: 1,
                date,
                week,
                exerciseId: r.exerciseId,
                rowIndex: r.index,
                setIndex: s,
                role: r.role,
                targetReps: reps,
                targetRepsMax: r.repsMax,
                targetKg: kgv ?? undefined,
                targetRir: r.rirTarget,
                reps: reps + (rnd() < 0.2 ? 1 : 0),
                kg: kgv,
                bodyweightKg: r.load.type === 'bw_plus' ? bw : undefined,
                rir,
                ts: startedAt + (sets.length + 1) * 150_000,
              };
              set.e1rm = r.exercise.e1rm && set.kg !== null ? setE1rm(set) : null;
              sets.push(set);
            }
          }
          await db.sets.bulkAdd(sets);
        }
      }
      await db.settings.update('main', { demoLoaded: true });
    },
  );
}

/** Tablas sin datos de demostración (ni índice `demo`). */
const NO_DEMO = new Set(['settings', 'backups', 'cycles', 'files']);

export async function clearDemo() {
  await takeCopy('demo');
  const tables = TABLES.filter((t) => !NO_DEMO.has(t));
  await db.transaction(
    'rw',
    tables.map((t) => db.table(t)),
    async () => {
      for (const t of tables) await db.table(t).where('demo').equals(1).delete();
    },
  );
  await db.settings.update('main', { demoLoaded: false });
}
