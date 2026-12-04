import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useCalendar, useProgram, useToday } from '../../app/context';
import { db } from '../../data/db';
import { startSession } from '../../data/repo';
import { planFor } from '../../domain/calendar';
import { formatDayShort } from '../../domain/dates';
import { Icon } from '../../ui/ui';

/** #/entreno/hoy: crea (o retoma) la sesión de hoy y abre el modo sesión. */
export function StartTodaySession() {
  const cal = useCalendar();
  const today = useToday();
  const nav = useNavigate();
  const [msg, setMsg] = useState('Preparando la sesión…');
  useEffect(() => {
    if (!cal) return;
    const p = planFor(today, cal.cfg, cal.timeline);
    if (p.kind !== 'gym') {
      setMsg('Hoy no hay sesión de gimnasio en el plan.');
      return;
    }
    startSession(today, p.week, p.day).then((id) => nav(`/entreno/${id}`, { replace: true }));
  }, [cal, today, nav]);
  return (
    <main className="mx-auto max-w-xl p-6">
      <p role="status">{msg}</p>
      <Link to="/" className="btn-ghost mt-4">
        Volver a Hoy
      </Link>
    </main>
  );
}

/** Si la app se cerró a mitad de sesión, ofrece continuarla. */
export function ResumeSessionBanner() {
  const s = useLiveQuery(() => db.sessions.where('status').anyOf('active', 'paused').last(), []);
  const program = useProgram();
  const loc = useLocation();
  if (!s || loc.pathname.startsWith('/entreno')) return null;
  return (
    <div className="safe-top mx-auto max-w-xl px-4 pt-2">
      <Link
        to={`/entreno/${s.id}`}
        className="btn-primary w-full justify-start gap-3 rounded-[20px] px-4 py-3 text-left"
      >
        <Icon name="play" />
        <span className="flex-1 text-sm font-semibold">
          {s.status === 'paused' ? 'Sesión en pausa' : 'Sesión en curso'}: Día {s.day} –{' '}
          {program.dayTemplates[s.day].name} · {formatDayShort(s.date)}
        </span>
        <span className="rounded-full bg-white/20 px-3 py-1 text-sm">Continuar</span>
      </Link>
    </div>
  );
}
