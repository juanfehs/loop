import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useCalendar, useCycle1, useCycle1Record } from '../../app/context';
import { db } from '../../data/db';
import { cycle1Days, cycle1End } from '../../data/history';
import { C1, SOURCE_LABEL, sourceOf } from '../../data/sources';
import type { DayId } from '../../data/programSchema';
import { formatDate, formatDateLong } from '../../domain/dates';
import { Icon, Page, Section } from '../../ui/ui';
import { SessionDetail } from './Plan';
import { RegisterC1Button } from '../hoy/Cycle1Cards';

/** Lista de ciclos en Plan: el 1 (historial, solo lectura) y el 2 (actual). */
export function CyclesSection() {
  const c1 = useCycle1();
  const rec = useCycle1Record();
  const cal = useCalendar();
  if (!c1 || !cal) return null;
  const start = rec?.startDate ?? c1.history.cycle.startDate;
  return (
    <Section title="Ciclos">
      <ul className="group-list text-sm">
        <li>
          <Link to="/plan/ciclo1" className="flex items-center gap-3 px-3 py-3">
            <span className="flex-1">
              <b>{c1.history.cycle.title}</b>
              <span className="block text-xs text-muted">
                {formatDate(start)} – {formatDate(cycle1End(c1.history, start))} · {c1.history.weeks.length}{' '}
                semanas · historial
              </span>
            </span>
            <Icon name="next" size={18} className="text-muted" />
          </Link>
        </li>
        <li className="px-3 py-3">
          <b>Macrociclo 2</b>
          <span className="block text-xs text-muted">Empieza el {formatDateLong(cal.cfg.startDate)}</span>
        </li>
      </ul>
    </Section>
  );
}

export function Cycle1Plan() {
  const c1 = useCycle1();
  const rec = useCycle1Record();
  const nav = useNavigate();
  const sessions = useLiveQuery(() => db.sessions.where('cycleId').equals(C1).toArray(), []) ?? [];
  // Un enlace viejo, o el historial ya quitado: la pantalla quedaba en blanco.
  if (!c1) return <Navigate to="/plan" replace />;
  const days = cycle1Days(c1.history, rec?.startDate);
  return (
    <Page title="Macrociclo 1" back={() => nav('/plan')}>
      <p className="mb-4 text-sm text-muted">
        Tal como lo hiciste, con los días reales de la semana. Las cargas son las del manual; en cada sesión
        puedes registrar lo que de verdad hiciste.
      </p>
      <div className="space-y-4">
        {c1.history.weeks.map((w) => (
          <Section key={w.week} title={`Semana ${w.week}`}>
            <ul className="group-list text-sm">
              {days
                .filter((d) => d.week === w.week)
                .map((d) => {
                  const mine = sessions.filter((x) => x.week === d.week && x.day === d.day);
                  const s = mine.find((x) => sourceOf(x) === 'registrado') ?? mine[0];
                  return (
                    <li key={d.day}>
                      <Link
                        to={`/plan/ciclo1/${d.week}/${d.day}`}
                        className="flex items-center gap-3 px-3 py-2.5"
                      >
                        <span className="flex-1">
                          <b className="text-accent-text">Día {d.day}</b> – {d.name}
                          <span className="block text-xs text-muted">
                            {d.weekdayName} {formatDate(d.date)}
                            {s
                              ? ` · ${s.status === 'done' ? 'completada' : 'abierta'} (${SOURCE_LABEL[sourceOf(s)]})`
                              : ''}
                          </span>
                        </span>
                        <Icon name="next" size={18} className="text-muted" />
                      </Link>
                    </li>
                  );
                })}
            </ul>
          </Section>
        ))}
      </div>
    </Page>
  );
}

export function Cycle1Session() {
  const { week, day } = useParams();
  const c1 = useCycle1();
  const rec = useCycle1Record();
  const nav = useNavigate();
  if (!c1) return null;
  const w = Number(week);
  const d = day as DayId;
  const info = cycle1Days(c1.history, rec?.startDate).find((x) => x.week === w && x.day === d);
  return (
    <SessionDetail
      program={c1.program}
      week={w}
      day={d}
      adjs={[]}
      title={`Ciclo 1 · S${w} · Día ${d}`}
      weekday={info ? `${info.weekdayName} ${formatDate(info.date)}` : ''}
      back={() => nav(-1)}
      extra={<RegisterC1Button week={w} day={d} />}
    />
  );
}
