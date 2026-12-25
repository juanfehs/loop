import { usePlanName } from '../../app/planName';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useSinEquipoProgram } from '../../app/context';
import { db } from '../../data/db';
import { cycleOf, SE } from '../../data/sources';
import { SE_WEEKS, sinEquipoSlots } from '../../data/sinEquipo';
import type { WeekSlot } from '../../domain/calendar';
import type { DayKey } from '../../domain/dates';
import { Info } from '../../ui/ui';
import { GymCard } from './TrainCards';

export type Where = 'gym' | 'sin-equipo';

const WHERE_KEY = 'loop.donde';

/**
 * Dónde entrenas hoy. Sin elegir nada: sin equipo cuando el plan no tiene gimnasio (entre ciclos,
 * semana pausada o ciclo terminado) y gimnasio en el ciclo. Lo que elijas vale solo por hoy y se
 * guarda en este dispositivo.
 */
export function useWhere(today: DayKey, fallback: Where): [Where, (w: Where) => void] {
  const [, bump] = useState(0);
  let stored: Where | undefined;
  try {
    const x = JSON.parse(localStorage.getItem(WHERE_KEY) ?? 'null') as { date?: string; v?: Where } | null;
    if (x?.date === today && (x.v === 'gym' || x.v === 'sin-equipo')) stored = x.v;
  } catch {
    /* sin almacenamiento: se usa lo de siempre */
  }
  const set = (v: Where) => {
    try {
      localStorage.setItem(WHERE_KEY, JSON.stringify({ date: today, v }));
    } catch {
      /* sin almacenamiento */
    }
    bump((n) => n + 1);
  };
  return [stored ?? fallback, set];
}

/** A, B y C de esta semana del bloque sin equipo (undefined mientras carga). */
export function useSinEquipoSlots(today: DayKey): WeekSlot[] | undefined {
  const sessions = useLiveQuery(() => db.sessions.filter((s) => cycleOf(s) === SE).toArray(), []);
  return useMemo(() => (sessions ? sinEquipoSlots(sessions, today) : undefined), [sessions, today]);
}

/** La tarjeta de entreno sin equipo para Hoy. */
export function SinEquipoCard({ today, gymDay }: { today: DayKey; gymDay: boolean }) {
  const program = useSinEquipoProgram();
  const slots = useSinEquipoSlots(today);
  const plan = usePlanName();
  const nav = useNavigate();
  if (!slots) return null;
  const week = slots[0].week;
  const wk = program.weeks.find((w) => w.week === week);
  return (
    <GymCard
      program={program}
      slots={slots}
      today={today}
      overheadMin={9}
      head={
        <div className="-my-2 flex items-center justify-between gap-2">
          <p className="eyebrow">
            Semana {week} de {SE_WEEKS} · {wk?.name}
          </p>
          <Info label="Entrenar sin equipo">
            <p>
              Donde estés: el piso, una silla o la cama y una mesa firme. Una mochila con botellas de agua te
              sirve de peso. Lleva cada serie cerca del fallo: con tu peso, ahí está el estímulo.
            </p>
            <p>
              ¿Poco tiempo? Haz solo las superseries (las filas con 3a/3b y 4a/4b): unos 20-25 min que
              mantienen lo ganado.
            </p>
            <p>
              {week === SE_WEEKS
                ? 'La semana 4 se repite hasta que vuelvas al gimnasio.'
                : 'Tres por semana, mejor con un día entre ellas.'}
            </p>
            {gymDay && (
              <p>
                ¿Toda la semana fuera?{' '}
                <Link to="/plan" className="underline">
                  Pausa la semana en Plan
                </Link>{' '}
                y {plan.the.toLowerCase()} te espera.
              </p>
            )}
          </Info>
        </div>
      }
      planNote="El día que puedas"
      onStart={(s) => nav(`/entreno/sin-equipo/${s.day}`)}
    />
  );
}
