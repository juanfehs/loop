import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  useCalendar,
  useCycle1Record,
  useLoadAdjustments,
  useProgram,
  useSettings,
  useShowKcal,
  useToday,
} from '../../app/context';
import { useAllData, useTrend } from '../../app/hooks';
import {
  e1rmSeries,
  goalE1rm,
  loadEntries,
  planE1rmSeries,
  proteinByDay,
  weekVolume,
  type AllData,
} from '../../data/analytics';
import type { SetLog } from '../../data/db';
import { C1, C2, cycleOf, isReal, sourceOf } from '../../data/sources';
import { muscleFatigue, weekStimulus } from '../../domain/stimulus';
import { StimulusCard } from '../hoy/Stimulus';
import {
  COLORS,
  Cycle1Numbers,
  Cycle1Review,
  RecordsBoard,
  ScopeSelector,
  SourceLegend,
  type Scope,
} from './Cycle1';
import {
  addDays,
  diffDays,
  formatDate,
  formatDateLong,
  fmtKg,
  mondayOf,
  type DayKey,
} from '../../domain/dates';
import {
  ffmi,
  projectDate,
  proteinTarget,
  waterTargetL,
  weeklyAverages,
  weightRate,
} from '../../domain/body';
import { acwr, acwrZone, loadInWindow, MUSCLE_NAMES, MUSCLES, plannedVolume } from '../../domain/training';
import { effectiveRows } from '../../domain/program';
import { gymSessions, planFor } from '../../domain/calendar';
import { LineChart, ts, type ChartSeries } from '../../ui/Chart';
import { EnergySection } from './Energia';
import { Musculos } from './Musculos';
import { useAnalysis } from '../analisis/useAnalysis';
import { Empty, Icon, Info, Page, Section } from '../../ui/ui';

type Tab = 'musculos' | 'fuerza' | 'cuerpo' | 'nutricion' | 'recuperacion' | 'volumen';
const TABS: [Tab, string][] = [
  ['musculos', 'Músculos'],
  ['fuerza', 'Fuerza'],
  ['cuerpo', 'Cuerpo'],
  ['nutricion', 'Nutrición'],
  ['recuperacion', 'Recuperación'],
  ['volumen', 'Volumen'],
];

/** Sin `?tab=`, el resumen: un hallazgo, una línea y la lista de lo demás. */
export default function Progreso() {
  const [params] = useSearchParams();
  const t = params.get('tab');
  return TABS.some(([k]) => k === t) ? <Detail tab={t as Tab} /> : <Overview />;
}

const MORE: { to: string; label: string }[] = [
  { to: '/progreso?tab=musculos', label: 'Músculos' },
  { to: '/progreso?tab=fuerza', label: 'Fuerza y récords' },
  { to: '/progreso?tab=cuerpo', label: 'Cuerpo' },
  { to: '/progreso?tab=nutricion', label: 'Nutrición' },
  { to: '/progreso?tab=recuperacion', label: 'Recuperación' },
  { to: '/progreso?tab=volumen', label: 'Volumen' },
  { to: '/analisis', label: 'Análisis' },
  { to: '/revision', label: 'Revisión de la semana' },
  { to: '/fotos', label: 'Fotos' },
  { to: '/reloj', label: 'Reloj' },
  { to: '/guia', label: 'Guía y ejercicios' },
];

function Overview() {
  const program = useProgram();
  const data = useAllData();
  const analysis = useAnalysis()?.analysis;
  const finding = analysis?.counts.sets ? analysis.top[0] : undefined;
  // El básico con más entrenos reales: el que mejor cuenta tu historia.
  const line = useMemo(() => {
    if (!data) return null;
    const real = data.allSets.filter((s) => isReal(s));
    return Object.values(program.exercises)
      .filter((e) => e.main)
      .map((e) => ({ name: e.name, pts: e1rmSeries(program, real, e.id) }))
      .sort((a, b) => b.pts.length - a.pts.length)[0];
  }, [data, program]);
  return (
    <Page title="Progreso">
      {finding && (
        <Link to="/analisis" className="mb-6 block">
          <span className="block text-[20px] font-medium leading-snug">{finding.title}</span>
          <span className="text-link gap-1">
            Ver por qué <Icon name="next" size={16} />
          </span>
        </Link>
      )}
      {line && line.pts.length >= 2 ? (
        <section className="mb-6" aria-label={`Tu fuerza en ${line.name}`}>
          <h2 className="mb-2 text-muted">{line.name}: tu máximo estimado, en kg</h2>
          <LineChart
            x={line.pts.map((q) => ts(q.date))}
            height={190}
            legend={false}
            series={[
              {
                label: line.name,
                color: `rgb(${getComputedStyle(document.documentElement).getPropertyValue('--c-accent-text').trim().split(' ').join(',')})`,
                values: line.pts.map((q) => Math.round(q.v * 10) / 10),
                points: true,
              },
            ]}
          />
        </section>
      ) : (
        data && (
          <p className="mb-6 text-muted">
            Con dos entrenos del mismo ejercicio verás aquí cómo cambia tu fuerza.
          </p>
        )
      )}
      <nav aria-label="Más de tu progreso">
        <ul className="divide-y divide-line border-y border-line">
          {MORE.map((m) => (
            <li key={m.to}>
              <Link to={m.to} className="flex min-h-[56px] items-center text-[17px]">
                <span className="flex-1">{m.label}</span>
                <Icon name="next" size={18} className="text-muted" />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </Page>
  );
}

function Detail({ tab }: { tab: Tab }) {
  const nav = useNavigate();
  const setTab = (k: Tab) => nav(`/progreso?tab=${k}`, { replace: true });
  const data = useAllData();
  const rec = useCycle1Record();
  const hasC1 = !!rec?.importedAt;
  const [scope, setScope] = useState<Scope>('todo');
  const sc: Scope = hasC1 ? scope : 'c2';
  return (
    <Page title={TABS.find(([k]) => k === tab)![1]} back={() => nav('/progreso')}>
      {hasC1 && tab === 'fuerza' && <ScopeSelector scope={scope} onChange={setScope} />}
      <div
        role="tablist"
        aria-label="Secciones de progreso"
        className="-mx-4 mb-4 flex gap-1 overflow-x-auto px-4"
      >
        {TABS.map(([k, l]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            className={`chip shrink-0 ${tab === k ? 'border-accent bg-accent text-accent-fg' : ''}`}
            onClick={() => setTab(k)}
          >
            {l}
          </button>
        ))}
      </div>
      {!data ? (
        <p className="text-muted">Cargando…</p>
      ) : (
        <div className="space-y-6">
          {tab === 'musculos' && <Musculos data={data} />}
          {tab === 'fuerza' && <Fuerza data={data} scope={sc} />}
          {tab === 'cuerpo' && <Cuerpo data={data} />}
          {tab === 'nutricion' && <Nutricion data={data} />}
          {tab === 'recuperacion' && <Recuperacion data={data} />}
          {tab === 'volumen' && <Volumen data={data} />}
          <Insights />
        </div>
      )}
    </Page>
  );
}

function Fuerza({ data, scope }: { data: AllData & { allSets: SetLog[] }; scope: Scope }) {
  const program = useProgram();
  const cal = useCalendar();
  const adjs = useLoadAdjustments();
  const today = useToday();
  const rec = useCycle1Record();
  const { current: bw } = useTrend(today);
  const mains = Object.values(program.exercises).filter((e) => e.main);
  const [ex, setEx] = useState(mains[0].id);
  const chart = useMemo(() => {
    if (!cal) return null;
    const inScope = (s: SetLog) =>
      scope === 'todo' || (scope === 'c1' ? cycleOf(s) === C1 : cycleOf(s) === C2);
    const sets = data.allSets.filter(inScope);
    const est = e1rmSeries(
      program,
      sets.filter((s) => sourceOf(s) === 'plan_importado'),
      ex,
    );
    const rep = e1rmSeries(
      program,
      sets.filter((s) => sourceOf(s) === 'reportado'),
      ex,
    );
    const conf = e1rmSeries(
      program,
      sets.filter((s) => sourceOf(s) === 'confirmado'),
      ex,
    );
    const real = e1rmSeries(
      program,
      sets.filter((s) => sourceOf(s) === 'registrado'),
      ex,
    );
    const withC2 = scope !== 'c1';
    const plan = withC2 ? planE1rmSeries(program, cal.cfg, adjs, ex, bw) : [];
    const all = [est, rep, conf, real, plan];
    const dates = [...new Set(all.flatMap((a) => a.map((p) => p.date)))].sort();
    const at = (a: { date: DayKey; v: number }[]) => dates.map((d) => a.find((p) => p.date === d)?.v ?? null);
    const goal = withC2 ? goalE1rm(program, ex, bw) : null;
    const series: ChartSeries[] = [];
    if (plan.length)
      series.push({ label: 'Plan', color: '#64748B', values: at(plan), dash: [2, 4], width: 1.5 });
    if (est.length)
      series.push({ label: 'Estimado C1', color: COLORS.estimado, values: at(est), dash: [6, 4] });
    if (rep.length)
      series.push({
        label: 'Reportado',
        color: COLORS.reportado,
        values: at(rep),
        points: true,
        line: false,
      });
    if (conf.length)
      series.push({
        label: 'Confirmado',
        color: COLORS.confirmado,
        values: at(conf),
        points: true,
        line: false,
      });
    if (real.length)
      series.push({ label: 'Registrado', color: COLORS.registrado, values: at(real), points: true });
    if (goal && dates.length)
      series.push({ label: 'Meta S15', color: '#D4A72C', values: dates.map(() => goal), width: 1 });
    const xBand: [number, number] | undefined =
      scope === 'todo' && rec ? [ts(rec.endDate), ts(cal.cfg.startDate)] : undefined;
    return { x: dates.map(ts), series, n: real.length + rep.length + conf.length, xBand };
  }, [cal, program, data.allSets, ex, adjs, bw, scope, rec]);
  return (
    <>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Ejercicio">
        {mains.map((m) => (
          <button key={m.id} className="chip" aria-pressed={ex === m.id} onClick={() => setEx(m.id)}>
            {m.name.replace(' con barra (banco a 30°)', '').replace(' de pie', '')}
          </button>
        ))}
      </div>
      <Section
        title={scope === 'c2' ? 'e1RM a lo largo del ciclo' : 'e1RM desde el ciclo 1'}
        right={
          <Info>
            <p>
              e1RM = carga × (1 + (reps + RIR) / 30), solo para series de 1 a 12 repeticiones. Se toma la
              mejor serie de cada sesión.
            </p>
            <p>
              La línea del plan usa la serie clave de cada semana (top set o primera serie de trabajo) con el
              RIR objetivo más bajo.
            </p>
            <p>
              En la dominada lastrada se usa peso corporal (tendencia) + lastre y luego se resta el peso
              corporal para mostrar el equivalente en lastre.
            </p>
            <p>La franja gris marca la transición entre el ciclo 1 y el ciclo 2.</p>
          </Info>
        }
      >
        {chart && chart.x.length ? (
          <LineChart x={chart.x} series={chart.series} yLabel="kg" xBand={chart.xBand} />
        ) : (
          <Empty>Sin datos todavía.</Empty>
        )}
        {chart && chart.n === 0 && (
          <p className="text-sm text-muted">Aún no hay datos reales de este ejercicio en este ciclo.</p>
        )}
        {scope !== 'c2' && <SourceLegend />}
      </Section>
      <RecordsBoard allSets={data.allSets} bw={bw} />
      {scope !== 'c2' && (
        <>
          <Cycle1Numbers />
          <Cycle1Review />
        </>
      )}
    </>
  );
}

function Cuerpo({ data }: { data: AllData }) {
  const program = useProgram();
  const settings = useSettings();
  const cal = useCalendar();
  const today = useToday();
  const trend = useTrend(today);
  const weights = data.daily.filter((d) => d.weightKg).map((d) => ({ date: d.date, kg: d.weightKg! }));
  const rate = weightRate(trend.series);
  const target = settings?.targetWeightKg ?? program.athlete.targetWeightKg;
  const proj = rate ? projectDate(trend.current, rate.perDay, target, today) : null;
  const lastFat = [...data.daily]
    .filter((d) => d.fatPct)
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .pop();
  const ff = lastFat
    ? ffmi(trend.current, lastFat.fatPct!, settings?.heightCm ?? program.athlete.heightCm)
    : null;
  const chart = useMemo(() => {
    if (!trend.series.length) return null;
    const cps = cal
      ? program.bodyweightCheckpoints
          .map((c) => ({ date: gymSessions(cal.cfg).find((s) => s.week === c.week)?.date, kg: c.kg }))
          .filter((c) => c.date)
      : [];
    const last = trend.series[trend.series.length - 1];
    const projPts =
      proj && last
        ? [
            { date: last.date, kg: last.trend },
            { date: proj, kg: target },
          ]
        : [];
    const dates = [
      ...new Set([
        ...trend.series.map((t) => t.date),
        ...cps.map((c) => c.date!),
        ...projPts.map((p) => p.date),
      ]),
    ].sort();
    return {
      x: dates.map(ts),
      series: [
        {
          label: 'Pesajes',
          color: '#94A3B8',
          values: dates.map((d) => trend.series.find((t) => t.date === d)?.kg ?? null),
          points: true,
          line: false,
        },
        {
          label: 'Tendencia',
          color: '#E07A45',
          values: dates.map((d) => trend.series.find((t) => t.date === d)?.trend ?? null),
          width: 3,
        },
        {
          label: 'Plan',
          color: '#D4A72C',
          values: dates.map((d) => cps.find((c) => c.date === d)?.kg ?? null),
          points: true,
          dash: [6, 4],
        },
        ...(projPts.length
          ? [
              {
                label: `Proyección a ${target} kg`,
                color: '#2BB07F',
                values: dates.map((d) => projPts.find((p) => p.date === d)?.kg ?? null),
                dash: [3, 5],
                width: 1.5,
              },
            ]
          : []),
      ] as ChartSeries[],
    };
  }, [trend.series, cal, program, proj, target]);
  const wa = weeklyAverages(weights).slice(-6).reverse();
  const waist = data.daily.filter((d) => d.waistCm).sort((a, b) => (a.date < b.date ? -1 : 1));
  const arm = data.daily.filter((d) => d.armCm).sort((a, b) => (a.date < b.date ? -1 : 1));
  const fat = data.daily.filter((d) => d.fatPct).sort((a, b) => (a.date < b.date ? -1 : 1));
  return (
    <>
      <Section
        title="Peso y tendencia"
        right={
          <Info>
            <p>
              Tendencia = media móvil exponencial: tendencia de hoy = tendencia de ayer + 0.1 × (peso de hoy −
              tendencia de ayer). Los días sin pesaje se mantiene.
            </p>
            <p>Ritmo = pendiente de una regresión lineal sobre la tendencia de los últimos 21 días.</p>
            <p>Proyección = días para llegar a la meta con ese ritmo (línea punteada verde).</p>
            <p>Las mediciones importadas del ciclo 1 son aproximadas y nunca reemplazan un pesaje tuyo.</p>
          </Info>
        }
      >
        {chart ? (
          <LineChart x={chart.x} series={chart.series} yLabel="kg" />
        ) : (
          <Empty>Registra tu peso en ayunas para ver la tendencia.</Empty>
        )}
        <div className="num grid grid-cols-3 gap-2 text-center text-sm">
          <Stat label="Tendencia" value={trend.hasData ? `${fmtKg(trend.current)} kg` : '–'} />
          <Stat
            label="Ritmo"
            value={rate ? `${rate.perWeek >= 0 ? '+' : ''}${rate.perWeek.toFixed(2)} kg/sem` : '–'}
            sub={rate ? `${rate.perMonth.toFixed(2)} kg/mes` : 'mín. 7 días'}
          />
          <Stat
            label={`Meta ${target} kg`}
            value={proj ? formatDate(proj) : rate ? 'no llegas' : '–'}
            sub={rate && !proj ? 'revisa la regla de nutrición' : undefined}
          />
        </div>
      </Section>
      {wa.length > 0 && (
        <Section title="Promedio semanal (lunes a domingo)">
          <ul className="num space-y-1 text-sm">
            {wa.map((w) => (
              <li key={w.monday} className="flex justify-between rounded-xl bg-surface px-3 py-2">
                <span>Semana del {formatDate(w.monday)}</span>
                <span className="font-semibold">
                  {w.avg.toFixed(2)} kg{' '}
                  <span className="text-xs font-normal text-muted">({w.n} pesajes)</span>
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <Section
        title="Composición"
        right={
          <Info>
            <p>
              Masa magra = peso × (1 − grasa/100). FFMI = magra / estatura². FFMI normalizado = FFMI + 6.1 ×
              (1.8 − estatura en m).
            </p>
            <p>
              Usa la última grasa registrada, que es una estimación: tómalo como referencia, no como medición
              exacta.
            </p>
          </Info>
        }
      >
        {ff ? (
          <div className="num grid grid-cols-3 gap-2 text-center text-sm">
            <Stat label="Grasa" value={`${lastFat!.fatPct} %`} sub={lastFat!.fatMethod} />
            <Stat label="Masa magra" value={`${fmtKg(ff.lean)} kg`} />
            <Stat label="FFMI norm." value={ff.normalized.toFixed(1)} sub={`FFMI ${ff.ffmi.toFixed(1)}`} />
          </div>
        ) : (
          <Empty>Registra tu grasa corporal estimada para ver masa magra y FFMI.</Empty>
        )}
        {fat.length > 1 && (
          <LineChart
            x={fat.map((d) => ts(d.date))}
            series={[{ label: 'Grasa %', color: '#C4622D', values: fat.map((d) => d.fatPct!), points: true }]}
            height={160}
          />
        )}
        {waist.length > 0 && (
          <LineChart
            x={waist.map((d) => ts(d.date))}
            series={[
              { label: 'Cintura (cm)', color: '#2BB07F', values: waist.map((d) => d.waistCm!), points: true },
            ]}
            height={160}
          />
        )}
        {arm.length > 0 && (
          <LineChart
            x={arm.map((d) => ts(d.date))}
            series={[
              {
                label: 'Brazo contraído (cm)',
                color: '#0A84FF',
                values: arm.map((d) => d.armCm!),
                points: true,
              },
            ]}
            height={160}
          />
        )}
      </Section>
    </>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl bg-surface p-2">
      <p className="text-xs text-muted">{label}</p>
      <p className="font-bold">{value}</p>
      {sub && <p className="text-xs text-muted">{sub}</p>}
    </div>
  );
}

function lastDays(today: DayKey, n: number) {
  return Array.from({ length: n }, (_, i) => addDays(today, i - n + 1));
}

function Nutricion({ data }: { data: AllData }) {
  const program = useProgram();
  const showKcal = useShowKcal();
  const cal = useCalendar();
  const today = useToday();
  const { series } = useTrend(today);
  const days = lastDays(today, 28);
  const prot = proteinByDay(data.food);
  const trendOn = (d: DayKey) => series.find((s) => s.date === d)?.trend ?? program.athlete.startWeightKg;
  const pVals = days.map((d) => prot.get(d) ?? null);
  const water = days.map((d) => {
    const l = data.daily.find((x) => x.date === d);
    return l?.waterEvents?.length ? l.waterEvents.reduce((a, e) => a + e.ml, 0) / 1000 : null;
  });
  const waterT = days.map((d) => {
    const p = cal ? planFor(d, cal.cfg, cal.timeline) : null;
    return waterTargetL(
      { gym: p?.kind === 'gym', kickboxing: p?.kind === 'kickboxing' || data.kick.some((k) => k.date === d) },
      program.targets,
    );
  });
  const logged = days.filter((d) => prot.has(d));
  const metP = logged.filter(
    (d) => (prot.get(d) ?? 0) >= proteinTarget(trendOn(d), program.targets.proteinGPerKg)[0],
  ).length;
  const wLogged = water.map((w, i) => [w, waterT[i]] as const).filter(([w]) => w !== null);
  const metW = wLogged.filter(([w, t]) => (w ?? 0) >= t).length;
  let streak = 0;
  for (let d = today; ; d = addDays(d, -1)) {
    const l = data.daily.find((x) => x.date === d);
    if (l?.creatine) streak++;
    else if (d !== today) break;
    if (streak > 400) break;
    if (!l?.creatine && d === today) continue;
  }
  return (
    <>
      {showKcal ? (
        <EnergySection />
      ) : (
        <p className="px-1 text-sm text-muted">
          Calorías ocultas: aquí solo cuenta la proteína. Si algún día quieres contarlas, actívalas en Ajustes
          → Comida.
        </p>
      )}
      <Section
        title="Proteína diaria (28 días)"
        right={
          <Info>
            <p>
              Banda: {program.targets.proteinGDay[0]}-{program.targets.proteinGDay[1]} g/día (
              {program.targets.proteinGPerKg[0]}-{program.targets.proteinGPerKg[1]} g/kg). El cumplimiento usa
              el mínimo calculado con tu peso de tendencia de ese día.
            </p>
          </Info>
        }
      >
        {logged.length ? (
          <LineChart
            x={days.map(ts)}
            series={[{ label: 'Proteína (g)', color: '#E07A45', values: pVals, points: true }]}
            band={program.targets.proteinGDay}
          />
        ) : (
          <Empty>Registra tus comidas para ver la proteína.</Empty>
        )}
        <p className="text-sm text-muted">
          Cumpliste la proteína {metP} de {logged.length} días registrados
          {logged.length ? ` (${Math.round((metP / logged.length) * 100)} %)` : ''}.
        </p>
      </Section>
      <Section title="Agua contra la meta del día">
        {wLogged.length ? (
          <LineChart
            x={days.map(ts)}
            series={[
              { label: 'Agua (L)', color: '#0A84FF', values: water, points: true },
              { label: 'Meta', color: '#64748B', values: waterT, dash: [6, 4] },
            ]}
          />
        ) : (
          <Empty>Registra agua para ver el cumplimiento.</Empty>
        )}
        <p className="text-sm text-muted">
          Cumpliste el agua {metW} de {wLogged.length} días registrados.
        </p>
      </Section>
      <Section title="Creatina">
        <p className="text-lg">
          Racha: <b className="num">{streak}</b> días seguidos.
        </p>
      </Section>
    </>
  );
}

function Recuperacion({ data }: { data: AllData }) {
  const today = useToday();
  const days = lastDays(today, 28);
  const sleep = days.map(
    (d) =>
      data.daily.find((x) => x.date === d)?.sleepH ??
      data.checkins.find((c) => c.date === d && !c.sleepAssumed)?.answers.sleepH ??
      null,
  );
  const ready = days.map((d) => data.checkins.find((c) => c.date === d)?.score ?? null);
  const entries = loadEntries(data);
  const weeks = Array.from({ length: 6 }, (_, i) => addDays(mondayOf(today), -7 * (5 - i)));
  const weekly = weeks.map((m) => loadInWindow(entries, addDays(m, 6), 7));
  const a = acwr(entries, today);
  const zone = acwrZone(a.ratio);
  return (
    <>
      <Section title="Sueño y readiness (28 días)">
        {sleep.some((s) => s !== null) ? (
          <LineChart
            x={days.map(ts)}
            series={[{ label: 'Sueño (h)', color: '#BF5AF2', values: sleep, points: true }]}
            band={[7.5, 9]}
            height={170}
          />
        ) : (
          <Empty>Registra tu sueño o haz el check-in.</Empty>
        )}
        {ready.some((s) => s !== null) && (
          <LineChart
            x={days.map(ts)}
            series={[{ label: 'Readiness', color: '#22C55E', values: ready, points: true }]}
            band={[75, 100]}
            height={170}
          />
        )}
      </Section>
      <Section
        title="Carga de entrenamiento"
        right={
          <Info>
            <p>
              sRPE = duración (min) × RPE de la sesión, para gimnasio y kickboxing. Carga semanal = suma de 7
              días.
            </p>
            <p>
              ACWR = carga de los últimos 7 días / (carga de los últimos 28 días / 4). Banda orientativa
              0.8-1.3.
            </p>
            <p>
              El ACWR es una referencia discutida en la literatura, no una regla: úsalo junto a cómo te
              sientes.
            </p>
          </Info>
        }
      >
        <ul className="num space-y-1 text-sm">
          {weeks.map((m, i) => (
            <li key={m} className="flex items-center gap-2">
              <span className="w-20 text-muted">{formatDate(m).replace(/ \d{4}$/, '')}</span>
              <span
                className="h-4 rounded bg-accent-text"
                style={{ width: `${Math.min(100, (weekly[i] / Math.max(1, ...weekly)) * 100)}%` }}
              />
              <span>{weekly[i]}</span>
            </li>
          ))}
        </ul>
        <p className={`text-sm ${a.ratio !== null && a.ratio > 1.5 ? 'text-warn' : 'text-muted'}`}>
          ACWR: <b className="num">{a.ratio === null ? '–' : a.ratio.toFixed(2)}</b> ({zone})
          {a.ratio !== null &&
            a.ratio > 1.5 &&
            ' · Subiste la carga muy rápido esta semana: vigila el sueño y el dolor.'}
        </p>
      </Section>
    </>
  );
}

function Volumen({ data }: { data: AllData }) {
  const program = useProgram();
  const cal = useCalendar();
  const adjs = useLoadAdjustments();
  const today = useToday();
  const [offset, setOffset] = useState(0);
  const monday = addDays(mondayOf(today), offset * 7);
  const real = weekVolume(program, data, monday);
  const sessions = cal
    ? gymSessions(cal.cfg).filter((s) => s.date >= monday && s.date <= addDays(monday, 6))
    : [];
  const planned = plannedVolume(
    sessions.flatMap((s) =>
      effectiveRows(program, s.week, s.day, adjs).map((r) => ({ exerciseId: r.exerciseId, sets: r.sets })),
    ),
    program.exercises,
  );
  const [lo, hi] = program.targets.weeklyHardSetsPerMuscle;
  const future = diffDays(today, monday) > 0;
  const fatigueNow = muscleFatigue(
    data.sets.filter((s) => isReal(s)).map((s) => ({ date: s.date, exerciseId: s.exerciseId, rir: s.rir })),
    today,
    program.exercises,
  );
  const stim = weekStimulus({
    monday,
    sets: data.sets.filter((s) => isReal(s)),
    plannedRows: sessions.flatMap((s) =>
      effectiveRows(program, s.week, s.day, adjs).map((r) => ({ exerciseId: r.exerciseId, sets: r.sets })),
    ),
    pendingRows: [],
    exercises: program.exercises,
  });
  return (
    <>
      {stim.length > 0 && !future && (
        <StimulusCard
          stimulus={stim}
          fatigue={offset === 0 ? fatigueNow : undefined}
          title={offset === 0 ? 'Estímulo de la semana' : `Estímulo · semana del ${formatDateLong(monday)}`}
        />
      )}
      <Section
        title="Series efectivas por músculo"
        right={
          <Info>
            <p>
              Series registradas con RIR ≤ 4, multiplicadas por el peso del músculo en cada ejercicio (1
              directo, 0.5 indirecto). Para semanas futuras ves lo planeado.
            </p>
            <p>
              Banda objetivo: {lo}-{hi} series por semana.
            </p>
          </Info>
        }
      >
        <div className="flex items-center justify-between">
          <button
            className="btn-ghost btn-sm"
            onClick={() => setOffset((o) => o - 1)}
            aria-label="Semana anterior"
          >
            ←
          </button>
          <span className="text-sm">Semana del {formatDateLong(monday)}</span>
          <button
            className="btn-ghost btn-sm"
            onClick={() => setOffset((o) => o + 1)}
            aria-label="Semana siguiente"
          >
            →
          </button>
        </div>
        <ul className="space-y-2">
          {MUSCLES.filter((m) => (planned[m] ?? 0) > 0 || (real[m] ?? 0) > 0).map((m) => {
            const r = real[m] ?? 0;
            const p = planned[m] ?? 0;
            const v = future ? p : r;
            const max = Math.max(hi + 5, p, r);
            const ok = v >= lo && v <= hi;
            return (
              <li key={m} className="text-sm">
                <div className="flex justify-between">
                  <span>{MUSCLE_NAMES[m]}</span>
                  <span className="num">
                    <b className={ok ? 'text-ok' : v > hi ? 'text-warn' : ''}>{v.toFixed(1)}</b>{' '}
                    {!future && <span className="text-muted">/ plan {p.toFixed(1)}</span>}
                  </span>
                </div>
                <div className="relative h-3 rounded bg-surface">
                  <div
                    className="absolute h-3 rounded bg-[#2BB07F]/30"
                    style={{ left: `${(lo / max) * 100}%`, width: `${((hi - lo) / max) * 100}%` }}
                  />
                  <div
                    className="absolute h-3 rounded bg-accent-text"
                    style={{ width: `${(v / max) * 100}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </Section>
    </>
  );
}

function Insights() {
  return (
    <Link to="/analisis" className="card flex items-center gap-3">
      <span className="flex-1">
        <span className="hud-label">Análisis profundo</span>
        <span className="mt-1 block font-semibold">Hallazgos, tendencias y tu plan hacia adelante</span>
        <span className="block text-xs text-muted">
          Revisa todos tus datos en el iPhone y dice qué ajustar.
        </span>
      </span>
      <Icon name="next" size={18} className="shrink-0 text-muted" />
    </Link>
  );
}
