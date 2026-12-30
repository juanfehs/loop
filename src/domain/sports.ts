import { isEnglish } from '../i18n/t';
import type { ScheduleEntry } from './calendar';
import type { DayKey } from './dates';

/**
 * Los deportes de la persona además de las pesas. El primero es el principal: sus registros y sus días no
 * llevan nombre (así estaban antes de poder tener varios); los demás lo llevan.
 */
export type SportKind = 'combate' | 'raqueta' | 'otro';

/** Rondas en combate, juegos en raqueta, marcador en equipo, distancia al correr, rodar o nadar. */
export type SportDetail = 'rondas' | 'juegos' | 'marcador' | 'km' | 'm' | null;

export interface Sport {
  name: string;
  lower: string;
  kind: SportKind;
  /** Qué se puede anotar de él, además del tiempo y el esfuerzo. */
  detail: SportDetail;
  /** El dibujo que lo acompaña. */
  icon: 'glove' | 'racket' | 'ball' | 'run' | 'bike' | 'waves' | 'pulse';
  /** Cómo se guarda: vacío en el principal. */
  tag?: string;
}

interface Named {
  sportName?: string;
  moreSports?: string[];
}

export const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const COMBAT =
  /box|kick|muay|mma|jiu|jitsu|bjj|judo|karate|taek|lucha|wrestl|grappl|sambo|krav|capoeira|marcial|martial|combat|defen[sc]|esgrim|fenc/;
const RACKET =
  /squash|squach|tenis|tennis|padel|paddle|badminton|ping.?pong|raquet|racquet|racket|pickle|fronton/;
const TEAM =
  /futbol|football|soccer|futsal|balonc|basket|basquet|vole[yi]|volley|rugby|hand ?ball|balonmano|hockey|beisbol|baseball|soft ?bol|softball|ultimate/;
const BIKE = /bici|bike|cicl|cycl|mtb|spinning/;
const FOOT = /corr(er|ida|iendo)|\brun|trot|jogg|marat|trail|camin|walk|hik|senderis|trek/;
const SWIM = /natac|nadar|swim/;
const GLIDE = /patin|skat|\bremo|\brow|esqui|\bski|kayak/;

export function sportKind(name: string): SportKind {
  const n = plain(name);
  return COMBAT.test(n) ? 'combate' : RACKET.test(n) ? 'raqueta' : 'otro';
}

export const sameSport = (a: string, b: string) => plain(a.trim()) === plain(b.trim());

function look(name: string, kind: SportKind): Pick<Sport, 'icon' | 'detail'> {
  if (kind === 'combate') return { icon: 'glove', detail: 'rondas' };
  if (kind === 'raqueta') return { icon: 'racket', detail: 'juegos' };
  const n = plain(name);
  if (TEAM.test(n)) return { icon: 'ball', detail: 'marcador' };
  if (BIKE.test(n)) return { icon: 'bike', detail: 'km' };
  if (FOOT.test(n)) return { icon: 'run', detail: 'km' };
  if (SWIM.test(n)) return { icon: 'waves', detail: 'm' };
  if (GLIDE.test(n)) return { icon: 'pulse', detail: 'km' };
  return { icon: 'pulse', detail: null };
}

const make = (name: string, tag?: string): Sport => {
  const kind = sportKind(name);
  return { name, lower: name.toLowerCase(), kind, ...look(name, kind), ...(tag ? { tag } : {}) };
};

/** Un deporte que aún no está en tu lista. */
export const newSport = (name: string) => make(name.trim(), name.trim());

const dec = (n: number) => (isEnglish() ? String(n) : String(n).replace('.', ','));

/** "60 min · RPE 7 · 3-1": un registro en una línea, con lo propio de su deporte. */
export function sessionLine(k: {
  minutes: number;
  rpe: number;
  sparring?: boolean;
  hardSparring?: boolean;
  won?: number;
  lost?: number;
  km?: number;
  sport?: Sport;
}): string {
  const more =
    k.won !== undefined || k.lost !== undefined
      ? `${k.won ?? 0}-${k.lost ?? 0}`
      : k.km
        ? k.sport?.detail === 'm'
          ? `${Math.round(k.km * 1000)} m`
          : `${dec(k.km)} km`
        : k.hardSparring
          ? 'sparring fuerte'
          : k.sparring
            ? 'sparring'
            : '';
  return `${k.minutes} min · RPE ${k.rpe}${more ? ` · ${more}` : ''}`;
}

/** A pie, minutos por kilómetro; en lo demás, kilómetros por hora. */
export function paceText(sport: Sport, minutes: number, km: number): string | null {
  if (!(minutes > 0 && km > 0) || sport.detail !== 'km') return null;
  if (sport.icon !== 'run') return `${dec(Math.round((km / minutes) * 600) / 10)} km/h`;
  const s = Math.round((minutes * 60) / km);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} min/km`;
}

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
