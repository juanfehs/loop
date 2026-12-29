import Dexie, { type Table } from 'dexie';
import type { CalendarAdjustment, ScheduleEntry } from '../domain/calendar';
import type { LoadAdjustment } from '../domain/program';
import type { SuggestionKind } from '../domain/progression';
import type { DayKey } from '../domain/dates';
import type { DayId } from './programSchema';
import type { CheckinAnswers, ReadinessColor } from '../domain/readiness';
import { changeTracking } from './changes';

/** Version of the database this app needs. Raising it makes a safety copy first (`safety.ts`). */
export const DB_VERSION = 4;

export interface Settings extends Pick<Stamped, 'updatedAt'> {
  id: 'main';
  onboarded: boolean;
  name?: string;
  /** Opcional. Solo vive aquí y en los respaldos: Loop no lo envía a nadie. */
  email?: string;
  startDate: DayKey;
  /** Fecha de inicio antes de arrancar el ciclo 2 con un entreno (para volver atrás si se borra). */
  prevStartDate?: DayKey;
  heightCm: number;
  targetWeightKg: number;
  barKg: number;
  plates: number[];
  gymTime: string;
  kickboxingTime: string;
  theme: 'dark' | 'light' | 'system';
  sound: boolean;
  backup: {
    owner?: string;
    repo: string;
    tokenPlain?: string;
    tokenEnc?: string;
    includePhotos: boolean;
  };
  demoLoaded?: boolean;
  /** Semana tipo propia (sin valor = la del programa). Solo cambia qué día se sugiere cada sesión. */
  schedule?: ScheduleEntry[];
  /**
   * Cómo se llama tu otro deporte (sin valor = "Kickboxing", para quien ya usaba Loop). Vacío ("") =
   * solo fuerza: no se muestran sus días ni su registro.
   */
  sportName?: string;
  /** Los demás deportes que haces, además del principal (ver domain/sports.ts). */
  moreSports?: string[];
  /** Fecha desde la que haces kickboxing (sin valor = desde el inicio). */
  kickboxingFrom?: DayKey;
  /** El día que dijiste "hoy también voy" a tu otro deporte; otro día no dice nada. */
  sportToday?: DayKey;
  /** A cuáles, ese día. Sin valor = al principal. El principal va como "". */
  sportsToday?: string[];
  /** Dosis de creatina que tomas (sin valor = 3 g). */
  creatineG?: number;
  /** Tu termo o botella (ml) para el botón rápido de agua. Por defecto 600. */
  bottleMl?: number;
  /** Qué mostrar de la comida: solo proteína (por defecto, sin contar calorías) o también calorías. */
  nutritionMode?: 'proteina' | 'completo';
  /** Unidad de los discos de tu gimnasio para la calculadora (sin valor = lb). Las cargas se guardan siempre en kg. */
  plateUnit?: 'kg' | 'lb';
  /** Barra en lb (sin valor = 45). */
  barLb?: number;
  /** Discos en lb que hay en tu gimnasio (sin valor = 45, 35, 25, 10, 5 y 2.5). */
  platesLb?: number[];
  /** Ejercicio → desde cuándo volver a sugerir subidas (después de haberlas pausado con dos "no"). */
  raisesResumed?: Record<string, number>;
  /** Cuándo empezó la rutina en curso: los ajustes y sugerencias de antes son de otra. */
  blockStartedAt?: number;
  /** No tomas creatina: no se muestra ni se analiza (sin valor = sí se muestra). */
  noCreatine?: boolean;
  /** Máquinas y ejercicios que agregó la persona. No se borran: `hidden` los quita de las listas. */
  machines?: OwnMachine[];
  /** Orden que eligió para los ejercicios de cada día de su rutina en curso (ids). Solo cambia cómo se muestran. */
  order?: Partial<Record<DayId, string[]>>;
  /** Por qué entrena, con sus palabras o eligiendo. Solo se le muestra a la persona. */
  motive?: { why: string[]; whyText: string };
  lastBackupAt?: number;
  lastExportAt?: number;
  createdAt: number;
}

export interface OwnMachine {
  id: string;
  name: string;
  /** Movimiento que hace (los `Slot` del catálogo). */
  slot: string;
  /** Se anota en kilos. */
  kg: boolean;
  hidden?: boolean;
}

export interface Demo {
  demo?: 1;
}

/** Written by the change-tracking layer (`changes.ts`), never by the screens. */
export interface Stamped {
  /** Same value on every device; the numeric `id` only means something on this one. */
  uid?: string;
  /** Last real change (ms). Missing on rows not edited since database v4. */
  updatedAt?: number;
}

/** De dónde sale un dato de entreno. Solo `plan_importado` es una estimación. */
export type DataSource = 'registrado' | 'plan_importado' | 'reportado' | 'confirmado';

/**
 * Archivos propios del usuario que viven solo en el dispositivo: su programa (cargas a su medida,
 * perfil, lesiones) y, si lo tiene, el historial del ciclo 1. Nada de esto se publica con la app.
 */
export interface UserFile {
  /** `program:<ciclo>` es el programa de un bloque ya terminado (ver `block.ts`). */
  id: 'program' | 'history' | `program:${string}`;
  json: unknown;
  /** De dónde salió: la plantilla ajustada en la bienvenida o un archivo importado. */
  origin: 'plantilla' | 'importado' | 'creador';
  updatedAt: number;
}

export interface Cycle extends Pick<Stamped, 'updatedAt'> {
  id: string;
  title: string;
  startDate: DayKey;
  endDate: DayKey;
  status: 'completed' | 'active' | 'planned';
  source: string;
  importedAt?: number;
  /** Semanas del ciclo 1 que el usuario ya revisó (asistente "Revisa tu ciclo 1"). */
  reviewedWeeks?: number[];
}

export interface Session extends Demo, Stamped {
  id?: number;
  /** Ciclo al que pertenece (sin valor = macrociclo-2, datos anteriores a la v0.7). */
  cycleId?: string;
  source?: DataSource;
  date: DayKey;
  week: number;
  day: DayId;
  status: 'active' | 'paused' | 'done';
  startedAt: number;
  endedAt?: number;
  pausedMs?: number;
  pausedAt?: number;
  rpe?: number;
  notes?: string;
  readiness?: number;
  substitutions?: Record<number, string>; // rowIndex → exerciseId
  warmupDone?: string[];
  durationMin?: number;
}

export interface SetLog extends Demo, Stamped {
  id?: number;
  sessionId: number;
  cycleId?: string;
  source?: DataSource;
  /** Estimado que contradice lo que el usuario dijo: no cuenta para récords hasta confirmarlo. */
  unverified?: boolean;
  date: DayKey;
  week: number;
  exerciseId: string;
  /** Ejercicio original del plan si hubo sustitución. */
  plannedExerciseId?: string;
  rowIndex: number;
  setIndex: number;
  role: 'straight' | 'top' | 'backoff';
  targetReps?: number;
  targetRepsMax?: number;
  targetKg?: number;
  targetRir?: [number, number];
  reps?: number | null;
  kg?: number | null;
  /** Para lastre (bw_plus): peso corporal usado para el e1RM. */
  bodyweightKg?: number;
  rir?: number | null;
  seconds?: number | null;
  meters?: number | null;
  broken?: boolean;
  /** Serie extra, más allá de las que pide el plan: cuenta como real, pero no para las reglas de progresión. */
  extra?: boolean;
  ts: number;
  e1rm?: number | null;
}

export interface DailyLog extends Demo, Pick<Stamped, 'updatedAt'> {
  date: DayKey;
  weightKg?: number;
  fatPct?: number;
  fatMethod?: 'espejo' | 'báscula' | 'pliegues';
  waistCm?: number;
  /** Brazo contraído en la parte más ancha (cm). */
  armCm?: number;
  waterEvents?: { ts: number; ml: number }[];
  sleepH?: number;
  sleepQuality?: number;
  bedTime?: string;
  wakeTime?: string;
  creatine?: boolean;
  /** Marcaste que registraste todo lo que comiste ese día (true) o que no (false). */
  foodComplete?: boolean;
  /** Medición aproximada (importada del historial). */
  approx?: boolean;
  importedFrom?: string;
}

export interface Food extends Demo, Stamped {
  id?: number;
  name: string;
  portion: string;
  proteinG: number;
  kcal?: number;
  source: 'plantilla' | 'propio' | 'openfoodfacts';
  templateId?: string;
  barcode?: string;
  per100?: { proteinG: number; kcal?: number };
  favorite?: boolean;
  pending?: boolean;
  createdAt: number;
}

export interface FoodEntry extends Demo, Stamped {
  id?: number;
  date: DayKey;
  ts: number;
  meal?: string;
  foodId?: number;
  text: string;
  qty: number;
  proteinG: number;
  kcal?: number;
  /** Estimado desde una descripción (sin pesar): no enseña al modelo de energía. */
  estimated?: boolean;
  /** Lo que se reconoció en la descripción, para poder corregirlo. */
  items?: { key: string; qty: number }[];
  /** El plato llevaba verdura o fruta. */
  veg?: boolean;
}

export interface Checkin extends Demo, Pick<Stamped, 'updatedAt'> {
  date: DayKey;
  answers: CheckinAnswers;
  score: number;
  color: ReadinessColor;
  recommendation: string;
  ts: number;
  /** Hecho con un toque ("Bien"): las respuestas son las de un día normal. */
  quick?: boolean;
  /** Sin sueño registrado: las horas son la meta del programa. Cuentan para el puntaje, no como sueño. */
  sleepAssumed?: boolean;
}

export interface KickboxingLog extends Demo, Stamped {
  id?: number;
  date: DayKey;
  /** Sin valor = tu deporte principal. */
  sport?: string;
  minutes: number;
  rpe: number;
  sparring: boolean;
  hardSparring?: boolean;
  /** Rondas de combate, o el total de juegos en raqueta (en 0.32.0 solo se anotaba ese total). */
  rounds?: number;
  /** Juegos en raqueta, o el marcador en deportes de equipo. */
  won?: number;
  lost?: number;
  /** Distancia al correr, rodar o nadar. */
  km?: number;
  notes?: string;
  srpe: number;
}

export interface Photo extends Demo {
  id?: number;
  date: DayKey;
  pose: 'frente' | 'lado' | 'espalda';
  blob: Blob;
  weightKg?: number;
}

export interface Suggestion extends Demo, Stamped {
  id?: number;
  kind: SuggestionKind;
  status: 'pendiente' | 'aceptada' | 'ignorada';
  exerciseId?: string;
  week: number;
  day?: DayId;
  text: string;
  detail: string;
  adjustment?: Omit<LoadAdjustment, 'createdAt' | 'reason' | 'id' | 'suggestionId'>;
  sessionId?: number;
  createdAt: number;
  resolvedAt?: number;
  loadAdjustmentId?: number;
  calendarAdjustmentId?: number;
}

export interface BackupLog {
  id?: number;
  ts: number;
  target: 'github' | 'archivo';
  bytes: number;
  result: 'ok' | 'error';
  message?: string;
  path?: string;
}

export type CalAdj = CalendarAdjustment & Demo & Stamped;
export type LoadAdj = LoadAdjustment & Demo & Stamped;

/** A change waiting to be sent to the account. Only written once there is one. */
export interface OutboxEntry {
  n?: number;
  table: string;
  uid: string;
  op: 'put' | 'del';
  /** Fields that changed, so two devices can edit different fields of the same row. */
  fields?: string[];
  at: number;
}

/** Sync state of this device. No row = no account: nothing goes to the outbox. */
export interface SyncState {
  id: 'main';
  on: boolean;
  deviceId?: string;
}

export class LoopDB extends Dexie {
  settings!: Table<Settings, 'main'>;
  calendarAdjustments!: Table<CalAdj, number>;
  loadAdjustments!: Table<LoadAdj, number>;
  suggestions!: Table<Suggestion, number>;
  sessions!: Table<Session, number>;
  sets!: Table<SetLog, number>;
  dailyLogs!: Table<DailyLog, string>;
  foods!: Table<Food, number>;
  foodEntries!: Table<FoodEntry, number>;
  checkins!: Table<Checkin, string>;
  kickboxing!: Table<KickboxingLog, number>;
  photos!: Table<Photo, number>;
  backups!: Table<BackupLog, number>;
  cycles!: Table<Cycle, string>;
  files!: Table<UserFile, UserFile['id']>;
  outbox!: Table<OutboxEntry, number>;
  syncState!: Table<SyncState, 'main'>;

  constructor(name = 'loop') {
    super(name);
    this.version(1).stores({
      settings: 'id',
      calendarAdjustments: '++id, kind, demo',
      loadAdjustments: '++id, exerciseId, demo',
      suggestions: '++id, status, sessionId, createdAt, demo',
      sessions: '++id, date, status, [week+day], demo',
      sets: '++id, sessionId, exerciseId, date, ts, demo',
      dailyLogs: 'date, demo',
      foods: '++id, name, barcode, favorite, source, demo',
      foodEntries: '++id, date, foodId, ts, demo',
      checkins: 'date, demo',
      kickboxing: '++id, date, demo',
      photos: '++id, date, pose, demo',
      backups: '++id, ts',
    });
    // v2 (Loop 0.7): SOLO agrega. Tabla de ciclos e índices nuevos; los datos existentes
    // quedan intactos y ganan cycleId = macrociclo-2 y source = registrado.
    this.version(2)
      .stores({
        sessions: '++id, date, status, [week+day], demo, cycleId',
        sets: '++id, sessionId, exerciseId, date, ts, demo, cycleId, source',
        cycles: 'id',
      })
      .upgrade(async (tx) => {
        await tx
          .table('sessions')
          .toCollection()
          .modify((s: Session) => {
            if (!s.cycleId) s.cycleId = 'macrociclo-2';
            if (!s.source) s.source = 'registrado';
          });
        await tx
          .table('sets')
          .toCollection()
          .modify((s: SetLog) => {
            if (!s.cycleId) s.cycleId = 'macrociclo-2';
            if (!s.source) s.source = 'registrado';
          });
      });
    // v3 (Loop 0.16): SOLO agrega la tabla de archivos propios (programa e historial del usuario).
    this.version(3).stores({ files: 'id' });
    // v4 (Loop 0.17): SOLO agrega. Índice `uid` y tablas para sincronizar; ninguna fila se reescribe.
    this.version(DB_VERSION).stores({
      sessions: '++id, date, status, [week+day], demo, cycleId, uid',
      sets: '++id, sessionId, exerciseId, date, ts, demo, cycleId, source, uid',
      foods: '++id, name, barcode, favorite, source, demo, uid',
      foodEntries: '++id, date, foodId, ts, demo, uid',
      kickboxing: '++id, date, demo, uid',
      calendarAdjustments: '++id, kind, demo, uid',
      loadAdjustments: '++id, exerciseId, demo, uid',
      suggestions: '++id, status, sessionId, createdAt, demo, uid',
      outbox: '++n, table',
      syncState: 'id',
    });
    this.use(changeTracking);
  }
}

export const db = new LoopDB();

export const TABLES = [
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
  'backups',
  'cycles',
  'files',
] as const;
export type TableName = (typeof TABLES)[number];

export function defaultSettings(startDate: DayKey, heightCm = 175, targetWeightKg = 75): Settings {
  return {
    id: 'main',
    onboarded: false,
    startDate,
    heightCm,
    targetWeightKg,
    barKg: 20,
    plates: [25, 20, 15, 10, 5, 2.5, 1.25],
    gymTime: '06:30',
    kickboxingTime: '18:00',
    theme: 'dark',
    sound: true,
    backup: { repo: 'loop-data', includePhotos: false },
    createdAt: Date.now(),
  };
}
