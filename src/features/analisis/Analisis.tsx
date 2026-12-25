import { useProgram } from '../../app/context';
import { usePlanName } from '../../app/planName';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AREA_LABEL,
  type Area,
  type Check,
  type Finding,
  type FuturePlan,
  type TrendRow,
} from '../../domain/analysis';
import { MUSCLE_NAMES } from '../../domain/training';
import { FollowUps } from './FollowUps';
import { Impacts } from './Impacts';
import { Monitor } from './Monitor';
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
];
type View = 'semana' | 'patrones' | 'plan';
const VIEWS: [View, string][] = [
  ['semana', 'Tu semana'],
  ['patrones', 'Patrones'],
  ['plan', 'Tu plan'],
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

/** Lo que revisé para explicarlo. El signo va con texto: nunca solo con color. */
function Checks({ xs }: { xs: Check[] }) {
  return (
    <div className="rounded-[14px] bg-raised px-3 py-2">
      <p className="text-sm text-muted">Lo que revisé en tus 4 semanas</p>
      <ul className="mt-1 space-y-1.5 text-sm">
        {xs.map((c) => (
          <li key={c.label} className="flex items-baseline gap-2">
            <span
              aria-hidden
              className={`w-4 text-center font-bold ${c.ok === null ? 'text-muted' : c.ok ? 'text-ok' : 'text-warn'}`}
            >
              {c.ok === null ? '?' : c.ok ? '✓' : '!'}
            </span>
            <span className="flex-1">
              {c.label}
              <span className="sr-only">
                {c.ok === null ? ', aún no está claro: ' : c.ok ? ', bien: ' : ', por mejorar: '}
              </span>
            </span>{' '}
            <span className={`num text-right ${c.ok === false ? 'font-semibold' : 'text-muted'}`}>
              {c.value}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function FindingBody({ f }: { f: Finding }) {
  return (
    <div className="space-y-2">
      <p className="text-sm leading-relaxed text-muted">{f.detail}</p>
      {!!f.checks?.length && <Checks xs={f.checks} />}
      {f.action && (
        <p className="text-sm leading-relaxed">
          <b>Qué haría: </b>
          {f.action}
        </p>
      )}
      <div className="flex items-center justify-between gap-2">
        <Meta f={f} />
        {f.link && (
          <Link to={f.link.to} className="hud-link !min-h-[44px]">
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

function TrendLine({ row }: { row: TrendRow }) {
  const pts = row.values.map((v, i) => [v, i] as const).filter(([v]) => v !== null) as [number, number][];
  const [first, fi] = pts[0];
  const [last, li] = pts[pts.length - 1];
  const f = (v: number) =>
    v.toLocaleString('en-US', { maximumFractionDigits: row.digits, useGrouping: false });
  const delta = last - first;
  const pct = first ? (delta / first) * 100 : 0;
  const change = Math.abs(pct) < 1 ? 'estable' : `desde ${f(first)}`;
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
  const program = useProgram();
  const name = usePlanName();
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
              Series efectivas por semana que tu programa le da a cada músculo en lo que queda {name.of} (1
              por serie directa, 0.5 por indirecta), contra{' '}
              {program.builder
                ? 'las que busca según tu nivel y tu tiempo'
                : 'la referencia de 10-20 para crecer'}
              .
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
              <th className="py-1 text-right font-semibold">{program.builder ? 'Tu meta' : 'Para crecer'}</th>
            </tr>
          </thead>
          <tbody className="group-rows">
            {plan.rows.map((r) => (
              <tr key={r.muscle}>
                <td className="py-1.5">{MUSCLE_NAMES[r.muscle]}</td>
                <td className="num py-1.5 text-right">{r.plan}</td>
                <td className="num py-1.5 text-right text-muted">{r.real ?? '–'}</td>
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
      <Section title={program.builder ? 'Para tu próxima rutina' : 'Para tu próximo ciclo'}>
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
  const [params, setParams] = useSearchParams();
  const view: View = VIEWS.find(([k]) => k === params.get('ver'))?.[0] ?? 'semana';
  const res = useAnalysis();
  const [seen] = useState(seenFindings);
  const keys = useMemo(() => res?.analysis.findings.map(findingKey) ?? [], [res]);
  useEffect(() => {
    if (keys.length) markSeen(keys);
  }, [keys]);
  if (!res) return <Page title="Análisis">Revisando tus datos…</Page>;
  const { analysis: a, trends: t, monitor, impacts } = res;
  const fresh = (f: Finding) => seen.size > 0 && !seen.has(findingKey(f));
  const topIds = new Set(a.top.map((f) => f.id));
  const rest = a.findings
    .filter((f) => !topIds.has(f.id))
    .sort((x, y) => AREAS.indexOf(x.area) - AREAS.indexOf(y.area));
  const c = a.counts;
  const any = c.sets + c.checkins + c.foodDays > 0;
  return (
    <Page title="Análisis" back={() => nav(-1)}>
      <div className="space-y-6">
        <div className="segmented" role="radiogroup" aria-label="Qué ver del análisis">
          {VIEWS.map(([k, label]) => (
            <button
              key={k}
              role="radio"
              aria-checked={view === k}
              onClick={() => setParams(k === 'semana' ? {} : { ver: k }, { replace: true })}
            >
              {label}
            </button>
          ))}
        </div>

        {view === 'semana' && (
          <>
            {any && <Monitor rows={monitor} />}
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
                    Todavía no tengo suficientes datos para decirte algo con confianza. Mira abajo qué me
                    falta.
                  </Empty>
                </div>
              )}
            </Section>
            {rest.length > 0 && (
              <Section title="Lo demás que vi">
                <ul className="group-rows -my-1">
                  {rest.map((f) => (
                    <FindingRow key={f.id} f={f} fresh={fresh(f)} />
                  ))}
                </ul>
              </Section>
            )}
            {a.gaps.length > 0 && (
              <Section title="Lo que aún no puedo ver">
                <ul className="space-y-2 text-sm leading-relaxed text-muted">
                  {a.gaps.map((g) => (
                    <li key={g.text}>{g.text}</li>
                  ))}
                </ul>
              </Section>
            )}
          </>
        )}

        {view === 'patrones' && (
          <>
            <Impacts xs={impacts} />
            {t.rows.length > 0 && (
              <Section title="Tus últimas 8 semanas">
                <ul className="group-rows -my-1">
                  {t.rows.map((row) => (
                    <TrendLine key={row.id} row={row} />
                  ))}
                </ul>
              </Section>
            )}
            {!impacts.length && !t.rows.length && (
              <p className="card text-muted">
                Con unas semanas de check-ins, sueño y entrenos verás aquí qué te ayuda y qué te frena.
              </p>
            )}
          </>
        )}

        {view === 'plan' && (
          <>
            <FollowUps />
            {a.plan ? (
              <PlanAhead plan={a.plan} />
            ) : (
              <p className="card text-muted">No quedan semanas de tu programa por delante.</p>
            )}
          </>
        )}

        <div className="flex items-center gap-2 px-1">
          <p className="flex-1 text-sm text-muted">
            Hecho en tu teléfono con {c.sets.toLocaleString('es-CO')} {c.sets === 1 ? 'serie' : 'series'},{' '}
            {c.checkins} {c.checkins === 1 ? 'check-in' : 'check-ins'}, {c.foodDays}{' '}
            {c.foodDays === 1 ? 'día' : 'días'} de comida y {c.weighIns}{' '}
            {c.weighIns === 1 ? 'pesaje' : 'pesajes'}.
          </p>
          <Info label="Cómo funciona">
            <p>
              No es un chat ni un modelo de lenguaje: son reglas basadas en la evidencia y estadística sobre
              tus registros, calculadas en el teléfono. Nada sale de él.
            </p>
            <p>
              Antes de decir que algo sube, baja o te afecta, compruebo que el cambio sea mayor que tu
              variación normal. Si no alcanza, lo digo. Lo estimado del historial del ciclo 1 no cuenta.
            </p>
            <p>Es una guía para entrenar, no un consejo médico.</p>
          </Info>
        </div>
      </div>
    </Page>
  );
}
