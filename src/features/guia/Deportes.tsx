import { Link, useNavigate, useParams } from 'react-router-dom';
import { useSports } from '../../app/context';
import { mainMuscles, sportImpact } from '../../domain/sportLoad';
import { newSport, sameSport, type Sport } from '../../domain/sports';
import { MUSCLE_NAMES } from '../../domain/training';
import { ImpactView } from '../../ui/Impact';
import { Empty, Icon, Page } from '../../ui/ui';
import { COMMON } from '../registro/AddSport';

/** Además de los que se ofrecen al anotar, los otros que Loop reconoce. */
const MORE = [
  'Bádminton',
  'Tenis de mesa',
  'Voleibol',
  'Rugby',
  'Judo',
  'Escalada',
  'Senderismo',
  'Golf',
  'Patinaje',
  'Esquí',
  'Pilates',
  'Baile',
  'Saltar la cuerda',
  'CrossFit',
];

function List({ title, sports }: { title: string; sports: Sport[] }) {
  if (!sports.length) return null;
  return (
    <section className="mb-5" aria-label={title}>
      <h2 className="metric-label mb-2 px-1">{title}</h2>
      <ul className="group-list">
        {sports.map((x) => (
          <li key={x.name}>
            <Link
              to={encodeURIComponent(x.name)}
              className="flex min-h-[60px] items-center gap-3 px-4 py-2.5 transition active:bg-[var(--raised)]"
            >
              <Icon name={x.icon} size={20} className="shrink-0 text-muted" />
              <span className="min-w-0 flex-1">
                <span className="block text-[17px]">{x.name}</span>{' '}
                <span className="block truncate text-sm text-muted">
                  {mainMuscles(x)
                    .map((m) => MUSCLE_NAMES[m])
                    .join(', ') || 'Aún sin datos'}
                </span>
              </span>
              <Icon name="next" size={18} className="text-muted" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Guía → Deportes y músculos. */
export function Deportes() {
  const mine = useSports();
  const nav = useNavigate();
  const others = [...COMMON, ...MORE].filter((n) => !mine.some((x) => sameSport(x.name, n))).map(newSport);
  return (
    <Page title="Deportes y músculos" back={() => nav('/guia')}>
      <List title="Tus deportes" sports={mine} />
      <List title={mine.length ? 'Otros deportes' : 'Deportes'} sports={others} />
    </Page>
  );
}

export function Deporte() {
  const { name = '' } = useParams();
  const nav = useNavigate();
  const sport = newSport(name);
  const impact = sportImpact(sport);
  return (
    <Page title={sport.name} back={() => nav('/guia/deportes')}>
      {impact ? (
        <ImpactView impact={impact} />
      ) : (
        <Empty>Loop no conoce este deporte, así que no adivina qué músculos carga.</Empty>
      )}
      {impact && (
        <p className="mt-4 px-1 text-sm text-muted">
          Cuando anotas una sesión, los minutos y qué tan duro fue se reparten así entre los músculos.
        </p>
      )}
    </Page>
  );
}
