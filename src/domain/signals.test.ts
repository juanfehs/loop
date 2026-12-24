import { describe, expect, it } from 'vitest';
import { addDays, type DayKey } from './dates';
import { bodyScore, impacts, type DayFacts } from './impacts';
import { clockOf, minutesFromNoon, sleepRegularity, sleepShortfall } from './sleep';
import { diffOfMeans, discoveries, slopeOf, tCrit, tTail } from './stats';
import { usualOf, usualSum } from './usual';

const T: DayKey = '2027-03-10';
const ago = (n: number) => addDays(T, -n);

function random(seed: number) {
  let s = seed;
  const u = () => (s = (s * 48271) % 2147483647) / 2147483647;
  return { u, g: () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u()) };
}

describe('estadística', () => {
  it('coincide con las tablas de la t de Student', () => {
    expect(tCrit(0.95, 1)).toBeCloseTo(12.706, 2);
    expect(tCrit(0.95, 10)).toBeCloseTo(2.228, 3);
    expect(tCrit(0.9, 5)).toBeCloseTo(2.015, 3);
    expect(tCrit(0.95, 1000)).toBeCloseTo(1.962, 3);
    expect(tTail(0, 7)).toBeCloseTo(1, 6);
  });
  it('diferencia de promedios y pendiente con su intervalo', () => {
    const d = diffOfMeans([5, 6, 7, 8], [1, 2, 3, 4])!;
    expect(d.value).toBe(4);
    expect(d.lo).toBeCloseTo(1.766, 2);
    expect(d.p).toBeCloseTo(0.0046, 3);
    const s = slopeOf([0, 1, 2, 3, 4], [1, 3, 2, 5, 4], 0.95)!;
    expect(s.value).toBeCloseTo(0.8, 6);
    expect(s.p).toBeCloseTo(0.104, 2);
  });
  it('sin variación o con muy pocos datos no afirma nada', () => {
    expect(diffOfMeans([5, 5, 5], [1, 2, 3])).toBeNull();
    expect(slopeOf([0, 1, 2], [1, 2, 3])).toBeNull();
  });
  it('al mirar muchas cosas, exige más a cada una', () => {
    expect(discoveries([0.04])).toEqual([true]);
    expect(discoveries([0.04, 0.5, 0.6, 0.7, 0.8])).toEqual([false, false, false, false, false]);
    expect(discoveries([0.001, 0.5, 0.03, 0.7])).toEqual([true, false, true, false]);
  });
});

describe('tu rango', () => {
  const pts = (n: number, f: (k: number) => number) =>
    Array.from({ length: n }, (_, k) => ({ date: ago(k), v: f(k) }));
  it('necesita registros esta semana y antes', () => {
    expect(
      usualOf(
        pts(15, () => 7),
        T,
        0.25,
      ),
    ).toBeNull();
    expect(
      usualOf(
        pts(49, (k) => (k < 7 && k > 2 ? NaN : 7)).filter((p) => !Number.isNaN(p.v)),
        T,
        0.25,
      ),
    ).toBeNull();
  });
  it('dice si la semana se sale de lo tuyo', () => {
    const wave = (k: number) => 7.5 + (k % 2 ? 0.4 : -0.4);
    expect(usualOf(pts(49, wave), T, 0.25)?.state).toBe('normal');
    expect(
      usualOf(
        pts(49, (k) => (k < 7 ? 6 : wave(k))),
        T,
        0.25,
      )?.state,
    ).toBe('bajo');
    // Un cambio diminuto no cuenta aunque siempre duermas lo mismo.
    expect(
      usualOf(
        pts(49, (k) => (k < 7 ? 7.6 : 7.5)),
        T,
        0.25,
      )?.state,
    ).toBe('normal');
  });
  it('en datos normales se sale cerca de 1 de cada 20 semanas', () => {
    const r = random(9);
    let out = 0;
    for (let k = 0; k < 600; k++)
      if (
        usualOf(
          pts(49, () => 7.5 + r.g()),
          T,
          0,
        )?.state !== 'normal'
      )
        out++;
    expect(out / 600).toBeGreaterThan(0.02);
    expect(out / 600).toBeLessThan(0.08);
  });
  it('la carga se compara por semanas completas', () => {
    const load = Array.from({ length: 49 }, (_, k) => ({ date: ago(k), v: k % 2 ? 0 : 400 }));
    expect(usualSum(load, T, 100)?.nBase).toBe(6);
    expect(usualSum(load.slice(0, 20), T, 100)).toBeNull();
    expect(
      usualSum(
        load.map((p, k) => (k < 7 ? { ...p, v: 900 } : p)),
        T,
        100,
      )?.state,
    ).toBe('alto');
  });
});

describe('sueño', () => {
  it('lo que falta en 7 días, descontando lo que sobró', () => {
    const p = [6.5, 6.5, 8.5, 7.5, 6].map((v, k) => ({ date: ago(k), v }));
    expect(sleepShortfall(p, T, 7.5)).toEqual({ hours: 2.5, nights: 5 });
    expect(sleepShortfall(p.slice(0, 4), T, 7.5)).toBeNull();
    expect(
      sleepShortfall(
        p.map((x) => ({ ...x, v: 9 })),
        T,
        7.5,
      )?.hours,
    ).toBe(0);
  });
  it('la hora de acostarse cruza la medianoche sin romperse', () => {
    expect(clockOf(minutesFromNoon('00:30'))).toBe('0:30');
    const days = ['23:30', '00:30', '23:30', '00:30', '00:00'].map((bedTime, k) => ({
      date: ago(k),
      bedTime,
      wakeTime: '07:00',
    }));
    expect(sleepRegularity(days, T)).toMatchObject({
      bed: '0:00',
      bedSpread: 30,
      wake: '7:00',
      wakeSpread: 0,
    });
  });
});

describe('qué te ayuda y qué te frena', () => {
  const o = { sleepTarget: 7.5, sport: 'Kickboxing' };
  /** 60 días: `gain` es lo que de verdad suma dormir bien. */
  function days(seed: number, gain: number) {
    const r = random(seed);
    const m = new Map<DayKey, DayFacts>();
    for (let k = 0; k < 60; k++) {
      const sleepH = 7.5 + 0.9 * r.g();
      m.set(ago(k), {
        sleepH,
        bed: 660 + 40 * r.g(),
        kick: r.u() < 0.3,
        hardSparring: r.u() < 0.15,
        proteinOk: r.u() < 0.6,
        waterOk: r.u() < 0.5,
        body: 65 + 13 * r.g() + (sleepH >= 7.5 ? gain : 0),
        strength: k % 2 ? undefined : 1 + 0.03 * r.g(),
      });
    }
    return m;
  }
  it('sin ninguna relación real, casi nunca marca una', () => {
    let any = 0;
    const N = 300;
    for (let k = 0; k < N; k++)
      if (impacts(days(100 + k * 7, 0), T, o).some((x) => x.status === 'claro')) any++;
    expect(any / N).toBeLessThan(0.14);
  });
  it('una relación de verdad sí aparece', () => {
    let hit = 0;
    for (let k = 0; k < 100; k++)
      if (
        impacts(days(500 + k * 7, 16), T, o).find((x) => x.id === 'sueno' && x.outcome === 'cuerpo')!
          .status === 'claro'
      )
        hit++;
    expect(hit).toBeGreaterThan(85);
  });
  it('con menos de 5 días de un tipo, espera; lo no registrado no cuenta como "no"', () => {
    const m = new Map<DayKey, DayFacts>();
    for (let k = 0; k < 20; k++)
      m.set(ago(k), {
        kick: false,
        hardSparring: false,
        body: 60 + (k % 5),
        sleepH: k < 3 ? 6 : k < 12 ? 8 : undefined,
      });
    const s = impacts(m, T, o).find((x) => x.id === 'sueno' && x.outcome === 'cuerpo')!;
    expect(s).toMatchObject({ status: 'faltan', nYes: 9, nNo: 3 });
    expect(impacts(m, T, o).some((x) => x.id === 'proteina')).toBe(false);
  });
  it('el cuerpo va de 0 a 100 y no incluye el sueño', () => {
    expect(bodyScore({ soreness: 1, stress: 1, motivation: 5 })).toBe(100);
    expect(bodyScore({ soreness: 5, stress: 5, motivation: 1 })).toBe(0);
  });
});
