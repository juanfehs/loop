import type { DayId, Exercise, Prescription, Program } from './programSchema';
import { addDays, diffDays, mondayOf, type DayKey } from '../domain/dates';
import type { WeekSlot } from '../domain/calendar';
import { cycleOf, SE } from './sources';

/**
 * Entreno sin equipo: tres sesiones de cuerpo completo para hacer en cualquier lado (vacaciones,
 * viajes, semanas sin gimnasio). Es un programa aparte con la misma forma que el del ciclo 2, así
 * que usa el mismo modo entreno, pero NO toca el programa del ciclo 2 ni cuenta para su
 * constancia o su progresión de cargas.
 *
 * La base: con peso corporal la carga es baja, y con cargas bajas el músculo crece parecido si la
 * serie termina cerca del fallo (Schoenfeld et al., 2017; Robinson et al., 2024). Las flexiones
 * dieron una hipertrofia parecida al press de banca con carga equivalente (Kikuchi y Nakazato,
 * 2017). Se progresa con repeticiones, con una variante más difícil o con una mochila cargada.
 */

export const SE_WEEKS = 4;
/** Si pasan 21 días o más sin entrenos sin equipo, el bloque vuelve a la semana 1. */
export const SE_RESTART_DAYS = 21;

const yt = (q: string) =>
  `https://www.youtube.com/results?search_query=${encodeURIComponent(q).replace(/%20/g, '+')}`;

const P = {
  push: 'Empuje horizontal (sin equipo)',
  tri: 'Tríceps (sin equipo)',
  vpush: 'Empuje vertical (sin equipo)',
  pull: 'Jalón (sin equipo)',
  bi: 'Bíceps (sin equipo)',
  quad: 'Cuádriceps (sin equipo)',
  ham: 'Isquios (sin equipo)',
  glute: 'Glúteo (sin equipo)',
  calf: 'Pantorrilla (sin equipo)',
  rear: 'Hombro posterior (sin equipo)',
  add: 'Aductores (sin equipo)',
  core: 'Core (sin equipo)',
  jump: 'Salto (sin equipo)',
  plyo: 'Empuje pliométrico (sin equipo)',
  kick: 'Kickboxing (sin equipo)',
} as const;

type Def = [
  id: string,
  name: string,
  pattern: string,
  category: Exercise['category'],
  equipment: string,
  query: string,
  rest: string,
  note: string,
  muscles: Record<string, number>,
];

const PUSH = { pecho: 1, triceps: 0.5, hombros: 0.5 };
const PULL = { espalda: 1, biceps: 0.5 };
const MOCHILA = ' · mochila opcional';

// prettier-ignore
const DEFS: Def[] = [
  // Empuje horizontal: de la más fácil a la más difícil.
  ['se_pushup_incline', 'Flexiones inclinadas', P.push, 'accesorio', 'mesa, cama o pared', 'incline push up', '60 s', 'Manos en una mesa, la cama o la pared: la versión fácil. Cuerpo recto de la cabeza a los talones.', PUSH],
  ['se_pushup', 'Flexiones', P.push, 'accesorio', `peso corporal${MOCHILA}`, 'push up proper form', '60 s', 'Cuerpo recto, codos a unos 45°, pecho casi al piso. Si haces más de 20 con 2 de reserva, pasa a pies elevados o ponte la mochila.', PUSH],
  ['se_decline_pushup', 'Flexiones con pies elevados', P.push, 'accesorio', `silla o cama${MOCHILA}`, 'decline push up', '60 s', 'Pies en una silla o la cama: más hombro y pecho alto. Más alto, más difícil.', PUSH],
  ['se_deficit_pushup', 'Flexiones en déficit', P.push, 'accesorio', 'dos sillas o pilas de libros', 'deficit push up', '60 s', 'Manos sobre libros o dos sillas para bajar más que el pecho: más estiramiento del pectoral.', PUSH],
  ['se_archer_pushup', 'Flexiones arquero', P.push, 'accesorio', 'peso corporal', 'archer push up progression', '60 s', 'Un brazo hace el trabajo y el otro va estirado de apoyo. Anota las repeticiones por lado.', PUSH],
  // Tríceps.
  ['se_close_pushup', 'Flexiones cerradas', P.tri, 'accesorio', `peso corporal${MOCHILA}`, 'close grip push up triceps', '60 s', 'Manos debajo del pecho, codos pegados al cuerpo. Más difícil: pies elevados.', { triceps: 1, pecho: 0.5, hombros: 0.5 }],
  ['se_chair_dip', 'Fondos en silla', P.tri, 'accesorio', 'silla firme o cama', 'bench dips proper form', '60 s', 'Manos en el borde de una silla firme; piernas dobladas (fácil) o estiradas (difícil). Baja hasta unos 90° de codo. Si molesta el hombro, cámbialos por la extensión de tríceps en mesa.', { triceps: 1, pecho: 0.5 }],
  ['se_triceps_ext', 'Extensión de tríceps en mesa', P.tri, 'accesorio', 'mesa o mueble firme', 'bodyweight triceps extension table', '60 s', 'Manos en el borde de una mesa firme y cuerpo recto: dobla los codos hasta llevar la frente bajo el borde y estira. Más vertical, más fácil. Trabaja el tríceps estirado.', { triceps: 1 }],
  // Empuje vertical.
  ['se_pike_pushup', 'Flexiones pica', P.vpush, 'accesorio', 'peso corporal', 'pike push up', '60 s', 'Cadera alta en V invertida; la cabeza baja adelante de las manos. Más difícil: pies en una silla.', { hombros: 1, triceps: 0.5 }],
  ['se_pike_elevated', 'Flexiones pica con pies elevados', P.vpush, 'accesorio', 'silla o cama', 'elevated pike push up', '60 s', 'Pies en una silla o la cama y cadera arriba: casi un press militar con tu peso.', { hombros: 1, triceps: 0.5 }],
  // Jalón.
  ['se_inverted_row', 'Remo invertido', P.pull, 'accesorio', 'mesa firme', 'inverted row under table', '60 s', 'Acostado bajo una mesa firme (pruébala antes de colgarte), agarra el borde y lleva el pecho a la mesa. Más difícil: pies más adelante o sobre una silla. Sin mesa: remo con mochila.', PULL],
  ['se_chin_row', 'Remo invertido supino', P.pull, 'accesorio', 'mesa firme', 'underhand inverted row', '60 s', 'Como el remo invertido, con las palmas hacia ti y las manos más juntas: más bíceps.', PULL],
  ['se_backpack_row', 'Remo con mochila', P.pull, 'accesorio', 'mochila', 'one arm backpack row', '60 s', 'Mano libre en una silla, espalda recta, lleva el codo atrás con la mochila cargada y pausa 1 s arriba.', PULL],
  ['se_pullup', 'Dominadas', P.pull, 'accesorio', 'barra (parque o marco firme)', 'pull up proper form', '90 s', 'Si encuentras una barra, mejor que el remo. Baja controlado hasta estirar los brazos.', PULL],
  ['se_chinup', 'Dominadas supinas', P.pull, 'accesorio', 'barra (parque o marco firme)', 'chin up proper form', '90 s', 'Palmas hacia ti: más bíceps. Baja controlado hasta estirar los brazos.', PULL],
  // Bíceps.
  ['se_backpack_curl', 'Curl con mochila', P.bi, 'accesorio', 'mochila', 'backpack bicep curl', '60 s', 'Mochila con botellas de agua o libros (1 litro ≈ 1 kg), tomada de las correas. Codos quietos; baja lento hasta estirar del todo.', { biceps: 1 }],
  ['se_towel_curl', 'Curl con toalla', P.bi, 'accesorio', 'toalla', 'towel bicep curl', '60 s', 'Pisa el centro de una toalla y jala de las puntas; tú pones la resistencia empujando con la pierna. 3 s subiendo y 3 s bajando.', { biceps: 1 }],
  // Cuádriceps.
  ['se_split_squat', 'Sentadilla dividida', P.quad, 'accesorio', `peso corporal${MOCHILA}`, 'split squat form', '60 s', 'Un pie adelante y otro atrás, los dos en el piso; baja recto hasta casi tocar el piso con la rodilla de atrás. La versión fácil de la búlgara.', { cuadriceps: 1, gluteos: 1 }],
  ['se_bulgarian', 'Sentadilla búlgara', P.quad, 'accesorio', `silla, cama o sofá${MOCHILA}`, 'bulgarian split squat bodyweight', '60 s', 'Pie de atrás en una silla, la cama o el sofá. Baja controlado hasta que la rodilla de atrás casi toque el piso. Si pasas de 15 con 2 de reserva, ponte la mochila.', { cuadriceps: 1, gluteos: 1 }],
  ['se_reverse_lunge', 'Zancada atrás', P.quad, 'accesorio', `peso corporal${MOCHILA}`, 'reverse lunge form', '60 s', 'Paso largo atrás, torso recto; baja hasta casi tocar el piso con la rodilla y sube empujando con el pie de adelante.', { cuadriceps: 1, gluteos: 1 }],
  ['se_shrimp_squat', 'Sentadilla shrimp', P.quad, 'accesorio', 'peso corporal', 'shrimp squat progression', '90 s', 'A una pierna, con la otra rodilla doblada atrás. Agárrate de algo al principio.', { cuadriceps: 1, gluteos: 0.5 }],
  ['se_pistol_box', 'Pistol al sofá', P.quad, 'accesorio', 'cama o sofá', 'box pistol squat', '90 s', 'A una pierna, baja hasta sentarte en la cama o el sofá y sube sin impulso. Más bajo, más difícil.', { cuadriceps: 1, gluteos: 1 }],
  // Isquios.
  ['nordic_curl', 'Curl nórdico', P.ham, 'accesorio', 'sofá o cama para los talones', 'nordic hamstring curl progression', '90 s', 'Talones bajo el sofá o la cama (o alguien te los sostiene) y rodillas sobre una toalla. Baja lo más lento posible y empuja con las manos para volver. Si no aguantas 3, usa el curl deslizante.', { isquios: 1 }],
  ['se_slider_curl', 'Curl deslizante', P.ham, 'accesorio', 'toalla o medias en piso liso', 'sliding leg curl towel', '60 s', 'Boca arriba, talones sobre una toalla en piso liso y cadera arriba: lleva los talones hacia ti y vuelve lento sin bajar la cadera. Más difícil: a una pierna.', { isquios: 1, gluteos: 0.5 }],
  ['se_sl_rdl', 'Peso muerto a una pierna', P.ham, 'accesorio', 'mochila', 'single leg romanian deadlift', '60 s', 'Cadera atrás hasta sentir el isquio, espalda recta, mochila en la mano contraria a la pierna de apoyo.', { isquios: 1, gluteos: 1 }],
  // Glúteo.
  ['se_glute_bridge', 'Puente de glúteo', P.glute, 'accesorio', `peso corporal${MOCHILA}`, 'glute bridge', '60 s', 'Boca arriba, pies en el piso: sube la cadera y aprieta 1 s. La versión fácil del hip thrust a una pierna.', { gluteos: 1, isquios: 0.5 }],
  ['se_sl_hip_thrust', 'Hip thrust a una pierna', P.glute, 'accesorio', `sofá o cama${MOCHILA}`, 'single leg hip thrust couch', '60 s', 'Espalda alta en el sofá o la cama y un pie en el piso: sube la cadera y aprieta el glúteo 1 s arriba. Mochila sobre la cadera para más carga.', { gluteos: 1, isquios: 0.5 }],
  // Resto.
  ['se_calf', 'Elevación de talón a una pierna', P.calf, 'accesorio', 'escalón', 'single leg calf raise step', '45 s', 'En un escalón, baja el talón hasta estirar del todo, pausa abajo y sube. Al final de la serie, repeticiones parciales abajo (Kassiano et al., 2023).', { pantorrillas: 1 }],
  ['se_prone_yt', 'Y-T boca abajo', P.rear, 'accesorio', 'peso corporal', 'prone Y T raise', '45 s', 'Boca abajo, brazos en Y y luego en T con los pulgares arriba; sube y aguanta 1 s. Lento: no es de altura.', { hombros: 1, espalda: 0.5 }],
  ['se_copenhagen', 'Copenhagen en silla', P.add, 'core', 'silla o sofá', 'copenhagen plank progression', '45 s', 'De lado, la pierna de arriba sobre una silla o el sofá: rodilla apoyada (fácil) o tobillo (difícil). Cadera alta y cuerpo recto.', { aductores: 1, core: 0.5 }],
  ['se_hollow', 'Hollow', P.core, 'core', 'peso corporal', 'hollow body hold', '45 s', 'Lumbar pegada al piso, brazos y piernas estirados y un poco arriba. Si se despega la lumbar, dobla las rodillas.', { core: 1 }],
  // Atleta.
  ['se_jump_squat', 'Sentadilla con salto', P.jump, 'salto', 'peso corporal', 'jump squat landing', '45 s', 'Salta alto y aterriza suave y en silencio. Pocas y de calidad: no es para cansarte.', {}],
  ['broad_jump', 'Salto largo', P.jump, 'salto', 'peso corporal', 'broad jump technique', '60 s', 'Clava el aterrizaje y quédate quieto 1 s. Si tienes espacio y una cinta, mide la distancia.', {}],
  ['se_skater', 'Saltos de patinador', P.jump, 'salto', 'peso corporal', 'skater jumps', '45 s', 'Salta de lado a una pierna y aterriza suave; aguanta 1 s. Cambios de dirección como en el ring.', {}],
  ['se_pogo', 'Saltos de tobillo', P.jump, 'salto', 'peso corporal', 'pogo jumps', '45 s', 'Saltos cortos y rápidos solo con los tobillos y las rodillas casi estiradas: el rebote de pies para moverte en el ring.', {}],
  ['plyo_pushup', 'Flexiones pliométricas', P.plyo, 'salto', 'peso corporal', 'plyometric push up', '45 s', 'Empuja explosivo hasta despegar las manos y aterriza suave. Con las rodillas apoyadas si cuesta.', {}],
  ['se_shadowbox', 'Shadowboxing', P.kick, 'potencia', 'peso corporal', 'shadow boxing kickboxing rounds', '45 s', 'Guardia arriba y pies vivos. Combina jab-cross, patadas bajas y defensas; los últimos 30 s de cada round, a tope.', {}],
];

/** Ejercicios del entreno sin equipo (los ids nordic_curl, broad_jump y plyo_pushup son los del ciclo 2). */
export const SE_EXERCISES: Record<string, Exercise> = Object.fromEntries(
  DEFS.map(([id, name, pattern, category, equipment, query, rest, note, muscles]) => [
    id,
    { id, name, pattern, category, equipment, query, rest, note, muscles, videoUrl: yt(query) },
  ]),
);

/** Lleva mochila opcional: el editor de series pide su peso. */
export const takesBackpack = (e: Exercise) => /mochila|backpack/.test(e.equipment);

/**
 * Diccionario para contar músculos y fatiga con todas tus series: las del ciclo manda para los ids
 * que comparten (nordic_curl, broad_jump, plyo_pushup).
 */
export function withSinEquipo(exercises: Record<string, Exercise>): Record<string, Exercise> {
  return { ...SE_EXERCISES, ...exercises };
}

/* ---------- Semanas ---------- */

type Rir = [number, number];
interface RowOpts {
  perSide?: boolean;
  rir?: Rir;
  superset?: string;
  /** Series por tiempo (segundos): min y max. */
  sec?: [number, number];
}

function row(exerciseId: string, label: string, sets: number, reps: string, o: RowOpts = {}): Prescription {
  const side = o.perSide ? '/lado' : '';
  if (o.sec) {
    const [a, b] = o.sec;
    const span = a === b ? `${a}` : `${a}-${b}`;
    const txt = a >= 60 && a === b ? `${a / 60} min` : `${span} s`;
    return {
      exerciseId,
      label,
      role: 'straight',
      raw: `${sets}×${txt}${side}`,
      sets,
      perSide: !!o.perSide,
      durationSec: span,
      durationMin: a,
      durationMax: b,
      load: { type: 'bodyweight' },
      ...(o.superset ? { superset: o.superset } : {}),
    };
  }
  const [lo, hi] = reps.split('-').map(Number);
  const rirTxt = o.rir ? ` · RIR ${o.rir[0] === o.rir[1] ? o.rir[0] : `${o.rir[0]}-${o.rir[1]}`}` : '';
  return {
    exerciseId,
    label,
    role: 'straight',
    raw: `${sets}×${reps}${side}${rirTxt}`,
    sets,
    perSide: !!o.perSide,
    reps,
    repsMin: lo,
    repsMax: hi ?? lo,
    load: { type: 'bodyweight' },
    ...(o.rir ? { rirTarget: o.rir } : {}),
    ...(o.superset ? { superset: o.superset } : {}),
  };
}

const WEEK_NAMES = ['Adaptación', 'Volumen', 'Cerca del fallo', 'Cierre del bloque'];

/** Las tres sesiones de una semana del bloque (1-4). */
export function sinEquipoDays(week: number): Record<'A' | 'B' | 'C', Prescription[]> {
  // Piernas (búlgara, nórdico, zancada): un poco más lejos del fallo, por el dolor muscular y la rodilla.
  const legs: Rir = week === 1 ? [2, 3] : [1, 2];
  // Tren superior y brazos: hasta casi el fallo desde la semana 3.
  const upper: Rir = week === 1 ? [2, 3] : week === 2 ? [1, 2] : [0, 1];
  const late = week >= 3;
  const main = late ? 4 : 3;
  return {
    A: [
      row('se_jump_squat', 'Sentadilla con salto', 3, '5'),
      row('se_bulgarian', 'Búlgara', main, '8-15', { perSide: true, rir: legs }),
      row('se_pushup', 'Flexiones', main, '8-20', { rir: upper, superset: '3a' }),
      row('se_inverted_row', 'Remo invertido', main, '6-15', { rir: upper, superset: '3b' }),
      row('se_pike_pushup', 'Flexiones pica', 3, '6-12', { rir: upper, superset: '4a' }),
      row('se_backpack_curl', 'Curl con mochila', 3, '10-20', { rir: upper, superset: '4b' }),
      row('se_calf', 'Talón a una pierna', 2, '10-20', { perSide: true, rir: upper }),
      row('se_shadowbox', 'Shadowboxing', 3, '', { sec: [120, 120] }),
    ],
    B: [
      row('broad_jump', 'Salto largo', 3, '3'),
      row('nordic_curl', 'Nórdico', week === 1 ? 2 : 3, '3-6', { rir: legs }),
      row('se_sl_hip_thrust', 'Hip thrust a una pierna', 3, '10-20', {
        perSide: true,
        rir: legs,
        superset: '3a',
      }),
      row('se_close_pushup', 'Flexiones cerradas', 3, '8-20', { rir: upper, superset: '3b' }),
      row('se_chin_row', 'Remo supino', main, '6-15', { rir: upper, superset: '4a' }),
      row('se_chair_dip', 'Fondos en silla', main, '8-15', { rir: upper, superset: '4b' }),
      row('se_prone_yt', 'Y-T boca abajo', 2, '10-15', { rir: upper, superset: '5a' }),
      row('se_copenhagen', 'Copenhagen', 2, '', { perSide: true, sec: [15, 30], superset: '5b' }),
      row('se_hollow', 'Hollow', 2, '', { sec: [20, 40], superset: '6a' }),
      row('se_calf', 'Talón a una pierna', 2, '10-20', { perSide: true, rir: upper, superset: '6b' }),
    ],
    C: [
      row('plyo_pushup', 'Flexiones pliométricas', 3, '5', { superset: '1a' }),
      row('se_skater', 'Patinador', 3, '4', { perSide: true, superset: '1b' }),
      row('se_reverse_lunge', 'Zancada atrás', main, '8-15', { perSide: true, rir: legs, superset: '2a' }),
      row('se_backpack_curl', 'Curl con mochila', 3, '10-20', { rir: upper, superset: '2b' }),
      row('se_slider_curl', 'Curl deslizante', 3, '8-15', { rir: legs, superset: '3a' }),
      row('se_decline_pushup', 'Flexiones pies elevados', main, '6-15', { rir: upper, superset: '3b' }),
      row('se_inverted_row', 'Remo invertido', main, '6-15', { rir: upper, superset: '4a' }),
      row('se_triceps_ext', 'Extensión de tríceps', 3, '8-15', { rir: upper, superset: '4b' }),
      row('se_shadowbox', 'Shadowboxing', 3, '', { sec: [120, 120] }),
    ],
  };
}

/** El programa "Sin equipo" con la forma de un programa normal (para el modo entreno). */
export function buildSinEquipoProgram(base: Program): Program {
  const warm = {
    name: 'Calentamiento sin equipo',
    durationMin: '6',
    steps: [
      '1 min de trote en el sitio o saltos suaves',
      'Sentadilla profunda con pausa 8',
      '90/90 de cadera 5/lado',
      'Rotación torácica en cuadrupedia 6/lado',
      'Escápulas en plancha 10',
      'Flexiones fáciles 8',
      'Puente de glúteo 10',
      '3 saltos al 70 %',
    ],
  };
  const tmpl = (weekday: number, weekdayName: string, name: string) => ({
    weekday,
    weekdayName,
    name,
    warmup: 'A' as const,
    optionalCardio: false,
    optionalNeck: false,
  });
  return {
    ...base,
    // Tiene sus propios ejercicios: no se cambian por los del catálogo del creador.
    builder: undefined,
    meta: {
      ...base.meta,
      title: 'Sin equipo',
      weeks: SE_WEEKS,
      startDateNote: undefined,
    },
    baselinePRs: [],
    goals: [],
    bodyweightCheckpoints: [],
    blocks: [
      {
        block: 1,
        weeks: [1, SE_WEEKS],
        name: 'Sin equipo',
        method: 'Peso corporal cerca del fallo',
        summary: [
          'Tres sesiones de cuerpo completo de 35-45 min, en cualquier lado.',
          'Con peso corporal la carga es baja: el estímulo viene de terminar cerca del fallo.',
          'Progresas con repeticiones, con una variante más difícil o con la mochila.',
        ],
      },
    ],
    dayTemplates: {
      A: tmpl(1, 'Lunes', 'Empuje y cuádriceps'),
      B: tmpl(3, 'Miércoles', 'Cadena posterior y jalón'),
      C: tmpl(5, 'Viernes', 'Atleta y brazos'),
    },
    warmups: {
      A: warm,
      B: warm,
      cooldown: {
        name: 'Enfriamiento',
        durationMin: '3',
        steps: ['2 min caminando suave', 'Estiramiento de cadera, isquios, pecho y dorsal, 30 s cada uno'],
      },
      rampSets: [],
    },
    optional: {
      cardio: { ...base.optional.cardio, days: [] },
      neck: { ...base.optional.neck, days: [] },
    },
    progressionRules: [],
    exercises: SE_EXERCISES,
    weeks: Array.from({ length: SE_WEEKS }, (_, i) => ({
      week: i + 1,
      block: 1,
      name: WEEK_NAMES[i],
      deload: false,
      test: false,
      days: sinEquipoDays(i + 1),
    })),
  };
}

/* ---------- Bloque y semana ---------- */

interface SSession {
  id?: number;
  date: DayKey;
  day: DayId;
  status: string;
  cycleId?: string;
}

/**
 * Semana del bloque sin equipo que toca en `today`. El bloque arranca el lunes de tu primera sesión
 * sin equipo; si pasaron 21 días o más desde la última, vuelve a empezar en la semana 1. Después de
 * la 4 se queda en la 4.
 */
export function sinEquipoWeek(sessions: SSession[], today: DayKey): { week: number; start: DayKey } {
  const dates = [
    ...new Set(sessions.filter((s) => cycleOf(s) === SE && s.date <= today).map((s) => s.date)),
  ].sort();
  let start: DayKey | undefined;
  dates.forEach((d, k) => {
    if (k === 0 || diffDays(dates[k - 1], d) >= SE_RESTART_DAYS) start = d;
  });
  const last = dates[dates.length - 1];
  if (!start || !last || diffDays(last, today) >= SE_RESTART_DAYS) return { week: 1, start: mondayOf(today) };
  const monday = mondayOf(start);
  const week = Math.min(SE_WEEKS, Math.floor(diffDays(monday, mondayOf(today)) / 7) + 1);
  return { week, start: monday };
}

/** A, B y C de esta semana (lunes a domingo) con su estado: hechas, empezadas o pendientes. */
export function sinEquipoSlots(sessions: SSession[], today: DayKey): WeekSlot[] {
  const { week } = sinEquipoWeek(sessions, today);
  const monday = mondayOf(today);
  const sunday = addDays(monday, 6);
  const mine = sessions.filter((s) => cycleOf(s) === SE && s.date >= monday && s.date <= sunday);
  return (['A', 'B', 'C'] as DayId[]).map((day) => {
    const ofDay = mine.filter((s) => s.day === day);
    const done = ofDay.find((s) => s.status === 'done');
    const open = ofDay.find((s) => s.status !== 'done');
    return {
      date: today,
      week,
      day,
      repeat: false,
      doneId: done?.id,
      doneDate: done?.date,
      openId: open?.id,
    };
  });
}
