import { z } from 'zod';
import { db, type Photo, type Settings } from './db';
import { fromB64, toB64 } from './crypto';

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
      day: z.enum(['A', 'B', 'C']),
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
  files: z.array(row({ id: z.enum(['program', 'history']), json: z.unknown() })),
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

export async function exportAll(opts: { includePhotos: boolean }): Promise<ExportFile> {
  const tables: Record<string, unknown[]> = {};
  for (const t of EXPORT_TABLES) {
    if (t === 'photos') {
      tables.photos = opts.includePhotos ? await Promise.all((await db.photos.toArray()).map(photoOut)) : [];
      continue;
    }
    if (t === 'settings') {
      tables.settings = (await db.settings.toArray()).map(stripSecrets);
      continue;
    }
    tables[t] = await db.table(t).toArray();
  }
  return {
    schema: EXPORT_SCHEMA,
    exportedAt: new Date().toString(),
    app: __APP_VERSION__,
    includesPhotos: opts.includePhotos,
    tables: tables as ExportFile['tables'],
  };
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

export async function importAll(file: ExportFile, mode: 'merge' | 'replace') {
  const current = await db.settings.get('main');
  const tables = EXPORT_TABLES.filter((t) => t !== 'settings');
  await db.transaction('rw', [...EXPORT_TABLES.map((t) => db.table(t))], async () => {
    // Una exportación de antes de 0.16 no trae "files": reemplazar no borra el programa que ya tienes.
    if (mode === 'replace')
      for (const t of tables) if (t !== 'files' || file.tables.files) await db.table(t).clear();
    for (const t of tables) {
      const rows = (file.tables[t] ?? []) as Record<string, unknown>[];
      if (!rows.length) continue;
      if (t === 'photos') {
        const photos = rows.map(({ data, type, ...rest }) => ({
          ...rest,
          blob: new Blob([fromB64(String(data))], { type: String(type) }),
        }));
        await db.photos.bulkPut(photos as unknown as Photo[]);
      } else await db.table(t).bulkPut(rows);
    }
    const s = file.tables.settings?.[0] as Settings | undefined;
    if (s && (mode === 'replace' || !current)) {
      // La conexión con GitHub es del dispositivo: se conserva la actual.
      await db.settings.put({ ...s, backup: { ...s.backup, ...(current?.backup ?? {}) } });
    }
  });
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

/** Intenta compartir el archivo (hoja de iOS: "Guardar en Archivos"); si no se puede, descarga. */
export async function shareOrDownload(name: string, content: string, type: string) {
  const file = new File([content], name, { type });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: name });
      return;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
  }
  download(name, file, type);
}

export function stamp(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
}
