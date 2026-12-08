import { describe, expect, it } from 'vitest';
import {
  KICKBOXING_DEFAULT,
  parseClock,
  pauseRun,
  phaseAt,
  resumeRun,
  runTotalMs,
  type IntervalRun,
} from './intervals';

const run = (cfg = KICKBOXING_DEFAULT): IntervalRun => ({ cfg, startAt: 1_000_000, pausedMs: 0 });

describe('reloj de rounds', () => {
  it('3 rounds de 3 min con 1 min de descanso y 10 s de preparación duran 11:10', () => {
    expect(runTotalMs(KICKBOXING_DEFAULT)).toBe((10 + 3 * 180 + 2 * 60) * 1000);
  });

  it('la fase sale del tiempo transcurrido, no de un contador', () => {
    const r = run();
    expect(phaseAt(r, r.startAt + 5_000)).toMatchObject({ phase: 'prep', round: 0, remainingMs: 5_000 });
    expect(phaseAt(r, r.startAt + 10_000)).toMatchObject({ phase: 'work', round: 1, remainingMs: 180_000 });
    expect(phaseAt(r, r.startAt + 190_000)).toMatchObject({ phase: 'rest', round: 1 });
    expect(phaseAt(r, r.startAt + 250_000)).toMatchObject({ phase: 'work', round: 2 });
    // Tras bloquear el celular 20 minutos, al volver ya terminó.
    expect(phaseAt(r, r.startAt + 20 * 60_000).phase).toBe('done');
  });

  it('cada transición cambia el índice (para sonar una sola vez)', () => {
    const r = run();
    const idx = [0, 10_000, 190_000, 250_000, 430_000, 490_000].map((t) => phaseAt(r, r.startAt + t).index);
    expect(new Set(idx).size).toBe(6);
  });

  it('la pausa congela el tiempo y al reanudar sigue donde iba', () => {
    let r = run();
    r = pauseRun(r, r.startAt + 60_000);
    expect(phaseAt(r, r.startAt + 600_000).remainingMs).toBe(130_000);
    r = resumeRun(r, r.startAt + 600_000);
    expect(phaseAt(r, r.startAt + 610_000).remainingMs).toBe(120_000);
  });

  it('sin preparación ni descanso', () => {
    const r = run({ rounds: 2, workS: 60, restS: 0, prepS: 0 });
    expect(phaseAt(r, r.startAt).phase).toBe('work');
    expect(phaseAt(r, r.startAt + 60_000)).toMatchObject({ phase: 'work', round: 2 });
  });

  it('entiende 3:00, 1:30 y 90', () => {
    expect(parseClock('3:00')).toBe(180);
    expect(parseClock('1:30')).toBe(90);
    expect(parseClock('90')).toBe(90);
    expect(parseClock('1:75')).toBeNaN();
  });
});
