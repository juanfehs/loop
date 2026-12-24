import { MIN_GROUP, OUTCOME_LABEL, type Impact, type Outcome } from '../../domain/impacts';
import { fmtKg } from '../../domain/dates';
import { Info } from '../../ui/ui';

const UNIT: Record<Outcome, string> = { cuerpo: 'puntos', fuerza: '%' };
const signed = (v: number, d: number) => {
  const t = fmtKg(Math.abs(v), d);
  return t === '0' ? t : `${v > 0 ? '+' : '−'}${t}`;
};

/** El punto es la diferencia; la línea, el rango donde puede estar la de verdad. Al centro, ninguna. */
function Forest({ x, max }: { x: Impact; max: number }) {
  const e = x.effect!;
  const at = (v: number) => `${50 + (Math.max(-max, Math.min(max, v)) / max) * 47}%`;
  const clear = x.status === 'claro';
  const tone = !clear ? 'bg-muted' : e.value > 0 ? 'bg-[var(--rec-0)]' : 'bg-[var(--rec-1)]';
  return (
    <span className="relative my-2 block h-4" aria-hidden>
      <span className="absolute inset-y-0 left-1/2 w-px bg-[rgb(var(--c-muted))] opacity-60" />
      <span
        className={`absolute top-1/2 h-1 -translate-y-1/2 rounded-full opacity-50 ${tone}`}
        style={{ left: at(e.lo), right: `calc(100% - ${at(e.hi)})` }}
      />
      <span
        className={`absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-card ${tone}`}
        style={{ left: at(e.value) }}
      />
    </span>
  );
}

function Group({ outcome, xs }: { outcome: Outcome; xs: Impact[] }) {
  const d = outcome === 'cuerpo' ? 0 : 1;
  const tested = xs
    .filter((x) => x.effect)
    .sort(
      (a, b) =>
        Number(b.status === 'claro') - Number(a.status === 'claro') ||
        Math.abs(b.effect!.value) - Math.abs(a.effect!.value),
    );
  const waiting = xs.filter((x) => !x.effect);
  const max = Math.max(1, ...tested.flatMap((x) => [Math.abs(x.effect!.lo), Math.abs(x.effect!.hi)]));
  return (
    <div className="card">
      <h3 className="text-[17px] font-semibold">{OUTCOME_LABEL[outcome]}</h3>
      {tested.length > 0 && (
        <>
          <p className="mt-2 flex justify-between text-sm text-muted" aria-hidden>
            <span>Peor</span>
            <span>Igual</span>
            <span>Mejor</span>
          </p>
          <ul className="group-rows">
            {tested.map((x) => (
              <li key={x.id} className="py-3">
                <span className="block">{x.label}</span>
                <Forest x={x} max={max} />
                <span
                  className={
                    x.status === 'claro'
                      ? 'flex items-baseline justify-between gap-3 text-sm text-muted'
                      : 'sr-only'
                  }
                >
                  <span className="num font-semibold text-fg">
                    {x.status === 'claro'
                      ? `${signed(x.effect!.value, d)} ${UNIT[outcome]}`
                      : 'Sin diferencia clara'}
                  </span>{' '}
                  <span className="num">
                    entre {signed(x.effect!.lo, d)} y {signed(x.effect!.hi, d)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {waiting.length > 0 && (
        <div className={tested.length ? 'border-t border-line pt-3' : 'mt-2'}>
          <p className="text-sm text-muted">Aún reuniendo datos (días con y sin):</p>
          <ul className="mt-1 space-y-1 text-sm">
            {waiting.map((x) => (
              <li key={x.id} className="flex justify-between gap-3">
                <span>{x.label}</span>{' '}
                <span className="num shrink-0 text-muted">
                  {x.nYes} y {x.nNo}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function Impacts({ xs }: { xs: Impact[] }) {
  if (!xs.length) return null;
  const clear = xs.filter((x) => x.status === 'claro').length;
  const has = (o: Outcome) => xs.some((x) => x.outcome === o && x.status === 'claro');
  // Primero donde hay algo claro que contar.
  const order: Outcome[] = has('cuerpo') && !has('fuerza') ? ['cuerpo', 'fuerza'] : ['fuerza', 'cuerpo'];
  return (
    <section aria-label="Qué te ayuda y qué te frena">
      <div className="mb-1 flex items-center justify-between px-1">
        <h2 className="metric-label">Qué te ayuda y qué te frena</h2>
        <span className="-my-3 -mr-2">
          <Info label="Cómo se compara">
            <p>
              Comparo tus días con y sin cada cosa en los últimos 90. Hacen falta {MIN_GROUP} de cada tipo.
            </p>
            <p>
              «Cómo amaneces» une el dolor, el estrés y las ganas de tu check-in completo, de 0 a 100. «Tu
              fuerza» es lo que levantas en los básicos frente a lo que pedía el plan ese día.
            </p>
            <p>
              La línea es el rango donde puede estar la diferencia real. Como miro varias cosas a la vez, solo
              marco como clara la que se sostiene después de descontar las coincidencias.
            </p>
            <p>Que dos cosas vayan juntas no prueba que una cause la otra.</p>
          </Info>
        </span>
      </div>
      <p className="mb-3 px-1 text-sm text-muted">
        {clear
          ? `${clear} ${clear === 1 ? 'relación clara' : 'relaciones claras'} en tus últimos 90 días.`
          : 'Todavía no hay ninguna relación clara en tus datos, y prefiero decírtelo que inventarla.'}
      </p>
      <div className="space-y-3">
        {order.map((o) => {
          const g = xs.filter((x) => x.outcome === o);
          return g.length ? <Group key={o} outcome={o} xs={g} /> : null;
        })}
      </div>
    </section>
  );
}
