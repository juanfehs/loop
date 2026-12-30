import type { Impact, StudyId } from './studies';

/**
 * El impacto de un ejercicio en cada músculo, por familias de movimiento. Va aparte del conteo de series
 * (`muscles`: 1 directo, 0.5 ayuda), que sigue igual: aquí entra también lo que sostiene, como la espalda
 * baja en la sentadilla. El orden y los niveles salen de los estudios; el número exacto es de Loop.
 */
type Row = [ids: RegExp, load: Record<string, number>, text?: string, studies?: StudyId[]];

/** Lo que no carga un músculo para que cuente: movilidad, equilibrio, cardio y recuperación. */
const NONE = /^(mob|bal|re)_|cardio/;

// prettier-ignore
const FAMILIES: Row[] = [
  // Piernas
  [/bulgarian|lunge|step_up|pistol|cossack|split_squat/,
    { cuadriceps: 1, gluteos: 1, isquios: 0.5, aductores: 0.5, core: 0.25 },
    'En zancadas, sentadilla búlgara y subidas al cajón el glúteo pasa de 60 % de su máximo: tan alto como en el hip thrust.',
    ['krauseGlute']],
  [/thruster/, { cuadriceps: 1, gluteos: 0.75, hombros: 0.75, triceps: 0.5, core: 0.5, espalda: 0.25 }],
  [/leg_press/, { cuadriceps: 1, gluteos: 0.5, isquios: 0.25, pantorrillas: 0.25 },
    'En la prensa manda el cuádriceps, sea cual sea la variante.', ['martinPress']],
  [/squat|chair_stand/, { cuadriceps: 1, gluteos: 0.75, espalda: 0.5, aductores: 0.5, isquios: 0.25, core: 0.25 },
    'La sentadilla activa más el cuádriceps que el hip thrust, y el hip thrust más el glúteo que la sentadilla.',
    ['delgado', 'araujo']],
  [/leg_extension/, { cuadriceps: 1 },
    'Activa el recto femoral, la parte de adelante del muslo, más que la prensa.', ['stien']],
  [/romanian|_?rdl/, { isquios: 1, gluteos: 0.75, espalda: 0.75, core: 0.25 },
    'En el rumano los isquios trabajan más que la espalda baja; en el convencional es al revés.', ['martinDead']],
  [/deadlift/, { espalda: 1, cuadriceps: 0.75, gluteos: 0.75, isquios: 0.75, core: 0.5 },
    'En el convencional, la espalda baja y el cuádriceps se activan más que el glúteo y los isquios.',
    ['martinDead', 'andersen']],
  [/hip_thrust|bridge|pull_through/, { gluteos: 1, espalda: 0.5, isquios: 0.5, cuadriceps: 0.25 },
    'En el hip thrust el orden es siempre el mismo: glúteo, espalda baja, isquios y cuádriceps.',
    ['krauseThrust', 'delgado']],
  [/nordic/, { isquios: 1, gluteos: 0.25, pantorrillas: 0.25 },
    'De los ejercicios comparados, el nórdico es de los que más activan los isquios: más de 60 % de su máximo.',
    ['llurda', 'sahinis']],
  [/leg_curl|slider_curl/, { isquios: 1, pantorrillas: 0.25 }],
  [/calf/, { pantorrillas: 1 },
    'De pie, el gemelo creció 9 a 12 % en 12 semanas; sentado, casi nada. El sóleo creció igual de las dos formas.',
    ['kinoshita']],
  // Potencia
  [/clean|snatch|high_pull_bar/, { cuadriceps: 1, gluteos: 1, espalda: 0.75, isquios: 0.5, pantorrillas: 0.5, hombros: 0.5, core: 0.5 }],
  [/push_press/, { hombros: 1, triceps: 0.75, cuadriceps: 0.5, gluteos: 0.5, core: 0.5, pantorrillas: 0.25 }],
  [/jump|jumps/, { cuadriceps: 1, gluteos: 0.75, pantorrillas: 0.75, isquios: 0.5 }],
  [/swing/, { gluteos: 1, espalda: 0.75, isquios: 0.75, cuadriceps: 0.5, core: 0.5, hombros: 0.25 },
    'Con 16 kg, el glúteo llega a cerca de 80 % de su máximo y la espalda baja a 50 %. Con bisagra de cadera, los isquios trabajan más.',
    ['mcgill', 'delmonte']],
  [/burpee/, { cuadriceps: 0.75, pecho: 0.5, hombros: 0.5, triceps: 0.5, gluteos: 0.5, core: 0.5 }],
  [/landmine_punch/, { hombros: 0.75, core: 0.75, triceps: 0.5, pecho: 0.5, gluteos: 0.25 }],
  // Empujes
  [/pike|hspu|handstand|wall_walk/, { hombros: 1, triceps: 0.75, core: 0.5, espalda: 0.5, pecho: 0.25 }],
  [/diamond/, { triceps: 1, pecho: 0.75, hombros: 0.5, core: 0.25 },
    'Con las manos juntas, el tríceps y el pecho se activan más que con las manos normales o abiertas.',
    ['intziegianni']],
  [/push_?up/, { pecho: 1, triceps: 1, hombros: 0.5, core: 0.5 },
    'El tríceps y el pecho son los que más se activan en la flexión normal.', ['kowalski', 'intziegianni']],
  [/chair_dip/, { triceps: 1, hombros: 0.5, pecho: 0.25 },
    'En banco o silla el trabajo es sobre todo del tríceps, y pide más estiramiento al hombro.', ['mckenzie']],
  [/dips?$/, { triceps: 1, pecho: 0.75, hombros: 0.5, core: 0.25 },
    'En barras el tríceps se activa más que en banco. En anillas, parecido a las barras.', ['mckenzie']],
  [/incline_(db_)?(bench|press)/, { pecho: 1, hombros: 0.75, triceps: 0.75 },
    'A 30° es donde más trabaja la parte alta del pecho. Desde 45° manda el hombro.', ['ridao']],
  [/bench|floor_press|chest_press/, { pecho: 1, triceps: 1, hombros: 0.5 },
    'El tríceps se activa tanto como el pecho, y los dos más que el hombro.', ['stastny']],
  [/pec_deck|fly$/, { pecho: 1, hombros: 0.5 }],
  [/overhead_press|shoulder_press|landmine_press|kb_press|military/, { hombros: 1, triceps: 0.75, espalda: 0.5, core: 0.5, pecho: 0.25 },
    'De los ejercicios comparados es el que más activa la parte de adelante del hombro, y la de los lados casi tanto como la elevación lateral.',
    ['campos', 'padovanPress']],
  // Tirones
  [/muscleup/, { espalda: 1, triceps: 0.75, biceps: 0.75, pecho: 0.5, core: 0.5, hombros: 0.5 },
    'Une una dominada y un fondo. En anillas pide más bíceps y tríceps que en barra.', ['walker']],
  [/scap/, { espalda: 1 }],
  [/chin_?up/, { espalda: 1, biceps: 1, core: 0.25, hombros: 0.25 },
    'La dominada con las palmas hacia ti activa más el bíceps que el jalón en polea.', ['doma']],
  [/pull_?up|pulldown|high_pull/, { espalda: 1, biceps: 0.75, hombros: 0.25, core: 0.25 },
    'En el jalón, el dorsal y el bíceps se activan más que el pecho, el tríceps y la espalda baja.', ['doma']],
  [/face_pull|rear_delt|pull_apart|prone_yt/, { hombros: 1, espalda: 0.75 }],
  [/barbell_row|kb_row|cable_row$|db_row/, { espalda: 1, biceps: 0.5, hombros: 0.5, core: 0.25 },
    'Con agarre cerrado trabaja más el dorsal; con abierto, el trapecio y el hombro.', ['padovanRow']],
  [/row/, { espalda: 1, biceps: 0.5, hombros: 0.5 },
    'Con agarre cerrado trabaja más el dorsal; con abierto, el trapecio y el hombro.', ['padovanRow']],
  // Brazos y hombros
  [/lateral_raise/, { hombros: 1, espalda: 0.25 },
    'Es de lo que más activa la parte de los lados del hombro. Con el pulgar hacia abajo entra más el trapecio.',
    ['campos', 'coratellaRaise']],
  [/curl/, { biceps: 1, hombros: 0.25 },
    'Con la palma hacia arriba el bíceps se activa más que con agarre neutro o hacia abajo.', ['coratellaCurl']],
  [/skull|pushdown|overhead_(cable_)?ext|triceps_ext|db_overhead/, { triceps: 1 },
    'La flexión con manos juntas, la patada y los fondos dieron lo más alto entre ocho ejercicios de tríceps.',
    ['boehler']],
  // Core
  [/copenhagen/, { aductores: 1, core: 0.75, gluteos: 0.25 }],
  [/carry/, { core: 1, espalda: 0.75, hombros: 0.25, pantorrillas: 0.25 },
    'Caminar con el peso activa más el abdomen y la espalda baja que sostenerlo quieto.', ['ellestad']],
  [/pallof|dead_bug|plank|hollow/, { core: 1, espalda: 0.25 },
    'Los ejercicios de estabilidad son los que más activan el oblicuo interno.', ['oliva']],
  [/ab_wheel/, { core: 1, espalda: 0.5, hombros: 0.25 }],
  [/leg_raise|toes_to_bar|lsit|tuck_hang/, { core: 1, espalda: 0.25, cuadriceps: 0.25 }],
  [/front/, { espalda: 1, core: 1, hombros: 0.5 }],
  [/bear_crawl/, { core: 1, hombros: 0.5, cuadriceps: 0.5, triceps: 0.25 }],
];

/** Sin familia conocida (uno propio o una máquina nueva), valen los músculos que tiene anotados. */
export function exerciseImpact(e: { id: string; muscles: Record<string, number> }): Impact | null {
  if (NONE.test(e.id)) return null;
  const hit = e.id.startsWith('mia-') ? undefined : FAMILIES.find(([re]) => re.test(e.id));
  if (hit) return { load: hit[1], text: hit[2], studies: hit[3] ?? [] };
  return Object.values(e.muscles).some((w) => w > 0) ? { load: e.muscles, studies: [] } : null;
}
