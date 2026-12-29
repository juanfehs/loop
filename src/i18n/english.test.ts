import { beforeAll, describe, expect, it, vi } from 'vitest';
import en from './en.json';
import type { Command } from '../domain/command';

/** Los módulos leen sus textos al cargarse: se cargan con el inglés ya puesto, como en la app. */
async function english() {
  vi.resetModules();
  (await import('./t')).setDictionary('en', en);
  const [command, estimate, dates] = await Promise.all([
    import('../domain/command'),
    import('../domain/estimate'),
    import('../domain/dates'),
  ]);
  return { command, estimate, dates };
}
let m: Awaited<ReturnType<typeof english>>;
beforeAll(async () => {
  m = await english();
});

describe('registrar en inglés', () => {
  const ask = (text: string) =>
    m.command.parseCommand(text, {
      bottleMl: 700,
      sports: ['Squash'],
      exercises: [{ id: 'back_squat', name: 'Back squat' }],
      isFood: (t) => m.estimate.estimateText(t).items.length > 0,
    });
  const cases: [string, Command | null][] = [
    ['600 ml of water', { do: 'agua', ml: 600 }],
    ['2 glasses of water', { do: 'agua', ml: 500 }],
    ['a liter and a half of water', { do: 'agua', ml: 1500 }],
    ['a bottle', { do: 'agua', ml: 700 }],
    ['30 g of protein', { do: 'proteina', g: 30 }],
    ['creatine', { do: 'creatina' }],
    ['I weigh 80.5 kg', { do: 'peso', kg: 80.5 }],
    ['slept 7 hours', { do: 'sueño', h: 7 }],
    ['7.5 hours of sleep', { do: 'sueño', h: 7.5 }],
    ['waist', { do: 'abrir', kind: 'cintura' }],
    ['body fat', { do: 'abrir', kind: 'grasa' }],
    ['squash', { do: 'abrir', kind: 'kickboxing' }],
    ['settings', { do: 'ir', to: '/ajustes', label: 'Settings' }],
    ['squat', { do: 'ir', to: '/guia/ejercicios/back_squat', label: 'Back squat' }],
    ['2 eggs with an arepa', { do: 'comida', text: '2 eggs with an arepa' }],
    ['no water', null],
    ['blah', null],
  ];
  it.each(cases)('%s', (text, want) => expect(ask(text)).toEqual(want));
  it('dice lo que va a anotar', () => {
    expect(m.command.commandLabel({ do: 'agua', ml: 600 })).toBe('Log 600 ml of water');
    expect(m.command.commandLabel({ do: 'peso', kg: 80.5 })).toBe('Log weight of 80.5 kg');
  });
});

describe('describir comida en inglés', () => {
  const eat = (text: string) => {
    const e = m.estimate.estimateText(text);
    return { items: e.items.map((x) => [x.key.replace('ref:', ''), x.qty]), unknown: e.unknown };
  };
  it.each<[string, [string, number][]]>([
    [
      '2 eggs and rice',
      [
        ['huevo', 2],
        ['arroz', 1],
      ],
    ],
    [
      'chicken breast with two potatoes and a salad',
      [
        ['pechuga', 1],
        ['papa', 2],
        ['ensalada', 1],
      ],
    ],
    ['half an avocado', [['aguacate', 0.5]]],
    [
      '3 slices of bread with peanut butter',
      [
        ['pan', 3],
        ['pmani', 1],
      ],
    ],
    ['200 g of rice', [['arroz', 1.25]]],
    ['a large coffee with milk', [['cafe_leche', 1.5]]],
    ['strawberries', [['fresa', 1]]],
    ['a scoop of protein', [['whey', 1]]],
  ])('%s', (text, items) => expect(eat(text)).toEqual({ items, unknown: [] }));
  it('avisa lo que no conoce', () => expect(eat('eggs and quinoa').unknown).toEqual(['quinoa']));
  it('las unidades, en inglés', () => {
    expect(m.estimate.qtyText(m.estimate.estimateText('3 eggs').items[0])).toBe('3 eggs');
  });
});

it('las fechas, en su orden', () => {
  expect(m.dates.formatDateLong('2027-02-15')).toBe('February 15, 2027');
  expect(m.dates.formatDayShort('2027-02-15')).toBe('Monday, Feb 15');
  expect(m.dates.WEEKDAYS_SHORT.join('')).toBe('MTWTFSS');
});
