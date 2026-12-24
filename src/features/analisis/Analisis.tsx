import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AREA_LABEL, type Area, type Finding, type FuturePlan, type TrendRow } from '../../domain/analysis';
import { formatDate } from '../../domain/dates';
import { MUSCLE_NAMES } from '../../domain/training';
import { Sparkline } from '../../ui/Sparkline';
import { Empty, Icon, Info, Page, Section } from '../../ui/ui';
import { ToneTag } from './ToneTag';
import { findingKey, markSeen, seenFindings, useAnalysis } from './useAnalysis';

const AREAS: Area[] = [
  'constancia',
  'fuerza',
  'atleta',
  'musculos',
  'brazos',
  'cuerpo',
  'comida',
  'recuperacion',
  'asociaciones',
];
const CONF_TEXT = { alta: 'confianza alta', media: 'confianza media', baja: 'confianza baja' } as const;

function Meta({ f }: { f: Finding }) {
  return (
    <p className="text-xs text-muted">
      {CONF_TEXT[f.confidence]}
      {f.n !== undefined && ` · ${f.n} ${f.n === 1 ? 'dato' : 'datos'}`}
    </p>
  );
}

function FindingBody({ f }: { f: Finding }) {
  return (
    <div className="space-y-2">
      <p className="text-sm leading-relaxed text-muted">{f.detail}</p>
      {f.action && (
        <p className="text-sm leading-relaxed">
          <b>Qué haría: </b>
          {f.action}
        </p>
      )}
      <div className="flex items-center justify-between gap-2">
        <Meta f={f} />
        {f.link && (
          <Link to={f.link.to} className="hud-link !min-h-[36px]">
            {f.link.label} <Icon name="next" size={14} />
          </Link>
        )}
      </div>
    </div>
  );
}

function TopCard({ f, fresh }: { f: Finding; fresh: boolean }) {
  return (
    <li className="card space-y-2">
      <div className="flex items-center justify-between gap-2">
        <ToneTag tone={f.tone} />
        <span className="flex items-center gap-2">
          {fresh && <span className="chip !min-h-0 px-2 py-0.5 text-xs">Nuevo</span>}
          <span className="hud-label">{AREA_LABEL[f.area]}</span>
        </span>
      </div>
      <h3 className="text-base font-semibold leading-snug">{f.title}</h3>
      <FindingBody f={f} />
    </li>
  );
}

function FindingRow({ f, fresh }: { f: Finding; fresh: boolean }) {
  return (
    <li>
      <details className="group py-1">
        <summary className="flex min-h-[48px] cursor-pointer list-none items-center gap-3">
          <span className="min-w-0 flex-1">
            <ToneTag tone={f.tone} />
            <span className="block text-sm font-semibold leading-snug">{f.title}</span>
          </span>
          {fresh && <span className="chip !min-h-0 shrink-0 px-2 py-0.5 text-xs">Nuevo</span>}
          <Icon
            name="next"
            size={16}
            className="shrink-0 text-muted transition-transform group-open:rotate-90"
          />
        </summary>
        <div className="pb-2 pt-1">
          <FindingBody f={f} />
        </div>
      </details>
    </li>
  );
}

function TrendLine({ row, mondays }: { row: TrendRow; mondays: string[] }) {
  const pts = row.values.map((v, i) => [v, i] as const).filter(([v]) => v !== null) as [number, number][];
  const [first, fi] = pts[0];
  const [last, li] = pts[pts.length - 1];
  const f = (v: number) =>
    v.toLocaleString('es-CO', { maximumFractionDigits: row.digits, minimumFractionDigits: 0 });
  const delta = last - first;
  const pct = first ? (delta / first) * 100 : 0;
  const change =
    Math.abs(pct) < 1
      ? 'estable'
      : `${delta > 0 ? '↑' : '↓'} ${f(Math.abs(delta))} desde ${formatDate(mondays[fi]).replace(/ \d{4}$/, '')}`;
  return (
    <li className="flex items-center gap-3 py-2">
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{row.label}</span>
        <span className="block text-xs text-muted">
          {row.unit}
          {row.current != null && <> · esta semana va en {f(row.current)}</>}
        </span>
      </span>
      <Sparkline
        values={row.values}
        label={`${row.label}: de ${f(first)} a ${f(last)} en ${li - fi + 1} semanas`}
      />
      <span className="w-24 shrink-0 text-right">
        <span className="num block text-sm font-bold">{f(last)}</span>
        <span className="block text-xs text-muted">{change}</span>
      </span>
    </li>
  );
}

function PlanAhead({ plan }: { plan: FuturePlan }) {
  const LEVEL: Record<FuturePlan['rows'][number]['level'], [string, string]> = {
    cubierto: ['Cubierto', 'text-ok'],
    justo: ['Justo', 'text-warn'],
    bajo: ['Bajo', 'text-accent-text'],
  };
  return (
    <>
      <Section
        title="Tu plan hacia adelante"
        right={
          <Info label="Cómo se calcula">
            <p>
              Series efectivas por semana que tu programa le da a cada músculo en lo que queda del ciclo 2 (1
              por serie directa, 0.5 por indirecta), contra la referencia de 10-20 para crecer.
            </p>
            <p>«Tus series» es lo que de verdad hiciste en las últimas semanas completas.</p>
            <p>Nada de esto cambia tu programa: las series extra se agregan en la sesión, si quieres.</p>
          </Info>
        }
      >
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-muted">
              <th className="py-1 font-semibold">Músculo</th>
              <th className="py-1 text-right font-semibold">Plan</th>
              <th className="py-1 text-right font-semibold">Tus series</th>
              <th className="py-1 text-right font-semibold">Para crecer</th>
            </tr>
          </thead>
          <tbody className="group-rows">
            {plan.rows.map((r) => (
              <tr key={r.muscle}>
                <td className="py-1.5">{MUSCLE_NAMES[r.muscle]}</td>
                <td className="num py-1.5 text-right">{r.plan.toLocaleString('es-CO')}</td>
                <td className="num py-1.5 text-right text-muted">
                  {r.real !== undefined ? r.real.toLocaleString('es-CO') : '–'}
                </td>
                <td className={`py-1.5 text-right text-xs font-semibold ${LEVEL[r.level][1]}`}>
                  {LEVEL[r.level][0]}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <hr className="border-line" />
        <h3 className="hud-label">Ahora, sin cambiar el programa</h3>
        <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed">
          {plan.now.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </Section>
      <Section title="Para tu próximo ciclo">
        <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed">
          {plan.nextCycle.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ol>
        <Link to="/guia/ciencia" className="hud-link">
          La ciencia detrás, con referencias <Icon name="next" size={14} />
        </Link>
      </Section>
    </>
  );
}

export default function Analisis() {
  const nav = useNavigate();
  const res = useAnalysis();
  const [seen] = useState(seenFindings);
  const keys = useMemo(() => res?.analysis.findings.map(findingKey) ?? [], [res]);
  useEffect(() => {
    if (keys.length) markSeen(keys);
  }, [keys]);
  if (!res) return <Page title="Análisis">Revisando tus datos…</Page>;
  const { analysis: a, trends: t } = res;
  const fresh = (f: Finding) => seen.size > 0 && !seen.has(findingKey(f));
  const topIds = new Set(a.top.map((f) => f.id));
  return (
    <Page title="Análisis" back={() => nav(-1)}>
      <div className="space-y-6">
        <section className="space-y-1 px-1" aria-label="Qué revisé">
          <div className="-my-2 flex items-center justify-between">
            <p className="metric-label">En tu iPhone, sin internet</p>
            <Info label="Cómo funciona">
              <p>
                No es un chat ni un modelo de lenguaje: son reglas basadas en la evidencia y estadística
                simple sobre tus registros, calculadas en el teléfono. Nada sale de tu iPhone.
              </p>
              <p>
                Cada hallazgo dice con cuántos datos se hizo y qué tan seguro es. Si no hay datos suficientes,
                no lo muestro: te digo qué me falta. Lo estimado del historial del ciclo 1 no cuenta.
              </p>
              <p>Es una guía para entrenar, no un consejo médico.</p>
            </Info>
          </div>
          <p className="text-sm leading-relaxed text-muted">
            Revisé {a.counts.sets.toLocaleString('es-CO')} {a.counts.sets === 1 ? 'serie' : 'series'},{' '}
            {a.counts.foodDays} {a.counts.foodDays === 1 ? 'día' : 'días'} de comida, {a.counts.checkins}{' '}
            {a.counts.checkins === 1 ? 'check-in' : 'check-ins'} y {a.counts.weighIns}{' '}
            {a.counts.weighIns === 1 ? 'pesaje' : 'pesajes'}. Cada vez que registras algo, lo vuelvo a
            revisar.
          </p>
        </section>

        <Section title="Lo más importante ahora" plain>
          {a.top.length ? (
            <ul className="space-y-3">
              {a.top.map((f) => (
                <TopCard key={f.id} f={f} fresh={fresh(f)} />
              ))}
            </ul>
          ) : (
            <div className="card">
              <Empty>
                Todavía no tengo suficientes datos para decirte algo con confianza. Mira abajo qué me falta.
              </Empty>
            </div>
          )}
        </Section>

        {AREAS.map((area) => {
          const list = a.findings.filter((f) => f.area === area && !topIds.has(f.id));
          if (!list.length) return null;
          return (
            <Section key={area} title={AREA_LABEL[area]}>
              <ul className="group-rows -my-1">
                {list.map((f) => (
                  <FindingRow key={f.id} f={f} fresh={fresh(f)} />
                ))}
              </ul>
            </Section>
          );
        })}

        {t.rows.length > 0 && (
          <Section title="Tendencias · 8 semanas">
            <ul className="group-rows -my-1">
              {t.rows.map((row) => (
                <TrendLine key={row.id} row={row} mondays={t.mondays} />
              ))}
            </ul>
          </Section>
        )}

        {a.plan && <PlanAhead plan={a.plan} />}

        {a.gaps.length > 0 && (
          <Section title="Lo que aún no puedo ver">
            <ul className="space-y-2 text-sm leading-relaxed text-muted">
              {a.gaps.map((g) => (
                <li key={g.text}>{g.text}</li>
              ))}
            </ul>
          </Section>
        )}
      </div>
    </Page>
  );
}
