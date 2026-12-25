import { describe, expect, it } from 'vitest';
import {
  isExpired,
  outcomeOf,
  pausedRaises,
  PAUSE_MS,
  rollbackDraft,
  type FollowSet,
  type PastSuggestion,
} from './followup';

const s = (p: Partial<PastSuggestion> = {}): PastSuggestion => ({
  kind: 'accessory',
  status: 'aceptada',
  exerciseId: 'curl',
  week: 3,
  createdAt: 90,
  resolvedAt: 100,
  adjustment: { exerciseId: 'curl', fromWeek: 3, absoluteKg: 12.5 },
  ...p,
});
const set = (p: Partial<FollowSet> = {}): FollowSet => ({
  sessionId: 1,
  date: '2027-02-01',
  week: 3,
  exerciseId: 'curl',
  role: 'straight',
  reps: 10,
  kg: 12.5,
  rir: 1,
  targetReps: 10,
  targetRir: [1, 1],
  ts: 200,
  ...p,
});

describe('cómo salió una sugerencia', () => {
  it('sin una sesión después no se sabe', () => {
    expect(outcomeOf(s(), [])).toBeNull();
    expect(outcomeOf(s(), [set({ ts: 50 })])).toBeNull();
    expect(outcomeOf(s(), [set({ week: 2 })])).toBeNull();
    expect(outcomeOf(s(), [set({ exerciseId: 'otro' })])).toBeNull();
    expect(outcomeOf(s({ status: 'ignorada' }), [set()])).toBeNull();
  });

  it('salió si completaste más de la mitad con esa carga', () => {
    expect(outcomeOf(s(), [set(), set({ ts: 201 }), set({ ts: 202, reps: 9 })])).toMatchObject({
      result: 'salio',
      done: 2,
      total: 3,
      kg: 12.5,
    });
    expect(outcomeOf(s(), [set(), set({ ts: 201, reps: 7 })])!.result).toBe('falto');
    expect(outcomeOf(s(), [set({ rir: 0 })])!.result).toBe('falto');
    expect(outcomeOf(s(), [set({ rir: 0, targetRir: [0, 1] })])!.result).toBe('salio');
    // Bajar a mitad del ejercicio también cuenta como que no salió.
    expect(outcomeOf(s(), [set(), set({ ts: 201, kg: 10 }), set({ ts: 202, kg: 10 })])!.result).toBe('falto');
  });

  it('con otra carga no se juzga, y solo mira la primera sesión', () => {
    expect(outcomeOf(s(), [set({ kg: 10 })])).toMatchObject({ result: 'otra', kg: 10 });
    expect(outcomeOf(s(), [set({ reps: 5 }), set({ sessionId: 2, ts: 900, week: 4 })])!.result).toBe('falto');
  });

  it('una subida de un básico se compara con la carga que pedía el plan ese día', () => {
    const inc = s({
      kind: 'increase',
      adjustment: { exerciseId: 'curl', fromWeek: 3, toWeek: 3, deltaKg: 2.5, role: 'top' },
    });
    const top = { role: 'top' as const, targetKg: 90, targetReps: 3 };
    // 90.7 kg son las 200 lb que se pueden armar para 90.
    expect(
      outcomeOf(inc, [set({ ...top, kg: 90.7, reps: 3 }), set({ role: 'backoff', reps: 1 })])!.result,
    ).toBe('salio');
    expect(outcomeOf(inc, [set({ ...top, kg: 85, reps: 3 })])!.result).toBe('otra');
    expect(outcomeOf(inc, [set({ ...top, week: 4 })])).toBeNull();
  });
});

describe('dejar de insistir', () => {
  const no = (t: number, p: Partial<PastSuggestion> = {}) => s({ status: 'ignorada', resolvedAt: t, ...p });
  it('dos "no" seguidos a subir pausan 4 semanas, uno solo no', () => {
    expect(pausedRaises([no(1000)], 2000).size).toBe(0);
    expect(pausedRaises([no(1000), no(2000)], 3000).get('curl')).toBe(2000 + PAUSE_MS);
    expect(pausedRaises([no(1000), no(2000)], 2001 + PAUSE_MS).size).toBe(0);
  });
  it('un sí en medio, reactivarlo, otro ejercicio u otra clase de sugerencia no pausan', () => {
    expect(pausedRaises([no(1000), s({ resolvedAt: 2000 })], 3000).size).toBe(0);
    expect(pausedRaises([no(1000), no(2000)], 3000, { curl: 2500 }).size).toBe(0);
    // Tras reactivarlo hacen falta otros dos "no".
    expect(pausedRaises([no(1000), no(2000), no(3000)], 3500, { curl: 2500 }).size).toBe(0);
    expect(pausedRaises([no(1000), no(2000, { exerciseId: 'otro' })], 3000).size).toBe(0);
    expect(pausedRaises([no(1000, { kind: 'repeat' }), no(2000, { kind: 'decrease' })], 3000).size).toBe(0);
  });
});

describe('lo que ya no aplica y lo que no salió', () => {
  it('una sugerencia sin responder caduca cuando pasa su semana', () => {
    const one = s({
      status: 'pendiente',
      week: 5,
      adjustment: { exerciseId: 'curl', fromWeek: 5, toWeek: 5, deltaKg: 2.5 },
    });
    expect(isExpired(one, 5)).toBe(false);
    expect(isExpired(one, 6)).toBe(true);
    expect(isExpired(one, undefined)).toBe(false);
    // Sin fecha de fin sigue sirviendo.
    expect(isExpired(s({ status: 'pendiente' }), 9)).toBe(false);
    expect(isExpired(s({ status: 'pendiente', adjustment: undefined, week: 4 }), 5)).toBe(true);
  });

  it('un accesorio que no salió propone volver a la carga de antes', () => {
    const o = outcomeOf(s(), [set({ reps: 6 }), set({ ts: 201, reps: 5 })])!;
    expect(rollbackDraft(s(), o, 'Curl', 11, 4)).toMatchObject({
      kind: 'decrease',
      week: 4,
      text: 'Curl: vuelve a 11 kg y completa el rango antes de subir',
      adjustment: { absoluteKg: 11, fromWeek: 4 },
    });
    expect(rollbackDraft(s(), o, 'Curl', undefined, 4)!.adjustment!.absoluteKg).toBe(10);
    expect(rollbackDraft(s(), { ...o, result: 'salio' }, 'Curl', 10, 4)).toBeNull();
    expect(rollbackDraft(s({ kind: 'increase' }), o, 'Curl', 10, 4)).toBeNull();
  });
});
