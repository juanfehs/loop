import type { Exercise } from '../data/programSchema';
import { addDays, diffDays, mondayOf, type DayKey } from './dates';
import { nutritionDecision } from './body';
import { impactOf, type Impact } from './impacts';
import { muscleStats, type MSet } from './muscles';
import { sleepRegularity, sleepShortfall } from './sleep';
import { diffOfMeans, mean, slopeOf, type Estimate } from './stats';
import { acwr, MUSCLE_NAMES, MUSCLES, type LoadEntry } from './training';

/**
 * Tu analista: revisa tus datos en el dispositivo y dice qué ve, con qué tanta seguridad y qué haría.
 * No es un modelo de lenguaje: son reglas de la evidencia y estadística simple sobre tus registros.
 * Cada hallazgo dice con cuántos datos se hizo; sin datos suficientes, se calla y dice qué le falta.
 */

export type Tone = 'bien' | 'atento' | 'ajuste' | 'dato';
export type Area =
  'constancia' | 'fuerza' | 'atleta' | 'musculos' | 'brazos' | 'cuerpo' | 'comida' | 'recuperacion';
export type Confidence = 'alta' | 'media' | 'baja';

/** Algo que revisé en tus datos para explicar un hallazgo. `ok` null: no alcanza para decirlo. */
export interface Check {
  label: string;
  value: string;
  ok: boolean | null;
}

export interface Finding {
  id: string;
  area: Area;
  tone: Tone;
  title: string;
  detail: string;
  action?: string;
  checks?: Check[];
  confidence: Confidence;
  n?: number;
  link?: { to: string; label: string };
  score: number;
}

export interface Gap {
  area: Area;
  text: string;
}

export const AREA_LABEL: Record<Area, string> = {
  constancia: 'Constancia',
  fuerza: 'Fuerza',
  atleta: 'Potencia y deporte',
  musculos: 'Músculos',
  brazos: 'Brazos',
  cuerpo: 'Cuerpo',
  comida: 'Comida',
  recuperacion: 'Recuperación',
};

export const TONE_LABEL: Record<Tone, string> = {
  bien: 'Va bien',
  atento: 'Atento',
  ajuste: 'Ajusta',
  dato: 'Dato',
};

const TONE_W: Record<Tone, number> = { ajuste: 3, atento: 2, bien: 1, dato: 0.5 };
const CONF_W: Record<Confidence, number> = { alta: 1, media: 0.8, baja: 0.5 };
const FOCUS: Partial<Record<Area, number>> = { brazos: 0.3, musculos: 0.2 };
/** Cuánto pesa cada cosa en el resultado: faltar a entrenar importa más que un detalle. */
const IMPACT_W: Record<string, number> = {
  'dolor-knee': 1.7,
  'dolor-lowBack': 1.7,
  constancia: 1.6,
  sueno: 1.4,
  readiness: 1.3,
  peso: 1.1,
  acwr: 0.8,
  equilibrio: 0.7,
  creatina: 0.4,
};

function finding(f: Omit<Finding, 'score'>): Finding {
  const w = IMPACT_W[f.id] ?? (/^fuerza-(baja|plano)/.test(f.id) ? 1.4 : 1);
  return { ...f, score: TONE_W[f.tone] * CONF_W[f.confidence] * w + (FOCUS[f.area] ?? 0) };
}

const r1 = (x: number) => Math.round(x * 10) / 10;
const fmt = (x: number, d = 1) => x.toLocaleString('en-US', { maximumFractionDigits: d, useGrouping: false });
const signed = (x: number, d = 1) => {
  const t = fmt(Math.abs(x), d);
  return t === '0' ? t : `${x > 0 ? '+' : '−'}${t}`;
};
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const list = (xs: string[]) =>
  xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`;

/* ---------- Entradas ---------- */

export interface ASet extends MSet {
  meters?: number | null;
}

export interface AnalysisInput {
  today: DayKey;
  exercises: Record<string, Exercise>;
  /** Básicos (los del programa). */
  mainIds: string[];
  /** Ejercicios de potencia con 1RM estimado (cargadas, push press). */
  powerIds: string[];
  /** Saltos donde anotas distancia. */
  jumpIds: string[];
  /** Series reales de todos los ciclos (nunca lo estimado). */
  sets: ASet[];
  /** Sesiones de gimnasio del ciclo 2 que ya debían estar hechas (fecha < hoy). */
  planned: { date: DayKey; week: number; day: string }[];
  /** Sesiones del ciclo 2 hechas. */
  done: { date: DayKey; week: number; day: string }[];
  /** Fecha de tu última sesión real de fuerza (cualquier ciclo o sin equipo). */
  lastStrength?: DayKey;
  /** Sesiones sin equipo hechas (no cuentan para la constancia del ciclo 2). */
  sinEquipo?: { date: DayKey }[];
  daily: {
    date: DayKey;
    weightKg?: number;
    waistCm?: number;
    armCm?: number;
    sleepH?: number;
    creatine?: boolean;
    bedTime?: string;
    wakeTime?: string;
  }[];
  food: { date: DayKey; ts: number; proteinG: number; estimated?: boolean; veg?: boolean }[];
  checkins: {
    date: DayKey;
    score: number;
    answers: { sleepH: number; knee: number; lowBack: number; hardSparringYesterday: boolean };
    /** Horas supuestas por el check-in de un toque: no son sueño registrado. */
    sleepAssumed?: boolean;
  }[];
  kick: { date: DayKey; minutes: number; rpe: number; hardSparring?: boolean }[];
  loads: LoadEntry[];
  bodyweight: number;
  proteinPerKg: [number, number];
  sleepTarget: [number, number];
  weightGainKgPerMonth: number;
  /** Series efectivas por semana que el plan da a cada músculo en lo que queda del ciclo 2 (promedio). */
  planAhead: Record<string, number> | null;
  /** Tus otros deportes: días por semana en tu semana tipo (0 si aún no empiezas) y cuándo los hiciste. */
  sports: { name: string; perWeek: number; dates: DayKey[] }[];
  /** Qué te ayuda y qué te frena, ya calculado. */
  impacts: Impact[];
  /**
   * Rutina hecha en Loop: series por semana que busca. Los consejos se comparan con eso y no nombran los
   * ejercicios ni los días del programa de ejemplo.
   */
  built?: { sets: number };
  /** No tomas creatina: no se habla de ella. */
  noCreatine?: boolean;
  /** No sabemos tu peso: no hay meta de proteína por kilo. */
  noWeight?: boolean;
  /** Entrenos de 28 días sin esfuerzo o duración: no entran en la carga. */
  unrated?: number;
}

/* ---------- Constancia ---------- */

export function analyzeAdherence(i: AnalysisInput, gaps: Gap[]): Finding[] {
  const from = addDays(i.today, -28);
  const due = i.planned.filter((p) => p.date >= from && p.date < i.today);
  // Cuenta como hecha si registraste esa semana y ese día (A/B/C) en cualquier fecha.
  const doneKeys = new Set(i.done.map((d) => `${d.week}${d.day}`));
  const hit = due.filter((p) => doneKeys.has(`${p.week}${p.day}`)).length;
  if (due.length < 3) {
    gaps.push({
      area: 'constancia',
      text: 'Constancia: necesito al menos una semana de tu plan para medirla.',
    });
    return [];
  }
  const ratio = hit / due.length;
  const base = `${hit} de ${due.length} sesiones de las últimas 4 semanas.`;
  if (ratio >= 0.9)
    return [
      finding({
        id: 'constancia',
        area: 'constancia',
        tone: 'bien',
        title: `Constancia: ${Math.round(ratio * 100)} %`,
        detail: `${base} Es lo que más pesa para crecer: sigue así.`,
        confidence: due.length >= 9 ? 'alta' : 'media',
        n: due.length,
      }),
    ];
  return [
    finding({
      id: 'constancia',
      area: 'constancia',
      tone: ratio < 0.7 ? 'ajuste' : 'atento',
      title: `Constancia: ${Math.round(ratio * 100)} %`,
      detail: `${base} Las sesiones que faltan pesan más que cualquier detalle de comida o de técnica.`,
      action:
        'Si una semana se complica, prioriza los días A y C (los básicos) y haz el B si alcanzas. Puedes hacer cada sesión cualquier día de su semana.',
      confidence: due.length >= 9 ? 'alta' : 'media',
      n: due.length,
      link: { to: '/plan', label: 'Ver el plan' },
    }),
  ];
}

/* ---------- Sin equipo y pausas ---------- */

/**
 * Las sesiones sin equipo cuentan como entreno (músculos, fatiga) pero no como sesiones del ciclo 2.
 * Aquí se ven aparte; y si llevas 10 días o más sin entrenar fuerza, lo dice sin alarmar.
 */
export function analyzeAway(i: AnalysisInput): Finding[] {
  const out: Finding[] = [];
  const se = (i.sinEquipo ?? []).filter((s) => s.date <= i.today);
  const from = addDays(i.today, -27);
  const recent = se.filter((s) => s.date >= from);
  if (recent.length) {
    const n = recent.length;
    const monday = mondayOf(i.today);
    const thisWeek = recent.filter((s) => s.date >= monday).length;
    out.push(
      finding({
        id: 'sin-equipo',
        area: 'constancia',
        tone: 'bien',
        title: `Sin equipo: ${n} ${n === 1 ? 'sesión' : 'sesiones'} en 4 semanas`,
        detail:
          'Con tu peso y cerca del fallo el músculo sigue recibiendo estímulo: con cargas bajas crece parecido si la serie termina cerca del fallo (Schoenfeld et al., 2017), y las flexiones dieron una hipertrofia parecida al press de banca con carga equivalente (Kikuchi y Nakazato, 2017). No cuentan como sesiones del ciclo 2, pero sí en tus músculos.',
        action: `Esta semana: ${thisWeek} de 3. Lo más difícil sin pesas son las piernas: cuando pases de 15 en la búlgara o la zancada, ponte la mochila.`,
        confidence: 'media',
        n,
      }),
    );
  }
  const last = i.lastStrength;
  const days = last ? diffDays(last, i.today) : 0;
  if (last && days >= 10)
    out.push(
      finding({
        id: 'pausa',
        area: 'constancia',
        tone: 'atento',
        title: `${days} días sin entrenar fuerza`,
        detail:
          'Tranquilo: en un estudio, pausas de 3 semanas no cambiaron lo ganado en 6 meses y lo poco que bajó volvió rápido al retomar (Ogasawara et al., 2013, en personas sin experiencia previa). Para mantener basta poco volumen si el esfuerzo sigue alto (Spiering et al., 2021).',
        action: 'Una sesión sin equipo de 35-45 min esta semana mantiene el ritmo: Hoy → Sin equipo.',
        confidence: 'media',
        link: { to: '/', label: 'Ir a Hoy' },
      }),
    );
  return out;
}

/* ---------- Fuerza y potencia ---------- */

export interface LiftTrend {
  id: string;
  name: string;
  points: { date: DayKey; v: number }[];
  /** Cambio por semana en %, con el rango donde está el de verdad 9 de cada 10 veces. */
  pctPerWeek: number;
  lo: number;
  hi: number;
  spanDays: number;
}

/** Entrenos mínimos para hablar de tendencia: con 3, el azar se parece demasiado a un cambio. */
const MIN_LIFT = 4;

export function liftTrend(
  sets: ASet[],
  id: string,
  name: string,
  today: DayKey,
  days = 42,
): LiftTrend | null {
  const from = addDays(today, -days);
  const by = new Map<DayKey, number>();
  for (const s of sets)
    if (s.exerciseId === id && s.e1rm && s.date >= from && s.date <= today)
      by.set(s.date, Math.max(by.get(s.date) ?? 0, s.e1rm));
  const points = [...by.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([date, v]) => ({ date, v }));
  if (points.length < MIN_LIFT) return null;
  const span = diffDays(points[0].date, points[points.length - 1].date);
  if (span < 14) return null;
  const est = slopeOf(
    points.map((p) => diffDays(points[0].date, p.date)),
    points.map((p) => p.v),
  )!;
  const pct = (x: number) => ((x * 7) / mean(points.map((p) => p.v))) * 100;
  return {
    id,
    name,
    points,
    pctPerWeek: r1(pct(est.value)),
    lo: pct(est.lo),
    hi: pct(est.hi),
    spanDays: span,
  };
}

/** Cambio de peso por mes con tus pesajes de las últimas 6 semanas, y su rango. */
export function weightChange(i: AnalysisInput): (Estimate & { n: number }) | null {
  const pts = i.daily
    .filter((d) => d.weightKg && d.date > addDays(i.today, -42) && d.date <= i.today)
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  if (pts.length < 4 || diffDays(pts[0].date, pts[pts.length - 1].date) < 14) return null;
  const e = slopeOf(
    pts.map((p) => diffDays(pts[0].date, p.date)),
    pts.map((p) => p.weightKg!),
  );
  const m = 30.44;
  return e && { value: e.value * m, lo: e.lo * m, hi: e.hi * m, p: e.p, n: pts.length };
}

const sleepOn = (i: AnalysisInput, d: DayKey) =>
  i.daily.find((x) => x.date === d)?.sleepH ??
  i.checkins.find((c) => c.date === d && !c.sleepAssumed)?.answers.sleepH;

/** Las noches registradas de los últimos `n` días. */
const nights = (i: AnalysisInput, n: number) =>
  Array.from({ length: n }, (_, k) => addDays(i.today, -k)).flatMap((date) => {
    const v = sleepOn(i, date);
    return v ? [{ date, v }] : [];
  });

/**
 * Por qué un ejercicio no sube: revisa en tus datos de 4 semanas las causas habituales. Solo lista lo
 * que se puede medir con lo que registraste.
 */
export function explainLift(i: AnalysisInput, id: string): { checks: Check[]; action: string } {
  const from = addDays(i.today, -28);
  const recent = (d: DayKey) => d >= from && d <= i.today;
  const checks: Check[] = [];
  const fixes: string[] = [];
  const add = (label: string, value: string, ok: boolean | null, fix: string) => {
    checks.push({ label, value, ok });
    if (ok === false) fixes.push(fix);
  };

  const due = i.planned.filter((p) => p.date >= from && p.date < i.today);
  if (due.length >= 6) {
    const done = new Set(i.done.map((d) => `${d.week}${d.day}`));
    const hit = due.filter((p) => done.has(`${p.week}${p.day}`)).length;
    add(
      'Entrenos',
      `${hit} de ${due.length}`,
      hit / due.length >= 0.8,
      'Lo primero es completar los entrenos de la semana: es lo que más pesa.',
    );
  }
  const sleep = nights(i, 28).map((x) => x.v);
  if (sleep.length >= 8)
    add(
      'Sueño',
      `${fmt(mean(sleep))} h de ${fmt(i.sleepTarget[0])}`,
      mean(sleep) >= i.sleepTarget[0] - 0.25,
      `Empieza por el sueño: te faltan ${fmt(i.sleepTarget[0] - mean(sleep))} h por noche.`,
    );
  const w = i.built ? null : weightChange(i);
  if (w) {
    const need = i.weightGainKgPerMonth / 2;
    add(
      'Peso',
      `${signed(w.value)} kg al mes`,
      w.lo >= need || (w.value >= need && w.hi > need) ? true : w.hi < need ? false : null,
      'Tu peso no está subiendo: suma una porción de carbohidrato al almuerzo y a la cena.',
    );
  }
  const prot = new Map<DayKey, number>();
  for (const f of i.food) if (recent(f.date)) prot.set(f.date, (prot.get(f.date) ?? 0) + f.proteinG);
  if (prot.size >= 8 && !i.noWeight) {
    const min = i.bodyweight * i.proteinPerKg[0];
    const hit = [...prot.values()].filter((g) => g >= min).length;
    add(
      'Proteína',
      `${hit} de ${prot.size} días`,
      hit / prot.size >= 0.6,
      'Agrega una fuente de proteína a la comida más floja del día.',
    );
  }
  const main = Object.entries(i.exercises[id]?.muscles ?? {})
    .filter(([, v]) => v >= 1)
    .map(([m]) => m)[0];
  if (main) {
    const m = muscleStats(i.sets, i.exercises, i.today, 5).find((x) => x.muscle === main);
    const avg = m ? mean(m.weekly.slice(0, -1)) : 0;
    if (m)
      add(
        `Series de ${MUSCLE_NAMES[main].toLowerCase()}`,
        `${fmt(avg)} por semana`,
        avg >= 10,
        `Suma 1 o 2 series de ${MUSCLE_NAMES[main].toLowerCase()} por semana con «+ Serie extra».`,
      );
  }
  const rir = i.sets.filter((x) => x.exerciseId === id && recent(x.date) && x.rir != null).map((x) => x.rir!);
  if (rir.length >= 4)
    add(
      'Repeticiones que te guardas',
      fmt(mean(rir)),
      mean(rir) <= 3,
      'Acerca las series pesadas a 1 o 2 repeticiones del fallo.',
    );
  const hard = i.kick.filter((k) => recent(k.date) && k.hardSparring).length;
  if (hard)
    add(
      'Sparring fuerte',
      `${hard} en 4 semanas`,
      hard <= 3,
      'Deja más días entre el sparring fuerte y los básicos pesados.',
    );
  const action = fixes.length
    ? fixes.slice(0, 2).join(' ')
    : checks.length >= 3
      ? 'Nada de lo que registras lo explica. Cambia el estímulo: otro rango de repeticiones u otra variante, o baja 5 % y vuelve a subir.'
      : 'Con más sueño, peso y comida registrados podría decirte qué lo explica.';
  return { checks, action };
}

export function analyzeStrength(
  i: AnalysisInput,
  gaps: Gap[],
  area: 'fuerza' | 'atleta' = 'fuerza',
): Finding[] {
  const ids = area === 'fuerza' ? i.mainIds : i.powerIds;
  const trends = ids
    .map((id) => liftTrend(i.sets, id, i.exercises[id]?.name ?? id, i.today))
    .filter((t): t is LiftTrend => !!t);
  if (!trends.length) {
    if (area === 'fuerza')
      gaps.push({
        area,
        text: `Fuerza: necesito ${MIN_LIFT} entrenos de un mismo básico en al menos 2 semanas para ver su tendencia.`,
      });
    return [];
  }
  const out: Finding[] = [];
  // Solo se afirma lo que el margen de error permite. Lo demás se dice como "aún no se sabe".
  const up = trends.filter((t) => t.lo > 0 && t.pctPerWeek >= 0.1);
  const down = trends.filter((t) => t.hi < 0 && t.pctPerWeek <= -0.3);
  const flat = trends.filter(
    (t) => !up.includes(t) && !down.includes(t) && t.hi < 0.5 && t.points.length >= 5 && t.spanDays >= 21,
  );
  const unsure = trends.filter((t) => !up.includes(t) && !down.includes(t) && !flat.includes(t));
  const label = area === 'fuerza' ? 'Fuerza' : 'Potencia';
  const between = (t: LiftTrend) => `entre ${signed(t.lo)} y ${signed(t.hi)} %`;
  const link = { to: '/progreso?tab=fuerza', label: 'Ver fuerza' };
  if (up.length)
    out.push(
      finding({
        id: `${area}-sube`,
        area,
        tone: 'bien',
        title: `${label} subiendo en ${list(up.map((t) => t.name.toLowerCase()))}`,
        detail: `Tu 1RM estimado por semana, en 6 semanas: ${up.map((t) => `${t.name} ${signed(t.pctPerWeek)} % (${between(t)})`).join(' · ')}.`,
        confidence: up.every((t) => t.points.length >= 6) ? 'alta' : 'media',
        n: up.reduce((a, t) => a + t.points.length, 0),
        link,
      }),
    );
  for (const t of [...down, ...flat]) {
    const falls = down.includes(t);
    const why = explainLift(i, t.id);
    out.push(
      finding({
        id: `${area}-${falls ? 'baja' : 'plano'}-${t.id}`,
        area,
        tone: falls ? 'ajuste' : 'atento',
        title: falls ? `${t.name} va bajando` : `${t.name}: ${Math.round(t.spanDays / 7)} semanas sin subir`,
        detail: `Su 1RM estimado cambia ${signed(t.pctPerWeek)} % por semana (${between(t)}) en ${t.points.length} entrenos.`,
        checks: why.checks,
        action: falls
          ? `${why.action} Esta semana, deja los básicos a 3 repeticiones del fallo.`
          : why.action,
        confidence: t.points.length >= 6 ? 'media' : 'baja',
        n: t.points.length,
        link,
      }),
    );
  }
  if (unsure.length)
    out.push(
      finding({
        id: `${area}-sin-senal`,
        area,
        tone: 'dato',
        title: `Aún sin tendencia clara: ${list(unsure.map((t) => t.name.toLowerCase()))}`,
        detail: `Por semana: ${unsure.map((t) => `${t.name}, ${between(t)}`).join(' · ')}. Ese rango incluye subir y quedarse igual: hacen falta más entrenos para saberlo.`,
        confidence: 'baja',
        n: unsure.reduce((a, t) => a + t.points.length, 0),
        link,
      }),
    );
  return out;
}

export function analyzeAthlete(i: AnalysisInput, gaps: Gap[]): Finding[] {
  const out = analyzeStrength(i, gaps, 'atleta');
  // Saltos con distancia.
  for (const id of i.jumpIds) {
    const by = new Map<DayKey, number>();
    for (const s of i.sets)
      if (s.exerciseId === id && s.meters && s.date >= addDays(i.today, -56))
        by.set(s.date, Math.max(by.get(s.date) ?? 0, s.meters));
    const pts = [...by.entries()].sort(([a], [b]) => (a < b ? -1 : 1));
    if (pts.length < 2) continue;
    const first = pts[0][1];
    const last = pts[pts.length - 1][1];
    const name = i.exercises[id]?.name ?? id;
    const est = slopeOf(
      pts.map(([d]) => diffDays(pts[0][0], d)),
      pts.map(([, v]) => v),
    );
    const rising = !!est && est.lo > 0;
    out.push(
      finding({
        id: `salto-${id}`,
        area: 'atleta',
        tone: rising ? 'bien' : 'dato',
        title: `${name}: ${fmt(first, 2)} → ${fmt(last, 2)} m`,
        detail: `Mejor marca por sesión en las últimas 8 semanas (${pts.length} sesiones).${rising ? '' : ' Con tan pocas marcas, la diferencia puede ser del día.'} El salto mide tu potencia de piernas, la que llevas a las patadas y a los desplazamientos.`,
        confidence: pts.length >= 4 ? 'media' : 'baja',
        n: pts.length,
      }),
    );
  }
  // Los otros deportes, uno por uno.
  const from = addDays(i.today, -28);
  const recent = (d: DayKey) => d >= from && d < i.today;
  const hard = i.kick.filter((x) => recent(x.date) && x.hardSparring).length;
  i.sports.forEach((s, k) => {
    const n = s.dates.filter(recent).length;
    if (!s.perWeek || !n) return;
    const perWeek = n / 4;
    out.push(
      finding({
        id: k ? `kick-frecuencia-${k}` : 'kick-frecuencia',
        area: 'atleta',
        tone: perWeek >= s.perWeek * 0.75 ? 'bien' : 'dato',
        title: `${s.name}: ${fmt(perWeek)} veces por semana`,
        detail: `${n === 1 ? 'Una vez' : `${n} veces`} en 4 semanas (tu semana tipo tiene ${s.perWeek})${hard && !k ? `, ${hard} con sparring fuerte` : ''}.`,
        confidence: 'media',
        n,
      }),
    );
  });
  return out;
}

/* ---------- Músculos ---------- */

export function analyzeMuscles(i: AnalysisInput, gaps: Gap[], recoveryOk: boolean): Finding[] {
  const stats = muscleStats(i.sets, i.exercises, i.today, 8);
  const thisMonday = mondayOf(i.today);
  const firstReal = i.sets.reduce<DayKey | undefined>((m, s) => (!m || s.date < m ? s.date : m), undefined);
  if (!firstReal) {
    gaps.push({
      area: 'musculos',
      text: 'Músculos: necesito al menos una semana completa de entrenos registrados.',
    });
    return [];
  }
  // Semanas completas (sin la actual) desde que hay datos, máximo 4.
  const k = Math.min(4, Math.floor(diffDays(mondayOf(firstReal), thisMonday) / 7));
  if (k < 1) {
    gaps.push({
      area: 'musculos',
      text: 'Músculos: necesito al menos una semana completa de entrenos registrados.',
    });
    return [];
  }
  const avg = new Map(
    stats.map((m) => [m.muscle, r1(m.weekly.slice(-1 - k, -1).reduce((a, b) => a + b, 0) / k)]),
  );
  // Unas vacaciones no son "todos los músculos por debajo": sin nada que mirar, no hay hallazgo.
  if (![...avg.values()].some((v) => v > 0)) {
    gaps.push({
      area: 'musculos',
      text: `Músculos: no hay series registradas en ${k === 1 ? 'la última semana completa' : `las últimas ${k} semanas completas`}.`,
    });
    return [];
  }
  const conf: Confidence = k >= 3 ? 'media' : 'baja';
  const out: Finding[] = [];
  const min = Math.min(10, i.built?.sets ?? 10);
  const inRange = MUSCLES.filter((m) => (avg.get(m) ?? 0) >= min && (avg.get(m) ?? 0) <= 20);
  // En una rutina hecha a tu tiempo, lo bajo es quedarse lejos de lo que ella misma pide.
  const low = MUSCLES.filter(
    (m) =>
      m !== 'core' && (avg.get(m) ?? 0) < (i.built ? Math.min(min, i.planAhead?.[m] ?? min) * 0.75 : min),
  );
  const per = (m: string) => `${MUSCLE_NAMES[m].toLowerCase()} ${fmt(avg.get(m) ?? 0)}`;
  if (inRange.length)
    out.push(
      finding({
        id: 'musculos-rango',
        area: 'musculos',
        tone: 'bien',
        title: `${inRange.length} de ${MUSCLES.length} músculos con ${min}-20 series por semana`,
        detail: `Promedio de ${k === 1 ? 'la última semana completa' : `las últimas ${k} semanas completas`}: ${inRange.map(per).join(', ')}.`,
        confidence: conf,
        n: k,
        link: { to: '/progreso?tab=musculos', label: 'Ver músculos' },
      }),
    );
  if (low.length && i.built)
    out.push(
      finding({
        id: 'musculos-bajo',
        area: 'musculos',
        tone: 'atento',
        title: `Menos series de las que pide tu rutina: ${list(low.slice(0, 3).map((m) => MUSCLE_NAMES[m].toLowerCase()))}`,
        detail: `Series efectivas por semana: ${low.map(per).join(', ')}.`,
        action:
          'Completa las series que faltan antes de sumar nada. Si no te alcanza el tiempo, crea una rutina con menos minutos o menos días.',
        confidence: conf,
        n: k,
        link: { to: '/progreso?tab=musculos', label: 'Ver músculos' },
      }),
    );
  if (low.length && !i.built) {
    const planLow = low.filter((m) => (i.planAhead?.[m] ?? 0) < 9.5);
    const planOk = low.filter((m) => !planLow.includes(m));
    const actions: string[] = [];
    if (planOk.length)
      actions.push(
        `En ${list(planOk.map((m) => MUSCLE_NAMES[m].toLowerCase()))} tu plan ya pide 10 o más: completa las series que faltan antes de sumar nada.`,
      );
    if (planLow.length)
      actions.push(
        recoveryOk
          ? `${cap(list(planLow.map((m) => MUSCLE_NAMES[m].toLowerCase())))}: el plan les da pocas a propósito. Si quieres que crezcan, mira la pestaña «Tu plan».`
          : `${cap(list(planLow.map((m) => MUSCLE_NAMES[m].toLowerCase())))}: el plan les da pocas; espera a que tu recuperación mejore antes de sumar series.`,
      );
    out.push(
      finding({
        id: 'musculos-bajo',
        area: 'musculos',
        tone: low.some((m) => m === 'biceps' || m === 'triceps') ? 'ajuste' : 'atento',
        title:
          low.length <= 3
            ? `Por debajo de 10 series: ${list(low.map((m) => MUSCLE_NAMES[m].toLowerCase()))}`
            : `${low.length} músculos por debajo de 10 series por semana`,
        detail: `Series efectivas por semana: ${low.map(per).join(', ')}. Con menos de 10 el estímulo para crecer es menor (Pelland et al., 2026).`,
        action: actions.join(' '),
        confidence: conf,
        n: k,
        link: { to: '/progreso?tab=musculos', label: 'Ver músculos' },
      }),
    );
  }
  // Brazos lejos del fallo.
  const arms = stats.filter(
    (m) => (m.muscle === 'biceps' || m.muscle === 'triceps') && m.rirN >= 6 && (m.rirAvg ?? 0) >= 3,
  );
  if (arms.length)
    out.push(
      finding({
        id: 'brazos-rir',
        area: 'brazos',
        tone: 'ajuste',
        title: 'Tus series de brazo terminan lejos del fallo',
        detail: `RIR medio: ${arms.map((m) => `${MUSCLE_NAMES[m.muscle].toLowerCase()} ${fmt(m.rirAvg ?? 0)}`).join(', ')}. La hipertrofia mejora cuanto más cerca del fallo terminan las series (Robinson et al., 2024).`,
        action:
          'En los curls y las extensiones apunta a RIR 0-2: la última repetición lenta y difícil, con buena técnica.',
        confidence: 'media',
        n: arms.reduce((a, m) => a + m.rirN, 0),
      }),
    );
  // Equilibrio empuje / tracción.
  const push = (avg.get('pecho') ?? 0) + (avg.get('hombros') ?? 0) * 0.5;
  const pull = avg.get('espalda') ?? 0;
  if (pull > 0 && push / pull > 1.6 && k >= 2)
    out.push(
      finding({
        id: 'equilibrio',
        area: 'musculos',
        tone: 'atento',
        title: 'Más empuje que tracción',
        detail: `Pecho y hombros suman ${fmt(push)} series contra ${fmt(pull)} de espalda. Para la postura y los hombros conviene que la espalda no se quede atrás.`,
        action: 'Completa las series de remo y jalón; si te recuperas bien, haz una serie extra de remo.',
        confidence: conf,
        n: k,
      }),
    );
  return out;
}

/* ---------- Brazos ---------- */

export function analyzeArms(i: AnalysisInput, gaps: Gap[]): Finding[] {
  const arm = i.daily
    .filter((d) => d.armCm && d.date >= addDays(i.today, -120))
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  if (arm.length < 2 || diffDays(arm[0].date, arm[arm.length - 1].date) < 14) {
    gaps.push({
      area: 'brazos',
      text: 'Brazos: mide el brazo contraído cada 2 semanas (+ → Brazo) para ver si crece.',
    });
    return [];
  }
  const a0 = arm[0];
  const a1 = arm[arm.length - 1];
  const dArm = a1.armCm! - a0.armCm!;
  const weeks = Math.round(diffDays(a0.date, a1.date) / 7);
  const waist = i.daily.filter((d) => d.waistCm).sort((a, b) => (a.date < b.date ? -1 : 1));
  const near = (date: DayKey) =>
    waist.reduce<(typeof waist)[number] | undefined>(
      (best, w) =>
        !best || Math.abs(diffDays(w.date, date)) < Math.abs(diffDays(best.date, date)) ? w : best,
      undefined,
    );
  const w0 = near(a0.date);
  const w1 = near(a1.date);
  const dWaist = w0 && w1 && w0 !== w1 ? w1.waistCm! - w0.waistCm! : undefined;
  const waistText =
    dWaist === undefined
      ? 'Sin dos medidas de cintura para comparar.'
      : `Cintura ${signed(dWaist)} cm en el mismo tiempo.`;
  if (dArm >= 0.3)
    return [
      finding({
        id: 'brazo-medida',
        area: 'brazos',
        tone: arm.length < 4 || (dWaist !== undefined && dWaist > 1.5) ? 'dato' : 'bien',
        title: `Brazo ${signed(dArm)} cm en ${weeks} semanas`,
        detail: `${fmt(a0.armCm!)} → ${fmt(a1.armCm!)} cm. ${waistText} ${dWaist !== undefined && dWaist > 1.5 ? 'Parte puede ser grasa: mira que el peso no suba muy rápido.' : arm.length < 4 ? 'Con menos de 4 medidas, parte puede ser cómo quedó puesta la cinta.' : 'Si la cintura casi no se mueve, lo más probable es que sea músculo.'}`,
        confidence: arm.length >= 4 ? 'media' : 'baja',
        n: arm.length,
      }),
    ];
  return [
    finding({
      id: 'brazo-medida',
      area: 'brazos',
      tone: weeks >= 6 ? 'atento' : 'dato',
      title: `Brazo ${signed(dArm)} cm en ${weeks} semanas`,
      detail: `${fmt(a0.armCm!)} → ${fmt(a1.armCm!)} cm. ${waistText} Los cambios son de milímetros: hacen falta varias semanas para verlos.`,
      action:
        weeks >= 6
          ? 'Revisa las tres cosas que más pesan: 10 o más series de bíceps y tríceps por semana, RIR 0-2 en los aislados, y que el peso suba despacio (si no sube, falta comida).'
          : undefined,
      confidence: arm.length >= 4 ? 'media' : 'baja',
      n: arm.length,
    }),
  ];
}

/* ---------- Cuerpo ---------- */

export function analyzeBody(i: AnalysisInput, gaps: Gap[]): Finding[] {
  // Una rutina hecha en Loop no pide subir de peso: no se juzga la báscula.
  if (i.built) return [];
  const change = weightChange(i);
  if (!change) {
    gaps.push({
      area: 'cuerpo',
      text: 'Cuerpo: con 2 o 3 pesajes por semana sé si comes suficiente sin contar calorías. Si prefieres no pesarte, la cintura y el brazo cada 2 semanas también sirven.',
    });
    return [];
  }
  const pts = i.daily.filter((d) => d.weightKg).map((d) => ({ date: d.date, kg: d.weightKg! }));
  const waists = i.daily.filter((d) => d.waistCm).map((d) => ({ date: d.date, cm: d.waistCm! }));
  const decision = nutritionDecision(pts, waists, i.today);
  const target = i.weightGainKgPerMonth;
  const slow = change.hi < target * 0.6;
  const fast = change.lo > target * 1.5;
  const known = slow || fast || change.hi - change.lo <= target * 2;
  const rateText = `Vas a ${signed(change.value)} kg por mes; con ${change.n} pesajes, el ritmo real está entre ${signed(change.lo)} y ${signed(change.hi)}.`;
  const base = {
    id: 'peso',
    area: 'cuerpo' as const,
    confidence: (slow || fast ? (change.n >= 12 ? 'alta' : 'media') : 'baja') as Confidence,
    n: change.n,
    link: { to: '/progreso?tab=cuerpo', label: 'Ver peso' },
  };
  if (slow || (decision.action === 'sumar' && !fast))
    return [
      finding({
        ...base,
        tone: slow ? 'ajuste' : 'atento',
        title: 'El peso no está subiendo',
        detail: `${rateText} ${slow ? '' : `${decision.reason} Todavía puede ser la variación normal del cuerpo. `}Tu plan busca ≈ ${fmt(target)} kg por mes.`,
        action:
          'Sin contar nada: suma una porción de carbohidrato al almuerzo y a la cena (arroz, papa o arepa), o avena y banano al batido. Revisa en 2 semanas.',
      }),
    ];
  if (fast || decision.action === 'quitar')
    return [
      finding({
        ...base,
        tone: 'atento',
        title: 'Subes más rápido de lo que pide el plan',
        detail: `${rateText} ${decision.action === 'quitar' ? `${decision.reason} ` : ''}Tu plan busca ≈ ${fmt(target)} kg por mes; muy por encima, buena parte suele ser grasa.`,
        action:
          'Quita la porción extra (o el segundo batido) y revisa en 2 semanas. No hace falta hacer dieta.',
      }),
    ];
  if (!known)
    return [
      finding({
        ...base,
        tone: 'dato',
        title: 'Tu ritmo de peso aún no está claro',
        detail: `${rateText} El peso se mueve mucho de un día a otro: con 2 o 3 pesajes por semana durante 6 semanas se aclara.`,
      }),
    ];
  return [
    finding({
      ...base,
      tone: 'bien',
      title: 'Subes al ritmo del plan',
      detail: `${rateText} El plan busca ≈ ${fmt(target)} kg por mes: lento, para que sea sobre todo músculo.`,
      confidence: 'media',
    }),
  ];
}

/* ---------- Comida ---------- */

/** Agrupa las comidas de un día: registros a menos de 90 min son la misma comida. */
export function mealsOf(entries: { ts: number; proteinG: number }[]): number[] {
  const sorted = [...entries].sort((a, b) => a.ts - b.ts);
  const meals: number[] = [];
  let lastTs = -Infinity;
  for (const e of sorted) {
    if (e.ts - lastTs > 90 * 60e3) meals.push(0);
    meals[meals.length - 1] += e.proteinG;
    lastTs = e.ts;
  }
  return meals;
}

export function analyzeFood(i: AnalysisInput, gaps: Gap[]): Finding[] {
  const out: Finding[] = [];
  const from = addDays(i.today, -14);
  const byDay = new Map<DayKey, typeof i.food>();
  for (const f of i.food)
    if (f.date >= from && f.date < i.today) byDay.set(f.date, [...(byDay.get(f.date) ?? []), f]);
  const days = [...byDay.keys()].sort();
  const min = Math.round(i.bodyweight * i.proteinPerKg[0]);
  const perMeal = Math.round(i.bodyweight * 0.4);

  // Creatina (no depende de registrar comida).
  const cDays = i.daily.filter((d) => d.date >= from && d.date < i.today);
  const creatine = cDays.filter((d) => d.creatine).length;
  if (cDays.length >= 7 && !i.noCreatine)
    out.push(
      finding({
        id: 'creatina',
        area: 'comida',
        tone: creatine >= 11 ? 'bien' : 'atento',
        title: `Creatina ${creatine} de 14 días`,
        detail:
          creatine >= 11
            ? 'Funciona por acumulación en el músculo: así de constante, está haciendo su trabajo.'
            : 'Funciona por acumulación: lo que cuenta es tomarla todos los días, a la hora que sea.',
        confidence: 'alta',
        n: 14,
      }),
    );

  if (days.length < 4) {
    gaps.push({
      area: 'comida',
      text: 'Comida: escribe lo que comes 4 días (aunque sea aproximado) y te digo cómo vas con la proteína.',
    });
    return out;
  }
  if (i.noWeight) {
    gaps.push({
      area: 'comida',
      text: 'Comida: con tu peso (una vez, si quieres) te digo cómo vas con la proteína.',
    });
    return out;
  }
  const totals = days.map((d) => byDay.get(d)!.reduce((a, e) => a + e.proteinG, 0));
  const covered = totals.filter((t) => t >= min).length;
  const avg = Math.round(mean(totals));
  const share = covered / days.length;
  out.push(
    finding({
      id: 'proteina',
      area: 'comida',
      tone: share >= 0.7 ? 'bien' : share >= 0.4 ? 'atento' : 'ajuste',
      title: `Proteína cubierta ${covered} de ${days.length} días registrados`,
      detail: `Promedio ≈ ${avg} g para un mínimo de ${min} g (${i.proteinPerKg[0]} g por kg). ${share < 0.7 ? 'Si algunos días no registraste todo, la cifra real es mayor.' : 'Más allá de ≈ 1.6 g/kg el beneficio extra es pequeño (Morton et al., 2018): no hace falta pasarse.'}`,
      action:
        share < 0.7
          ? 'Lo más fácil: una fuente de proteína en cada comida (huevos, pollo, carne, atún, yogur griego, fríjoles con queso) y el batido después del gimnasio.'
          : undefined,
      confidence: days.length >= 7 ? 'media' : 'baja',
      n: days.length,
    }),
  );
  // Reparto por comidas.
  const meals = days.map((d) => mealsOf(byDay.get(d)!));
  const good = mean(meals.map((m) => m.filter((p) => p >= perMeal * 0.8).length));
  const nMeals = mean(meals.map((m) => m.length));
  if (share >= 0.5 && nMeals <= 2.5)
    out.push(
      finding({
        id: 'reparto',
        area: 'comida',
        tone: 'dato',
        title: 'Llegas a la proteína con pocas comidas grandes',
        detail: `≈ ${fmt(nMeals)} comidas con registro por día. Funciona: una dosis grande se aprovecha por más horas (Trommelen et al., 2023). Repartirla en 3-4 tiempos de ≈ ${perMeal} g sigue siendo lo más estudiado (Schoenfeld y Aragon, 2018).`,
        confidence: 'baja',
        n: days.length,
      }),
    );
  else if (share < 0.7 && good < 3)
    out.push(
      finding({
        id: 'reparto',
        area: 'comida',
        tone: 'dato',
        title: `≈ ${fmt(good)} comidas al día con buena proteína`,
        detail: `Una comida "con buena proteína" tiene ≈ ${perMeal} g (0.4 g por kg). Cuatro así cubren tu mínimo sin pensarlo (Schoenfeld y Aragon, 2018).`,
        action: 'Agrega proteína al desayuno o a las onces, que suelen ser las comidas más flojas.',
        confidence: 'baja',
        n: days.length,
      }),
    );
  // Variedad (solo con platos descritos).
  const described = days.filter((d) => byDay.get(d)!.some((e) => e.estimated));
  if (described.length >= 4) {
    const withVeg = described.filter((d) => byDay.get(d)!.some((e) => e.veg)).length;
    if (withVeg / described.length < 0.6)
      out.push(
        finding({
          id: 'variedad',
          area: 'comida',
          tone: 'dato',
          title: `Fruta o verdura en ${withVeg} de ${described.length} días`,
          detail:
            'No cambia la proteína, pero la fruta y la verdura aportan fibra, vitaminas y potasio que el entrenamiento también pide.',
          action: 'Una fruta en el desayuno o una ensalada en el almuerzo basta.',
          confidence: 'baja',
          n: described.length,
        }),
      );
  }
  return out;
}

/* ---------- Recuperación ---------- */

export function analyzeRecovery(i: AnalysisInput, gaps: Gap[]): { findings: Finding[]; recoveryOk: boolean } {
  const out: Finding[] = [];
  const all = nights(i, 14);
  const sleep = all.map((x) => x.v);
  let recoveryOk = true;
  if (sleep.length >= 5) {
    const avg = mean(sleep);
    const week = addDays(i.today, -7);
    const change = diffOfMeans(
      all.filter((x) => x.date > week).map((x) => x.v),
      all.filter((x) => x.date <= week).map((x) => x.v),
    );
    const drop = change && change.p < 0.05 ? -change.value : 0;
    const short = sleepShortfall(all, i.today, i.sleepTarget[0]);
    const helps = impactOf(i.impacts, 'sueno', 'fuerza') ?? impactOf(i.impacts, 'sueno', 'cuerpo');
    if (avg < 7) recoveryOk = false;
    out.push(
      finding({
        id: 'sueno',
        area: 'recuperacion',
        tone: avg >= i.sleepTarget[0] ? 'bien' : avg < 7 ? 'ajuste' : 'atento',
        title: `Sueño: ${fmt(avg)} h de promedio`,
        detail: `${sleep.length} noches registradas en 2 semanas; la meta es ${i.sleepTarget[0]}-${i.sleepTarget[1]} h.${short && short.hours >= 1 ? ` En los últimos 7 días te faltaron ${fmt(short.hours)} h para llegar.` : ''}${drop >= 0.5 ? ` Esta semana bajó ${fmt(drop)} h por noche.` : ''} ${helps && helps.effect!.value > 0 ? `En tus datos se nota: ${helps.outcome === 'fuerza' ? `rindes ${fmt(helps.effect!.value)} % más` : `amaneces ${fmt(helps.effect!.value, 0)} puntos mejor`} cuando duermes ${fmt(i.sleepTarget[0])} h o más.` : 'Dormir poco empeora el rendimiento y la recuperación (Craven et al., 2022).'}`,
        action:
          avg < i.sleepTarget[0]
            ? 'La palanca más barata: acostarte 30 minutos antes 5 noches por semana. Los días de gimnasio temprano, más.'
            : undefined,
        confidence: sleep.length >= 10 ? 'alta' : 'media',
        n: sleep.length,
      }),
    );
  } else
    gaps.push({ area: 'recuperacion', text: 'Sueño: registra 5 noches (o haz el check-in) para verlo.' });

  const reg = sleepRegularity(i.daily, i.today);
  if (reg)
    out.push(
      finding({
        id: 'regularidad',
        area: 'recuperacion',
        tone: 'dato',
        title: `Te acuestas hacia las ${reg.bed}, con ${reg.bedSpread} min de variación`,
        detail: `Te levantas hacia las ${reg.wake} (±${reg.wakeSpread} min), en ${reg.nights} noches de 2 semanas. Acostarse y levantarse a horas parecidas importa para la salud y el rendimiento, además de cuánto duermes (Sletten et al., 2023). No hay un límite exacto: mientras menos varíe, mejor.`,
        confidence: reg.nights >= 10 ? 'media' : 'baja',
        n: reg.nights,
        link: { to: '/progreso?tab=recuperacion', label: 'Ver sueño' },
      }),
    );

  const ck = i.checkins.filter((c) => c.date > addDays(i.today, -14) && c.date <= i.today);
  if (ck.length >= 5) {
    const avg = mean(ck.map((c) => c.score));
    const recent = ck.filter((c) => c.date > addDays(i.today, -7)).map((c) => c.score);
    const prev = ck.filter((c) => c.date <= addDays(i.today, -7)).map((c) => c.score);
    const change = diffOfMeans(recent, prev);
    const drop = change && change.p < 0.05 ? -change.value : 0;
    const fell = drop >= 5;
    if (avg < 60 || fell) recoveryOk = false;
    if (avg < 60 || fell)
      out.push(
        finding({
          id: 'readiness',
          area: 'recuperacion',
          tone: 'atento',
          title: fell
            ? `Tu readiness bajó ${Math.round(drop)} puntos esta semana`
            : `Readiness bajo: ${Math.round(avg)} de promedio`,
          detail: `${ck.length} check-ins en 2 semanas. Suele ser sueño, estrés o carga acumulada de todo lo que entrenas.`,
          action:
            'Si sigue así una semana más, adelanta la descarga desde el Plan. Una semana suave no hace perder músculo.',
          confidence: 'media',
          n: ck.length,
          link: { to: '/plan', label: 'Ver el plan' },
        }),
      );
    else
      out.push(
        finding({
          id: 'readiness',
          area: 'recuperacion',
          tone: 'bien',
          title: `Readiness estable: ${Math.round(avg)} de promedio`,
          detail: `${ck.length} check-ins en 2 semanas, sin caídas que se salgan de lo normal.`,
          confidence: 'media',
          n: ck.length,
        }),
      );
    for (const [key, label] of [
      ['knee', 'Rodilla'],
      ['lowBack', 'Espalda baja'],
    ] as const) {
      const lastWeek = ck.filter((c) => c.date > addDays(i.today, -7));
      const pain = lastWeek.filter((c) => c.answers[key] > 3).length;
      if (pain >= 3) {
        recoveryOk = false;
        out.push(
          finding({
            id: `dolor-${key}`,
            area: 'recuperacion',
            tone: 'ajuste',
            title: `${label} con dolor ${pain} de los últimos ${lastWeek.length} check-ins`,
            detail:
              'Dolor de más de 3/10 varios días seguidos es una señal para bajar la carga, no para aguantar.',
            action:
              'Sigue el protocolo de la Guía (lesiones y escalas): −20 % de carga en lo que moleste y menos impacto en tu otro deporte. Si no mejora en 2 semanas, consulta a un fisioterapeuta.',
            confidence: 'media',
            n: lastWeek.length,
            link: { to: '/guia/lesiones-escalas', label: 'Ver protocolo' },
          }),
        );
      }
    }
  } else
    gaps.push({ area: 'recuperacion', text: 'Readiness: haz el check-in 5 mañanas para ver su tendencia.' });

  const a = acwr(i.loads, i.today);
  if (a.ratio !== null && a.ratio > 1.5) {
    recoveryOk = false;
    out.push(
      finding({
        id: 'acwr',
        area: 'recuperacion',
        tone: 'atento',
        title: 'Subiste la carga muy rápido esta semana',
        detail: `Carga de 7 días ${fmt(a.ratio, 2)} veces tu promedio del último mes (gimnasio y tu otro deporte). Es una referencia discutida, no una regla.`,
        action: 'Vigila el sueño y el dolor; si el check-in sale amarillo, quita una serie a los accesorios.',
        confidence: 'baja',
      }),
    );
  }
  if (i.unrated)
    gaps.push({
      area: 'recuperacion',
      text: `Carga: ${i.unrated === 1 ? 'a 1 entreno' : `a ${i.unrated} entrenos`} de las últimas 4 semanas le falta el esfuerzo o la duración. Tu carga real es mayor que la que ves.`,
    });
  return { findings: out, recoveryOk };
}

/* ---------- Plan hacia adelante ---------- */

export interface PlanRowView {
  muscle: string;
  plan: number;
  real?: number;
  level: 'cubierto' | 'justo' | 'bajo';
}

export interface FuturePlan {
  rows: PlanRowView[];
  now: string[];
  nextCycle: string[];
}

/** Dónde sumar series extra para un músculo (ejercicio y día del plan). */
const EXTRA_FOR: Record<string, string> = {
  pantorrillas:
    '2-3 series extra de «Elevación de talones de pie» el Día B, bajando bien el talón y cerca del fallo; al final de la serie, repeticiones parciales en la parte de abajo (las parciales en posición estirada hicieron crecer más el gemelo que las completas; Kassiano et al., 2023)',
  aductores:
    'baja más en la búlgara y la sentadilla (la sentadilla profunda hizo crecer más los aductores que la media sentadilla; Kubo et al., 2019) y mantén la Copenhagen, que protege la rodilla',
  cuadriceps: '1 serie extra en la extensión de cuádriceps del Día B',
  pecho: '1 serie extra de fondos el Día C',
  isquios: '1 serie extra de curl femoral sentado el Día B',
  espalda: '1 serie extra de remo el Día B o de jalón el Día C',
  hombros: '1-2 series extra de elevaciones laterales el Día A o el B',
  gluteos: '1 serie extra de hip thrust el Día C',
  biceps: '1 serie extra de curl el día que te sientas mejor',
  triceps: '1 serie extra de extensión sobre la cabeza el Día A',
};

/** El plan de una rutina hecha en Loop: contra las series que ella misma busca, sin nombrar días ajenos. */
function builtPlan(
  i: AnalysisInput,
  target: number,
  realAvg: Record<string, number> | null,
  stalled: string[],
): FuturePlan {
  const rows: PlanRowView[] = MUSCLES.filter((m) => m !== 'core').map((m) => {
    const plan = r1(i.planAhead![m] ?? 0);
    // Las pantorrillas crecen con menos trabajo directo: la rutina les busca la mitad.
    const goal = m === 'pantorrillas' ? target / 2 : target;
    return {
      muscle: m,
      plan,
      real: realAvg?.[m],
      level: plan >= goal * 0.9 ? 'cubierto' : plan >= goal * 0.6 ? 'justo' : 'bajo',
    };
  });
  const bajo = rows.filter((r) => r.level === 'bajo');
  const now = [
    `Tu rutina busca unas ${fmt(target)} series por músculo y semana, según tu nivel y tu tiempo.`,
    ...(bajo.length
      ? [
          `${cap(list(bajo.map((r) => MUSCLE_NAMES[r.muscle].toLowerCase())))} reciben menos: no caben en tus minutos o tu equipo no los trabaja directo. Si un día tienes tiempo, usa «+ Serie extra» en la sesión.`,
        ]
      : []),
    'En la semana 8, la de descarga, no sumes nada: el volumen baja a propósito.',
  ];
  const nextCycle = [
    'Al terminar el bloque, crea tu siguiente rutina desde Hoy. Tus cargas y récords se quedan.',
    ...(bajo.length
      ? [
          `Para dar más a ${list(bajo.slice(0, 2).map((r) => MUSCLE_NAMES[r.muscle].toLowerCase()))}, suma minutos o un día, o elígelo como prioridad.`,
        ]
      : []),
    ...(stalled.length
      ? [`Cambia la variante de ${list(stalled.map((s) => s.toLowerCase()))}: lleva semanas sin subir.`]
      : []),
  ];
  return { rows, now, nextCycle };
}

export function futurePlan(
  i: AnalysisInput,
  realAvg: Record<string, number> | null,
  recoveryOk: boolean,
  stalled: string[],
): FuturePlan | null {
  if (!i.planAhead) return null;
  if (i.built) return builtPlan(i, i.built.sets, realAvg, stalled);
  const rows: PlanRowView[] = MUSCLES.filter((m) => m !== 'core').map((m) => {
    const plan = r1(i.planAhead![m] ?? 0);
    return {
      muscle: m,
      plan,
      real: realAvg?.[m],
      level: plan >= 12 ? 'cubierto' : plan >= 9.5 ? 'justo' : 'bajo',
    };
  });
  const bajo = rows.filter((r) => r.level === 'bajo');
  const justo = rows.filter((r) => r.level === 'justo');
  const now: string[] = [];
  const pre = recoveryOk ? '' : 'Cuando tu recuperación mejore (sueño y readiness), ';
  for (const r of bajo)
    now.push(
      `${pre ? `${pre}${MUSCLE_NAMES[r.muscle].toLowerCase()}` : MUSCLE_NAMES[r.muscle]} (${fmt(r.plan)} series por semana en el plan): ${EXTRA_FOR[r.muscle] ?? 'suma 2 series extra'}. Usa «+ Serie extra» en la sesión: no cambia tu programa.`,
    );
  if (justo.length)
    now.push(
      `${cap(list(justo.map((r) => MUSCLE_NAMES[r.muscle].toLowerCase())))} van justo en 10. ${recoveryOk ? 'Con buena recuperación, ' : 'Si te recuperas bien, '}${justo
        .map((r) => EXTRA_FOR[r.muscle])
        .filter(Boolean)
        .slice(0, 2)
        .join(' y ')} les da margen.`,
    );
  const arms = rows.filter((r) => r.muscle === 'biceps' || r.muscle === 'triceps');
  if (arms.every((r) => r.level === 'cubierto'))
    now.push(
      `Brazos: el plan les da ${arms.map((r) => `${fmt(r.plan)} series a ${MUSCLE_NAMES[r.muscle].toLowerCase()}`).join(' y ')} por semana, bien cubiertos. Lo que más suma ahora es terminar los aislados a RIR 0-2 y no saltarte el Día B.`,
    );
  now.push(
    'No sumes extras en las semanas de descarga (8 y 16) ni en el pico (13-16): ahí el volumen baja a propósito.',
  );

  const priority = [...rows].sort((a, b) => (a.real ?? a.plan) - (b.real ?? b.plan)).slice(0, 2);
  const nextCycle = [
    'Arranca con 2 semanas de volumen moderado y sube: 10-16 series por músculo y semana; más para el que quieras priorizar (Pelland et al., 2026).',
    `Prioriza ${list(priority.map((r) => MUSCLE_NAMES[r.muscle].toLowerCase()))}: son los que menos series ${realAvg ? 'hicieron' : 'tienen en el plan'}.`,
    ...(stalled.length
      ? [
          `Cambia la variante o el rango de repeticiones de ${list(stalled.map((s) => s.toLowerCase()))}, que se estancaron.`,
        ]
      : []),
    'Brazos: mantén la extensión sobre la cabeza y los curls con el hombro atrás (inclinado o bayesiano) y otro con el codo adelante (predicador); combinar ángulos crece más parejo.',
    'Potencia: cargadas y saltos 2 veces por semana, pocas repeticiones y descanso completo. En atletas de deportes de combate, el entrenamiento pliométrico mejoró el salto, la fuerza máxima y los cambios de dirección, con 2 sesiones por semana como dosis mínima (Ojeda-Aravena et al., 2023).',
    'Kickboxing y pesas en días distintos o sesiones separadas: juntos no frenan el músculo ni la fuerza máxima, pero sí pueden frenar la potencia (Schumann et al., 2022).',
    'Descarga cada 4-6 semanas, o antes si el readiness baja dos semanas seguidas.',
  ];
  return { rows, now, nextCycle };
}

/* ---------- Tendencias ---------- */

export interface TrendRow {
  id: string;
  label: string;
  unit: string;
  /** Semanas completas; la semana en curso va en `current` cuando el valor es una suma. */
  values: (number | null)[];
  digits: number;
  /** Suma de la semana en curso (series, carga): no se compara con semanas completas. */
  current?: number | null;
}

export function trends(i: AnalysisInput, weeks = 8): { mondays: DayKey[]; rows: TrendRow[] } {
  const m0 = mondayOf(i.today);
  const mondays = Array.from({ length: weeks }, (_, k) => addDays(m0, (k - weeks + 1) * 7));
  const inWeek = (d: DayKey, m: DayKey) => d >= m && d <= addDays(m, 6) && d <= i.today;
  const avgOf = (xs: number[]) => (xs.length ? mean(xs) : null);
  const rows: TrendRow[] = [];
  const add = (
    id: string,
    label: string,
    unit: string,
    values: (number | null)[],
    digits = 0,
    min = 2,
    sum = false,
  ) => {
    const current = sum ? values[values.length - 1] : undefined;
    const vals = sum ? [...values.slice(0, -1), null] : values;
    if (vals.filter((v) => v !== null).length >= min)
      rows.push({ id, label, unit, values: vals, digits, ...(sum ? { current } : {}) });
  };
  add(
    'series',
    'Series efectivas',
    'por semana',
    mondays.map((m) => {
      const n = i.sets.filter(
        (s) => inWeek(s.date, m) && (s.rir === undefined || s.rir === null || s.rir <= 4),
      ).length;
      return n || null;
    }),
    0,
    2,
    true,
  );
  for (const id of i.mainIds) {
    add(
      `e1rm-${id}`,
      i.exercises[id]?.name ?? id,
      'kg (1RM est.)',
      mondays.map((m) => {
        const v = i.sets
          .filter((s) => s.exerciseId === id && s.e1rm && inWeek(s.date, m))
          .map((s) => s.e1rm!);
        return v.length ? Math.max(...v) : null;
      }),
      1,
      3,
    );
  }
  add(
    'peso',
    'Peso',
    'kg (promedio)',
    mondays.map((m) => avgOf(i.daily.filter((d) => d.weightKg && inWeek(d.date, m)).map((d) => d.weightKg!))),
    1,
  );
  add(
    'brazo',
    'Brazo',
    'cm',
    mondays.map((m) => avgOf(i.daily.filter((d) => d.armCm && inWeek(d.date, m)).map((d) => d.armCm!))),
    1,
  );
  add(
    'proteina',
    'Proteína',
    'g/día (días registrados)',
    mondays.map((m) => {
      const by = new Map<DayKey, number>();
      for (const f of i.food) if (inWeek(f.date, m)) by.set(f.date, (by.get(f.date) ?? 0) + f.proteinG);
      return avgOf([...by.values()]);
    }),
  );
  add(
    'sueno',
    'Sueño',
    'h (promedio)',
    mondays.map((m) =>
      avgOf(
        Array.from({ length: 7 }, (_, k) => addDays(m, k))
          .filter((d) => d <= i.today)
          .map(
            (d) =>
              i.daily.find((x) => x.date === d)?.sleepH ??
              i.checkins.find((c) => c.date === d && !c.sleepAssumed)?.answers.sleepH,
          )
          .filter((x): x is number => !!x),
      ),
    ),
    1,
  );
  add(
    'readiness',
    'Readiness',
    'promedio',
    mondays.map((m) => avgOf(i.checkins.filter((c) => inWeek(c.date, m)).map((c) => c.score))),
  );
  add(
    'kick',
    i.sports.length === 1 ? i.sports[0].name : 'Tus deportes',
    'carga (min × RPE)',
    mondays.map((m) => {
      const v = i.kick.filter((k) => inWeek(k.date, m)).reduce((a, k) => a + k.minutes * k.rpe, 0);
      return v || null;
    }),
    0,
    2,
    true,
  );
  return { mondays, rows };
}

/* ---------- Todo junto ---------- */

export interface Analysis {
  findings: Finding[];
  top: Finding[];
  gaps: Gap[];
  plan: FuturePlan | null;
  recoveryOk: boolean;
  counts: { sets: number; foodDays: number; checkins: number; weighIns: number };
}

export function analyze(i: AnalysisInput): Analysis {
  const gaps: Gap[] = [];
  const rec = analyzeRecovery(i, gaps);
  const strength = analyzeStrength(i, gaps);
  const muscles = analyzeMuscles(i, gaps, rec.recoveryOk);
  const findings = [
    ...analyzeAdherence(i, gaps),
    ...analyzeAway(i),
    ...strength,
    ...analyzeAthlete(i, gaps),
    ...muscles,
    ...analyzeArms(i, gaps),
    ...analyzeBody(i, gaps),
    ...analyzeFood(i, gaps),
    ...rec.findings,
  ];
  // Promedio real por músculo (para el plan): mismas cuentas que en analyzeMuscles.
  const stats = muscleStats(i.sets, i.exercises, i.today, 8);
  const firstReal = i.sets.reduce<DayKey | undefined>((m, s) => (!m || s.date < m ? s.date : m), undefined);
  const k = firstReal ? Math.min(4, Math.floor(diffDays(mondayOf(firstReal), mondayOf(i.today)) / 7)) : 0;
  const realAvg = k
    ? Object.fromEntries(
        stats.map((m) => [m.muscle, r1(m.weekly.slice(-1 - k, -1).reduce((a, b) => a + b, 0) / k)]),
      )
    : null;
  const stalled = strength.filter((f) => f.id.startsWith('fuerza-plano-')).map((f) => f.title.split(':')[0]);
  const sorted = [...findings].sort((a, b) => b.score - a.score);
  return {
    findings: sorted,
    top: sorted.filter((f) => f.tone !== 'dato').slice(0, 3),
    gaps,
    plan: futurePlan(i, realAvg, rec.recoveryOk, stalled),
    recoveryOk: rec.recoveryOk,
    counts: {
      sets: i.sets.length,
      foodDays: new Set(i.food.map((f) => f.date)).size,
      checkins: i.checkins.length,
      weighIns: i.daily.filter((d) => d.weightKg).length,
    },
  };
}
