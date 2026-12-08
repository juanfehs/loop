import { describe, expect, it } from 'vitest';
import { addDays } from './dates';
import { dayIntake, energyModel, priorTdee, runEnergyFilter, type EnergyDay } from './energy';

/** Generador pseudoaleatorio fijo (pruebas repetibles). */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}
const gauss = (r: () => number) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

/** Simula una persona: gasto real, lo que come (con error de registro) y la báscula (con agua). */
function simulate(o: {
  days: number;
  tdee: number;
  eat: number;
  logEvery?: number;
  weighEvery?: number;
  seed?: number;
}) {
  const r = rng(o.seed ?? 7);
  let w = 82.5;
  const out: EnergyDay[] = [];
  for (let i = 0; i < o.days; i++) {
    const date = addDays('2026-12-07', i);
    const eaten = o.eat + 200 * gauss(r);
    const logged = i % (o.logEvery ?? 1) === 0 ? Math.round(eaten + 150 * gauss(r)) : undefined;
    const scale = i % (o.weighEvery ?? 1) === 0 ? Math.round((w + 0.5 * gauss(r)) * 10) / 10 : undefined;
    out.push({ date, intakeKcal: logged, weightKg: scale });
    w += (eaten - o.tdee) / 7700;
  }
  return out;
}

describe('modelo de gasto adaptativo', () => {
  it('aprende el gasto real aunque la estimación inicial esté 400 kcal lejos', () => {
    const days = simulate({ days: 56, tdee: 2800, eat: 3100 });
    const s = runEnergyFilter(days, { tdee: 3200, sd: 300 });
    const last = s[s.length - 1];
    expect(Math.abs(last.tdee - 2800)).toBeLessThan(150);
    expect(last.sd).toBeLessThan(150);
  });

  it('con pocos días registrados y pesajes semanales sigue mejorando, con más incertidumbre', () => {
    const days = simulate({ days: 70, tdee: 3000, eat: 3250, logEvery: 2, weighEvery: 3, seed: 3 });
    const s = runEnergyFilter(days, { tdee: 2600, sd: 300 });
    const last = s[s.length - 1];
    expect(Math.abs(last.tdee - 3000)).toBeLessThan(250);
    expect(last.sd).toBeLessThan(300);
  });

  it('si siempre anotas 15 % de menos, aprende el gasto en tus unidades y la meta sigue sirviendo', () => {
    const days = simulate({ days: 56, tdee: 2800, eat: 3100, seed: 11 }).map((d) => ({
      ...d,
      intakeKcal: d.intakeKcal === undefined ? undefined : Math.round(d.intakeKcal * 0.85),
    }));
    const s = runEnergyFilter(days, { tdee: 2800, sd: 300 });
    const last = s[s.length - 1];
    // 2800 reales se ven como ~2380 "anotadas": comer lo anotado + 300 sigue dando el superávit real.
    expect(Math.abs(last.tdee - 2800 * 0.85)).toBeLessThan(150);
  });

  it('sin comida registrada no inventa: se queda en la estimación inicial', () => {
    const days = simulate({ days: 30, tdee: 2800, eat: 3100 }).map((d) => ({ ...d, intakeKcal: undefined }));
    const s = runEnergyFilter(days, { tdee: 3000, sd: 300 });
    expect(Math.abs(s[s.length - 1].tdee - 3000)).toBeLessThan(30);
    expect(s[s.length - 1].sd).toBeGreaterThanOrEqual(300);
  });

  it('sin pesajes no hay serie', () => {
    expect(runEnergyFilter([{ date: '2026-12-07', intakeKcal: 3000 }], { tdee: 3000, sd: 300 })).toEqual([]);
  });

  it('estimación inicial razonable para tu perfil (Katch-McArdle)', () => {
    const p = priorTdee({ weightKg: 82.5, fatPct: 12, gymPerWeek: 3, kickboxingPerWeek: 2 });
    expect(p.bmr).toBe(1938);
    expect(p.tdee).toBeGreaterThan(2800);
    expect(p.tdee).toBeLessThan(3200);
  });

  it('un día cuenta solo si el registro está completo y todas las comidas tienen kcal', () => {
    expect(dayIntake([{ kcal: 800 }, { kcal: 900 }, { kcal: 1000 }], undefined, 3000)).toBe(2700);
    expect(dayIntake([{ kcal: 800 }, { kcal: 900 }], undefined, 3000)).toBeUndefined();
    expect(dayIntake([{ kcal: 800 }, { kcal: 900 }], true, 3000)).toBe(1700);
    expect(dayIntake([{ kcal: 800 }, {}, { kcal: 1000 }], true, 3000)).toBeUndefined();
    // Un plato estimado por descripción no enseña el gasto.
    expect(dayIntake([{ kcal: 800 }, { kcal: 900, estimated: true }], true, 3000)).toBeUndefined();
    expect(dayIntake([{ kcal: 800 }, { kcal: 900 }, { kcal: 1000 }], false, 3000)).toBeUndefined();
    expect(dayIntake([], true, 3000)).toBeUndefined();
  });

  it('la meta es gasto + superávit del programa, sin usar la comida de hoy (el día no ha terminado)', () => {
    const sim = simulate({ days: 42, tdee: 2900, eat: 3150, seed: 11 });
    const today = sim[sim.length - 1].date;
    const m = energyModel({
      today,
      daily: sim.map((d) => ({ date: d.date, weightKg: d.weightKg, foodComplete: true })),
      entries: sim.flatMap((d) => (d.intakeKcal ? [{ date: d.date, kcal: d.intakeKcal }] : [])),
      prior: { tdee: 3100, sd: 300 },
      surplus: [250, 300],
    });
    expect(m.intakeDays).toBe(41);
    expect(Math.abs(m.tdee - 2900)).toBeLessThan(170);
    expect(m.target[0] % 50).toBe(0);
    expect(m.target[1] - m.target[0]).toBeLessThanOrEqual(100);
    expect(m.confidence).not.toBe('baja');
  });
});
