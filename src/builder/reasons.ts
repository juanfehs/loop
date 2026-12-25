import { AREA_NAMES, type Answers } from './answers';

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
    title: days >= 2 ? 'Cada músculo, al menos 2 veces por semana' : 'Cada músculo, una vez por semana',
    text: 'Repartir las series en varios días hace que cada sesión rinda: pasadas unas 10 series de un músculo en un día, las siguientes suman muy poco. Para la fuerza, entrenar más seguido además ayuda.',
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
  esfuerzo: (gentle: boolean): Reason => ({
    id: 'esfuerzo',
    title: gentle ? 'Termina con 3 o 4 repeticiones en reserva' : 'Termina cerca del fallo, sin llegar',
    text: gentle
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
  descarga: (): Reason => ({
    id: 'descarga',
    title: 'La semana 8 es de descarga',
    text: 'La mitad de las series y lejos del fallo, para recuperarte antes del siguiente bloque. Entrenadores y atletas la hacen cada 4 a 8 semanas.',
    source: 'Bell et al., 2023; Rogerson et al., 2024',
  }),
};
