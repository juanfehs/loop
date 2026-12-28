import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { programSchema, type DayId, type Exercise } from '../data/programSchema';
import {
  displayPrescription,
  effectiveRows,
  executionOrder,
  loadText,
  restSeconds,
  setsRepsText,
  type LoadAdjustment,
} from './program';
import { e1rm, platesPerSide, rampSets } from './strength';
import { readiness } from './readiness';
import {
  ffmi,
  nutritionDecision,
  projectDate,
  proteinTarget,
  sleepHours,
  waterTargetL,
  weightRate,
  weightTrend,
} from './body';
import { acwr, exerciseMuscles, muscleVolume, sRPE } from './training';
import { evaluateSession, shouldSuggestDeload, type LoggedSet } from './progression';
import { buildIcs } from './ics';
import { addDays } from './dates';

const json = JSON.parse(readFileSync('public/programa_plantilla.json', 'utf8'));
const program = programSchema.parse(json);
const DAYS: DayId[] = ['A', 'B', 'C'];

describe('programa', () => {
  it('valida con Zod y tiene 16 semanas × 3 días y 602 prescripciones', () => {
    let n = 0;
    for (const w of program.weeks) for (const d of DAYS) n += (w.days[d] ?? []).length;
    expect(program.weeks).toHaveLength(16);
    expect(n).toBe(602);
  });

  it('el plan mostrado coincide al 100 % con raw (sin ajustes)', () => {
    for (const w of program.weeks)
      for (const d of DAYS) {
        const rows = effectiveRows(program, w.week, d, []);
        rows.forEach((r, i) => {
          expect(displayPrescription(r)).toBe(w.days[d]![i].raw);
          expect(r.plannedKg).toBe(w.days[d]![i].load.kg);
        });
      }
  });

  it('series×reps y carga reconstruyen raw', () => {
    for (const w of program.weeks)
      for (const d of DAYS)
        for (const r of w.days[d] ?? []) {
          const sr = setsRepsText(r);
          if (r.load.type === 'test') {
            expect(r.raw).toBe('Single RPE 9');
            continue;
          }
          expect(r.raw.startsWith(sr)).toBe(true);
          expect(Number(sr.match(/^(\d+)×/)?.[1] ?? NaN)).toBe(r.components ? r.components[0].sets : r.sets);
          if (r.load.type === 'kg') expect(r.raw).toContain(loadText(r));
          if (r.load.type === 'bw_plus') expect(r.raw).toContain(loadText(r));
        }
  });

  it('todas las cargas son múltiplos de 2.5 kg', () => {
    for (const w of program.weeks)
      for (const d of DAYS)
        for (const r of w.days[d] ?? []) if (r.load.kg !== undefined) expect((r.load.kg * 2) % 5).toBe(0);
  });

  it('un ajuste cambia solo la carga y deja el resto de raw', () => {
    const adj: LoadAdjustment[] = [
      { exerciseId: 'back_squat', fromWeek: 6, toWeek: 6, deltaKg: 2.5, reason: 't', createdAt: 0 },
    ];
    const rows = effectiveRows(program, 6, 'A', adj);
    const top = rows.find((r) => r.exerciseId === 'back_squat' && r.role === 'top')!;
    expect(top.plannedKg).toBe(115);
    expect(displayPrescription(top)).toBe('1×5 · 115 kg');
    expect(effectiveRows(program, 7, 'A', adj).find((r) => r.exerciseId === 'back_squat')!.plannedKg).toBe(
      115,
    );
  });

  it('descansos', () => {
    expect(restSeconds('3 min top · 2.5 min backoff', 'top')).toBe(180);
    expect(restSeconds('3 min top · 2.5 min backoff', 'backoff')).toBe(150);
    expect(restSeconds('90 s → dominada')).toBe(90);
    expect(restSeconds('60-90 s')).toBe(90);
    expect(restSeconds('2.5 min')).toBe(150);
  });

  it('superseries se alternan (S5 A: banca top, dominada top, banca backoff…)', () => {
    const rows = effectiveRows(program, 5, 'A');
    const groups = executionOrder(rows);
    const g4 = groups.find((g) => g.group === '4')!;
    const ids = g4.slots.slice(0, 4).map((s) => `${rows[s.rowIndex].exerciseId}:${rows[s.rowIndex].role}`);
    expect(ids).toEqual([
      'bench_press:top',
      'weighted_pullup:top',
      'bench_press:backoff',
      'weighted_pullup:backoff',
    ]);
    const total = groups.reduce((a, g) => a + g.slots.length, 0);
    expect(total).toBe(rows.reduce((a, r) => a + r.sets, 0));
  });
});

describe('fuerza', () => {
  it('e1RM', () => {
    expect(e1rm(100, 5, 2)).toBeCloseTo(123.333, 2);
    expect(e1rm(100, 13, 0)).toBeNull();
  });
  it('aproximación redondeada a 2.5 kg y mínimo 20', () => {
    expect(rampSets(107.5).map((r) => r.kg)).toEqual([20, 55, 75, 92.5]);
    expect(rampSets(30).map((r) => r.kg)).toEqual([20, 25]);
  });
  it('discos', () => {
    expect(platesPerSide(107.5).perSide).toEqual([25, 15, 2.5, 1.25]);
    expect(platesPerSide(60, 20, [20, 10, 5]).perSide).toEqual([20]);
    expect(platesPerSide(21).remainderKg).toBe(1);
  });
});

describe('readiness', () => {
  const base = {
    sleepH: 8,
    sleepQuality: 5,
    soreness: 1,
    stress: 1,
    motivation: 5,
    knee: 0,
    lowBack: 0,
    hardSparringYesterday: false,
  };
  it('verde', () => {
    const r = readiness(base);
    expect(r.score).toBe(100);
    expect(r.color).toBe('verde');
  });
  it('amarillo', () => {
    const r = readiness({ ...base, sleepH: 6, sleepQuality: 3, soreness: 3, stress: 3, motivation: 3 });
    // 15+5 + 10 + 7.5 + 7.5 + 20 = 65
    expect(r.score).toBe(65);
    expect(r.color).toBe('amarillo');
    expect(r.message).toContain('quita 1 serie a cada accesorio');
  });
  it('rojo con sparring', () => {
    const r = readiness({
      ...base,
      sleepH: 5,
      sleepQuality: 2,
      soreness: 4,
      stress: 4,
      motivation: 2,
      hardSparringYesterday: true,
    });
    expect(r.color).toBe('rojo');
    expect(r.score).toBeLessThan(55);
  });
  it('dolor articular', () => {
    const r = readiness({ ...base, knee: 5, lowBack: 2 });
    expect(r.parts.articulaciones).toBe(7.5);
    expect(r.kneeWarning).toBe(true);
    expect(r.backWarning).toBe(false);
    expect(readiness({ ...base, lowBack: 10 }).parts.articulaciones).toBe(0);
  });
  it('limita a [0, 100]', () => {
    const r = readiness({
      sleepH: 0,
      sleepQuality: 1,
      soreness: 5,
      stress: 5,
      motivation: 1,
      knee: 10,
      lowBack: 10,
      hardSparringYesterday: true,
    });
    expect(r.score).toBe(0);
  });
});

describe('cuerpo', () => {
  const start = '2027-01-04';
  const pts = Array.from({ length: 42 }, (_, i) => ({ date: addDays(start, i), kg: 82.5 + (i / 7) * 0.12 }));
  it('tendencia EMA mantiene sin pesajes', () => {
    const t = weightTrend([
      { date: '2027-01-01', kg: 80 },
      { date: '2027-01-03', kg: 90 },
    ]);
    expect(t.map((x) => x.trend)).toEqual([80, 80, 81]);
  });
  it('ritmo y proyección', () => {
    const t = weightTrend(pts);
    const r = weightRate(t)!;
    expect(r.perWeek).toBeGreaterThan(0.08);
    expect(r.perWeek).toBeLessThan(0.14);
    const p = projectDate(t[t.length - 1].trend, r.perDay, 85, '2027-02-14');
    expect(p).not.toBeNull();
    expect(projectDate(83, -0.01, 85, '2027-02-14')).toBeNull();
  });
  it('regla de nutrición', () => {
    const flat = Array.from({ length: 21 }, (_, i) => ({ date: addDays('2027-01-04', i), kg: 83 }));
    expect(nutritionDecision(flat, [], '2027-01-25').action).toBe('sumar');
    const fast = [
      ...Array.from({ length: 7 }, (_, i) => ({ date: addDays('2027-01-04', i), kg: 83 })),
      ...Array.from({ length: 7 }, (_, i) => ({ date: addDays('2027-01-11', i), kg: 83.8 })),
    ];
    expect(nutritionDecision(fast, [], '2027-01-18').action).toBe('quitar');
    const ok = [
      ...Array.from({ length: 7 }, (_, i) => ({ date: addDays('2027-01-04', i), kg: 83 })),
      ...Array.from({ length: 7 }, (_, i) => ({ date: addDays('2027-01-11', i), kg: 83.15 })),
    ];
    expect(nutritionDecision(ok, [], '2027-01-18').action).toBe('mantener');
    const waist = [
      { date: '2027-01-04', cm: 80 },
      { date: '2027-02-01', cm: 82.5 },
    ];
    expect(nutritionDecision(ok, waist, '2027-02-02').action).toBe('quitar');
  });
  it('FFMI', () => {
    const f = ffmi(82.5, 12, 186);
    expect(f.lean).toBeCloseTo(72.6, 1);
    expect(f.ffmi).toBeCloseTo(20.98, 1);
    expect(f.normalized).toBeCloseTo(20.98 + 6.1 * (1.8 - 1.86), 1);
  });
  it('metas diarias', () => {
    expect(proteinTarget(82.5)).toEqual([149, 165]);
    expect(waterTargetL({ gym: true, kickboxing: false })).toBe(3.5);
    expect(waterTargetL({ gym: true, kickboxing: true })).toBe(4);
    expect(sleepHours('23:30', '07:00')).toBe(7.5);
  });
});

describe('volumen y carga', () => {
  it('series efectivas por músculo con RIR ≤ 4', () => {
    const v = muscleVolume(
      [
        { exerciseId: 'bench_press', rir: 2 },
        { exerciseId: 'bench_press', rir: 5 },
        { exerciseId: 'dips', rir: 1 },
      ],
      program.exercises,
    );
    expect(v.pecho).toBe(2);
    expect(v.triceps).toBe(1.5);
  });
  it('sRPE y ACWR', () => {
    expect(sRPE(60, 7)).toBe(420);
    const e = Array.from({ length: 28 }, (_, i) => ({ date: addDays('2027-02-01', i), minutes: 60, rpe: 5 }));
    expect(acwr(e, '2027-02-28').ratio).toBeCloseTo(1, 5);
    expect(acwr([], '2027-02-28').ratio).toBeNull();
  });
  it('con menos de 3 semanas de registros no hay ACWR: parecería un aumento brusco', () => {
    const week = Array.from({ length: 7 }, (_, i) => ({
      date: addDays('2027-02-22', i),
      minutes: 60,
      rpe: 5,
    }));
    expect(acwr(week, '2027-02-28').ratio).toBeNull();
  });
});

describe('progresión', () => {
  const mk = (
    rowIndex: number,
    exerciseId: string,
    role: LoggedSet['role'],
    reps: number,
    kg: number,
    rir: number,
    setIndex = 0,
  ): LoggedSet => ({
    rowIndex,
    setIndex,
    exerciseId,
    role,
    reps,
    kg,
    rir,
    done: true,
  });
  const rowsW5 = effectiveRows(program, 5, 'A');
  const sqTop = rowsW5.findIndex((r) => r.exerciseId === 'back_squat' && r.role === 'top');

  it('top set a RIR ≥ 3 → +2.5 kg la próxima semana', () => {
    const s = evaluateSession(
      program,
      { week: 5, day: 'A', sets: [mk(sqTop, 'back_squat', 'top', 6, 107.5, 3)] },
      [],
      () => undefined,
    );
    const inc = s.find((x) => x.kind === 'increase')!;
    expect(inc.week).toBe(6);
    expect(inc.adjustment?.deltaKg).toBe(2.5);
    const after = effectiveRows(program, 6, 'A', [{ ...inc.adjustment!, reason: 'x', createdAt: 0 }]);
    expect(after.find((r) => r.exerciseId === 'back_squat' && r.role === 'top')!.plannedKg).toBe(115);
  });

  it('semana 1 (reentrada a RIR 3-4) no sugiere +2.5 salvo inclinado/militar a RIR 4+', () => {
    const rows = effectiveRows(program, 1, 'A');
    const sq = rows.findIndex((r) => r.exerciseId === 'back_squat');
    expect(
      evaluateSession(
        program,
        { week: 1, day: 'A', sets: [mk(sq, 'back_squat', 'straight', 8, 90, 3)] },
        [],
        () => undefined,
      ),
    ).toHaveLength(0);
    const rb = effectiveRows(program, 1, 'B');
    const ib = rb.findIndex((r) => r.exerciseId === 'incline_bench');
    const s = evaluateSession(
      program,
      { week: 1, day: 'B', sets: [mk(ib, 'incline_bench', 'straight', 8, 65, 4)] },
      [],
      () => undefined,
    );
    expect(s[0].adjustment).toMatchObject({ fromWeek: 2, toWeek: 4, deltaKg: 2.5 });
  });

  it('RIR 0 → repite la carga', () => {
    const s = evaluateSession(
      program,
      { week: 5, day: 'A', sets: [mk(sqTop, 'back_squat', 'top', 6, 107.5, 0)] },
      [],
      () => undefined,
    );
    const rep = s.find((x) => x.kind === 'repeat')!;
    expect(rep.adjustment?.deltaKg).toBe(-5);
    const after = effectiveRows(program, 6, 'A', [{ ...rep.adjustment!, reason: 'x', createdAt: 0 }]);
    expect(after.find((r) => r.exerciseId === 'back_squat' && r.role === 'top')!.plannedKg).toBe(107.5);
  });

  it('semana 7: top a RIR ≥ 2 → +2.5 kg en el bloque 3', () => {
    const rows = effectiveRows(program, 7, 'C');
    const dl = rows.findIndex((r) => r.exerciseId === 'deadlift' && r.role === 'top');
    const s = evaluateSession(
      program,
      { week: 7, day: 'C', sets: [mk(dl, 'deadlift', 'top', 4, 120, 2)] },
      [],
      () => undefined,
    );
    const w7 = s.find((x) => x.kind === 'week7')!;
    expect(w7.adjustment).toMatchObject({ fromWeek: 9, toWeek: 12, deltaKg: 2.5 });
  });

  it('inclinado: reps fallidas 2 sesiones → −5 kg', () => {
    const rows = effectiveRows(program, 3, 'B');
    const ib = rows.findIndex((r) => r.exerciseId === 'incline_bench');
    const now = [mk(ib, 'incline_bench', 'straight', 6, 70, 1)];
    const prev = [{ ...mk(ib, 'incline_bench', 'straight', 7, 67.5, 1), targetReps: 8 }];
    const s = evaluateSession(program, { week: 3, day: 'B', sets: now }, [], () => prev);
    expect(s.find((x) => x.kind === 'decrease')?.adjustment?.deltaKg).toBe(-5);
  });

  it('accesorio al tope del rango → sube', () => {
    const rows = effectiveRows(program, 2, 'A');
    const ci = rows.findIndex((r) => r.exerciseId === 'incline_db_curl');
    const sets = [0, 1, 2].map((i) => mk(ci, 'incline_db_curl', 'straight', 15, 12.5, 2, i));
    const s = evaluateSession(program, { week: 2, day: 'A', sets }, [], () => undefined);
    expect(s.find((x) => x.kind === 'accessory')?.adjustment?.absoluteKg).toBe(15);
  });

  it('descarga anticipada', () => {
    expect(shouldSuggestDeload([0.93, 0.94], [])).not.toBeNull();
    expect(shouldSuggestDeload([0.93, 0.99], ['verde'])).toBeNull();
    expect(shouldSuggestDeload([], ['rojo', 'rojo'])).not.toBeNull();
  });
});

describe('ics', () => {
  it('genera eventos con alarma y zona horaria', () => {
    const s = buildIcs([
      {
        uid: 'a@loop',
        date: '2027-01-18',
        start: '06:30',
        durationMin: 90,
        title: 'Loop · Día A – Fuerza máxima',
        description: 'Sentadilla 3×8 · 90 kg',
        alarmMin: 60,
      },
    ]);
    expect(s).toContain('DTSTART;TZID=America/Bogota:20270118T063000');
    expect(s).toContain('DTEND;TZID=America/Bogota:20270118T080000');
    expect(s).toContain('TRIGGER:-PT60M');
    expect(s.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
  });
});

describe('qué trabaja un ejercicio', () => {
  it('ordena por peso y enciende más lo principal', () => {
    const ex = {
      muscles: { triceps: 0.5, pecho: 1, hombros: 0.25, otro: 1, core: 0 },
    } as unknown as Exercise;
    expect(exerciseMuscles(ex)).toEqual({
      levels: { pecho: 4, triceps: 2, hombros: 1 },
      main: 'pecho',
      names: ['Pecho', 'Tríceps', 'Hombros'],
    });
    expect(exerciseMuscles({ muscles: {} } as Exercise)).toEqual({ levels: {}, main: undefined, names: [] });
  });
});
