import { AREA_NAMES, EXTRA_NAMES, SKILL_NAMES, type Answers } from './answers';

/**
 * The "Por qué" lines of a built routine. Fixed texts tied to sources, never generated text, so a
 * claim cannot drift from what the studies say. Each source was read before it was cited
 * (docs/phase-2-design.md lists them in full).
 */

export interface Reason {
  id: string;
  title: string;
  text: string;
  source: string;
}

const TIPS: Record<Answers['stops'][number], { title: string; text: string }> = {
  tiempo: {
    title: 'Si un día no tienes tiempo',
    text: 'Haz solo los dos primeros ejercicios de fuerza y termina ahí. Van primero porque son los que más cuentan, y un entreno corto también suma.',
  },
  aburrimiento: {
    title: 'Si te aburres de un ejercicio',
    text: 'Cámbialo durante el entreno por otro del mismo movimiento. Tu avance en los demás sigue igual.',
  },
  cansancio: {
    title: 'Menos series para empezar',
    text: 'Como antes terminabas sin energía, tu rutina trae menos series por semana. Si a las dos semanas te sobra, agrega alguna.',
  },
  perdido: {
    title: 'Loop te dice qué sigue',
    text: 'Cada serie trae su ejercicio, repeticiones y descanso, y un video si no lo conoces. Solo tienes que tocar Empezar.',
  },
  resultados: {
    title: 'El avance se ve en tus cargas',
    text: 'Anota cada serie. En Progreso ves si levantas más o haces más repeticiones, que suele notarse antes que el espejo.',
  },
  olvido: {
    title: 'Ponle hora a tus entrenos',
    text: 'En Ajustes puedes llevar tu semana al calendario del teléfono, con aviso una hora antes.',
  },
  dolor: {
    title: 'El dolor no es parte del plan',
    text: 'Si algo duele, cambia el ejercicio o sáltalo ese día. Si sigue, consulta a un profesional y dile a Loop qué zona cuidar.',
  },
};

export const REASONS = {
  medico: (): Reason => ({
    id: 'medico',
    title: 'Antes de empezar, habla con un médico',
    text: 'Por lo que respondiste, lo mejor es que un médico te dé el visto bueno antes de entrenar. Mientras tanto, tu rutina es suave: lejos del fallo y con ejercicios estables.',
    source: 'Preguntas basadas en el PAR-Q+ (Warburton et al., 2011)',
  }),
  suave: (): Reason => ({
    id: 'suave',
    title: 'Una rutina suave para empezar',
    text: 'Por tus respuestas de salud, las series terminan lejos del fallo y los ejercicios son estables. Si puedes, consulta a un profesional de la salud antes de subir la intensidad.',
    source: 'Preguntas basadas en el PAR-Q+ (Warburton et al., 2011)',
  }),
  joven: (): Reason => ({
    id: 'joven',
    title: 'Primero la técnica, con alguien que sepa',
    text: 'La fuerza es segura a tu edad cuando alguien preparado supervisa y las cargas son adecuadas. Por eso no hay cargas máximas y las series terminan con 2 o más repeticiones en reserva. Pide a un entrenador que revise tu técnica.',
    source: 'Faigenbaum et al., 2009 (resumen); el margen es criterio de Loop',
  }),
  mayor: (balance: boolean): Reason => ({
    id: 'mayor',
    title: balance ? 'Fuerza y equilibrio cada día' : 'Ejercicios estables y con margen',
    text: `${balance ? 'El ejercicio reduce las caídas en personas mayores, y más cuando reta el equilibrio. Hazlo junto a una pared o una silla firme. ' : ''}No hay saltos y las series terminan con 2 o más repeticiones en reserva.`,
    source: balance
      ? 'Sherrington et al., 2016 (resumen); el margen es criterio de Loop'
      : 'Criterio de Loop',
  }),
  grasa: (): Reason => ({
    id: 'grasa',
    title: 'Fuerza y cardio juntos',
    text: 'En estudios de 10 semanas o más, combinarlos bajó más grasa que la fuerza sola, y la fuerza ayuda a conservar músculo si estás bajando de peso. Loop no te pone una dieta ni una meta de peso.',
    source: 'Lafontant et al., 2025; Binmahfoz et al., 2025 (resúmenes)',
  }),
  resistencia: (): Reason => ({
    id: 'resistencia',
    title: 'Más tiempo para el cardio',
    text: 'La fuerza ocupa menos series para dejarle sitio. La mayor parte va suave, a un ritmo en el que puedas hablar. Los días sin entreno también puedes caminar, montar bici o trotar.',
    source: 'Criterio de Loop',
  }),
  volumen: (sets: number, level: Answers['level']): Reason => ({
    id: 'volumen',
    title: `Cerca de ${sets} series por músculo a la semana`,
    text:
      level === 1
        ? 'Al empezar, pocas series ya dan mucho. Más series dan más músculo, pero cada serie extra suma menos que la anterior.'
        : 'Más series dan más músculo, con retornos que bajan. Este número es un punto de partida.',
    source: 'Pelland et al., 2025; Schoenfeld et al., 2016',
  }),
  frecuencia: (days: number): Reason => ({
    id: 'frecuencia',
    title: days >= 2 ? 'Cada músculo, al menos 2 veces por semana' : 'Todo el cuerpo en un solo día',
    text:
      days < 2
        ? 'Un día a la semana suma. Si más adelante puedes agregar otro, cada sesión te rinde más: pasadas unas 10 series de un músculo en un día, las siguientes aportan muy poco.'
        : 'Repartir las series en varios días hace que cada sesión rinda: pasadas unas 10 series de un músculo en un día, las siguientes suman muy poco. Para la fuerza, entrenar más seguido además ayuda.',
    source: 'Remmert et al., 2026; Pelland et al., 2025',
  }),
  pesado: (): Reason => ({
    id: 'pesado',
    title: 'El primer ejercicio del día va pesado',
    text: 'Para ganar fuerza, las cargas altas (de 3 a 6 repeticiones, unos 80 % de tu máximo o más) dan más que las livianas. El resto del día usa rangos más altos para el músculo.',
    source: 'Currier et al., 2023; Schoenfeld et al., 2017',
  }),
  rango: (): Reason => ({
    id: 'rango',
    title: 'De 6 a 15 repeticiones',
    text: 'El músculo crece parecido con cargas medias o livianas si la serie es exigente, así que eliges un peso cómodo para tus articulaciones.',
    source: 'Schoenfeld et al., 2017; López et al., 2020',
  }),
  esfuerzo: (gentle: boolean, margin = false): Reason => ({
    id: 'esfuerzo',
    title: gentle
      ? 'Termina con 3 o 4 repeticiones en reserva'
      : margin
        ? 'Termina con 2 o 3 repeticiones en reserva'
        : 'Termina cerca del fallo, sin llegar',
    text:
      gentle || margin
        ? 'Así aprendes la técnica y tu cuerpo se adapta sin exigirse de más. RIR es cuántas repeticiones más podrías hacer.'
        : 'El músculo crece más cuando la serie acaba a 0-3 repeticiones del fallo, pero llegar al fallo no hace falta. RIR es cuántas repeticiones más podrías hacer.',
    source: 'Robinson et al., 2024; Grgic et al., 2021',
  }),
  corto: (minutes: number, level: Answers['level']): Reason => ({
    id: 'corto',
    title: `Sesiones de ${minutes} minutos alcanzan`,
    text:
      level === 1
        ? 'Al empezar, una o dos sesiones cortas por semana, con pocas series bien hechas, ya mejoran mucho la fuerza. Lo importante es ser constante.'
        : 'Con poco tiempo, pocas series exigentes mantienen y suben la fuerza. Si un día tienes más tiempo, Loop te deja agregar series.',
    source: 'Nuzzo et al., 2024; Behm et al., 2023; Schoenfeld et al., 2019',
  }),
  evitar: (areas: Answers['avoid']): Reason => ({
    id: 'evitar',
    title: `Ejercicios elegidos para cuidar: ${areas.map((x) => AREA_NAMES[x].toLowerCase()).join(', ')}`,
    text: 'Se quitaron los ejercicios que suelen cargar más esa zona y se usaron alternativas. No es un tratamiento: si algo te duele, consulta a un profesional.',
    source: 'Criterio de Loop',
  }),
  deporte: (): Reason => ({
    id: 'deporte',
    title: 'Saltos al inicio de los días de pierna',
    text: 'Pocos saltos, frescos y con buena técnica, entrenan la potencia que usa tu deporte sin cansarte para el resto.',
    source: 'Criterio de Loop',
  }),
  diasDeporte: (name: string, clash: boolean): Reason => ({
    id: 'dias-deporte',
    title: clash
      ? `Algún día de pierna cae con tu ${name.toLowerCase()}`
      : `La pierna, lejos de tu ${name.toLowerCase()}`,
    text: clash
      ? 'Con los días que elegiste no se puede separar todo. Haz primero lo que más te importe ese día, o cambia un día de gimnasio.'
      : 'Loop ordenó tu semana para no poner pierna los días de tu deporte y, si se puede, tampoco el día antes.',
    source: 'Criterio de Loop',
  }),
  calistenia: (): Reason => ({
    id: 'calistenia',
    title: 'Tu peso es la carga',
    text: 'Cada ejercicio tiene variantes más fáciles y más difíciles. Cuando llegues al tope de repeticiones en todas las series, cámbialo por la variante siguiente; si no llegas al mínimo, por la anterior.',
    source: 'Criterio de Loop',
  }),
  habilidad: (skill: NonNullable<Answers['skill']>): Reason => ({
    id: 'habilidad',
    title: `${SKILL_NAMES[skill]}, al empezar y sin cansancio`,
    text: 'Es práctica, no una prueba: pocas series cortas, con descanso y buena posición. Para antes de perder la forma.',
    source: 'Criterio de Loop',
  }),
  sinHabilidad: (skill: NonNullable<Answers['skill']>): Reason => ({
    id: 'sin-habilidad',
    title: `${SKILL_NAMES[skill]} queda para después`,
    text: 'Con tu equipo o por lo que estás cuidando, todavía no conviene practicarla. La base de fuerza de esta rutina también te acerca.',
    source: 'Criterio de Loop',
  }),
  funcional: (): Reason => ({
    id: 'funcional',
    title: 'Cada día, el cuerpo entero en movimiento',
    text: 'Empiezas con algo rápido, sigues con empujar, jalar y piernas, y terminas cargando o desplazándote. Se usan pesos libres antes que máquinas.',
    source: 'Criterio de Loop',
  }),
  movimiento: (): Reason => ({
    id: 'movimiento',
    title: 'Moverte bien, sin agotarte',
    text: 'Pocas series de todo el cuerpo, lejos del fallo, y movilidad al final. Deberías salir con más energía de la que tenías.',
    source: 'Criterio de Loop',
  }),
  cardio: (min: number): Reason => ({
    id: 'cardio',
    title: `${min} minutos de cardio al final`,
    text: 'Va después de la fuerza para que hagas los ejercicios con energía. Usa lo que tengas: caminar rápido también cuenta.',
    source: 'Criterio de Loop',
  }),
  noCabe: (left: Answers['extras'], minutes: number): Reason => ({
    id: 'no-cabe',
    title: `${left.map((x) => EXTRA_NAMES[x]).join(' y ')}: no cabe en ${minutes} minutos`,
    text: 'Con lo que pediste no alcanza el tiempo sin quitarle a la fuerza. Si un día puedes quedarte más, súmalo al final.',
    source: 'Criterio de Loop',
  }),
  volver: (areas: Answers['recover']): Reason => ({
    id: 'volver',
    title: `Volver poco a poco: ${areas.map((x) => AREA_NAMES[x].toLowerCase()).join(', ')}`,
    text: 'Hay ejercicios suaves para esa zona casi cada día, y lo demás que la trabaja va con menos series y lejos del fallo. Debe sentirse fácil. Si duele más que una molestia leve, o al día siguiente está peor, para y consulta. No reemplaza las indicaciones de tu fisioterapeuta o médico.',
    source: 'Criterio de Loop',
  }),
  descanso: (areas: Answers['recover']): Reason => ({
    id: 'descanso',
    title: `Primero, que un profesional revise: ${areas.map((x) => AREA_NAMES[x].toLowerCase()).join(', ')}`,
    text: 'Mientras tanto, Loop no pone ejercicios para recuperarla, quita los que más la cargan y deja suave lo demás que la trabaja. Cuando te digan que puedes moverla, cambia tu respuesta y los agrega.',
    source: 'Criterio de Loop',
  }),
  freno: (x: Answers['stops'][number]): Reason => ({
    id: `freno-${x}`,
    ...TIPS[x],
    source: 'Criterio de Loop',
  }),
  descarga: (): Reason => ({
    id: 'descarga',
    title: 'La semana 8 es de descarga',
    text: 'La mitad de las series y lejos del fallo, para recuperarte antes del siguiente bloque. Entrenadores y atletas la hacen cada 4 a 8 semanas.',
    source: 'Bell et al., 2023; Rogerson et al., 2024',
  }),
};
