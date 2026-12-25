import { describe, expect, it } from 'vitest';
import { nextSetLoad, type LastSet } from './nextSet';
import { kgToLb, lbToKg, nearestLoadable } from './strength';

const plan = { targetReps: 8, targetKg: 80, targetRir: [2, 3] as [number, number] };
const next = (last: LastSet, o: Partial<Parameters<typeof nextSetLoad>[0]> = {}) =>
  nextSetLoad({
    last: { ...plan, kg: 80, reps: 8, rir: 2, ...last },
    base: last.kg ?? 80,
    sameRow: true,
    ...o,
  });

describe('la carga de la siguiente serie', () => {
  it('como la pidió el plan (o un toque en "Hecho"), no propone nada', () => {
    expect(next({})).toBeNull();
    expect(next({ rir: 3 })).toBeNull();
    // Sin decir la reserva y con las repeticiones completas: no se sabe nada nuevo.
    expect(next({ rir: null })).toBeNull();
  });

  it('una repetición de diferencia es el error normal al estimar: no cambia nada', () => {
    expect(next({ rir: 1 })).toBeNull();
    expect(next({ rir: 4 })).toBeNull();
    expect(next({ reps: 9 })).toBeNull();
  });

  it('sin llegar a las repeticiones, baja y dice por qué', () => {
    expect(next({ reps: 6, rir: 0 })).toMatchObject({
      kg: 72.5,
      from: 80,
      dir: 'baja',
      why: 'Hiciste 6 de 8.',
    });
    // Fallar por mucho no desploma la carga: como máximo 10 %.
    expect(next({ reps: 1, rir: 0 })!.kg).toBe(72.5);
    // Si no llegaste, la reserva que quedó guardada con un toque no cuenta.
    expect(next({ reps: 6, rir: 2 })!.kg).toBe(72.5);
  });

  it('sin reserva o con la técnica rota, baja', () => {
    expect(next({ rir: 0 })).toMatchObject({ kg: 75, why: 'Quedaste sin reserva y el plan pide 2.' });
    expect(next({ broken: true })).toMatchObject({ kg: 75, why: 'Se rompió la técnica.' });
    // Si el plan pedía 0 o 1, quedar sin reserva está dentro del error normal.
    expect(next({ rir: 0, targetRir: [0, 1] })).toBeNull();
    expect(next({ rir: 0, targetRir: [1, 1] })).toBeNull();
  });

  it('si sobró de verdad, sube un paso, nunca más de 5 %', () => {
    expect(next({ rir: 4, targetRir: [1, 1] })).toMatchObject({
      kg: 82.5,
      dir: 'sube',
      why: 'Te sobraban 4 o más y el plan pide 1.',
    });
    expect(next({ reps: 12, rir: 3 })!.kg).toBeLessThanOrEqual(84);
  });

  it('no sube cuando no toca, pero sí baja', () => {
    expect(next({ rir: 4, targetRir: [1, 1] }, { canRaise: false })).toBeNull();
    expect(next({ reps: 6, rir: 0 }, { canRaise: false })!.dir).toBe('baja');
    // En series largas la reserva se estima mal.
    expect(next({ reps: 20, rir: 4, targetReps: 15, targetRir: [1, 1] })).toBeNull();
  });

  it('con poco peso, 2.5 kg es demasiado: no propone', () => {
    expect(next({ kg: 10, rir: 4, targetRir: [1, 1] })).toBeNull();
  });

  it('del top set a los backoffs compara con lo que pedía el plan', () => {
    const top = { kg: 100, targetKg: 100, targetReps: 5, targetRir: [1, 2] as [number, number] };
    const o = { base: 85, sameRow: false };
    expect(next({ ...top, reps: 5, rir: 1 }, o)).toBeNull();
    expect(next({ ...top, reps: 3, rir: 0 }, o)).toMatchObject({ kg: 77.5, from: 85, dir: 'baja' });
    // Un top set que ya bajaste también baja los backoffs, aunque haya salido bien.
    expect(next({ ...top, kg: 92.5, reps: 5, rir: 1 }, o)).toMatchObject({
      kg: 77.5,
      why: 'La anterior fue con 92.5 kg y el plan pedía 100.',
    });
  });

  it('con lastre cuenta el peso del cuerpo, y nunca pide lastre negativo', () => {
    const pull = { targetReps: 5, targetRir: [1, 2] as [number, number], bodyweightKg: 80 };
    expect(next({ ...pull, kg: 20, reps: 4, rir: 0 })).toMatchObject({ kg: 15, from: 20 });
    expect(next({ ...pull, kg: 5, reps: 1, rir: 0 })!.kg).toBe(0);
  });

  it('en un gimnasio en libras propone una carga que se puede armar', () => {
    const fit = (kg: number) =>
      Math.round(lbToKg(nearestLoadable(kgToLb(kg), 45, [45, 35, 25, 10, 5, 2.5])) * 10) / 10;
    const p = next({ kg: 90.7, targetKg: 90, rir: 0 }, { fit })!;
    expect(kgToLb(p.kg) % 5).toBeCloseTo(0, 0);
    expect(p.kg).toBe(86.2); // 190 lb
  });

  it('en ninguna combinación propone algo absurdo', () => {
    const bad: string[] = [];
    let n = 0;
    for (const kg of [0, 2.5, 10, 22.5, 40, 62.5, 100, 180])
      for (const bodyweightKg of [undefined, 80])
        for (const [lo, hi] of [
          [0, 1],
          [1, 1],
          [2, 3],
          [3, 4],
        ] as [number, number][])
          for (const targetReps of [1, 5, 8, 15])
            for (const reps of [0, 1, 4, 5, 8, 12, 15, 30])
              for (const rir of [null, 0, 1, 2, 3, 4])
                for (const canRaise of [true, false]) {
                  const p = next(
                    { kg, bodyweightKg, targetReps, targetRir: [lo, hi], reps, rir },
                    { canRaise },
                  );
                  if (!p) continue;
                  n++;
                  const r = (p.kg + (bodyweightKg ?? 0)) / (kg + (bodyweightKg ?? 0));
                  const ok =
                    Number.isFinite(p.kg) &&
                    p.kg >= 0 &&
                    p.kg !== kg &&
                    (p.dir === 'sube' ? canRaise && r <= 1.06 && reps >= targetReps : r < 1) &&
                    !(p.dir === 'baja' && reps >= targetReps && (rir ?? lo) >= lo) &&
                    p.why.length > 10 &&
                    !/null|undefined|NaN/.test(p.why);
                  if (!ok) bad.push(JSON.stringify({ kg, bodyweightKg, lo, hi, targetReps, reps, rir, p }));
                }
    expect(n).toBeGreaterThan(500);
    expect(bad.slice(0, 5)).toEqual([]);
  });

  it('simulado: menos series fallidas y sin subir y bajar a cada rato', () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    const noise = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(6.283 * rnd());
    /** 4 series de 10 a RIR 1 con una fuerza distinta a la del plan y un error normal al decir la reserva. */
    const simulate = (off: number, follow: boolean) => {
      const N = 1500;
      let missed = 0;
      let flips = 0;
      for (let k = 0; k < N; k++) {
        let cap = 60 * (1 + 11.5 / 30) * (1 + off);
        const used = [60];
        let dir = '';
        for (let i = 0; i < 4; i++) {
          const kg = used[used.length - 1];
          const max = Math.max(0, Math.floor(30 * ((cap * (1 + noise() * 0.01)) / kg - 1)));
          const reps = Math.min(10, max);
          if (i && reps < 10) missed++;
          cap *= 0.985;
          if (!follow || i === 3) continue;
          const rir = Math.max(0, Math.min(4, Math.round(max - reps + noise() - 0.3)));
          const p = nextSetLoad({
            last: { kg, reps, rir, targetReps: 10, targetKg: 60, targetRir: [1, 1] },
            base: kg,
            sameRow: true,
            canRaise: new Set(used).size === 1,
          });
          if (!p) continue;
          if (dir && dir !== p.dir) flips++;
          dir = p.dir;
          used.push(p.kg);
        }
      }
      return { missed: missed / (N * 3), flips: flips / N };
    };
    // Un día flojo: casi todas fallan con la carga del plan.
    expect(simulate(-0.06, false).missed).toBeGreaterThan(0.9);
    expect(simulate(-0.06, true).missed).toBeLessThan(0.3);
    for (const off of [-0.12, -0.06, 0, 0.06, 0.12]) expect(simulate(off, true).flips).toBeLessThan(0.1);
  });
});
