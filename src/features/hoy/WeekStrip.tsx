import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useCalendar, useSports } from '../../app/context';
import { db } from '../../data/db';
import { isReal } from '../../data/sources';
import { planFor } from '../../domain/calendar';
import { isOf, sportBy } from '../../domain/sports';
import { isEnglish } from '../../i18n/t';
import { addDays, mondayOf, type DayKey } from '../../domain/dates';
import { Icon } from '../../ui/ui';

const LETTER = [...(isEnglish() ? 'MTWTFSS' : 'LMMJVSD')];

/** Tu semana de un vistazo: lo hecho, lo que viene y hoy. Lleva al Plan. */
export function WeekStrip({ today }: { today: DayKey }) {
  const cal = useCalendar();
  const sports = useSports();
  const monday = mondayOf(today);
  const sunday = addDays(monday, 6);
  const done = useLiveQuery(async () => {
    const [sessions, kick] = await Promise.all([
      db.sessions.where('date').between(monday, sunday, true, true).toArray(),
      db.kickboxing.where('date').between(monday, sunday, true, true).toArray(),
    ]);
    return {
      gym: new Set(sessions.filter((s) => s.status === 'done' && isReal(s)).map((s) => s.date)),
      kick: new Set(kick.map((k) => k.date)),
      logs: kick,
    };
  }, [monday, sunday]);
  if (!cal) return null;
  const n = new Set([...(done?.gym ?? []), ...(done?.kick ?? [])]).size;
  return (
    <Link to="/plan" className="mb-4 flex justify-between">
      <span className="sr-only">
        Tu semana: {n === 1 ? '1 día entrenado' : `${n} días entrenados`}. Ver el plan
      </span>
      {LETTER.map((l, i) => {
        const d = addDays(monday, i);
        const plan = planFor(d, cal.cfg, cal.timeline);
        // Con otra cosa hecha y lo que tocaba pendiente, el día no está completo: se ve lo que falta.
        const other = !!done?.kick.has(d) && !done.gym.has(d);
        const half =
          other &&
          (plan.kind === 'gym' ||
            (plan.kind === 'kickboxing' &&
              !done?.logs.some((k) => k.date === d && isOf(sportBy(sports, plan.sport), k.sport))));
        const ok = !half && (done?.gym.has(d) || done?.kick.has(d));
        return (
          <span key={d} className="flex w-11 flex-col items-center gap-1" aria-hidden>
            <span className={`text-xs ${d === today ? 'font-semibold text-fg' : 'text-muted'}`}>{l}</span>
            <span
              className={`num flex h-10 w-10 items-center justify-center rounded-full text-[15px] font-semibold ${
                ok ? 'bg-data text-ink' : d > today || d === today ? 'bg-card' : 'text-muted'
              } ${d === today ? 'ring-2 ring-fg' : half ? 'ring-2 ring-data' : ''}`}
            >
              {ok ? (
                <Icon name="check" size={18} />
              ) : plan.kind === 'gym' ? (
                plan.day
              ) : plan.kind === 'kickboxing' ? (
                <Icon name={sportBy(sports, plan.sport).icon} size={17} className="text-muted" />
              ) : (
                <span className="h-1 w-1 rounded-full bg-muted" />
              )}
            </span>
          </span>
        );
      })}
    </Link>
  );
}
