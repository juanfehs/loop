import { Link } from 'react-router-dom';
import type { MonitorRow } from '../../data/analytics';
import { fmtKg } from '../../domain/dates';
import { Info } from '../../ui/ui';

const f = (r: MonitorRow, v: number) => fmtKg(v, r.digits);

/** Lo que se sale del rango, en palabras: "Por debajo: sueño. Por encima: estrés." */
export function outText(rows: MonitorRow[]) {
  const of = (st: MonitorRow['state'], label: string) => {
    const xs = rows.filter((r) => r.state === st).map((r) => r.label.toLowerCase());
    return xs.length ? `${label}: ${xs.join(', ')}.` : '';
  };
  const out = [of('bajo', 'Por debajo'), of('alto', 'Por encima')].filter(Boolean);
  return out.length ? out.join(' ') : 'Ninguna medida se sale de lo que es normal en ti.';
}

/** Solo lleva color de aviso lo que tiene una dirección mejor. */
export function toneOf(r: MonitorRow) {
  if (r.state === 'normal') return 'bg-data';
  return !r.good ? 'bg-fg' : r.state === r.good ? 'bg-[var(--rec-0)]' : 'bg-[var(--rec-1)]';
}

/** Tu rango ocupa siempre el mismo lugar, sea cual sea la medida: de un vistazo se ve qué punto se sale. */
function Strip({ r }: { r: MonitorRow }) {
  const w = r.hi - r.lo || 1;
  const at = Math.min(97, Math.max(3, 25 + ((r.value - r.lo) / w) * 50));
  return (
    <span className="relative block h-3" aria-hidden>
      <span className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-raised" />
      <span className="absolute inset-y-0 left-1/4 w-1/2 rounded-[4px] bg-data/20" />
      <span
        className={`absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-card ${toneOf(r)}`}
        style={{ left: `${at}%` }}
      />
    </span>
  );
}

function Row({ r }: { r: MonitorRow }) {
  const bad = r.good && r.state !== 'normal' && r.state !== r.good;
  const good = r.good && r.state === r.good;
  return (
    <li>
      <Link to={r.to} className="block px-4 py-3">
        <span className="flex items-baseline justify-between gap-3">
          <span className="text-[17px]">{r.label}</span>{' '}
          <span className="num whitespace-nowrap text-[22px] font-light leading-none tracking-tight">
            {f(r, r.value)} <span className="text-sm tracking-normal text-muted">{r.unit}</span>
          </span>
        </span>{' '}
        <span className="my-2 block">
          <Strip r={r} />
        </span>
        <span className="flex justify-between gap-3 text-sm text-muted">
          <span className="num">
            Lo tuyo: {f(r, r.lo)}-{f(r, r.hi)}
          </span>{' '}
          <span className={bad ? 'font-semibold text-warn' : good ? 'font-semibold text-ok' : ''}>
            {r.state === 'normal' ? 'En tu rango' : r.state === 'bajo' ? 'Por debajo' : 'Por encima'}
          </span>
        </span>
      </Link>
    </li>
  );
}

export function Monitor({ rows }: { rows: MonitorRow[] }) {
  // Lo que se sale va primero; lo demás conserva su orden.
  const sorted = [...rows].sort((a, b) => Number(a.state === 'normal') - Number(b.state === 'normal'));
  const inside = rows.filter((r) => r.state === 'normal').length;
  return (
    <section aria-label="Tu semana contra lo tuyo">
      <div className="mb-1 flex items-center justify-between px-1">
        <h2 className="metric-label">Tu semana contra lo tuyo</h2>
        <span className="-my-3 -mr-2">
          <Info label="Cómo se calcula tu rango">
            <p>
              Cada punto es tu promedio de los últimos 7 días. La franja es donde cae una semana normal para
              ti 19 de cada 20 veces, según tus 6 semanas anteriores. No te compara con nadie más.
            </p>
            <p>
              Hacen falta 4 registros esta semana y 14 antes. El dolor, el estrés y las ganas salen del
              check-in completo: el de un toque no los mide.
            </p>
            <p>Salirse del rango no es malo por sí solo: es una señal para mirar qué cambió.</p>
          </Info>
        </span>
      </div>
      {rows.length ? (
        <>
          <p className="num px-1 text-[34px] font-light leading-tight tracking-tight">
            {inside}{' '}
            <span className="text-[17px] tracking-normal text-muted">de {rows.length} en tu rango</span>
          </p>
          <p className="mb-3 px-1 text-sm text-muted">{outText(rows)}</p>
          <ul className="group-list">
            {sorted.map((r) => (
              <Row key={r.id} r={r} />
            ))}
          </ul>
        </>
      ) : (
        <p className="card text-muted">
          Con unas 3 semanas de registros verás aquí tu rango normal de sueño, preparación, carga y comida, y
          qué se sale de él.
        </p>
      )}
    </section>
  );
}
