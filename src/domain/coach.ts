import { addDays, isoWeekday, type DayKey } from './dates';
import type { WeekSlot } from './calendar';
import type { DayId } from '../data/programSchema';
import { READINESS_MESSAGES, type ReadinessColor } from './readiness';
import { MUSCLE_NAMES } from './training';
import { recoveryOf } from './stimulus';

/**
 * Qué hacer hoy: une las reglas del programa, tu check-in y tus datos en una recomendación.
 * Cada consejo dice de dónde sale. No es una evaluación médica.
 */
export type Verdict = 'entrena' | 'suave' | 'descansa' | 'hecho';

export interface Advice {
  id: string;
  text: string;
  source: 'programa' | 'check-in' | 'tus datos';
}

export interface CoachResult {
  verdict: Verdict;
  title: string;
  /** La sesión recomendada (si hay que entrenar o si aún quedan). */
  slot?: WeekSlot;
  advice: Advice[];
}

export interface CoachInput {
  today: DayKey;
  /** Sesiones de esta semana con su estado. */
  slots: WeekSlot[];
  /** Fechas con sesión de gimnasio real (hecha o con series registradas). */
  gymDates: DayKey[];
  checkin?: { color: ReadinessColor; hardSparringYesterday: boolean };
  /** Sparring fuerte anotado ayer, por si hoy no hay check-in. */
  hardSparringYesterday?: boolean;
  sleepH?: number;
  sleepTarget: number;
  /** Sesiones que quedaron sin hacer la semana pasada. */
  prevWeekMissed: DayId[];
  /** Carga reciente por músculo (ver stimulus.muscleFatigue). */
  fatigue: Record<string, number>;
  /** Lo mismo, del deporte de estos días (ver sportLoad.sportFatigue), y cuáles fueron. */
  sport?: { load: Record<string, number>; names: string[] };
  /** Series por músculo que trae cada sesión (ver stimulus.volumeOfRows). */
  sessionVolume: Partial<Record<DayId, Record<string, number>>>;
  /** Reglas del programa (texto tal cual). */
  rules: { when: string; then: string }[];
}

const joined = (n: string[]) =>
  n.length <= 1 ? n.join('') : `${n.slice(0, -1).join(', ')} y ${n[n.length - 1]}`;

const names = (ms: string[]) => joined(ms.map((m) => MUSCLE_NAMES[m]?.toLowerCase() ?? m));

const ruleText = (rules: CoachInput['rules'], re: RegExp) => {
  const r = rules.find((x) => re.test(x.when));
  return r ? `«${r.when}: ${r.then}»` : undefined;
};

/** Cuántas sesiones caben desde `from` hasta el domingo sin juntar dos días seguidos. */
export function capacity(daysLeft: number) {
  return Math.max(0, Math.ceil(daysLeft / 2));
}

export function coachToday(o: CoachInput): CoachResult | undefined {
  if (!o.slots.length) return undefined;
  const advice: Advice[] = [];
  const pending = o.slots.filter((s) => !s.doneId);
  const open = pending.find((s) => s.openId);
  const doneToday = o.slots.find((s) => s.doneDate === o.today);
  const yesterday = addDays(o.today, -1);
  const trainedYesterday = o.gymDates.includes(yesterday);
  const daysLeft = 8 - isoWeekday(o.today); // hoy incluido, hasta el domingo
  const noConsecutive = o.rules
    .map((r) => r.then.match(/(nunca juntes|never put)[^.;]*/i)?.[0])
    .find(Boolean);
  const doneCount = o.slots.length - pending.length;

  if (open) {
    advice.push({
      id: 'abierta',
      source: 'tus datos',
      text: `Tienes la sesión del Día ${open.day} empezada: continúala.`,
    });
    return { verdict: 'entrena', title: `Continúa el Día ${open.day}`, slot: open, advice };
  }

  if (!pending.length) {
    advice.push({
      id: 'semana',
      source: 'programa',
      text: `Hiciste las ${o.slots.length} sesiones de la semana. Si quieres moverte, tu otro deporte o cardio suave.`,
    });
    return { verdict: 'hecho', title: 'Semana completa', advice };
  }

  const next = pending[0];

  if (doneToday) {
    advice.push({
      id: 'hoy',
      source: 'programa',
      text: `Te ${pending.length === 1 ? 'queda 1 sesión' : `quedan ${pending.length} sesiones`}; la siguiente, desde pasado mañana: el programa no junta días de gimnasio seguidos.`,
    });
    return { verdict: 'hecho', title: 'Ya entrenaste hoy', slot: next, advice };
  }

  if (trainedYesterday) {
    const cap = capacity(daysLeft - 1);
    advice.push({
      id: 'seguidos',
      source: 'programa',
      text: noConsecutive
        ? `Ayer entrenaste y el programa dice «${noConsecutive}».`
        : 'Ayer entrenaste: el programa no junta días de gimnasio seguidos.',
    });
    if (pending.length > cap)
      advice.push({
        id: 'no-alcanza',
        source: 'programa',
        text: `Sin juntar días te caben ${cap} de las ${pending.length} que faltan. Si hoy te sientes bien, puedes hacer la del Día ${next.day} de todas formas; si no, la que falte se maneja como sesión perdida.`,
      });
    else
      advice.push({
        id: 'margen',
        source: 'tus datos',
        text: `Te ${pending.length === 1 ? 'queda 1' : `quedan ${pending.length}`} y hay días de sobra esta semana.`,
      });
    return { verdict: 'descansa', title: 'Hoy descansa', slot: next, advice };
  }

  // Hoy se puede entrenar.
  const cap = capacity(daysLeft);
  let verdict: Verdict = 'entrena';
  let slot = next;

  // Si la que sigue cae sobre músculos que aún se recuperan, propone otra pendiente que los use menos.
  // Músculos con volumen real en esa sesión (≥ 3 series) que aún tienen series recientes.
  // El deporte de cada semana no debe cambiar el orden del plan: solo si deja el músculo cargado.
  const bySport = (m: string) => o.sport?.load[m] ?? 0;
  const state = (m: string) => recoveryOf((o.fatigue[m] ?? 0) + bySport(m));
  const usedIn = (d: DayId, is: (m: string) => boolean) =>
    Object.entries(o.sessionVolume[d] ?? {})
      .filter(([m, v]) => v >= 3 && is(m))
      .sort((a, b) => b[1] - a[1])
      .map(([m]) => m);
  const loaded = (d: DayId) =>
    usedIn(d, (m) => recoveryOf(o.fatigue[m] ?? 0) !== 'fresco' || state(m) === 'cargado');
  const recent = (ms: string[]) =>
    ms.some((m) => bySport(m) >= 1)
      ? `Hay carga reciente de ${joined(o.sport!.names)} en ${names(ms)}`
      : `Hay series recientes de ${names(ms)}`;
  const loadedNext = loaded(next.day);
  const tiredNext = loadedNext.length ? [] : usedIn(next.day, (m) => state(m) !== 'fresco');
  if (loadedNext.length) {
    const alt = pending.find((s) => s !== next && loaded(s.day).length < loadedNext.length);
    advice.push({
      id: 'recuperacion',
      source: 'tus datos',
      text: alt
        ? `${recent(loadedNext)}; el Día ${alt.day} usa menos esos músculos. Puedes cambiar el orden esta vez.`
        : `${recent(loadedNext)}: calienta bien y respeta el RIR.`,
    });
    if (alt) slot = alt;
  } else if (tiredNext.length)
    advice.push({
      id: 'recuperacion',
      source: 'tus datos',
      text: `${recent(tiredNext)}: calienta bien y respeta el RIR.`,
    });

  if (pending.length > cap)
    advice.push({
      id: 'urgente',
      source: 'tus datos',
      text: `Quedan ${pending.length} sesiones y ${daysLeft} ${daysLeft === 1 ? 'día' : 'días'}: aunque entrenes hoy no alcanzas todas sin juntar días.`,
    });
  else if (pending.length === cap)
    advice.push({
      id: 'toca',
      source: 'tus datos',
      text: `Quedan ${pending.length} ${pending.length === 1 ? 'sesión' : 'sesiones'} y ${daysLeft} ${daysLeft === 1 ? 'día' : 'días'}: hoy toca para completar la semana.`,
    });
  else
    advice.push({
      id: 'holgura',
      source: 'tus datos',
      text: `Llevas ${doneCount} de ${o.slots.length} y tienes margen: si hoy no puedes, mañana también sirve.`,
    });

  if (o.prevWeekMissed.length && doneCount === 0) {
    const missedRule = ruleText(o.rules, /Faltaste/);
    advice.push({
      id: 'perdida',
      source: 'programa',
      text: `La semana pasada faltó ${o.prevWeekMissed.length === 1 ? 'la del Día' : 'los Días'} ${o.prevWeekMissed.join(', ')}.${missedRule ? ` El programa: ${missedRule}` : ''}`,
    });
  }

  if (o.checkin) {
    if (o.checkin.color === 'rojo') verdict = 'suave';
    advice.push({
      id: 'checkin',
      source: 'check-in',
      text: `Check-in ${o.checkin.color}: ${READINESS_MESSAGES[o.checkin.color]}`,
    });
  }
  if (o.checkin ? o.checkin.hardSparringYesterday : o.hardSparringYesterday) {
    const sp = ruleText(o.rules, /[Ss]parring/);
    advice.push({
      id: 'sparring',
      source: 'programa',
      text: sp ? `Sparring duro ayer. ${sp}` : 'Sparring duro ayer: quita 1 serie a cada ejercicio.',
    });
  }

  if (o.sleepH !== undefined && o.sleepH < o.sleepTarget)
    advice.push({
      id: 'sueño',
      source: 'tus datos',
      text: `Dormiste ${o.sleepH} h, menos de tu meta de ${o.sleepTarget} h. Si puedes, acuéstate más temprano hoy.`,
    });

  const title = verdict === 'suave' ? `Entrena suave: Día ${slot.day}` : `Entrena hoy: Día ${slot.day}`;
  return { verdict, title, slot, advice };
}
