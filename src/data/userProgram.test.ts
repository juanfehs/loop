import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { programSchema } from './programSchema';
import { personalize } from './userProgram';

const template = programSchema.parse(
  JSON.parse(readFileSync(new URL('../../public/programa_plantilla.json', import.meta.url), 'utf8')),
);
const base = { weightKg: 70, targetWeightKg: 72, heightCm: 170, sport: 'Squash' };
const rows = (p: typeof template) => p.weeks.flatMap((w) => Object.values(w.days).flat());

describe('plantilla publicada', () => {
  it('no trae perfil, lesiones ni gimnasio de nadie', () => {
    expect(template.athlete.history).toEqual([]);
    expect(template.athlete.gym).toBe('');
  });
});

describe('personalize', () => {
  it('escala las cargas con la marca dada y reescribe el texto del manual', () => {
    const ref = template.baselinePRs.find((b) => b.exerciseId === 'back_squat')!;
    const p = personalize(template, {
      ...base,
      marks: { back_squat: { kg: ref.kg / 2, reps: Number(ref.reps.match(/\d+/)![0]) } },
    });
    const before = rows(template).find((r) => r.exerciseId === 'back_squat' && r.load.type === 'kg')!;
    const after = rows(p).find((r) => r.exerciseId === 'back_squat' && r.load.type === 'kg')!;
    expect(after.load.kg).toBeCloseTo(Math.round(before.load.kg! / 2 / 2.5) * 2.5);
    expect(after.raw).toContain(`${after.load.kg} kg`);
    expect(p.baselinePRs.map((b) => b.exerciseId)).toEqual(['back_squat']);
  });

  it('sin marcas, las cargas pasan a elegir por RIR y no quedan kg del modelo', () => {
    const p = personalize(template, { ...base, marks: {} });
    expect(rows(p).some((r) => r.load.type === 'kg' || r.load.type === 'bw_plus')).toBe(false);
    expect(p.goals).toEqual([]);
    expect(p.baselinePRs).toEqual([]);
  });

  it('usa el peso y la meta de la persona', () => {
    const p = personalize(template, { ...base, marks: {} });
    expect(p.athlete.startWeightKg).toBe(70);
    expect(p.bodyweightCheckpoints.at(-1)?.kg).toBe(72);
    expect(p.targets.proteinGDay[0]).toBe(Math.round(70 * template.targets.proteinGPerKg[0]));
    expect(p.athlete.sport).toBe('Squash + fuerza');
  });

  it('no cambia la plantilla', () => {
    const copy = structuredClone(template);
    personalize(template, { ...base, marks: { bench_press: { kg: 50, reps: 5 } } });
    expect(template).toEqual(copy);
  });
});
