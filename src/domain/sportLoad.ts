import { addDays, diffDays, mondayOf, type DayKey } from './dates';
import { plain, sportBy, type Sport } from './sports';
import { FATIGUE_HALF_LIFE_DAYS, FATIGUE_WINDOW_DAYS } from './stimulus';

/**
 * Cuánto carga cada deporte a cada músculo. Es un criterio de Loop, no una medición: 1 en el que más
 * trabaja y menos en los que ayudan. El tamaño sale de lo que se anota, minutos × RPE.
 *
 * Sirve para dos cosas distintas: en la recuperación cuenta igual que las pesas, porque cansa el mismo
 * músculo; en las series va aparte, porque una hora de squash no reemplaza series cerca del fallo.
 */
type Load = Record<string, number>;

const LEGS_RUN: Load = { pantorrillas: 1, cuadriceps: 0.75, isquios: 0.5, gluteos: 0.5, core: 0.25 };

/** De lo más específico a lo más general: gana la primera que coincide con el nombre. */
const BY_NAME: [RegExp, Load][] = [
  [
    /jiu|jitsu|bjj|judo|lucha|wrestl|grappl|sambo/,
    { core: 0.75, espalda: 0.75, biceps: 0.5, hombros: 0.5, gluteos: 0.5, cuadriceps: 0.5, aductores: 0.5 },
  ],
  [/^box|\bbox(eo|ing|e)?\b/, { hombros: 1, core: 0.75, triceps: 0.5, pantorrillas: 0.5, cuadriceps: 0.25 }],
  [
    /ping.?pong|table tennis|tenis de mesa/,
    { hombros: 0.5, core: 0.25, pantorrillas: 0.25, cuadriceps: 0.25 },
  ],
  [
    /basket|basquet|balonc|vole[yi]|volley|hand ?ball|balonmano/,
    { cuadriceps: 1, pantorrillas: 1, gluteos: 0.75, isquios: 0.5, hombros: 0.5, core: 0.25 },
  ],
  [
    /futbol|football|soccer|futsal|rugby|hockey|ultimate/,
    { cuadriceps: 1, isquios: 0.75, gluteos: 0.75, pantorrillas: 0.75, aductores: 0.75, core: 0.25 },
  ],
  [/beisbol|baseball|soft ?bol|softball|golf/, { hombros: 0.5, core: 0.5, gluteos: 0.25, cuadriceps: 0.25 }],
  [
    /escalador|stair|step ?mill|senderis|\bhik|trek|montan/,
    { cuadriceps: 1, gluteos: 0.75, pantorrillas: 0.75, isquios: 0.25 },
  ],
  [/escalad(a$|a )|climb|boulder/, { espalda: 1, biceps: 0.75, core: 0.5, hombros: 0.5 }],
  [/camin|walk/, { pantorrillas: 0.5, cuadriceps: 0.25, gluteos: 0.25, isquios: 0.25 }],
  [/elipt|ellipt/, { cuadriceps: 0.75, gluteos: 0.75, pantorrillas: 0.25, isquios: 0.25 }],
  [
    /\bremo|\brow(ing|er)?\b/,
    { espalda: 0.75, cuadriceps: 0.75, gluteos: 0.5, isquios: 0.5, biceps: 0.5, core: 0.5 },
  ],
  [/kayak|paddle ?board|\bsup\b|surf/, { espalda: 0.75, hombros: 0.75, core: 0.5, triceps: 0.25 }],
  [/bici|bike|cicl|cycl|mtb|spinning/, { cuadriceps: 1, gluteos: 0.5, pantorrillas: 0.5, isquios: 0.25 }],
  [/corr(er|ida|iendo)|\brun|trot|jogg|marat|trail|treadmill|caminadora/, LEGS_RUN],
  [
    /natac|nadar|swim|water ?polo/,
    { espalda: 1, hombros: 1, triceps: 0.5, pecho: 0.5, core: 0.5, cuadriceps: 0.25, gluteos: 0.25 },
  ],
  [/patin|skat|esqui|\bski|snowboard/, { cuadriceps: 1, gluteos: 1, aductores: 0.75, core: 0.25 }],
  [/cuerda|jump ?rope|skipping/, { pantorrillas: 1, cuadriceps: 0.5, hombros: 0.25 }],
  [/bail|danc|danza|zumba|aerob/, { pantorrillas: 0.75, cuadriceps: 0.5, gluteos: 0.5, core: 0.25 }],
  [/yoga|pilates/, { core: 0.5, hombros: 0.25, isquios: 0.25, gluteos: 0.25 }],
  [
    /cross ?fit|funcional|functional|hyrox|\bhiit|circuit/,
    {
      cuadriceps: 0.75,
      gluteos: 0.75,
      hombros: 0.5,
      espalda: 0.5,
      core: 0.5,
      isquios: 0.5,
      pecho: 0.25,
      triceps: 0.25,
      pantorrillas: 0.25,
    },
  ],
  [/cardio/, { cuadriceps: 0.5, gluteos: 0.5, pantorrillas: 0.5, isquios: 0.25 }],
];

/** Patadas y puños. */
const COMBAT: Load = {
  hombros: 0.75,
  core: 0.75,
  pantorrillas: 0.75,
  cuadriceps: 0.5,
  gluteos: 0.5,
  aductores: 0.5,
  isquios: 0.25,
  triceps: 0.25,
};
/** Zancadas, frenadas y cambios de dirección, con el brazo que golpea. */
const RACKET: Load = {
  cuadriceps: 1,
  gluteos: 0.75,
  pantorrillas: 0.75,
  isquios: 0.5,
  aductores: 0.5,
  hombros: 0.5,
  core: 0.5,
};

/** Peso de cada músculo en un deporte. Vacío si no se conoce: no se adivina. */
export function sportMuscles(sport: Pick<Sport, 'name' | 'kind'>): Load {
  const n = plain(sport.name);
  const hit = BY_NAME.find(([re]) => re.test(n));
  if (hit) return hit[1];
  return sport.kind === 'combate' ? COMBAT : sport.kind === 'raqueta' ? RACKET : {};
}

/** Los que más trabaja, de mayor a menor. */
export function mainMuscles(sport: Pick<Sport, 'name' | 'kind'>, n = 3): string[] {
  return Object.entries(sportMuscles(sport))
    .filter(([, w]) => w >= 0.5)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([m]) => m);
}

export interface SportLog {
  date: DayKey;
  minutes: number;
  rpe: number;
  /** Sin valor = el deporte principal. */
  sport?: string;
}

/** Una hora a RPE 7 deja al músculo principal como 4 series de hoy: cargado. */
const PER_SET = (60 * 7) / 4;
/** Una tarde entera no crece sin fin. */
const MAX_PER_SESSION = 6;

const dose = (k: SportLog) => Math.min(MAX_PER_SESSION, Math.max(0, (k.minutes * k.rpe) / PER_SET)) || 0;

/** Carga de deporte que aún queda por músculo, con el mismo descuento diario que las series. */
export function sportFatigue(logs: SportLog[], today: DayKey, sports: Sport[]): Load {
  const out: Load = {};
  for (const k of logs) {
    const age = diffDays(k.date, today);
    if (age < 0 || age >= FATIGUE_WINDOW_DAYS) continue;
    const left = dose(k) * Math.pow(0.5, age / FATIGUE_HALF_LIFE_DAYS);
    for (const [m, w] of Object.entries(sportMuscles(sportBy(sports, k.sport))))
      out[m] = (out[m] ?? 0) + w * left;
  }
  return out;
}

export function addLoads(a: Load, b: Load): Load {
  const out = { ...a };
  for (const [m, v] of Object.entries(b)) out[m] = (out[m] ?? 0) + v;
  return out;
}

export interface MuscleSport {
  /** Carga de esta semana y promedio de las semanas completas, en series equivalentes. */
  thisWeek: number;
  avg: number;
  /** Semanas completas que entran en el promedio (0 a 4). */
  weeks: number;
  /** De qué deportes viene en estas semanas, del que más al que menos. Los minutos son del total. */
  by: { sport: Sport; load: number; minutes: number }[];
  last?: { date: DayKey; sport: Sport };
}

/**
 * Por músculo, lo que sumó el deporte en las últimas 4 semanas completas y en la que va en curso.
 * `since` es la primera serie de pesas: una semana entrenada sin deporte sí es un cero.
 */
export function muscleSport(
  logs: SportLog[],
  sports: Sport[],
  today: DayKey,
  since: DayKey | null = null,
): (muscle: string) => MuscleSport {
  const monday = mondayOf(today);
  const from = addDays(monday, -28);
  const past = logs.filter((k) => k.date <= today);
  const first = past.reduce<DayKey | null>((a, k) => (a === null || k.date < a ? k.date : a), since);
  const weeks = first === null ? 0 : Math.min(4, Math.max(0, diffDays(mondayOf(first), monday) / 7));
  const out = new Map<string, MuscleSport>();
  const of = (m: string) => {
    if (!out.has(m)) out.set(m, { thisWeek: 0, avg: 0, weeks, by: [] });
    return out.get(m)!;
  };
  for (const k of past) {
    if (k.date < from) continue;
    const sport = sportBy(sports, k.sport);
    for (const [m, w] of Object.entries(sportMuscles(sport))) {
      const x = of(m);
      const load = w * dose(k);
      if (k.date >= monday) x.thisWeek += load;
      else x.avg += load / weeks;
      let row = x.by.find((y) => y.sport.name === sport.name);
      if (!row) x.by.push((row = { sport, load: 0, minutes: 0 }));
      row.load += load;
      row.minutes += k.minutes;
      if (!x.last || k.date >= x.last.date) x.last = { date: k.date, sport };
    }
  }
  for (const x of out.values()) x.by.sort((a, b) => b.load - a.load);
  return of;
}
