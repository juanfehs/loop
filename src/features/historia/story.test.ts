import { describe, expect, it } from 'vitest';
import type { Exercise } from '../../data/programSchema';
import { placed, wrapLines } from './draw';
import { availableParts, sessionLevels, STORY_PARTS, storyModel, topMuscles, type StoryInput } from './story';

const base: StoryInput = {
  name: 'Torso A',
  date: '11 ene 2027',
  minutes: 52,
  sets: 18,
  tonnage: 4230,
  reps: 160,
  bodyweight: false,
  prs: [],
  better: 0,
  compared: 5,
  deload: false,
};
const all = [...STORY_PARTS];

describe('historia de un entreno', () => {
  it('solo ofrece lo que pasó', () => {
    expect(availableParts(base)).toEqual(['cuerpo', 'duracion', 'series', 'kilos', 'fecha']);
    expect(availableParts({ ...base, minutes: undefined, tonnage: 0, reps: 0 })).toEqual([
      'cuerpo',
      'series',
      'fecha',
    ]);
    expect(availableParts({ ...base, better: 3, deload: true })).not.toContain('mejoras');
    expect(storyModel(base, all).hero).toBeUndefined();
  });

  it('destaca el récord que más subió, y si se quita, las mejoras', () => {
    const x = {
      ...base,
      better: 3,
      prs: [
        { name: 'Remo', load: '60 kg × 8', gain: 0.01 },
        { name: 'Press banca', load: '80 kg × 5', gain: 0.04 },
      ],
    };
    expect(storyModel(x, all).hero).toMatchObject({ big: '80 kg × 5', small: 'Press banca y 1 récord más' });
    const less = storyModel(
      x,
      all.filter((p) => p !== 'record'),
    );
    expect(less.hero?.big).toBe('3 de 5');
  });

  it('sin kilos muestra repeticiones, y lo que se apaga no sale en ningún lado', () => {
    expect(storyModel({ ...base, bodyweight: true }, all).stats.at(-1)).toEqual({
      value: '160',
      label: 'Repeticiones',
    });
    const none = storyModel({ ...base, prs: [{ name: 'Remo', load: '60 kg × 8', gain: 0 }] }, []);
    expect(none).toEqual({ name: 'Torso A', phrase: '', body: false, stats: [] });
  });

  it('pinta los músculos frente al que más trabajó', () => {
    const ex = {
      a: { muscles: { pecho: 1, triceps: 0.5 } },
      b: { muscles: { core: 1 } },
    } as unknown as Record<string, Exercise>;
    const sets = [...Array(8).fill({ exerciseId: 'a' }), { exerciseId: 'b' }];
    const levels = sessionLevels(sets, ex);
    expect(levels).toEqual({ pecho: 4, triceps: 2, core: 1 });
    expect(topMuscles(levels)).toEqual(['Pecho', 'Tríceps', 'Core']);
    expect(sessionLevels([], ex)).toEqual({});
  });

  it('parte el texto en renglones que caben', () => {
    const size = (t: string) => t.length;
    expect(wrapLines(size, 'uno dos tres', 7, 2)).toEqual(['uno dos', 'tres']);
    expect(wrapLines(size, 'uno dos tres cuatro', 7, 2)).toEqual(['uno dos', 'tres…']);
    for (const l of wrapLines(size, 'x'.repeat(70), 10, 2)) expect(l.length).toBeLessThanOrEqual(10);
    expect(wrapLines(size, '', 7, 2)).toEqual([]);
  });

  it('la foto siempre llena la caja, a cualquier zoom y posición', () => {
    const box = { x: 80, y: 330, w: 920, h: 600 };
    for (const [w, h] of [
      [3000, 2000],
      [1000, 2400],
      [920, 600],
    ])
      for (const zoom of [1, 2.5])
        for (const f of [0, 0.3, 1]) {
          const d = placed({ fx: f, fy: f, zoom }, w, h, box);
          expect(d.x).toBeLessThanOrEqual(box.x + 0.01);
          expect(d.y).toBeLessThanOrEqual(box.y + 0.01);
          expect(d.x + d.w).toBeGreaterThanOrEqual(box.x + box.w - 0.01);
          expect(d.y + d.h).toBeGreaterThanOrEqual(box.y + box.h - 0.01);
          expect(d.w / d.h).toBeCloseTo(w / h, 5);
        }
  });
});
