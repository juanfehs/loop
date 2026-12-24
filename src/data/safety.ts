import Dexie, { type Table } from 'dexie';
import { db, DB_VERSION, type Photo } from './db';

/**
 * Safety copies: a full copy of the device's data, taken before anything that touches many rows at once
 * (updating the database, importing, restoring, demo data).
 *
 * They live in a database of their own, so a copy exists before the main one is opened by a new version,
 * and nothing that happens to the main one can reach them. If a copy cannot be saved, the operation that
 * asked for it does not run.
 */

export type CopyReason =
  'actualizar' | 'importar' | 'reemplazar' | 'programa' | 'ciclo1' | 'demo' | 'recuperar';

export interface CopyInfo {
  id?: number;
  at: number;
  reason: CopyReason;
  /** Version of the app that made the copy. */
  app: string;
  /** Database version of the copied rows. */
  fromVersion: number;
  toVersion?: number;
  counts: Record<string, number>;
  /** Photos that were left out (no space, or the operation cannot touch them). */
  photosLeftOut?: number;
}

type Row = Record<string, unknown>;
export interface CopyBody {
  id: number;
  tables: Record<string, Row[]>;
}

/** A photo inside a copy keeps its bytes, not a reference to the original file. */
interface CopiedPhoto extends Omit<Photo, 'blob'> {
  type: string;
  bytes: ArrayBuffer;
}

class CopiesDB extends Dexie {
  copies!: Table<CopyInfo, number>;
  bodies!: Table<CopyBody, number>;
  constructor() {
    super('loop-copias');
    this.version(1).stores({ copies: '++id, at', bodies: 'id' });
  }
}
export const copiesDb = new CopiesDB();

/** Copies kept besides the ones made before a database update, which are never removed on their own. */
export const KEEP = 5;

export class SafetyCopyError extends Error {
  constructor(cause: unknown) {
    super(
      `No se pudo guardar la copia de seguridad, así que no se cambió nada (${(cause as Error)?.message ?? cause}).`,
    );
    this.name = 'SafetyCopyError';
  }
}

async function readAll(source: Dexie): Promise<Record<string, Row[]>> {
  const out: Record<string, Row[]> = {};
  // One transaction: the copy is a single moment in time, not a mix.
  await source.transaction('r', source.tables, async () => {
    for (const t of source.tables) out[t.name] = await t.toArray();
  });
  return out;
}

/** A photo that cannot be read must not leave Loop waiting forever when it opens. */
export const PHOTOS_TIMEOUT_MS = 30_000;

function inTime<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, no) => {
    timer = setTimeout(() => no(new Error('las fotos tardaron demasiado en leerse')), ms);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

async function copyPhotos(rows: Row[]): Promise<Row[]> {
  return Promise.all(
    rows.map(async (r) => {
      const { blob, ...rest } = r as unknown as Photo;
      return { ...rest, type: blob.type || 'image/jpeg', bytes: await blob.arrayBuffer() } as unknown as Row;
    }),
  );
}

const countsOf = (tables: Record<string, Row[]>) =>
  Object.fromEntries(Object.entries(tables).map(([t, rows]) => [t, rows.length]));

/** Tables that say nothing about a person's training: a device with only these has nothing to protect. */
const NOT_DATA = new Set(['settings', 'backups', 'outbox', 'syncState']);

async function store(info: CopyInfo, tables: Record<string, Row[]>): Promise<number> {
  const id = await copiesDb.transaction('rw', copiesDb.copies, copiesDb.bodies, async () => {
    const newId = await copiesDb.copies.add(info);
    await copiesDb.bodies.add({ id: newId, tables });
    return newId;
  });
  // Trust it only after reading it back.
  const saved = await copiesDb.bodies.get(id);
  const got = saved ? countsOf(saved.tables) : {};
  for (const [t, n] of Object.entries(info.counts))
    if (got[t] !== n) {
      await copiesDb.transaction('rw', copiesDb.copies, copiesDb.bodies, async () => {
        await copiesDb.copies.delete(id);
        await copiesDb.bodies.delete(id);
      });
      throw new Error(`la copia quedó incompleta en ${t}: ${got[t] ?? 0} de ${n}`);
    }
  return id;
}

async function prune(latest: CopyInfo & { id: number }) {
  const all = await copiesDb.copies.orderBy('at').reverse().toArray();
  const old =
    latest.reason === 'actualizar'
      ? // One per version jump: opening the app again after a failed update must not pile them up.
        all.filter(
          (c) =>
            c.reason === 'actualizar' &&
            c.id !== latest.id &&
            c.fromVersion === latest.fromVersion &&
            c.toVersion === latest.toVersion,
        )
      : all.filter((c) => c.reason !== 'actualizar').slice(KEEP);
  const ids = old.map((c) => c.id!);
  await copiesDb.transaction('rw', copiesDb.copies, copiesDb.bodies, async () => {
    await copiesDb.copies.bulkDelete(ids);
    await copiesDb.bodies.bulkDelete(ids);
  });
}

/**
 * Copies everything and returns the copy's id, or undefined if there is nothing to protect.
 * Throws SafetyCopyError when it cannot: the caller must not go on.
 */
export async function takeCopy(
  reason: CopyReason,
  opts: { source?: Dexie; toVersion?: number; photos?: boolean } = {},
): Promise<number | undefined> {
  const source = opts.source ?? db;
  try {
    const tables = await readAll(source);
    if (!Object.entries(tables).some(([t, rows]) => !NOT_DATA.has(t) && rows.length)) return undefined;
    const photos = tables.photos ?? [];
    const info = (t: Record<string, Row[]>, photosLeftOut?: number): CopyInfo => ({
      at: Date.now(),
      reason,
      app: __APP_VERSION__,
      fromVersion: source.verno,
      ...(opts.toVersion ? { toVersion: opts.toVersion } : {}),
      counts: countsOf(t),
      ...(photosLeftOut ? { photosLeftOut } : {}),
    });
    const light = { ...tables, photos: [] };
    let done: CopyInfo;
    let id: number;
    if (opts.photos === false || !photos.length) {
      done = info(light, photos.length);
      id = await store(done, light);
    } else {
      try {
        const full = { ...tables, photos: await inTime(copyPhotos(photos), PHOTOS_TIMEOUT_MS) };
        done = info(full);
        id = await store(done, full);
      } catch (e) {
        // Photos are heavy: without room for them, updating still needs a copy of the rest, because
        // the update does not touch them. Replacing does, so there it fails.
        if (reason !== 'actualizar') throw e;
        done = info(light, photos.length);
        id = await store(done, light);
      }
    }
    await prune({ ...done, id });
    return id;
  } catch (e) {
    throw new SafetyCopyError(e);
  }
}

export const listCopies = () => copiesDb.copies.orderBy('at').reverse().toArray();

/** Rows of a copy, with its photos as they are stored in the main database. */
export async function copyTables(id: number): Promise<Record<string, Row[]>> {
  const body = await copiesDb.bodies.get(id);
  if (!body) throw new Error('Esa copia ya no está.');
  return {
    ...body.tables,
    photos: (body.tables.photos ?? []).map((p) => {
      const { type, bytes, ...rest } = p as unknown as CopiedPhoto;
      return { ...rest, blob: new Blob([bytes], { type }) };
    }),
  };
}

/* ---------- Before the main database opens ---------- */

export type Prepared = 'new' | 'current' | 'copied';

/** Opens a database as it is on the device, without declaring (or changing) its structure. */
export async function openAsIs(name = db.name): Promise<Dexie | null> {
  const raw = new Dexie(name);
  try {
    await raw.open();
    return raw;
  } catch (e) {
    raw.close();
    if ((e as Error).name === 'NoSuchDatabaseError') return null;
    throw e;
  }
}

/**
 * Runs before the app touches the database. If this version of Loop would change its structure, it
 * first copies everything as it is. Throws SafetyCopyError if it cannot, and then nothing is updated.
 */
export async function prepareDatabase(onCopying?: () => void): Promise<Prepared> {
  const raw = await openAsIs();
  if (!raw) return 'new';
  try {
    if (raw.verno >= DB_VERSION) return 'current';
    onCopying?.();
    await takeCopy('actualizar', { source: raw, toVersion: DB_VERSION });
    return 'copied';
  } finally {
    raw.close();
  }
}
