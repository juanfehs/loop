import { describe, expect, it } from 'vitest';
import type { Exercise } from '../data/programSchema';
import {
  analyze,
  analyzeAdherence,
  analyzeAway,
  analyzeBody,
  analyzeFood,
  analyzeMuscles,
  analyzeRecovery,
  analyzeStrength,
  futurePlan,
  liftTrend,
  mealsOf,
  trends,
  type AnalysisInput,
  type ASet,
  type Gap,
} from './analysis';
import { addDays, type DayKey } from './dates';
import { MUSCLES } from './training';

const TODAY: DayKey = '2026-12-09'; // miércoles

const ex = (id: string, name: string, muscles: Record<string, number>, main = false): Exercise =>
  ({ id, name, muscles, main }) as unknown as Exercise;

const EXERCISES: Record<string, Exercise> = {
  sentadilla: ex('sentadilla', 'Sentadilla', { cuadriceps: 1, gluteos: 0.5 }, true),
  banca: ex('banca', 'Press banca', { pecho: 1, triceps: 0.5 }, true),
  curl: ex('curl', 'Curl', { biceps: 1 }),
};

function input(over: Partial<AnalysisInput> = {}): AnalysisInput {
  return {
    today: TODAY,
    exercises: EXERCISES,
    mainIds: ['sentadilla', 'banca'],
    powerIds: [],
    jumpIds: [],
    sets: [],
    planned: [],
    done: [],
    daily: [],
    food: [],
    checkins: [],
    kick: [],
    loads: [],
    bodyweight: 70,
    proteinPerKg: [1.6, 2.2],
    sleepTarget: [7.5, 9],
    weightGainKgPerMonth: 0.5,
    planAhead: null,
    kickPerWeek: 0,
    impacts: [],
    ...over,
  };
}

/** Una serie por día en `dates` con e1RM creciente o constante. */
function lift(id: string, dates: DayKey[], start: number, perSession: number): ASet[] {
  return dates.map((date, k) => ({
    date,
    exerciseId: id,
    kg: start,
    reps: 5,
    rir: 2,
    e1rm: start + perSession * k,
  }));
}

const ago = (n: number) => addDays(TODAY, -n);

describe('constancia', () => {
  it('sin datos suficientes se calla y dice qué falta', () => {
    const gaps: Gap[] = [];
    expect(analyzeAdherence(input(), gaps)).toEqual([]);
    expect(gaps[0].area).toBe('constancia');
  });

  it('cuenta las sesiones hechas por semana y día, aunque sea otra fecha', () => {
    const planned = [1, 2, 3, 4].flatMap((w) =>
      ['A', 'B', 'C'].map((day, k) => ({ date: ago(28 - w * 7 + k * 2 + 1), week: w, day })),
    );
    const done = planned
      .filter((p) => !(p.week === 4 && p.day === 'B'))
      .map((p) => ({ ...p, date: addDays(p.date, 1) }));
    const [f] = analyzeAdherence(input({ planned, done }), []);
    expect(f.title).toContain('%');
    expect(f.tone).toBe('bien'); // 11 de 12 ≥ 90 %
    const [g] = analyzeAdherence(input({ planned, done: done.slice(0, 7) }), []);
    expect(g.tone).toBe('ajuste');
    expect(g.action).toBeTruthy();
  });
});

describe('fuerza', () => {
  it('pendiente en % por semana; necesita 4 entrenos en 2 semanas', () => {
    expect(liftTrend(lift('banca', [ago(28), ago(14), ago(5)], 80, 2), 'banca', 'Banca', TODAY)).toBeNull();
    expect(liftTrend(lift('banca', [ago(10), ago(5)], 80, 2), 'banca', 'Banca', TODAY)).toBeNull();
    expect(liftTrend(lift('banca', [ago(12), ago(10), ago(5)], 80, 2), 'banca', 'Banca', TODAY)).toBeNull();
    const t = liftTrend(
      lift('banca', [ago(35), ago(28), ago(21), ago(14), ago(7)], 80, 2),
      'banca',
      'Banca',
      TODAY,
    )!;
    expect(t.pctPerWeek).toBeCloseTo((2 / 84) * 100, 0);
    expect(t.spanDays).toBe(28);
  });

  it('separa lo que sube, lo estancado y lo que baja', () => {
    const dates = [ago(35), ago(28), ago(21), ago(14), ago(7)];
    const sets = [...lift('sentadilla', dates, 100, 2), ...lift('banca', dates, 80, 0)];
    const out = analyzeStrength(input({ sets }), []);
    expect(out.find((f) => f.id === 'fuerza-sube')?.title).toContain('sentadilla');
    expect(out.find((f) => f.id === 'fuerza-plano-banca')?.tone).toBe('atento');
    const down = analyzeStrength(input({ sets: lift('banca', dates, 90, -3) }), []);
    expect(down[0].id).toBe('fuerza-baja-banca');
    expect(down[0].tone).toBe('ajuste');
  });
});

/** Azar reproducible, para medir cuánto se equivoca el análisis. */
function noise(seed: number) {
  let s = seed;
  const u = () => (s = (s * 48271) % 2147483647) / 2147483647;
  return () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u());
}

describe('no confunde ruido con hallazgos', () => {
  const run = (n: number, pctPerWeek: number, seed: number) => {
    const g = noise(seed);
    const span = n <= 4 ? 21 : 42;
    let up = 0;
    let down = 0;
    const N = 400;
    for (let k = 0; k < N; k++) {
      const sets = Array.from({ length: n }, (_, j) => {
        const day = Math.round((j * span) / (n - 1));
        return {
          date: ago(span - day),
          exerciseId: 'banca',
          e1rm: 100 * (1 + (pctPerWeek / 100) * (day / 7) + 0.025 * g()),
        };
      });
      const ids = analyzeStrength(input({ sets, mainIds: ['banca'] }), []).map((f) => f.id);
      if (ids.includes('fuerza-sube')) up++;
      if (ids.includes('fuerza-baja-banca')) down++;
    }
    return { up: up / N, down: down / N };
  };

  it('con fuerza estable casi nunca dice que sube o baja', () => {
    for (const n of [4, 6, 9, 12]) {
      const r = run(n, 0, 11 + n);
      expect(r.up).toBeLessThan(0.09);
      expect(r.down).toBeLessThan(0.09);
    }
  });

  it('y ve la mayoría de los cambios de 1 % por semana con 12 entrenos', () => {
    expect(run(12, 1, 5).up).toBeGreaterThan(0.7);
    expect(run(12, -1, 5).down).toBeGreaterThan(0.7);
  });
});

describe('por qué no sube', () => {
  const dates = [ago(35), ago(28), ago(21), ago(14), ago(7)];
  const sets = lift('banca', dates, 80, 0);
  it('revisa tus datos y propone lo que falla', () => {
    const daily = Array.from({ length: 28 }, (_, k) => ({ date: ago(k), sleepH: 6.2, weightKg: 70 }));
    const f = analyzeStrength(input({ sets, daily }), []).find((x) => x.id === 'fuerza-plano-banca')!;
    expect(f.checks?.find((c) => c.label === 'Sueño')).toMatchObject({ ok: false, value: '6.2 h de 7.5' });
    expect(f.checks?.find((c) => c.label === 'Peso')?.ok).toBe(false);
    expect(f.action).toMatch(/sueño/);
  });
  it('sin registros no inventa una causa', () => {
    const f = analyzeStrength(input({ sets, exercises: {} }), []).find((x) =>
      x.id.startsWith('fuerza-plano'),
    )!;
    expect(f.checks?.map((c) => c.label)).toEqual(['Repeticiones que te guardas']);
    expect(f.action).toMatch(/registrados/);
  });
});

describe('peso', () => {
  const weigh = (perDay: number, every: number, sd: number) => {
    const g = noise(3);
    return Array.from({ length: Math.floor(42 / every) }, (_, k) => ({
      date: ago(k * every),
      weightKg: 70 - perDay * k * every + sd * g(),
    }));
  };
  const peso = (daily: { date: DayKey; weightKg: number }[]) => analyzeBody(input({ daily }), [])[0];
  it('dice el ritmo con su rango, y calla el veredicto si no alcanza', () => {
    expect(peso(weigh(0.5 / 30.44, 1, 0.1))).toMatchObject({
      tone: 'bien',
      title: 'Subes al ritmo del plan',
    });
    expect(peso(weigh(-0.02, 2, 0.1)).tone).toBe('ajuste');
    expect(peso(weigh(0.05, 1, 0.1)).title).toMatch(/más rápido/);
    const loose = peso([0, 9, 18, 27].map((k, j) => ({ date: ago(k), weightKg: 70 + (j % 2 ? 0.8 : -0.8) })));
    expect(loose).toMatchObject({ tone: 'dato', title: 'Tu ritmo de peso aún no está claro' });
  });
});

describe('músculos', () => {
  it('promedia solo semanas completas y señala los que van por debajo de 10', () => {
    // 3 semanas completas: 12 series de sentadilla y 6 de curl por semana.
    const sets: ASet[] = [];
    for (const w of [1, 2, 3]) {
      const day = addDays(TODAY, -2 - 7 * w); // lunes de esa semana
      for (let k = 0; k < 12; k++) sets.push({ date: day, exerciseId: 'sentadilla', rir: 2 });
      for (let k = 0; k < 6; k++) sets.push({ date: day, exerciseId: 'curl', rir: 1 });
    }
    // La semana en curso no cuenta para el promedio.
    for (let k = 0; k < 30; k++) sets.push({ date: TODAY, exerciseId: 'curl', rir: 1 });
    const out = analyzeMuscles(input({ sets }), [], true);
    const ok = out.find((f) => f.id === 'musculos-rango')!;
    expect(ok.detail).toContain('cuádriceps 12');
    const low = out.find((f) => f.id === 'musculos-bajo')!;
    expect(low.detail).toContain('bíceps 6');
    expect(low.tone).toBe('ajuste'); // brazos por debajo: es tu foco
    expect(low.n).toBe(3);
  });

  it('tras semanas sin entrenar no señala músculos: dice que no hay series', () => {
    const gaps: Gap[] = [];
    expect(analyzeMuscles(input({ sets: lift('banca', [ago(45)], 80, 0) }), gaps, true)).toEqual([]);
    expect(gaps[0].text).toMatch(/no hay series registradas en las últimas 4 semanas/);
  });

  it('avisa si las series de brazo terminan lejos del fallo', () => {
    const sets: ASet[] = Array.from({ length: 8 }, (_, k) => ({
      date: ago(9 + (k % 3)),
      exerciseId: 'curl',
      rir: 4,
    }));
    const out = analyzeMuscles(input({ sets }), [], true);
    expect(out.some((f) => f.id === 'brazos-rir')).toBe(true);
  });
});

describe('comida', () => {
  const at = (date: DayKey, h: number) => new Date(`${date}T${String(h).padStart(2, '0')}:00:00`).getTime();

  it('agrupa registros cercanos en una misma comida', () => {
    const d = ago(1);
    expect(
      mealsOf([
        { ts: at(d, 8), proteinG: 20 },
        { ts: at(d, 8) + 20 * 60e3, proteinG: 5 },
        { ts: at(d, 13), proteinG: 40 },
      ]),
    ).toEqual([25, 40]);
  });

  it('cuenta días con la proteína mínima, sin juzgar las calorías', () => {
    const food = [1, 2, 3, 4, 5].flatMap((n) => [
      { date: ago(n), ts: at(ago(n), 8), proteinG: n <= 3 ? 50 : 20 },
      { date: ago(n), ts: at(ago(n), 13), proteinG: 45 },
      { date: ago(n), ts: at(ago(n), 19), proteinG: 30 },
    ]);
    const gaps: Gap[] = [];
    const out = analyzeFood(input({ food }), gaps);
    const p = out.find((f) => f.id === 'proteina')!;
    // mínimo 112 g: días con 125 g sí, días con 95 g no.
    expect(p.title).toBe('Proteína cubierta 3 de 5 días registrados');
    expect(p.tone).toBe('atento');
    expect(JSON.stringify(out)).not.toMatch(/kcal|calor/i);
  });

  it('con menos de 4 días registrados no opina de la proteína', () => {
    const gaps: Gap[] = [];
    const out = analyzeFood(input({ food: [{ date: ago(1), ts: at(ago(1), 13), proteinG: 30 }] }), gaps);
    expect(out.find((f) => f.id === 'proteina')).toBeUndefined();
    expect(gaps.some((g) => g.area === 'comida')).toBe(true);
  });
});

describe('recuperación', () => {
  const ck = (n: number, over: { score?: number; knee?: number; sleepH?: number } = {}) => ({
    date: ago(n),
    score: over.score ?? 75,
    answers: { sleepH: over.sleepH ?? 8, knee: over.knee ?? 0, lowBack: 0, hardSparringYesterday: false },
  });

  it('el dolor repetido frena las series extra', () => {
    const checkins = [0, 1, 2, 3, 4, 5].map((n) => ck(n, { knee: n < 4 ? 5 : 0 }));
    const r = analyzeRecovery(input({ checkins }), []);
    expect(r.recoveryOk).toBe(false);
    expect(r.findings.find((f) => f.id === 'dolor-knee')?.link?.to).toBe('/guia/lesiones-escalas');
  });

  it('poco sueño marca la recuperación como floja', () => {
    const daily = Array.from({ length: 7 }, (_, k) => ({ date: ago(k), sleepH: 6.2 }));
    const r = analyzeRecovery(input({ daily }), []);
    expect(r.recoveryOk).toBe(false);
    expect(r.findings.find((f) => f.id === 'sueno')?.tone).toBe('ajuste');
  });

  it('buen sueño y readiness estable: se puede sumar', () => {
    const checkins = Array.from({ length: 10 }, (_, k) => ck(k));
    const r = analyzeRecovery(input({ checkins }), []);
    expect(r.recoveryOk).toBe(true);
  });
});

describe('plan hacia adelante', () => {
  const planAhead = Object.fromEntries(MUSCLES.map((m) => [m, 14])) as Record<string, number>;
  planAhead.pantorrillas = 3;
  planAhead.pecho = 10;

  it('sin cambiar el programa: series extra solo donde el plan se queda corto', () => {
    const p = futurePlan(input({ planAhead }), null, true, [])!;
    expect(p.rows.find((r) => r.muscle === 'pantorrillas')?.level).toBe('bajo');
    expect(p.rows.find((r) => r.muscle === 'pecho')?.level).toBe('justo');
    expect(p.rows.some((r) => r.muscle === 'core')).toBe(false);
    expect(p.now[0]).toMatch(/^Pantorrillas.*Serie extra/);
    expect(p.now.join(' ')).toContain('Brazos: el plan les da 14 series');
  });

  it('si la recuperación va floja, condiciona las extras', () => {
    const p = futurePlan(input({ planAhead }), null, false, [])!;
    expect(p.now[0]).toMatch(/^Cuando tu recuperación mejore/);
  });

  it('próximo ciclo: prioriza lo que menos series tuvo y lo estancado', () => {
    const real = Object.fromEntries(MUSCLES.map((m) => [m, 12]));
    real.isquios = 4;
    const p = futurePlan(input({ planAhead }), real, true, ['Press banca'])!;
    expect(p.nextCycle.join(' ')).toContain('isquiotibiales');
    expect(p.nextCycle.join(' ')).toContain('press banca');
  });

  it('sin plan por delante no inventa uno', () => {
    expect(futurePlan(input(), null, true, [])).toBeNull();
  });
});

describe('tendencias y conjunto', () => {
  it('8 semanas; solo filas con datos suficientes', () => {
    const daily = [0, 7, 14].map((n) => ({ date: ago(n), weightKg: 70 + n / 10 }));
    const t = trends(input({ daily }));
    expect(t.mondays).toHaveLength(8);
    expect(t.rows.map((r) => r.id)).toEqual(['peso']);
    expect(t.rows[0].values.filter((v) => v !== null)).toHaveLength(3);
  });

  it('sin datos: ningún hallazgo inventado y una lista de lo que falta', () => {
    const a = analyze(input());
    expect(a.findings).toEqual([]);
    expect(a.top).toEqual([]);
    expect(a.gaps.length).toBeGreaterThanOrEqual(4);
  });

  it('lo más importante prioriza los ajustes sobre los datos sueltos', () => {
    const daily = Array.from({ length: 7 }, (_, k) => ({ date: ago(k), sleepH: 6 }));
    const a = analyze(
      input({
        daily,
      }),
    );
    expect(a.top[0].id).toBe('sueno');
    expect(a.top.some((f) => f.tone === 'dato')).toBe(false);
  });
});

describe('sin equipo y pausas', () => {
  it('las sesiones sin equipo se ven aparte y no tocan la constancia del ciclo 2', () => {
    const i = input({
      sinEquipo: [{ date: addDays(TODAY, -8) }, { date: addDays(TODAY, -2) }, { date: addDays(TODAY, -40) }],
      lastStrength: addDays(TODAY, -2),
    });
    const f = analyzeAway(i);
    expect(f.map((x) => x.id)).toEqual(['sin-equipo']);
    expect(f[0].title).toBe('Sin equipo: 2 sesiones en 4 semanas');
    expect(f[0].action).toMatch(/^Esta semana: 1 de 3\./);
    const gaps: Gap[] = [];
    expect(analyzeAdherence(i, gaps)).toEqual([]);
  });

  it('10 días o más sin fuerza: lo dice sin alarmar y con la evidencia', () => {
    const f = analyzeAway(input({ lastStrength: addDays(TODAY, -12) }));
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ id: 'pausa', tone: 'atento', title: '12 días sin entrenar fuerza' });
    expect(f[0].detail).toMatch(/Ogasawara/);
    expect(analyzeAway(input({ lastStrength: addDays(TODAY, -9) }))).toEqual([]);
    // Sin ninguna sesión registrada, no hay pausa que señalar.
    expect(analyzeAway(input())).toEqual([]);
  });
});
