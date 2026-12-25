import { z } from 'zod';
import { db, type Photo, type Settings } from './db';
import { fromB64, toB64 } from './crypto';
import { writeVerbatim } from './changes';
import { planMerge, type MergePlan, type Tables } from './merge';
import { copyTables, openAsIs, takeCopy, type CopyInfo } from './safety';
import { DAY_IDS } from './programSchema';

/** Tablas que viajan en una exportación (el registro de respaldos es del dispositivo y no viaja). */
export const EXPORT_TABLES = [
  'settings',
  'calendarAdjustments',
  'loadAdjustments',
  'suggestions',
  'sessions',
  'sets',
  'dailyLogs',
  'foods',
  'foodEntries',
  'checkins',
  'kickboxing',
  'photos',
  'cycles',
  'files',
] as const;
type ExportTable = (typeof EXPORT_TABLES)[number];

export const EXPORT_SCHEMA = 'loop.export/1';

const key = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const id = z.number().int();
const row = <T extends z.ZodRawShape>(shape: T) => z.object(shape).passthrough();

const tableSchemas = {
  settings: z.array(row({ id: z.literal('main'), startDate: key })).max(1),
  calendarAdjustments: z.array(row({ id, kind: z.enum(['pause', 'repeat', 'move', 'deload']) })),
  loadAdjustments: z.array(row({ id, exerciseId: z.string() })),
  suggestions: z.array(row({ id, status: z.enum(['pendiente', 'aceptada', 'ignorada']), text: z.string() })),
  sessions: z.array(
    row({
      id,
      date: key,
      week: z.number(),
      day: z.enum(DAY_IDS),
      status: z.enum(['active', 'paused', 'done']),
    }),
  ),
  sets: z.array(
    row({ id, sessionId: id, date: key, exerciseId: z.string(), rowIndex: z.number(), setIndex: z.number() }),
  ),
  dailyLogs: z.array(row({ date: key })),
  foods: z.array(row({ id, name: z.string(), proteinG: z.number() })),
  foodEntries: z.array(row({ id, date: key, proteinG: z.number(), qty: z.number() })),
  checkins: z.array(row({ date: key, score: z.number() })),
  kickboxing: z.array(row({ id, date: key, minutes: z.number(), rpe: z.number() })),
  photos: z.array(
    row({ id, date: key, pose: z.enum(['frente', 'lado', 'espalda']), type: z.string(), data: z.string() }),
  ),
  cycles: z.array(row({ id: z.string(), startDate: key })),
  files: z.array(
    row({
      id: z.union([z.enum(['program', 'history']), z.string().startsWith('program:')]),
      json: z.unknown(),
    }),
  ),
} satisfies Record<ExportTable, z.ZodTypeAny>;

export const exportSchema = z.object({
  schema: z.literal(EXPORT_SCHEMA),
  exportedAt: z.string(),
  app: z.string(),
  includesPhotos: z.boolean(),
  tables: z.object(tableSchemas).partial(),
});
export type ExportFile = z.infer<typeof exportSchema>;

/** Quita del objeto de ajustes todo lo que identifica la cuenta de GitHub. */
export function stripSecrets(s: Settings): Settings {
  return { ...s, backup: { repo: s.backup.repo, includePhotos: s.backup.includePhotos } };
}

async function photoOut(p: Photo) {
  const { blob, ...rest } = p;
  return { ...rest, type: blob.type || 'image/jpeg', data: toB64(new Uint8Array(await blob.arrayBuffer())) };
}

async function exportFrom(rows: Tables, app: string, at: Date, photos: boolean): Promise<ExportFile> {
  const tables: Record<string, unknown[]> = {};
  for (const t of EXPORT_TABLES) {
    const r = rows[t];
    // A table the database did not have yet is left out, so importing the file does not empty it.
    if (!r) continue;
    if (t === 'photos')
      tables.photos = photos ? await Promise.all((r as unknown as Photo[]).map(photoOut)) : [];
    else if (t === 'settings') tables.settings = (r as unknown as Settings[]).map(stripSecrets);
    else tables[t] = r;
  }
  return {
    schema: EXPORT_SCHEMA,
    exportedAt: at.toString(),
    app,
    includesPhotos: photos,
    tables: tables as ExportFile['tables'],
  };
}

export async function exportAll(opts: { includePhotos: boolean }): Promise<ExportFile> {
  return exportFrom(await readDevice(), __APP_VERSION__, new Date(), opts.includePhotos);
}

export function parseExport(json: unknown): ExportFile {
  const r = exportSchema.safeParse(json);
  if (!r.success) {
    const first = r.error.issues[0];
    throw new Error(
      `El archivo no es una exportación válida de Loop (${first.path.join('.')}: ${first.message}).`,
    );
  }
  return r.data;
}

type Row = Record<string, unknown>;

/** Rows of the file as they are stored: photos go back from text to image. */
function rowsOf(file: ExportFile): Tables {
  const tables = { ...file.tables } as Tables;
  if (tables.photos)
    tables.photos = tables.photos.map(({ data, type, ...rest }) => ({
      ...rest,
      blob: new Blob([fromB64(String(data))], { type: String(type) }),
    }));
  return tables;
}

async function readDevice(): Promise<Tables> {
  const out: Tables = {};
  for (const t of EXPORT_TABLES) out[t] = (await db.table(t).toArray()) as Row[];
  return out;
}

/** What "Fusionar" would do with this file, without doing it. */
export async function previewMerge(file: ExportFile): Promise<MergePlan['tally']> {
  const rows = rowsOf(file);
  return db
    .transaction(
      'r',
      EXPORT_TABLES.map((t) => db.table(t)),
      async () => planMerge(await readDevice(), rows),
    )
    .then((p) => p.tally);
}

/**
 * Brings a file in. First it saves a safety copy; if it cannot, nothing changes.
 * - `merge`: adds what is missing and never repeats or deletes anything (see `merge.ts`).
 * - `replace`: the device ends up with what the file has.
 */
export async function importAll(
  file: ExportFile,
  mode: 'merge' | 'replace',
): Promise<MergePlan['tally'] | undefined> {
  const rows = rowsOf(file);
  // Photos are only in the copy when they can change: merging never touches the ones already here.
  await takeCopy(mode === 'merge' ? 'importar' : 'reemplazar', {
    photos: mode === 'replace' && file.includesPhotos,
  });
  if (mode === 'merge') return mergeInto(rows);
  await replaceWith(rows, file.includesPhotos);
  return undefined;
}

async function replaceWith(rows: Tables, withPhotos: boolean) {
  await db.transaction('rw', [...EXPORT_TABLES.map((t) => db.table(t))], async (tx) => {
    writeVerbatim(tx);
    const current = await db.settings.get('main');
    for (const t of EXPORT_TABLES) {
      if (t === 'settings') continue;
      // What the file does not carry stays: the program (exports before 0.16) and the photos.
      if (t === 'files' && !rows.files) continue;
      if (t === 'photos' && !withPhotos) continue;
      await db.table(t).clear();
      if (rows[t]?.length) await db.table(t).bulkPut(rows[t]!);
    }
    const s = rows.settings?.[0] as unknown as Settings | undefined;
    // La conexión con GitHub es del dispositivo: se conserva la actual.
    if (s) await db.settings.put({ ...s, backup: { ...s.backup, ...(current?.backup ?? {}) } });
  });
}

async function mergeInto(rows: Tables): Promise<MergePlan['tally']> {
  return db.transaction('rw', [...EXPORT_TABLES.map((t) => db.table(t))], async (tx) => {
    writeVerbatim(tx);
    const plan = planMerge(await readDevice(), rows);
    const ref = (t: string, v: unknown) =>
      v === undefined || v === null ? undefined : plan.ids[t]?.get(v as number);
    /** Points a row of the file at this device's rows. A reference that did not come in is dropped. */
    const here = (row: Row): Row => {
      const out = { ...row };
      for (const [k, t] of Object.entries(REF_TABLES)) {
        if (!(k in out)) continue;
        const v = ref(t, out[k]);
        if (v === undefined) delete out[k];
        else out[k] = v;
      }
      return out;
    };
    // In this order, each row finds the ones it points to already written.
    for (const t of MERGE_ORDER) {
      const table = db.table(t);
      const adds = plan.adds[t] ?? [];
      if (table.schema.primKey.auto) {
        const ids = (await table.bulkAdd(
          adds.map((r) => {
            const { id: _, ...rest } = here(r);
            return rest;
          }),
          { allKeys: true },
        )) as number[];
        const map = (plan.ids[t] ??= new Map());
        adds.forEach((r, i) => map.set(r.id as number, ids[i]));
      } else if (adds.length) await table.bulkAdd(adds);
      for (const { id: key, row } of plan.puts[t] ?? [])
        await table.put(table.schema.primKey.auto ? { ...here(row), id: key } : row);
    }
    // An adjustment and its suggestion point at each other: this closes the loop.
    for (const r of plan.adds.loadAdjustments ?? []) {
      const suggestionId = ref('suggestions', r.suggestionId);
      if (suggestionId !== undefined)
        await db.loadAdjustments.update(plan.ids.loadAdjustments.get(r.id as number)!, { suggestionId });
    }
    return plan.tally;
  });
}

const REF_TABLES = {
  sessionId: 'sessions',
  foodId: 'foods',
  loadAdjustmentId: 'loadAdjustments',
  calendarAdjustmentId: 'calendarAdjustments',
  suggestionId: 'suggestions',
} as const;
const MERGE_ORDER: ExportTable[] = [
  'settings',
  'cycles',
  'files',
  'sessions',
  'sets',
  'foods',
  'foodEntries',
  'kickboxing',
  'calendarAdjustments',
  'loadAdjustments',
  'suggestions',
  'dailyLogs',
  'checkins',
  'photos',
];

/* ---------------- Copias de seguridad ---------------- */

/** A safety copy as a normal export file, to save it outside the app. */
export async function exportCopy(info: CopyInfo): Promise<ExportFile> {
  return exportFrom(await copyTables(info.id!), info.app, new Date(info.at), !info.photosLeftOut);
}

/** The data of a database as it is, without updating it (for when the copy before an update fails). */
export async function exportAsIs(): Promise<ExportFile | null> {
  const raw = await openAsIs();
  if (!raw) return null;
  try {
    const tables: Tables = {};
    for (const t of raw.tables) tables[t.name] = await t.toArray();
    return await exportFrom(tables, __APP_VERSION__, new Date(), true);
  } finally {
    raw.close();
  }
}

/** Goes back to a copy. Takes another one first, so going back can be undone. */
export async function restoreCopy(info: CopyInfo) {
  const rows = await copyTables(info.id!);
  await takeCopy('recuperar', { photos: !info.photosLeftOut });
  await replaceWith(rows, !info.photosLeftOut);
}

export function counts(file: ExportFile) {
  return EXPORT_TABLES.map((t) => [t, file.tables[t]?.length ?? 0] as const).filter(([, n]) => n > 0);
}

/* ---------------- CSV ---------------- */

const cell = (v: unknown) => {
  if (v === undefined || v === null) return '';
  const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function toCsv(rows: Record<string, unknown>[], columns?: string[]): string {
  const cols = columns ?? [...new Set(rows.flatMap((r) => Object.keys(r)))];
  return [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\r\n') + '\r\n';
}

export const CSV_TABLES = {
  sesiones: {
    label: 'Sesiones',
    cols: ['id', 'date', 'week', 'day', 'status', 'durationMin', 'rpe', 'readiness', 'notes'],
  },
  series: {
    label: 'Series',
    cols: [
      'id',
      'sessionId',
      'date',
      'week',
      'exerciseId',
      'plannedExerciseId',
      'rowIndex',
      'setIndex',
      'role',
      'kg',
      'reps',
      'rir',
      'seconds',
      'meters',
      'e1rm',
      'broken',
      'extra',
    ],
  },
  diario: {
    label: 'Registros diarios',
    cols: [
      'date',
      'weightKg',
      'fatPct',
      'fatMethod',
      'waistCm',
      'armCm',
      'waterMl',
      'sleepH',
      'sleepQuality',
      'creatine',
      'readiness',
    ],
  },
  comidas: {
    label: 'Comidas',
    cols: ['id', 'date', 'meal', 'text', 'qty', 'proteinG', 'kcal', 'estimated', 'veg'],
  },
} as const;
export type CsvTable = keyof typeof CSV_TABLES;

export async function csvFor(t: CsvTable): Promise<string> {
  const cols = [...CSV_TABLES[t].cols];
  const sort = <T extends { date: string }>(a: T[]) =>
    a.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0));
  if (t === 'sesiones') return toCsv(sort(await db.sessions.toArray()) as never, cols);
  if (t === 'series') return toCsv(sort(await db.sets.toArray()) as never, cols);
  if (t === 'comidas') return toCsv(sort(await db.foodEntries.toArray()) as never, cols);
  const checkins = new Map((await db.checkins.toArray()).map((c) => [c.date, c.score]));
  const rows = sort(await db.dailyLogs.toArray()).map((d) => ({
    ...d,
    waterMl: (d.waterEvents ?? []).reduce((a, e) => a + e.ml, 0) || undefined,
    readiness: checkins.get(d.date),
  }));
  return toCsv(rows as never, cols);
}

/* ---------------- Descargas ---------------- */

export function download(name: string, content: string | Blob, type = 'application/json') {
  const blob = typeof content === 'string' ? new Blob([content], { type }) : content;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/**
 * Intenta compartir el archivo (hoja de iOS: "Guardar en Archivos"); si no se puede, descarga.
 * Devuelve false si la persona cerró la hoja sin guardarlo.
 */
export async function shareOrDownload(name: string, content: string, type: string): Promise<boolean> {
  const file = new File([content], name, { type });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: name });
      return true;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return false;
    }
  }
  download(name, file, type);
  return true;
}

export const saveExportFile = (file: ExportFile, name = 'loop-export') =>
  shareOrDownload(`${name}-${stamp()}.json`, JSON.stringify(file), 'application/json');

export function stamp(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
}
