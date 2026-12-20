import { DEFAULT_BAR_LB, DEFAULT_PLATES_LB } from '../domain/strength';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { programSchema, type Program } from '../data/programSchema';
import { db, type Cycle, type Settings } from '../data/db';
import { buildCycle1Program, fetchHistory, type History } from '../data/history';
import { C1, SE } from '../data/sources';
import { buildSinEquipoProgram } from '../data/sinEquipo';
import { buildTimeline, type CalendarConfig, type TimelineEntry } from '../domain/calendar';
import { dayKey, type DayKey } from '../domain/dates';
import type { LoadAdjustment } from '../domain/program';

const ProgramCtx = createContext<Program | null>(null);

export interface Cycle1 {
  history: History;
  program: Program;
}
const Cycle1Ctx = createContext<Cycle1 | null>(null);

/** Historial del ciclo 1 (programa en la misma forma que el del ciclo 2), o null si no cargó. */
export function useCycle1(): Cycle1 | null {
  return useContext(Cycle1Ctx);
}

/** Registro del ciclo 1 en la base (fecha de inicio editable, importado, semanas revisadas). */
export function useCycle1Record() {
  return useData().cycle1Record;
}

const seCache = new WeakMap<Program, Program>();

/** El programa "Sin equipo" armado sobre el del ciclo 2 (metas, calentamientos): uno por programa. */
export function sinEquipoProgramOf(base: Program): Program {
  let p = seCache.get(base);
  if (!p) {
    p = buildSinEquipoProgram(base);
    seCache.set(base, p);
    seCache.set(p, p);
  }
  return p;
}

export function useSinEquipoProgram(): Program {
  return sinEquipoProgramOf(useProgram());
}

/**
 * Hace que todo lo de adentro use el programa de un ciclo (por ejemplo, el modo entreno de una
 * sesión del ciclo 1 o de una sin equipo). Los ajustes de carga del ciclo 2 no aplican a otro ciclo.
 */
export function ProgramScope({ cycleId, children }: { cycleId?: string; children: ReactNode }) {
  const c1 = useCycle1();
  const data = useData();
  const base = useProgram();
  const isC1 = cycleId === C1 && !!c1;
  const isSE = cycleId === SE;
  const other = isC1 || isSE;
  const value = useMemo(() => (other ? { ...data, loadAdjustments: [] } : data), [other, data]);
  return (
    <ProgramCtx.Provider value={isC1 ? c1!.program : isSE ? sinEquipoProgramOf(base) : base}>
      <DataCtx.Provider value={value}>{children}</DataCtx.Provider>
    </ProgramCtx.Provider>
  );
}

export async function fetchProgram(): Promise<Program> {
  const res = await fetch(`${import.meta.env.BASE_URL}programa_macrociclo2.json`, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`No se pudo cargar el programa (${res.status})`);
  const json = await res.json();
  const parsed = programSchema.safeParse(json);
  if (!parsed.success) {
    const first = parsed.error.issues
      .slice(0, 3)
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join('; ');
    throw new Error(`El programa no es válido: ${first}`);
  }
  return parsed.data;
}

export function ProgramProvider({ children }: { children: ReactNode }) {
  const [program, setProgram] = useState<Program | null>(null);
  const [history, setHistory] = useState<History | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    fetchProgram().then(setProgram, (e: Error) => setError(e.message));
    // El historial es opcional: si no carga, la app sigue funcionando sin el ciclo 1.
    fetchHistory().then(setHistory, () => setHistory(null));
  }, []);
  const cycle1 = useMemo<Cycle1 | null>(
    () => (program && history ? { history, program: buildCycle1Program(history, program) } : null),
    [program, history],
  );
  if (error)
    return (
      <div className="pt-safe-4 px-6">
        <h1 className="h1 mb-2">No se pudo abrir el plan</h1>
        <p className="text-muted">{error}</p>
      </div>
    );
  if (!program || history === undefined)
    return (
      <div className="pt-safe-4 flex min-h-[100dvh] items-center justify-center text-muted" role="status">
        Cargando el plan…
      </div>
    );
  return (
    <ProgramCtx.Provider value={program}>
      <Cycle1Ctx.Provider value={cycle1}>
        <DataProvider program={program}>{children}</DataProvider>
      </Cycle1Ctx.Provider>
    </ProgramCtx.Provider>
  );
}

interface AppData {
  settings: Settings | undefined;
  calendar: { cfg: CalendarConfig; timeline: TimelineEntry[] } | null;
  loadAdjustments: LoadAdjustment[];
  cycle1Record: Cycle | null;
}
const DataCtx = createContext<AppData | null>(null);

/**
 * Ajustes, calendario y ajustes de carga se consultan UNA vez aquí y se comparten.
 * Así ninguna pantalla ve un estado "cargando" distinto al de las demás.
 */
function DataProvider({ program, children }: { program: Program; children: ReactNode }) {
  const settings = useLiveQuery(
    async () => (await db.settings.get('main')) ?? null,
    [],
    undefined as Settings | null | undefined,
  );
  const adjs = useLiveQuery(() => db.calendarAdjustments.toArray(), []);
  const loads = useLiveQuery(() => db.loadAdjustments.toArray(), []);
  const c1rec = useLiveQuery(
    async () => (await db.cycles.get(C1)) ?? null,
    [],
    undefined as Cycle | null | undefined,
  );
  const value = useMemo<AppData | null>(() => {
    if (settings === undefined || !adjs || !loads || c1rec === undefined) return null;
    const s = settings ?? undefined;
    let calendar: AppData['calendar'] = null;
    if (s) {
      const cfg: CalendarConfig = {
        startDate: s.startDate,
        totalWeeks: program.meta.weeks,
        schedule: s.schedule ?? program.weeklySchedule,
        adjustments: adjs,
        kickboxingFrom: s.kickboxingFrom,
      };
      calendar = { cfg, timeline: buildTimeline(cfg) };
    }
    return { settings: s, calendar, loadAdjustments: loads, cycle1Record: c1rec };
  }, [settings, adjs, loads, program, c1rec]);
  if (!value)
    return (
      <div className="pt-safe-4 flex min-h-[100dvh] items-center justify-center text-muted" role="status">
        Cargando…
      </div>
    );
  return <DataCtx.Provider value={value}>{children}</DataCtx.Provider>;
}

function useData(): AppData {
  const d = useContext(DataCtx);
  if (!d) throw new Error('Sin datos');
  return d;
}

export function useProgram(): Program {
  const p = useContext(ProgramCtx);
  if (!p) throw new Error('Sin programa');
  return p;
}

/** Ajustes del usuario; undefined = aún sin configurar (onboarding). Nunca está "cargando". */
export function useSettings(): Settings | undefined {
  return useData().settings;
}

export function useCalendar(): { cfg: CalendarConfig; timeline: TimelineEntry[] } | null {
  return useData().calendar;
}

export function useLoadAdjustments(): LoadAdjustment[] {
  return useData().loadAdjustments;
}

/** Clave del día local que se actualiza a medianoche y al volver a la app. */
export function useToday(): DayKey {
  const [today, setToday] = useState(dayKey());
  useEffect(() => {
    const check = () => setToday(dayKey());
    const now = new Date();
    const msToMidnight =
      new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 5).getTime() - now.getTime();
    const t = setTimeout(check, msToMidnight);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearTimeout(t);
      document.removeEventListener('visibilitychange', check);
    };
  }, [today]);
  return today;
}

export const THEME_DARK = '#07090F';
export const THEME_LIGHT = '#F2F2F7';

export function applyTheme(theme: Settings['theme'] | undefined) {
  const dark =
    theme === 'dark' ||
    theme === undefined ||
    (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
  // El tema de la app manda sobre el del sistema: ambas variantes de theme-color toman su color.
  document
    .querySelectorAll('meta[name="theme-color"]')
    .forEach((m) => m.setAttribute('content', dark ? THEME_DARK : THEME_LIGHT));
}

/** Dosis de creatina que tomas (por defecto 3 g; se cambia en Ajustes). */
export function useCreatineG(): number {
  return useData().settings?.creatineG ?? 3;
}

/** Mostrar calorías (solo si lo pediste en Ajustes → Comida). Por defecto, solo proteína. */
export function useShowKcal(): boolean {
  return useData().settings?.nutritionMode === 'completo';
}

export interface PlateSetup {
  unit: 'kg' | 'lb';
  bar: number;
  plates: number[];
}

/** Barra y discos en una unidad. Sin unidad elegida, libras (tu gimnasio está en lb). */
export function plateSetupOf(s: Settings | undefined, unit = s?.plateUnit ?? 'lb'): PlateSetup {
  return unit === 'lb'
    ? { unit, bar: s?.barLb ?? DEFAULT_BAR_LB, plates: s?.platesLb ?? DEFAULT_PLATES_LB }
    : { unit, bar: s?.barKg ?? 20, plates: s?.plates ?? [25, 20, 15, 10, 5, 2.5, 1.25] };
}

/** Discos del gimnasio: unidad, barra y discos en esa unidad. */
export function usePlateSetup(): PlateSetup {
  return plateSetupOf(useData().settings);
}

/** Tamaño del termo para el botón rápido de agua (600 ml por defecto). */
export function useBottleMl(): number {
  return useData().settings?.bottleMl ?? 600;
}
