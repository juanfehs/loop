import type { DayId } from '../../data/programSchema';
import type { DayPlan, WeekSlot } from '../../domain/calendar';
import type { CoachResult } from '../../domain/coach';
import type { DayKey } from '../../domain/dates';

/** Lo único que Hoy propone hacer. `calm`: hoy no toca nada, así que el botón no va en naranja. */
export type NextStep = { label: string; calm?: boolean } & (
  | { kind: 'link'; to: string }
  /** Abre el registro de la clase del otro deporte. */
  | { kind: 'quick' }
  /** Abre la hoja para elegir entreno. */
  | { kind: 'options' }
);

export interface NextStepInput {
  today: DayKey;
  planKind: DayPlan['kind'];
  where: 'gym' | 'sin-equipo';
  slots: WeekSlot[];
  coach?: CoachResult;
  /** undefined mientras carga. */
  seSlots?: WeekSlot[];
  /** Sesión del ciclo 1 que cae hoy. */
  c1?: { day: DayId; openId?: number; doneId?: number };
  /** Nombre del otro deporte en minúscula; vacío si no practica otro. */
  sport: string;
  sportDone: boolean;
  minutes: (week: number, day: DayId, sinEquipo: boolean) => number;
}

/** Elige el botón de Hoy. Una sesión empezada siempre va primero. */
export function nextStep(o: NextStepInput): NextStep {
  const open = o.slots.find((s) => s.openId);
  if (open && o.where === 'gym')
    return { kind: 'link', to: `/entreno/${open.openId}`, label: `Continuar Día ${open.day}` };

  const sportToday = o.planKind === 'kickboxing' && o.sport && !o.sportDone;

  if (o.where === 'sin-equipo') {
    const slots = o.seSlots ?? [];
    const going = slots.find((s) => s.openId);
    if (going)
      return { kind: 'link', to: `/entreno/${going.openId}`, label: `Continuar Día ${going.day} sin equipo` };
    const next = slots.find((s) => !s.doneId);
    if (next && !slots.some((s) => s.doneDate === o.today))
      return {
        kind: 'link',
        to: `/entreno/sin-equipo/${next.day}`,
        label: `Empezar Día ${next.day} sin equipo, ${o.minutes(next.week, next.day, true)} min`,
      };
    if (!sportToday) return { kind: 'options', label: 'Entrenar de todas formas', calm: true };
  }

  if (o.where === 'gym' && o.planKind !== 'gym' && o.c1) {
    if (o.c1.openId)
      return { kind: 'link', to: `/entreno/${o.c1.openId}`, label: `Continuar Día ${o.c1.day}` };
    if (o.c1.doneId)
      return { kind: 'link', to: `/entreno/${o.c1.doneId}`, label: 'Ver el resumen de hoy', calm: true };
    return { kind: 'link', to: '/entreno/hoy', label: `Empezar Día ${o.c1.day}` };
  }

  const slot = o.coach?.slot;
  if (o.where === 'gym' && slot && (o.coach!.verdict === 'entrena' || o.coach!.verdict === 'suave'))
    return {
      kind: 'link',
      to: slot.date === o.today ? '/entreno/hoy' : `/entreno/hacer/${slot.week}/${slot.day}`,
      label: `Empezar Día ${slot.day}, ${o.minutes(slot.week, slot.day, false)} min`,
    };

  if (sportToday) return { kind: 'quick', label: `Registrar la clase de ${o.sport}` };
  if (o.planKind === 'preseason') return { kind: 'options', label: 'Elegir entreno' };
  return { kind: 'options', label: 'Entrenar de todas formas', calm: true };
}
