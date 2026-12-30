import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CATALOG } from '../builder/catalog';
import { SE_EXERCISES } from '../data/sinEquipo';
import { COMMON } from '../features/registro/AddSport';
import { exerciseImpact } from './exerciseImpact';
import { sportImpact } from './sportLoad';
import { newSport } from './sports';
import { impactLevel, ranked, STUDIES, type Impact } from './studies';
import { MUSCLES } from './training';

interface Ex {
  id: string;
  muscles: Record<string, number>;
}
const template = JSON.parse(readFileSync('public/programa_plantilla.json', 'utf8')) as {
  exercises: Record<string, Ex>;
};
const all: Ex[] = [...CATALOG, ...Object.values(template.exercises), ...Object.values(SE_EXERCISES)];

function sound(x: Impact, name: string) {
  const rows = ranked(x.load);
  expect(rows.length, name).toBeGreaterThan(0);
  for (const [m, w] of rows) {
    expect(MUSCLES, name).toContain(m);
    expect(w, name).toBeLessThanOrEqual(1);
  }
  for (const id of x.studies) expect(STUDIES[id], id).toBeDefined();
  // Una frase con números siempre lleva su estudio.
  expect(!!x.text, name).toBe(x.studies.length > 0);
}

describe('impacto por músculo', () => {
  it('todo ejercicio que cuenta series tiene su impacto, con sus músculos directos arriba', () => {
    for (const e of all) {
      const x = exerciseImpact(e);
      const direct = Object.entries(e.muscles).filter(([, w]) => w === 1);
      if (!x) {
        expect(direct, e.id).toEqual([]);
        continue;
      }
      sound(x, e.id);
      for (const [m] of direct) expect(x.load[m] ?? 0, `${e.id}: ${m}`).toBeGreaterThanOrEqual(0.5);
    }
  });

  it('cada movimiento cae en su familia', () => {
    const top = (id: string) => ranked(exerciseImpact({ id, muscles: {} })!.load)[0][0];
    expect(top('romanian_deadlift')).toBe('isquios');
    expect(top('single_leg_rdl')).toBe('isquios');
    expect(top('deadlift')).toBe('espalda');
    expect(top('hip_thrust')).toBe('gluteos');
    expect(top('se_diamond_pushup')).toBe('triceps');
    expect(top('seated_leg_curl')).toBe('isquios');
    expect(top('hammer_curl')).toBe('biceps');
    expect(top('db_overhead_ext')).toBe('triceps');
    expect(top('hanging_leg_raise')).toBe('core');
    expect(top('hang_power_clean')).toBe('cuadriceps');
    expect(top('chest_supported_row')).toBe('espalda');
    expect(exerciseImpact({ id: 'mob_hips', muscles: {} })).toBeNull();
  });

  it('uno propio usa los músculos que la persona eligió, sin estudios', () => {
    const own = { id: 'mia-row-press', muscles: { pecho: 1, triceps: 0.5 } };
    expect(exerciseImpact(own)).toEqual({ load: own.muscles, studies: [] });
    expect(exerciseImpact({ id: 'mia-x', muscles: {} })).toBeNull();
  });

  it('los deportes comunes tienen todos un estudio detrás; lo que no se conoce no se adivina', () => {
    for (const n of COMMON) {
      const x = sportImpact(newSport(n));
      expect(x, n).not.toBeNull();
      sound(x!, n);
      expect(x!.studies.length, n).toBeGreaterThan(0);
    }
    expect(sportImpact(newSport('Ajedrez'))).toBeNull();
    expect(sportImpact(newSport('Baile'))!.studies).toEqual([]);
  });

  it('alto, medio y bajo', () => {
    expect([1, 0.75, 0.5, 0.25].map(impactLevel)).toEqual(['alto', 'alto', 'medio', 'bajo']);
  });
});
