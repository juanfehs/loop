import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { programSchema, type Program } from '../data/programSchema';
import { db, type Settings } from '../data/db';
import { buildTimeline, type CalendarConfig, type TimelineEntry } from '../domain/calendar';
import { dayKey, type DayKey } from '../domain/dates';
import type { LoadAdjustment } from '../domain/program';

const ProgramCtx = createContext<Program | null>(null);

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
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    fetchProgram().then(setProgram, (e: Error) => setError(e.message));
  }, []);
  if (error)
    return (
      <div className="p-6">
        <h1 className="h1 mb-2">No se pudo abrir el plan</h1>
        <p className="text-muted">{error}</p>
      </div>
    );
  if (!program)
    return (
      <div className="flex h-full items-center justify-center text-muted" role="status">
        Cargando el plan…
      </div>
    );
  return <ProgramCtx.Provider value={program}>{children}</ProgramCtx.Provider>;
}

export function useProgram(): Program {
  const p = useContext(ProgramCtx);
  if (!p) throw new Error('Sin programa');
  return p;
}

export function useSettings(): Settings | undefined | null {
  // null = cargando; undefined = sin configurar
  const s = useLiveQuery(
    async () => (await db.settings.get('main')) ?? undefined,
    [],
    null as Settings | undefined | null,
  );
  return s;
}

export function useCalendar(): { cfg: CalendarConfig; timeline: TimelineEntry[] } | null {
  const program = useProgram();
  const settings = useSettings();
  const adjs = useLiveQuery(() => db.calendarAdjustments.toArray(), []);
  return useMemo(() => {
    if (!settings || !adjs) return null;
    const cfg: CalendarConfig = {
      startDate: settings.startDate,
      totalWeeks: program.meta.weeks,
      schedule: program.weeklySchedule,
      adjustments: adjs,
    };
    return { cfg, timeline: buildTimeline(cfg) };
  }, [settings, adjs, program]);
}

export function useLoadAdjustments(): LoadAdjustment[] {
  return useLiveQuery(() => db.loadAdjustments.toArray(), []) ?? [];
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

export function applyTheme(theme: Settings['theme'] | undefined) {
  const dark =
    theme === 'dark' ||
    theme === undefined ||
    (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0A0F1A' : '#FFFFFF');
}
