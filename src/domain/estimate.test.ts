import { describe, expect, it } from 'vitest';
import { estimateText, proteinIdeas, qtyText, searchFoods, summarize } from './estimate';
import { FOOD_REFS, perUnit } from './foodref';

const keys = (t: string) => estimateText(t).items.map((i) => `${i.key.split(':')[1]}×${i.qty}`);

describe('estimar un plato descrito con palabras', () => {
  it('reconoce alimentos, cantidades y conectores', () => {
    expect(keys('3 huevos con arepa y queso')).toEqual(['huevo×3', 'arepa×1', 'queso×1']);
    expect(keys('Almuerzo: sopa, arroz, fríjoles, carne y ensalada')).toEqual([
      'sopa×1',
      'arroz×1',
      'frijol×1',
      'res×1',
      'ensalada×1',
    ]);
    expect(keys('un par de huevos y media arepa')).toEqual(['huevo×2', 'arepa×0.5']);
    expect(keys('2 tazas de arroz, 1/2 de lentejas')).toEqual(['arroz×2', 'lenteja×0.5']);
  });

  it('los platos compuestos ganan sobre sus partes', () => {
    expect(keys('arroz con pollo y una gaseosa')).toEqual(['arroz_pollo×1', 'gaseosa×1']);
    expect(keys('café con leche y pandebono')).toEqual(['cafe_leche×1', 'pandebono×1']);
    expect(keys('bandeja paisa')).toEqual(['bandeja×1']);
    expect(keys('huevos pericos con arepa')).toEqual(['perico×1', 'arepa×1']);
  });

  it('gramos y tamaños cambian la cantidad', () => {
    const e = estimateText('200 g de pechuga');
    expect(e.items[0].qty).toBeCloseTo(200 / 120, 2);
    expect(e.proteinG).toBe(62);
    expect(estimateText('pechuga de 150 g').items[0].qty).toBeCloseTo(1.25, 2);
    expect(keys('arroz grande')).toEqual(['arroz×1.5']);
    expect(keys('2 tajadas de queso')).toEqual(['queso×2']);
    expect(keys('arroz con tajadas')).toEqual(['arroz×1', 'maduro×1']);
  });

  it('dice lo que no reconoció, sin quejarse de conectores ni sazón', () => {
    const e = estimateText('pollo sudado con quinua y salsa de la casa');
    expect(e.items.map((i) => i.key)).toEqual(['ref:presa']);
    expect(e.unknown).toEqual(['quinua', 'casa']);
  });

  it('el rango es más ancho en platos compuestos y tus alimentos van primero', () => {
    const own = estimateText('batido de proteína', [
      { id: 7, name: 'Batido de proteína', portion: '1 vaso', proteinG: 31, kcal: 210 },
    ]);
    expect(own.items[0].key).toBe('tuyo:7');
    expect(own.proteinG).toBe(31);
    expect(own.range).toEqual([28, 34]);
    const mix = estimateText('ajiaco');
    expect(mix.range[0]).toBeLessThan(mix.proteinG * 0.7);
  });

  it('valores de referencia con sentido (por unidad)', () => {
    const p = (id: string) => Math.round(perUnit(FOOD_REFS.find((f) => f.id === id)!).p * 10) / 10;
    expect(p('huevo')).toBe(6.3);
    expect(p('pechuga')).toBe(37.2);
    expect(p('arroz')).toBe(4.3);
    expect(p('frijol')).toBe(15.2);
    expect(p('ajiaco')).toBe(35.2);
    for (const f of FOOD_REFS) {
      expect(f.g, f.id).toBeGreaterThan(0);
      expect(f.per100[0], f.id).toBeLessThanOrEqual(100);
      expect(f.per100[1], f.id).toBeGreaterThanOrEqual(0);
    }
  });

  it('recalcula al cambiar cantidades, busca y sugiere', () => {
    const e = estimateText('2 huevos');
    const half = summarize([{ ...e.items[0], qty: 4 }]);
    expect(half.proteinG).toBe(25);
    expect(qtyText({ qty: 0.5, unit: ['taza', 'tazas'] })).toBe('½ taza');
    expect(qtyText({ qty: 3, unit: ['huevo', 'huevos'] })).toBe('3 huevos');
    expect(qtyText({ qty: 3.5, unit: ['huevo', 'huevos'] })).toBe('3½ huevos');
    expect(qtyText({ qty: 1.75, unit: ['taza', 'tazas'] })).toBe('1,75 tazas');
    expect(searchFoods('atu').map((x) => x.key)).toContain('ref:atun');
    const ideas = proteinIdeas(30);
    expect(ideas.length).toBeGreaterThan(0);
    expect(ideas.every((x) => x.p >= 21)).toBe(true);
    expect(proteinIdeas(3)).toEqual([]);
  });
});
