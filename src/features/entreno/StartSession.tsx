import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import type { DayId } from '../../data/programSchema';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  sinEquipoProgramOf,
  useCalendar,
  useCycle1,
  useCycle1Record,
  useProgram,
  useToday,
} from '../../app/context';
import { C1, cycleOf, SE } from '../../data/sources';
import { sinEquipoWeek } from '../../data/sinEquipo';
import { cycle1Days } from '../../data/history';
import { dayName } from '../../domain/program';
import { db } from '../../data/db';
import { activeSession, startSession } from '../../data/repo';
import { planFor } from '../../domain/calendar';
import { formatDayShort } from '../../domain/dates';
import { dayIdsOf } from '../../data/programSchema';

/** #/entreno/hoy: crea (o retoma) la sesión de hoy y abre el modo sesión. */
export function StartTodaySession() {
  const cal = useCalendar();
  const today = useToday();
  const nav = useNavigate();
  const [msg, setMsg] = useState('Preparando la sesión…');
  const c1 = useCycle1();
  const c1rec = useCycle1Record();
  useEffect(() => {
    if (!cal) return;
    const p = planFor(today, cal.cfg, cal.timeline);
    if (p.kind === 'gym') {
      startSession(today, p.week, p.day).then((id) => nav(`/entreno/${id}`, { replace: true }));
      return;
    }
    // Sesión del ciclo 1 pendiente hoy (por ejemplo, el viernes de la semana 17).
    const d1 = c1 ? cycle1Days(c1.history, c1rec?.startDate).find((d) => d.date === today) : undefined;
    if (d1) {
      startSession(today, d1.week, d1.day, C1).then((id) => nav(`/entreno/${id}`, { replace: true }));
      return;
    }
    setMsg('Hoy no hay sesión de gimnasio en el plan.');
  }, [cal, today, nav, c1, c1rec]);
  return (
    <main className="pt-chrome-4 mx-auto max-w-xl px-6">
      <p role="status">{msg}</p>
      <Link to="/" className="btn-ghost mt-4">
        Volver a Hoy
      </Link>
    </main>
  );
}

/** Si la app se cerró a mitad de sesión, ofrece continuarla. */
export function ResumeSessionBanner() {
  const s = useLiveQuery(activeSession, []);
  const program = useProgram();
  const c1 = useCycle1();
  const loc = useLocation();
  if (!s || loc.pathname.startsWith('/entreno')) return null;
  const prog =
    cycleOf(s) === C1 && c1 ? c1.program : cycleOf(s) === SE ? sinEquipoProgramOf(program) : program;
  return (
    <div>
      <Link
        to={`/entreno/${s.id}`}
        className="flex min-h-[48px] items-center gap-3 rounded-2xl border border-[var(--outline)] bg-ink px-4 text-[16px]"
      >
        <span className="min-w-0 flex-1 truncate">
          {s.status === 'paused' ? 'Sesión en pausa' : 'Sesión en curso'}: Día {s.day} –{' '}
          {dayName(prog, s.week, s.day)}
          {cycleOf(s) === C1 ? ' (ciclo 1)' : cycleOf(s) === SE ? ' (sin equipo)' : ''} ·{' '}
          {formatDayShort(s.date)}
        </span>
        <span className="font-semibold text-accent-text">Continuar</span>
      </Link>
    </div>
  );
}

/**
 * #/entreno/hacer/:week/:day: hace hoy una sesión de la semana aunque el plan la tenga otro día
 * (entrenas los días que puedas). Crea o retoma la sesión con la fecha de hoy.
 */
export function StartChosenSession() {
  const { week, day } = useParams();
  const program = useProgram();
  const today = useToday();
  const nav = useNavigate();
  const [msg, setMsg] = useState('Preparando la sesión…');
  useEffect(() => {
    const w = Number(week);
    if (
      !Number.isInteger(w) ||
      w < 1 ||
      w > program.meta.weeks ||
      !(dayIdsOf(program) as string[]).includes(day ?? '')
    ) {
      setMsg('No encontré esa sesión.');
      return;
    }
    startSession(today, w, day as DayId).then((id) => nav(`/entreno/${id}`, { replace: true }));
  }, [week, day, program, today, nav]);
  return (
    <main className="pt-chrome-4 mx-auto max-w-xl px-6">
      <p role="status">{msg}</p>
      <Link to="/" className="btn-ghost mt-4">
        Volver a Hoy
      </Link>
    </main>
  );
}

/**
 * #/entreno/sin-equipo/:day: crea (o retoma) hoy la sesión sin equipo de ese día, en la semana del
 * bloque que toca (ver sinEquipoWeek).
 */
export function StartSinEquipoSession() {
  const { day } = useParams();
  const today = useToday();
  const nav = useNavigate();
  const [msg, setMsg] = useState('Preparando la sesión…');
  useEffect(() => {
    if (!['A', 'B', 'C'].includes(day ?? '')) {
      setMsg('No encontré esa sesión.');
      return;
    }
    let alive = true;
    (async () => {
      const sessions = await db.sessions.filter((s) => cycleOf(s) === SE).toArray();
      const { week } = sinEquipoWeek(sessions, today);
      const id = await startSession(today, week, day as DayId, SE);
      if (alive) nav(`/entreno/${id}`, { replace: true });
    })();
    return () => {
      alive = false;
    };
  }, [day, today, nav]);
  return (
    <main className="pt-chrome-4 mx-auto max-w-xl px-6">
      <p role="status">{msg}</p>
      <Link to="/" className="btn-ghost mt-4">
        Volver a Hoy
      </Link>
    </main>
  );
}
