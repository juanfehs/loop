import type { ScheduleEntry } from './calendar';
import type { DayKey } from './dates';

/**
 * Los deportes de la persona además de las pesas. El primero es el principal: sus registros y sus días no
 * llevan nombre (así estaban antes de poder tener varios); los demás lo llevan.
 */
export type SportKind = 'combate' | 'raqueta' | 'otro';

export interface Sport {
  name: string;
  lower: string;
  kind: SportKind;
  /** El dibujo que lo acompaña. */
  icon: 'glove' | 'racket' | 'pulse';
  /** Cómo se guarda: vacío en el principal. */
  tag?: string;
}

interface Named {
  sportName?: string;
  moreSports?: string[];
}

const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const COMBAT =
  /box|kick|muay|mma|jiu|jitsu|bjj|judo|karate|taek|lucha|wrestl|grappl|sambo|krav|capoeira|marcial|martial|combat|defen[sc]|esgrim|fenc/;
const RACKET =
  /squash|squach|tenis|tennis|padel|paddle|badminton|ping.?pong|raquet|racquet|racket|pickle|fronton/;
const ICONS = { combate: 'glove', raqueta: 'racket', otro: 'pulse' } as const;

export function sportKind(name: string): SportKind {
  const n = plain(name);
  return COMBAT.test(n) ? 'combate' : RACKET.test(n) ? 'raqueta' : 'otro';
}

export const sameSport = (a: string, b: string) => plain(a.trim()) === plain(b.trim());

const make = (name: string, tag?: string): Sport => {
  const kind = sportKind(name);
  return { name, lower: name.toLowerCase(), kind, icon: ICONS[kind], ...(tag ? { tag } : {}) };
};

/** Tus deportes, el principal primero. Vacío = solo fuerza. */
export function sportsOf(s: Named | undefined): Sport[] {
  const main = (s?.sportName ?? 'Kickboxing').trim();
  if (!main) return [];
  const out = [make(main)];
  for (const raw of s?.moreSports ?? []) {
    const n = raw.trim();
    if (n && !out.some((x) => sameSport(x.name, n))) out.push(make(n, n));
  }
  return out;
}

/** De qué deporte es un registro o un día. Uno que ya quitaste de la lista conserva su nombre. */
export function sportBy(sports: Sport[], tag?: string): Sport {
  if (!tag) return sports[0] ?? make('Otro deporte');
  return sports.find((x) => sameSport(x.name, tag)) ?? make(tag, tag);
}

/** ¿Este registro es de este deporte? */
export const isOf = (sport: Sport, tag?: string) =>
  tag ? sameSport(sport.name, tag) : sport.tag === undefined;

/** "Kickboxing y squash". */
export function sportsText(sports: Sport[]): string {
  const n = sports.map((x, i) => (i ? x.lower : x.name));
  return n.length < 2 ? (n[0] ?? '') : `${n.slice(0, -1).join(', ')} y ${n[n.length - 1]}`;
}

/** La semana tipo sin los días de un deporte que ya no está en tu lista: pasan a descanso. */
export function onlyMySports(schedule: ScheduleEntry[], sports: Sport[]): ScheduleEntry[] {
  return schedule.map((e) =>
    e.type === 'kickboxing' && !sports.some((x) => isOf(x, e.sport))
      ? { weekday: e.weekday, type: 'rest' }
      : e,
  );
}

/** Días por semana de cada deporte. El principal puede empezar más adelante (`from`). */
export function sportDays(schedule: ScheduleEntry[], today: DayKey, from?: DayKey, sport?: Sport): number {
  return schedule.filter(
    (e) =>
      e.type === 'kickboxing' && (!sport || isOf(sport, e.sport)) && (!!e.sport || !from || from <= today),
  ).length;
}
