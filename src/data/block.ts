import { db, type Settings, type UserFile } from './db';
import { identify, naturalKey } from './identity';
import type { Program } from './programSchema';
import { takeCopy } from './safety';
import { C2, cycleOf } from './sources';

/**
 * Terminar un bloque y empezar otro.
 *
 * El plan en curso siempre es el ciclo `C2`. Al empezar otra rutina, lo entrenado con la anterior pasa a
 * un ciclo propio (`bloque-<fecha>`) con una copia de su programa: no se borra ni cambia ningún peso, y
 * la semana 1 nueva no se mezcla con la vieja.
 */

export const BLOCK = 'bloque-';
export const isPastBlock = (cycleId?: string) => !!cycleId?.startsWith(BLOCK);
export const programFileOf = (cycleId: string): UserFile['id'] => `program:${cycleId}`;

/** Ajustes y sugerencias de la rutina en curso; los de una anterior quedan guardados, sin efecto. */
export function ofBlock<T extends { createdAt: number }>(
  rows: T[],
  s: Pick<Settings, 'blockStartedAt'> | null | undefined,
): T[] {
  const from = s?.blockStartedAt;
  return from ? rows.filter((r) => r.createdAt >= from) : rows;
}

export class OpenWorkoutError extends Error {
  constructor() {
    super('Tienes un entreno abierto. Termínalo o descártalo antes de cambiar de rutina.');
  }
}

/** Entrenos reales del plan en curso y si alguno sigue abierto. */
export async function currentBlock() {
  const rows = (await db.sessions.toArray()).filter((s) => cycleOf(s) === C2 && !s.demo);
  return {
    workouts: rows.filter((s) => s.status === 'done').length,
    // Un entreno abierto de cualquier ciclo: cambiar de programa a mitad dejaría sus series sin plan.
    open: (await db.sessions.toArray()).some((s) => s.status !== 'done'),
  };
}

/**
 * Guarda `next` como el programa y archiva lo entrenado con el actual. Todo o nada: si algo falla, el
 * dispositivo queda como estaba. Antes toma una copia de seguridad.
 */
export async function startBlock(
  next: Program,
  current: Program,
  patch: Partial<Settings>,
  origin: UserFile['origin'] = 'creador',
): Promise<void> {
  if ((await currentBlock()).open) throw new OpenWorkoutError();
  await takeCopy('programa', { photos: false });
  const now = Date.now();
  await db.transaction('rw', [db.files, db.cycles, db.sessions, db.sets, db.settings], async () => {
    const settings = await db.settings.get('main');
    if (!settings) throw new Error('Faltan tus ajustes.');
    const all = await db.sessions.toArray();
    const mine = all.filter((s) => cycleOf(s) === C2);
    if (mine.some((s) => s.status !== 'done')) throw new OpenWorkoutError();
    if (mine.length) {
      let id = `${BLOCK}${settings.startDate}`;
      for (let n = 2; (await db.cycles.get(id)) || (await db.files.get(programFileOf(id))); n++)
        id = `${BLOCK}${settings.startDate}-${n}`;
      const file = await db.files.get('program');
      const title = (file?.json as Program | undefined)?.meta?.title ?? current.meta.title;
      await db.files.put({
        id: programFileOf(id),
        json: file?.json ?? current,
        origin: file?.origin ?? 'plantilla',
        updatedAt: file?.updatedAt ?? now,
      });
      const dates = mine.map((s) => s.date).sort();
      await db.cycles.put({
        id,
        title,
        startDate: dates[0] < settings.startDate ? dates[0] : settings.startDate,
        endDate: dates[dates.length - 1],
        status: 'completed',
        source: 'registrado',
      });
      // La identidad de cada fila sale de su ciclo: se fija antes de cambiarlo, o un respaldo viejo la repetiría.
      const uids = identify('sessions', all as never[]);
      const sets = (await db.sets.toArray()).filter((x) => mine.some((s) => s.id === x.sessionId));
      const setUids = identify('sets', sets as never[], uids);
      for (const s of mine)
        await db.sessions.update(s.id!, {
          cycleId: id,
          uid: s.uid ?? uids.get(s.id!) ?? naturalKey('sessions', s as never),
        });
      for (const x of sets) await db.sets.update(x.id!, { cycleId: id, uid: x.uid ?? setUids.get(x.id!) });
    }
    await db.files.put({ id: 'program', json: next, origin, updatedAt: now });
    await db.settings.put({
      ...settings,
      schedule: undefined,
      order: undefined,
      prevStartDate: undefined,
      kickboxingFrom: undefined,
      blockStartedAt: now,
      ...patch,
    });
  });
}
