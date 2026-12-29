import { addDays, type DayKey } from './dates';
import { isOf, type Sport } from './sports';
import { diffOfMeans, discoveries } from './stats';

/**
 * Qué te ayuda y qué te frena: compara tus días con y sin cada cosa. Solo llama "claro" a lo que se
 * sostiene después de contar que se miran varias cosas a la vez. Es una asociación, no una causa.
 */

/** Lo que se sabe de un día. Lo que no se registró queda sin definir: nunca cuenta como "no". */
export interface DayFacts {
  sleepH?: number;
  /** Hora de acostarte, en minutos desde el mediodía. */
  bed?: number;
  kick: boolean;
  /** Qué deportes hiciste ese día; "" es el principal. */
  sports?: string[];
  hardSparring: boolean;
  proteinOk?: boolean;
  waterOk?: boolean;
  /** Cómo amaneciste (0-100): dolor, estrés y ganas del check-in completo, sin el sueño. */
  body?: number;
  /** Fuerza en los básicos contra lo planeado (1 = igual al plan). */
  strength?: number;
}

export type Outcome = 'cuerpo' | 'fuerza';

export interface Impact {
  id: string;
  outcome: Outcome;
  label: string;
  status: 'claro' | 'sin-patron' | 'faltan';
  nYes: number;
  nNo: number;
  /** Diferencia (con − sin): puntos para el cuerpo, % para la fuerza. */
  effect?: { value: number; lo: number; hi: number };
}

/** Días de cada tipo que hacen falta, en los últimos 90. */
export const MIN_GROUP = 5;
export const IMPACT_DAYS = 90;
/** Por debajo de esto no vale la pena mencionarlo aunque sea consistente. */
const SMALLEST: Record<Outcome, number> = { cuerpo: 3, fuerza: 1 };

export const OUTCOME_LABEL: Record<Outcome, string> = {
  cuerpo: 'Cómo amaneces',
  fuerza: 'Tu fuerza',
};

/** Dolor, estrés y ganas en 0-100. Sin el sueño ni el sparring, que son lo que se quiere comparar. */
export function bodyScore(a: { soreness: number; stress: number; motivation: number }) {
  return (((5 - a.soreness) / 4) * 20 + ((5 - a.stress) / 4) * 15 + ((a.motivation - 1) / 4) * 15) * 2;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

export function impacts(
  days: Map<DayKey, DayFacts>,
  today: DayKey,
  o: { sleepTarget: number; sport: string; sports?: Sport[] },
): Impact[] {
  const from = addDays(today, -IMPACT_DAYS + 1);
  const inside = [...days].filter(([d]) => d >= from && d <= today);
  const beds = inside.flatMap(([, f]) => (f.bed === undefined ? [] : [f.bed]));
  const usualBed = beds.length ? median(beds) : 0;
  const before = (d: DayKey) => days.get(addDays(d, -1));
  const sleep = {
    id: 'sueno',
    label: `Dormir ${o.sleepTarget} h o más`,
    of: (_: DayKey, f: DayFacts) => (f.sleepH === undefined ? undefined : f.sleepH >= o.sleepTarget),
  };
  const bed = {
    id: 'hora',
    label: 'Acostarte a tu hora de siempre (±30 min)',
    of: (_: DayKey, f: DayFacts) => (f.bed === undefined ? undefined : Math.abs(f.bed - usualBed) <= 30),
  };
  // Con varios deportes, cada uno por su lado: no cansan igual.
  const kick =
    o.sports && o.sports.length > 1
      ? o.sports.map((s) => ({
          id: s.tag ? `deporte:${s.lower}` : 'deporte',
          label: `${s.name} el día antes`,
          of: (d: DayKey) => !!before(d)?.sports?.some((x) => isOf(s, x || undefined)),
        }))
      : [
          {
            id: 'deporte',
            label: `${o.sport} el día antes`,
            of: (d: DayKey) => !!before(d)?.kick,
          },
        ];
  const spar = {
    id: 'sparring',
    label: 'Sparring fuerte el día antes',
    of: (d: DayKey) => !!before(d)?.hardSparring,
  };
  const protein = {
    id: 'proteina',
    label: 'Cubrir la proteína el día antes',
    of: (d: DayKey) => before(d)?.proteinOk,
  };
  const water = {
    id: 'agua',
    label: 'Llegar a tu meta de agua el día antes',
    of: (d: DayKey) => before(d)?.waterOk,
  };
  const plan: [Outcome, (typeof sleep)[]][] = [
    ['fuerza', [sleep, bed, ...kick, spar, protein]],
    ['cuerpo', [sleep, bed, ...kick, spar, protein, water]],
  ];
  const rows = plan.flatMap(([outcome, factors]) =>
    factors.map((x) => {
      const yes: number[] = [];
      const no: number[] = [];
      for (const [d, f] of inside) {
        const y = outcome === 'cuerpo' ? f.body : f.strength === undefined ? undefined : f.strength * 100;
        const has = x.of(d, f);
        if (y === undefined || has === undefined) continue;
        (has ? yes : no).push(y);
      }
      const est = yes.length >= MIN_GROUP && no.length >= MIN_GROUP ? diffOfMeans(yes, no) : null;
      return { id: x.id, label: x.label, outcome, nYes: yes.length, nNo: no.length, est };
    }),
  );
  const tested = rows.filter((r) => r.est);
  const real = discoveries(tested.map((r) => r.est!.p));
  return rows
    .filter((r) => r.nYes + r.nNo > 0)
    .map(({ est, ...r }) => {
      if (!est) return { ...r, status: 'faltan' };
      const clear =
        real[tested.findIndex((t) => t.est === est)] && Math.abs(est.value) >= SMALLEST[r.outcome];
      return {
        ...r,
        status: clear ? 'claro' : 'sin-patron',
        effect: { value: est.value, lo: est.lo, hi: est.hi },
      };
    });
}

/** Un efecto claro, si lo hay. */
export const impactOf = (xs: Impact[], id: string, outcome: Outcome) =>
  xs.find((x) => x.id === id && x.outcome === outcome && x.status === 'claro' && x.effect);
