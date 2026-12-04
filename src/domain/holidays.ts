import { addDays, dayKey, isoWeekday, type DayKey } from './dates';

/** Domingo de Pascua (algoritmo de Meeus/Jones/Butcher). */
export function easter(y: number): DayKey {
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return dayKey(new Date(y, month - 1, day, 12));
}

const nextMonday = (k: DayKey) => {
  const wd = isoWeekday(k);
  return wd === 1 ? k : addDays(k, 8 - wd);
};
const k = (y: number, m: number, d: number) => dayKey(new Date(y, m - 1, d, 12));

/** Festivos de Colombia (Ley 51 de 1983, "Ley Emiliani"). */
export function colombianHolidays(y: number): Map<DayKey, string> {
  const out = new Map<DayKey, string>();
  const fixed: [number, number, string][] = [
    [1, 1, 'Año Nuevo'],
    [5, 1, 'Día del Trabajo'],
    [7, 20, 'Independencia'],
    [8, 7, 'Batalla de Boyacá'],
    [12, 8, 'Inmaculada Concepción'],
    [12, 25, 'Navidad'],
  ];
  for (const [m, d, n] of fixed) out.set(k(y, m, d), n);
  const moved: [number, number, string][] = [
    [1, 6, 'Reyes Magos'],
    [3, 19, 'San José'],
    [6, 29, 'San Pedro y San Pablo'],
    [8, 15, 'Asunción de la Virgen'],
    [10, 12, 'Día de la Raza'],
    [11, 1, 'Todos los Santos'],
    [11, 11, 'Independencia de Cartagena'],
  ];
  for (const [m, d, n] of moved) out.set(nextMonday(k(y, m, d)), n);
  const e = easter(y);
  out.set(addDays(e, -3), 'Jueves Santo');
  out.set(addDays(e, -2), 'Viernes Santo');
  out.set(nextMonday(addDays(e, 39)), 'Ascensión del Señor');
  out.set(nextMonday(addDays(e, 60)), 'Corpus Christi');
  out.set(nextMonday(addDays(e, 68)), 'Sagrado Corazón');
  return out;
}

const cache = new Map<number, Map<DayKey, string>>();
export function holidayName(key: DayKey): string | undefined {
  const y = Number(key.slice(0, 4));
  if (!cache.has(y)) cache.set(y, colombianHolidays(y));
  return cache.get(y)!.get(key);
}
