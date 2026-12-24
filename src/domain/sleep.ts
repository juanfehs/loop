import { addDays, type DayKey } from './dates';
import { mean, sd } from './stats';
import type { TrendPoint } from './trend';

/** Noches mínimas para hablar de sueño que falta o de regularidad. */
export const MIN_NIGHTS = 5;

/**
 * Sueño que te falta: lo que quedó por debajo de tu meta en los últimos 7 días, descontando lo que
 * dormiste de más. Solo cuenta las noches registradas; null con menos de 5.
 */
export function sleepShortfall(points: TrendPoint[], today: DayKey, target: number) {
  const now = points.filter((p) => p.date > addDays(today, -7) && p.date <= today);
  if (now.length < MIN_NIGHTS) return null;
  return {
    hours: Math.max(
      0,
      now.reduce((a, p) => a + target - p.v, 0),
    ),
    nights: now.length,
  };
}

/** Minutos desde el mediodía: así 23:30 y 00:30 quedan juntas. */
export function minutesFromNoon(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number);
  return (h * 60 + m - 720 + 1440) % 1440;
}

export function clockOf(fromNoon: number) {
  const t = (Math.round(fromNoon) + 720) % 1440;
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

/** Hora media de acostarte y levantarte, y cuánto se mueven, en las últimas 2 semanas. */
export function sleepRegularity(
  days: { date: DayKey; bedTime?: string; wakeTime?: string }[],
  today: DayKey,
): { bed: string; wake: string; bedSpread: number; wakeSpread: number; nights: number } | null {
  const now = days.filter((d) => d.date > addDays(today, -14) && d.date <= today && d.bedTime && d.wakeTime);
  if (now.length < MIN_NIGHTS) return null;
  const bed = now.map((d) => minutesFromNoon(d.bedTime!));
  const wake = now.map((d) => minutesFromNoon(d.wakeTime!));
  return {
    bed: clockOf(mean(bed)),
    wake: clockOf(mean(wake)),
    bedSpread: Math.round(sd(bed)),
    wakeSpread: Math.round(sd(wake)),
    nights: now.length,
  };
}
