import { say } from './t';

/** Lo que el programa usa para funcionar, no para leerse. */
const KEEP = new Set(
  'schema id exerciseId category equipment query videoUrl type role superset reps durationSec distanceM language defaultStartDate source date color'.split(
    ' ',
  ),
);

/**
 * El programa en el idioma de la app. Solo cambia lo que se lee: en el teléfono sigue guardado como
 * estaba. Lo que no conoce (los nombres que escribió la persona) queda igual.
 */
export function localize<T>(value: T, key = ''): T {
  if (typeof value === 'string') return (KEEP.has(key) ? value : say(value)) as T;
  if (Array.isArray(value)) return value.map((x: unknown) => localize(x, key)) as T;
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, k === 'builder' || k === 'muscles' ? v : localize(v, k)]),
    ) as T;
  return value;
}
