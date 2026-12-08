import { beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { programSchema } from './programSchema';
import { db } from './db';
import { ensureMealTemplates, logFood, setFoodKcal, startSession, uniqueFoods } from './repo';

const program = programSchema.parse(
  JSON.parse(readFileSync(new URL('../../public/programa_macrociclo2.json', import.meta.url), 'utf8')),
);

beforeEach(async () => {
  await db.foods.clear();
  await db.foodEntries.clear();
  await db.sessions.clear();
});

describe('plantillas de comida', () => {
  it('dos siembras a la vez no duplican la biblioteca', async () => {
    await Promise.all([ensureMealTemplates(program), ensureMealTemplates(program)]);
    expect(await db.foods.count()).toBe(program.mealTemplates.length);
  });

  it('uniqueFoods oculta plantillas repetidas sin tocar las comidas propias', () => {
    const foods = [
      { id: 1, source: 'plantilla', templateId: 'desayuno', name: 'Desayuno' },
      { id: 2, source: 'propio', name: 'Arepa' },
      { id: 3, source: 'plantilla', templateId: 'desayuno', name: 'Desayuno' },
      { id: 4, source: 'propio', name: 'Arepa' },
    ];
    expect(uniqueFoods(foods).map((f) => f.id)).toEqual([1, 2, 4]);
  });
});

describe('kcal de una comida', () => {
  it('setFoodKcal solo completa los registros que no tenían kcal', async () => {
    const id = await db.foods.add({
      name: 'Almuerzo',
      portion: '1 plato',
      proteinG: 45,
      source: 'propio',
      createdAt: 1,
    });
    await logFood('2026-12-05', id, 1);
    await logFood('2026-12-06', id, 0.5);
    const kept = await db.foodEntries.add({
      date: '2026-12-04',
      ts: 1,
      foodId: id,
      text: 'Almuerzo',
      qty: 1,
      proteinG: 45,
      kcal: 700,
    });
    expect(await setFoodKcal(id, 820)).toBe(2);
    const entries = await db.foodEntries.orderBy('date').toArray();
    expect(entries.map((e) => e.kcal)).toEqual([700, 820, 410]);
    expect((await db.foodEntries.get(kept))?.kcal).toBe(700);
    expect((await db.foods.get(id))?.kcal).toBe(820);
  });
});

describe('empezar una sesión', () => {
  it('dos llamadas a la vez crean una sola sesión', async () => {
    const [a, b] = await Promise.all([
      startSession('2026-12-08', 1, 'B'),
      startSession('2026-12-08', 1, 'B'),
    ]);
    expect(a).toBe(b);
    expect(await db.sessions.where('date').equals('2026-12-08').count()).toBe(1);
  });
});
