import type { Exercise } from '../../data/programSchema';
import { MUSCLE_NAMES, muscleVolume, type VolumeSet } from '../../domain/training';

export const STORY_PARTS = ['cuerpo', 'record', 'mejoras', 'duracion', 'series', 'kilos', 'fecha'] as const;
export type StoryPart = (typeof STORY_PARTS)[number];

export interface StoryInput {
  name: string;
  date: string;
  minutes?: number;
  sets: number;
  tonnage: number;
  reps: number;
  /** Sin equipo: repeticiones en vez de kilos. */
  bodyweight: boolean;
  prs: { name: string; load: string; gain: number }[];
  better: number;
  compared: number;
  deload: boolean;
}

export interface StoryModel {
  name: string;
  phrase: string;
  /** El cuerpo con los músculos (solo se puede quitar del sticker). */
  body: boolean;
  date?: string;
  hero?: { eyebrow: string; big: string; small: string };
  stats: { value: string; label: string }[];
}

const n = (x: number) => Math.round(x).toLocaleString('es-CO');
const showsKilos = (x: StoryInput) => !x.bodyweight && x.tonnage > 0;

/** Qué se puede mostrar de este entreno: lo que no pasó no se ofrece. */
export function availableParts(x: StoryInput): StoryPart[] {
  const has: Record<StoryPart, boolean> = {
    cuerpo: x.sets > 0,
    record: x.prs.length > 0,
    mejoras: !x.deload && x.better > 0,
    duracion: !!x.minutes,
    series: x.sets > 0,
    kilos: showsKilos(x) || x.reps > 0,
    fecha: true,
  };
  return STORY_PARTS.filter((p) => has[p]);
}

export const partName = (p: StoryPart, x: StoryInput) =>
  ({
    cuerpo: 'Músculos',
    record: 'Récord',
    mejoras: 'Mejoras',
    duracion: 'Duración',
    series: 'Series',
    kilos: showsKilos(x) ? 'Kilos' : 'Repeticiones',
    fecha: 'Fecha',
  })[p];

/** Un solo dato grande: el récord que más subió o, sin récord, lo que mejoró. */
export function storyModel(x: StoryInput, show: readonly StoryPart[], phrase = ''): StoryModel {
  const on = (p: StoryPart) => show.includes(p) && availableParts(x).includes(p);
  const [top, ...rest] = [...x.prs].sort((a, b) => b.gain - a.gain);
  const stats: StoryModel['stats'] = [];
  if (on('duracion')) stats.push({ value: `${x.minutes} min`, label: 'Duración' });
  if (on('series')) stats.push({ value: String(x.sets), label: x.sets === 1 ? 'Serie' : 'Series' });
  if (on('kilos'))
    stats.push(
      showsKilos(x)
        ? { value: `${n(x.tonnage)} kg`, label: 'Levantados' }
        : { value: n(x.reps), label: 'Repeticiones' },
    );
  return {
    name: x.name,
    phrase: phrase.trim(),
    body: on('cuerpo'),
    ...(on('fecha') ? { date: x.date } : {}),
    ...(on('record')
      ? {
          hero: {
            eyebrow: 'Nuevo récord',
            big: top.load,
            small:
              top.name +
              (rest.length ? ` y ${rest.length} ${rest.length === 1 ? 'récord' : 'récords'} más` : ''),
          },
        }
      : on('mejoras')
        ? {
            hero: {
              eyebrow: 'Mejor que la última vez',
              big: `${x.better} de ${x.compared}`,
              small: x.compared === 1 ? 'ejercicio' : 'ejercicios',
            },
          }
        : {}),
    stats,
  };
}

/** Cuánto trabajó cada músculo frente al que más trabajó en este entreno (0 a 4). */
export function sessionLevels(sets: VolumeSet[], exercises: Record<string, Exercise>) {
  const v = muscleVolume(sets, exercises);
  const max = Math.max(0, ...Object.values(v));
  return Object.fromEntries(
    Object.entries(v).map(([m, x]) => [m, x > 0 ? Math.min(4, Math.max(1, Math.ceil((x / max) * 4))) : 0]),
  );
}

/** Los que más trabajaron, con su nombre. */
export const topMuscles = (levels: Record<string, number>) =>
  Object.entries(levels)
    .filter(([m, l]) => l > 0 && MUSCLE_NAMES[m])
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([m]) => MUSCLE_NAMES[m]);
