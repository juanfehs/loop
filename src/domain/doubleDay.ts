/** Un día con pesas y tu otro deporte: el orden, la separación y si queda sitio para cardio. */

/** Menos de esto y el cardio opcional se salta (guía, "Cardio opcional y kickboxing"). */
export const CARDIO_MIN_SLEEP_H = 6;

/** Qué hacer hoy con el cardio opcional del programa. */
export function cardioToday(o: {
  classToday: boolean;
  sport: string;
  sleepH?: number;
  prescription: string;
}) {
  if (o.classToday) return `hoy no hace falta. ${o.sport} ya es tu cardio`;
  if (o.sleepH !== undefined && o.sleepH < CARDIO_MIN_SLEEP_H)
    return `hoy sáltalo: dormiste menos de ${CARDIO_MIN_SLEEP_H} h`;
  return o.prescription;
}

/** Consejos del día doble; vacío si hoy solo hay una de las dos cosas. */
export function doubleDayTips(o: {
  gym: 'pendiente' | 'hecho' | null;
  clase: 'pendiente' | 'hecha' | null;
  hardSparring: boolean;
  sport: string;
  /** Un deporte de combate tiene "clase"; los demás se nombran. */
  combat?: boolean;
  /** El programa trae cardio opcional. */
  cardio: boolean;
}): string[] {
  if (!o.gym || !o.clase) return [];
  const it = o.combat === false ? o.sport : 'la clase';
  const noCardio = o.cardio ? [`Hoy sin cardio extra: ${o.sport} ya lo es.`] : [];
  if (o.clase === 'pendiente')
    return [
      o.gym === 'pendiente'
        ? `Primero las pesas. Si puedes, deja 3 horas o más antes de ${it}.`
        : `Come y descansa antes de ${it}, y calienta bien piernas y cadera.`,
      ...noCardio,
    ];
  if (o.gym === 'hecho') return [];
  return [
    o.hardSparring
      ? 'Si hoy haces pesas, quita 1 serie a cada ejercicio, menos al core: el sparring fue fuerte.'
      : `Si hoy haces pesas, deja 3 horas o más desde ${it}.`,
    ...noCardio,
  ];
}
