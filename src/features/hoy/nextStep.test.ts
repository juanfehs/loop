import { describe, expect, it } from 'vitest';
import type { WeekSlot } from '../../domain/calendar';
import { nextStep, type NextStepInput } from './nextStep';

const today = '2027-02-15';
const slot = (day: 'A' | 'B' | 'C', o: Partial<WeekSlot> = {}): WeekSlot => ({
  date: day === 'A' ? today : '2027-02-17',
  week: 5,
  day,
  repeat: false,
  ...o,
});
const base: NextStepInput = {
  today,
  planKind: 'gym',
  where: 'gym',
  slots: [slot('A'), slot('B'), slot('C')],
  coach: { verdict: 'entrena', title: '', slot: slot('A'), advice: [] },
  seSlots: [slot('A', { week: 1 }), slot('B', { week: 1 })],
  sport: 'kickboxing',
  sportDone: false,
  minutes: () => 60,
};
const rest = { verdict: 'descansa', title: '', slot: slot('B'), advice: [] } as const;

describe('el botón de Hoy', () => {
  it('empieza la sesión que toca, o la que propone el plan de otro día', () => {
    expect(nextStep(base)).toEqual({ kind: 'link', to: '/entreno/hoy', label: 'Empezar Día A, 60 min' });
    expect(nextStep({ ...base, coach: { ...base.coach!, slot: slot('B') } })).toMatchObject({
      to: '/entreno/hacer/5/B',
    });
  });

  it('una sesión empezada va primero, aunque hoy toque otra cosa', () => {
    const slots = [slot('A'), slot('B'), slot('C', { openId: 9 })];
    expect(nextStep({ ...base, slots, planKind: 'kickboxing' })).toMatchObject({
      to: '/entreno/9',
      label: 'Continuar Día C',
    });
  });

  it('en un día de descanso no empuja a entrenar', () => {
    expect(nextStep({ ...base, planKind: 'rest', coach: { ...rest, advice: [] } })).toMatchObject({
      kind: 'options',
      calm: true,
    });
  });

  it('el día del otro deporte ofrece registrar la clase hasta que la registras', () => {
    const o = { ...base, planKind: 'kickboxing' as const, coach: { ...rest, advice: [] } };
    expect(nextStep(o)).toEqual({ kind: 'quick', label: 'Registrar la clase de kickboxing' });
    expect(nextStep({ ...o, sportDone: true })).toMatchObject({ kind: 'options', calm: true });
    expect(nextStep({ ...o, sport: '' })).toMatchObject({ kind: 'options' });
  });

  it('sin equipo: la siguiente, la empezada o nada si ya entrenaste hoy', () => {
    const o = { ...base, where: 'sin-equipo' as const, planKind: 'preseason' as const };
    expect(nextStep(o)).toMatchObject({ to: '/entreno/sin-equipo/A' });
    expect(nextStep({ ...o, seSlots: [slot('A', { openId: 4 })] })).toMatchObject({ to: '/entreno/4' });
    expect(nextStep({ ...o, seSlots: [slot('A', { doneId: 4, doneDate: today }), slot('B')] })).toMatchObject(
      {
        calm: true,
      },
    );
  });

  it('antes del ciclo deja elegir, y el día del ciclo 1 lo abre', () => {
    const pre = { ...base, planKind: 'preseason' as const, slots: [], coach: undefined };
    expect(nextStep(pre)).toEqual({ kind: 'options', label: 'Elegir entreno' });
    expect(nextStep({ ...pre, c1: { day: 'C' } })).toMatchObject({ to: '/entreno/hoy' });
    expect(nextStep({ ...pre, c1: { day: 'C', openId: 3 } })).toMatchObject({ to: '/entreno/3' });
    expect(nextStep({ ...pre, c1: { day: 'C', doneId: 3 } })).toMatchObject({ calm: true });
  });
});
