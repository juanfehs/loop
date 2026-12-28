/**
 * Fechas locales. Una "clave de día" es `YYYY-MM-DD` en la hora local del dispositivo
 * (Bogotá). Nunca usamos toISOString() para el día: después de las 7 p. m. en Bogotá
 * daría el día siguiente (UTC-5).
 */
import { isEnglish } from '../i18n/t';

export type DayKey = string;

const pad = (n: number) => String(n).padStart(2, '0');

export function dayKey(d: Date = new Date()): DayKey {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseKey(key: DayKey): { y: number; m: number; d: number } {
  const [y, m, d] = key.split('-').map(Number);
  return { y, m, d };
}

/** Fecha local a mediodía (evita problemas de horario de verano en otros países). */
export function keyToDate(key: DayKey): Date {
  const { y, m, d } = parseKey(key);
  return new Date(y, m - 1, d, 12, 0, 0);
}

export function addDays(key: DayKey, n: number): DayKey {
  const { y, m, d } = parseKey(key);
  return dayKey(new Date(y, m - 1, d + n, 12));
}

/** Diferencia en días calendario (b - a). */
export function diffDays(a: DayKey, b: DayKey): number {
  const pa = parseKey(a);
  const pb = parseKey(b);
  return Math.round((Date.UTC(pb.y, pb.m - 1, pb.d) - Date.UTC(pa.y, pa.m - 1, pa.d)) / 86400000);
}

/** Día ISO: 1 = lunes … 7 = domingo. */
export function isoWeekday(key: DayKey): number {
  const { y, m, d } = parseKey(key);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return wd === 0 ? 7 : wd;
}

export function mondayOf(key: DayKey): DayKey {
  return addDays(key, 1 - isoWeekday(key));
}

export function isValidKey(key: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const { y, m, d } = parseKey(key);
  const dt = new Date(y, m - 1, d, 12);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MONTHS_LONG = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];
export const WEEKDAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
export const WEEKDAYS_SHORT = [...(isEnglish() ? 'MTWTFSS' : 'LMXJVSD')];

/** "Lunes 15 feb" */
export function formatDayShort(key: DayKey): string {
  const { m, d } = parseKey(key);
  const day = WEEKDAYS[isoWeekday(key) - 1];
  return isEnglish() ? `${day}, ${MONTHS[m - 1]} ${d}` : `${day} ${d} ${MONTHS[m - 1]}`;
}

/** "15 feb" */
export function formatDayMonth(key: DayKey): string {
  const { m, d } = parseKey(key);
  return isEnglish() ? `${MONTHS[m - 1]} ${d}` : `${d} ${MONTHS[m - 1]}`;
}

/** "15 feb 2027" */
export function formatDate(key: DayKey): string {
  const { y, m, d } = parseKey(key);
  return isEnglish() ? `${MONTHS[m - 1]} ${d}, ${y}` : `${d} ${MONTHS[m - 1]} ${y}`;
}

export function formatDateLong(key: DayKey): string {
  const { y, m, d } = parseKey(key);
  return `${d} de ${MONTHS_LONG[m - 1]} de ${y}`;
}

export function monthShort(m: number): string {
  return MONTHS[m - 1];
}

/** Hora local HH:mm de un timestamp. */
export function timeOf(ts: number): string {
  const d = new Date(ts);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Acepta "82,5" o "82.5". Devuelve NaN si no es número. */
export function parseNum(s: string): number {
  const t = s.trim().replace(',', '.');
  if (t === '') return NaN;
  return Number(t);
}

/** ¿Un número escrito a mano es creíble? Un dedo de más no debe dañar las cuentas de semanas. */
export const inRange = (n: number, min: number, max: number) => n >= min && n <= max;

/** Fecha de inicio de ciclo creíble: hasta un año y medio antes o después de hoy. */
export const validStart = (d: string, today: DayKey = dayKey()) =>
  isValidKey(d) && Math.abs(diffDays(today, d)) <= 548;

export function fmtKg(n: number | undefined | null, digits = 1): string {
  if (n === undefined || n === null || Number.isNaN(n)) return '–';
  const r = Math.round(n * 10 ** digits) / 10 ** digits;
  return String(r);
}
