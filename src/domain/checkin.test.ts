import { describe, expect, it } from 'vitest';
import {
  biggestDeductions,
  readiness,
  readinessBaseline,
  vsBaseline,
  type CheckinAnswers,
} from './readiness';
import { kgToLb, lbToKg, nearestLoadable, platesPerSide, rampSets } from './strength';

const good: CheckinAnswers = {
  sleepH: 8,
  sleepQuality: 5,
  soreness: 1,
  stress: 1,
  motivation: 5,
  knee: 0,
  lowBack: 0,
  hardSparringYesterday: false,
};

describe('check-in más certero', () => {
  it('el sueño se mide contra tu meta: 7.5 h cumplen si la meta es 7.5', () => {
    expect(readiness({ ...good, sleepH: 7.5 }).parts.sueño).toBe(28.75); // contra 8 h, como antes
    expect(readiness({ ...good, sleepH: 7.5 }, { sleepTargetH: 7.5 }).parts.sueño).toBe(30);
  });

  it('menos de 6 h no sale verde, aunque lo demás esté perfecto', () => {
    const r = readiness({ ...good, sleepH: 5.5 }, { sleepTargetH: 7.5 });
    expect(r.score).toBe(74);
    expect(r.color).toBe('amarillo');
    expect(r.sleepCapped).toBe(true);
    // Si ya era más bajo, no se toca.
    const low = readiness({ ...good, sleepH: 5.5, soreness: 5, stress: 5 }, { sleepTargetH: 7.5 });
    expect(low.sleepCapped).toBe(false);
    expect(low.score).toBeLessThan(74);
  });

  it('dice qué restó más', () => {
    const r = readiness({ ...good, soreness: 4, sleepH: 6.5 }, { sleepTargetH: 7.5 });
    expect(biggestDeductions(r.parts)).toEqual([
      { label: 'dolor muscular', pts: 15 },
      { label: 'sueño', pts: 3 },
    ]);
    expect(biggestDeductions(readiness(good).parts)).toEqual([]);
    expect(biggestDeductions(readiness({ ...good, hardSparringYesterday: true }).parts)[0]).toEqual({
      label: 'sparring de ayer',
      pts: 10,
    });
  });

  it('tu normal: necesita 7 check-ins y avisa si hoy estás lejos', () => {
    expect(readinessBaseline([80, 82, 78, 81, 79, 80])).toBeNull();
    const b = readinessBaseline([80, 82, 78, 81, 79, 80, 84])!;
    expect(b.mean).toBe(81);
    expect(b.n).toBe(7);
    expect(vsBaseline(70, b).below).toBe(true);
    expect(vsBaseline(77, b).below).toBe(false);
    expect(vsBaseline(92, b).above).toBe(true);
    // Con días muy variables, "lejos" es al menos una desviación.
    const noisy = readinessBaseline([50, 90, 60, 95, 55, 85, 70])!;
    expect(vsBaseline(noisy.mean - 10, noisy).below).toBe(false);
  });
});

describe('discos en libras', () => {
  const BAR = 45;
  const PLATES = [45, 35, 25, 10, 5, 2.5];

  it('convierte kg y lb', () => {
    expect(kgToLb(100)).toBeCloseTo(220.46, 2);
    expect(lbToKg(135)).toBeCloseTo(61.235, 2);
  });

  it('arma la carga en lb más cercana con barra de 45 y pares de discos', () => {
    expect(nearestLoadable(kgToLb(60), BAR, PLATES)).toBe(130); // 132.3 lb → 130 (más cerca que 135)
    expect(nearestLoadable(kgToLb(61.5), BAR, PLATES)).toBe(135); // 135.6 lb
    expect(nearestLoadable(kgToLb(100), BAR, PLATES)).toBe(220);
    expect(nearestLoadable(30, BAR, PLATES)).toBe(45); // nunca menos que la barra
    expect(platesPerSide(135, BAR, PLATES).perSide).toEqual([45]);
    expect(platesPerSide(225, BAR, PLATES).perSide).toEqual([45, 45]);
    expect(platesPerSide(185, BAR, PLATES).perSide).toEqual([45, 25]);
  });

  it('con discos de 1.25 lb arma saltos de 2.5 lb', () => {
    expect(nearestLoadable(137.4, BAR, [...PLATES, 1.25])).toBe(137.5);
  });

  it('en kg sigue igual', () => {
    expect(nearestLoadable(61, 20, [25, 20, 15, 10, 5, 2.5, 1.25])).toBe(60);
    expect(nearestLoadable(61.5, 20, [25, 20, 15, 10, 5, 2.5, 1.25])).toBe(62.5);
  });

  it('la rampa de aproximación en lb sale en cargas que se pueden armar', () => {
    const r = rampSets(100, undefined, lbToKg(BAR)).map((x) => nearestLoadable(kgToLb(x.kg), BAR, PLATES));
    expect(r[0]).toBe(45);
    expect(r.every((v) => (v - BAR) % 5 === 0)).toBe(true);
  });
});
