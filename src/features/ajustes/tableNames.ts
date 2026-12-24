import type { Tally } from '../../data/merge';

const NAMES: Record<string, [one: string, many: string]> = {
  sessions: ['entreno', 'entrenos'],
  sets: ['serie', 'series'],
  dailyLogs: ['día', 'días'],
  foodEntries: ['comida', 'comidas'],
  foods: ['alimento', 'alimentos'],
  checkins: ['check-in', 'check-ins'],
  kickboxing: ['clase de tu otro deporte', 'clases de tu otro deporte'],
  photos: ['foto', 'fotos'],
  loadAdjustments: ['ajuste de carga', 'ajustes de carga'],
  calendarAdjustments: ['ajuste de calendario', 'ajustes de calendario'],
  suggestions: ['sugerencia', 'sugerencias'],
  cycles: ['ciclo', 'ciclos'],
  files: ['archivo de programa o historial', 'archivos de programa e historial'],
  settings: ['juego de ajustes', 'juegos de ajustes'],
};

/** "58 entrenos", "1 serie". */
export const nOf = (table: string, n: number) =>
  `${n.toLocaleString('es-CO')} ${NAMES[table]?.[n === 1 ? 0 : 1] ?? table}`;

/** "3 entrenos, 57 series", in a fixed order; empty if there is nothing. */
export const listOf = (counts: Record<string, number>, only?: string[]) =>
  (only ?? Object.keys(NAMES))
    .filter((t) => counts[t] > 0)
    .map((t) => nOf(t, counts[t]))
    .join(', ');

const pick = (tally: Record<string, Tally>, k: keyof Tally) =>
  listOf(Object.fromEntries(Object.entries(tally).map(([t, x]) => [t, x[k]])));

/** What combining a file will do, in lines ready to read. */
export function tallyLines(tally: Record<string, Tally>): [label: string, text: string][] {
  const lines: [string, string][] = [
    ['Se agregan', pick(tally, 'added')],
    ['Se actualizan con lo del archivo', pick(tally, 'updated')],
    ['Son distintos y se deja lo de aquí', pick(tally, 'kept')],
    ['Ya estaban iguales', pick(tally, 'same')],
    ['No se importan (demostración o sin entreno)', pick(tally, 'skipped')],
  ];
  return lines.filter(([, text]) => text);
}
