import { useTakesCreatine } from '../../app/context';
import { keyLifts, knowsWeight } from '../../builder/routine';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  useCalendar,
  useCycle1Record,
  useLoadAdjustments,
  useProgram,
  useSettings,
  useShowKcal,
  useSports,
  useToday,
} from '../../app/context';
import { useAllData, useTrend } from '../../app/hooks';
import {
  e1rmSeries,
  goalE1rm,
  loadDay,
  loadEntries,
  planE1rmSeries,
  proteinByDay,
  sleepPoints,
  waterPoints,
  weekVolume,
  type AllData,
  type MonitorRow,
} from '../../data/analytics';
import type { SetLog } from '../../data/db';
import { C1, C2, cycleOf, isReal, sourceOf } from '../../data/sources';
import { addLoads, sportFatigue } from '../../domain/sportLoad';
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
  formatDayMonth,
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
import { Ejercicios, ExerciseGlance, ExerciseSheet } from './Ejercicios';
import { MuscleGlance, Musculos, RangeBar } from './Musculos';
import { TrendCard, TrendPlot } from '../../ui/Trend';
import { trendSummary } from '../../domain/trend';
import { useAnalysis } from '../analisis/useAnalysis';
import { outText, toneOf } from '../analisis/Monitor';
import { sleepRegularity, sleepShortfall } from '../../domain/sleep';
import { Empty, Icon, Info, MiniRing, Page, Section } from '../../ui/ui';

type Tab = 'ejercicios' | 'musculos' | 'fuerza' | 'cuerpo' | 'nutricion' | 'recuperacion' | 'volumen';
const TABS: [Tab, string][] = [
  ['ejercicios', 'Ejercicios'],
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

const MORE: { to: string; icon: string; label: string }[] = [
  { to: '/analisis', icon: 'search', label: 'Análisis' },
  { to: '/progreso?tab=ejercicios', icon: 'weights', label: 'Ejercicios' },
  { to: '/progreso?tab=musculos', icon: 'body', label: 'Músculos' },
  { to: '/progreso?tab=fuerza', icon: 'trend', label: 'Fuerza y récords' },
  { to: '/progreso?tab=cuerpo', icon: 'scale', label: 'Cuerpo' },
  { to: '/progreso?tab=nutricion', icon: 'food', label: 'Nutrición' },
  { to: '/progreso?tab=recuperacion', icon: 'moon', label: 'Recuperación' },
  { to: '/progreso?tab=volumen', icon: 'chart', label: 'Volumen' },
  { to: '/revision', icon: 'calendar', label: 'Revisión de la semana' },
  { to: '/fotos', icon: 'camera', label: 'Fotos' },
  { to: '/reloj', icon: 'timer', label: 'Reloj' },
];

function Overview() {
  const program = useProgram();
  const today = useToday();
  const data = useAllData();
  const trend = useTrend(today);
  const res = useAnalysis();
  const analysis = res?.analysis;
  const finding = analysis?.counts.sets ? analysis.top[0] : undefined;
  const m = useMemo(() => {
    if (!data) return null;
    const entries = loadEntries(data);
    const load = acwr(entries, loadDay(entries, today));
    const ready = data.checkins.map((c) => ({ date: c.date, v: c.score }));
    const days = new Set(data.allSessions.filter((s) => s.status === 'done' && isReal(s)).map((s) => s.date));
    const monday = mondayOf(today);
    const count = (from: DayKey, to: DayKey) => [...days].filter((d) => d >= from && d <= to).length;
    return {
      load,
      ready: trendSummary(ready, today, 'semana', 'media'),
      sleep: trendSummary(sleepPoints(data), today, 'semana', 'media'),
      protein: [...proteinByDay(data.food)].map(([date, v]) => ({ date, v })),
      water: waterPoints(data),
      workouts: count(monday, today),
      workoutsAvg: count(addDays(monday, -28), addDays(monday, -1)) / 4,
    };
  }, [data, today]);
  const sleepMin = program.targets.sleepH[0];
  const ready = m?.ready.value ?? null;
  const ratio = m?.load.ratio ?? null;
  const month = (pts: { date: DayKey; v: number }[]) => trendSummary(pts, today, 'mes', 'media').value;
  const week = (pts: { date: DayKey; v: number }[]) => trendSummary(pts, today, 'semana', 'media').value;
  const n1 = (v: number) => fmtKg(v);
  const n0 = (v: number) => String(Math.round(v));
  return (
    <Page title="Progreso">
      <div className="space-y-3">
        {m && (
          <section aria-label="Tus últimos 7 días" className="pb-3">
            <h2 className="metric-label mb-3 px-1">Últimos 7 días</h2>
            <div className="grid grid-cols-3 gap-1">
              <Dial
                to="/progreso?tab=recuperacion"
                label="Preparación"
                value={ready === null ? null : n0(ready)}
                sub={ready === null ? 'Sin check-in' : 'de 100'}
                pct={(ready ?? 0) / 100}
                color={
                  ready === null || ready >= 75
                    ? 'var(--rec-0)'
                    : ready >= 50
                      ? 'var(--rec-1)'
                      : 'var(--rec-2)'
                }
              />
              <Dial
                to="/progreso?tab=recuperacion"
                label="Sueño"
                value={m.sleep.value === null ? null : n1(m.sleep.value)}
                sub={m.sleep.value === null ? 'Sin registros' : `h de ${n1(sleepMin)}`}
                pct={(m.sleep.value ?? 0) / sleepMin}
              />
              <Dial
                to="/progreso?tab=recuperacion"
                label="Carga"
                value={ratio === null ? null : n0(ratio * 100)}
                sub={ratio !== null ? '% de lo usual' : m.load.acute ? 'Faltan semanas' : 'Sin entrenos'}
                pct={ratio ?? 0}
              />
            </div>
          </section>
        )}
        {finding && (
          <Link to="/analisis" className="card block">
            <span className="metric-label block">Lo más importante ahora</span>
            <span className="mt-1.5 block text-[20px] font-semibold leading-snug tracking-tight">
              {finding.title}
            </span>
            <span className="mt-2 flex items-center gap-1 text-sm font-semibold text-accent-text">
              Ver por qué <Icon name="next" size={16} />
            </span>
          </Link>
        )}
        {res && res.monitor.length > 0 && <MonitorGlance rows={res.monitor} />}
        {data && <ExerciseGlance allSets={data.allSets} />}
        {data && <MuscleGlance data={data} />}
        {m && (
          <section aria-label="Tus datos">
            <div className="mb-2 mt-5 flex items-baseline justify-between px-1">
              <h2 className="metric-label">Tus datos</h2>
              <p className="text-sm text-muted">Debajo, tu media de 28 días</p>
            </div>
            <ul className="group-list">
              <Metric
                to="/revision"
                icon="weights"
                label="Entrenos esta semana"
                now={m.workouts}
                usual={m.workoutsAvg || null}
                fmt={n1}
              />
              <Metric
                to="/progreso?tab=cuerpo"
                icon="scale"
                label="Peso"
                unit="kg"
                now={trend.hasData ? trend.current : null}
                usual={month(trend.series.map((t) => ({ date: t.date, v: t.trend })))}
                fmt={n1}
              />
              <Metric
                to="/progreso?tab=nutricion"
                icon="food"
                label="Proteína"
                unit="g"
                now={week(m.protein)}
                usual={month(m.protein)}
                fmt={n0}
              />
              <Metric
                to="/progreso?tab=nutricion"
                icon="drop"
                label="Agua"
                unit="L"
                now={week(m.water)}
                usual={month(m.water)}
                fmt={n1}
              />
            </ul>
          </section>
        )}
        <nav aria-label="Más de tu progreso">
          <h2 className="metric-label mb-2 mt-5 px-1">Explorar</h2>
          <ul className="group-list">
            {MORE.map((x) => (
              <li key={x.to}>
                <Link to={x.to} className="flex min-h-[56px] items-center gap-3 px-4 text-[17px]">
                  <Icon name={x.icon} size={20} className="text-muted" />
                  <span className="flex-1">{x.label}</span>
                  <Icon name="next" size={18} className="text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </Page>
  );
}

/** Cuántas medidas están en tu rango. La lista completa vive en Análisis. */
function MonitorGlance({ rows }: { rows: MonitorRow[] }) {
  const inside = rows.filter((r) => r.state === 'normal').length;
  return (
    <Link to="/analisis" className="card block">
      <span className="metric-label block">Tu semana contra lo tuyo</span>{' '}
      <span className="mt-1 flex items-center justify-between gap-3">
        <span className="num text-[34px] font-light leading-tight tracking-tight">
          {inside}{' '}
          <span className="text-[17px] tracking-normal text-muted">de {rows.length} en tu rango</span>
        </span>
        <span className="flex gap-1.5" aria-hidden>
          {rows.map((r) => (
            <span key={r.id} className={`h-6 w-1.5 rounded-full ${toneOf(r)}`} />
          ))}
        </span>
      </span>{' '}
      <span className="mt-1 block text-sm text-muted">{outText(rows)}</span>
    </Link>
  );
}

/** Un anillo con su número. Sin registros muestra una raya, no un cero. */
function Dial({
  to,
  label,
  value,
  sub,
  pct,
  color,
}: {
  to: string;
  label: string;
  value: string | null;
  sub: string;
  pct: number;
  color?: string;
}) {
  return (
    <Link to={to} className="max-[359px]:[zoom:0.85] flex flex-col items-center gap-2">
      <MiniRing size={100} stroke={7} pct={value === null ? 0 : pct} color={color}>
        <span className="num text-[30px] font-light leading-none tracking-tight">
          {value ?? <span className="text-muted">–</span>}
        </span>
      </MiniRing>{' '}
      <span className="text-center">
        <span className="metric-label block !text-fg">{label}</span>{' '}
        <span className="num block text-sm text-muted">{sub}</span>
      </span>
    </Link>
  );
}

/** Una medida contra lo tuyo de siempre: el valor de ahora y, debajo, el de 28 días. */
function Metric({
  to,
  icon,
  label,
  unit,
  now,
  usual,
  fmt,
}: {
  to: string;
  icon: string;
  label: string;
  unit?: string;
  now: number | null;
  usual: number | null;
  fmt: (v: number) => string;
}) {
  const same = now === null || usual === null || fmt(now) === fmt(usual);
  return (
    <li>
      <Link to={to} className="flex min-h-[68px] items-center gap-3 px-4 py-2">
        <Icon name={icon} size={20} className="text-muted" />
        <span className="flex-1 text-[17px]">{label}</span>{' '}
        {now === null ? (
          <span className="text-sm text-muted">Sin registros</span>
        ) : (
          <span className="num text-right">
            <span className="block text-[24px] font-light leading-tight tracking-tight">
              {fmt(now)} {unit && <span className="text-sm tracking-normal text-muted">{unit}</span>}
            </span>{' '}
            {usual !== null && (
              <span className="block text-sm text-muted">
                {!same && <span aria-hidden>{now > usual ? '▲ ' : '▼ '}</span>}
                <span className="sr-only">Lo usual: </span>
                {fmt(usual)}
              </span>
            )}
          </span>
        )}
        <Icon name="next" size={18} className="shrink-0 text-muted" />
      </Link>
    </li>
  );
}

function Detail({ tab }: { tab: Tab }) {
  const nav = useNavigate();
  const at = TABS.findIndex(([k]) => k === tab);
  const [dir, setDir] = useState(0);
  const setTab = (k: Tab) => {
    setDir(Math.sign(TABS.findIndex(([x]) => x === k) - at));
    nav(`/progreso?tab=${k}`, { replace: true });
  };
  const data = useAllData();
  const rec = useCycle1Record();
  const hasC1 = !!rec?.importedAt;
  const [scope, setScope] = useState<Scope>('todo');
  const sc: Scope = hasC1 ? scope : 'c2';
  // La pestaña activa siempre a la vista, aunque la fila sea más larga que la pantalla.
  useEffect(() => {
    document
      .querySelector('[role="tab"][aria-selected="true"]')
      ?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }, [tab]);
  return (
    <Page title={TABS.find(([k]) => k === tab)![1]} back={() => nav('/progreso')}>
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
            className="chip shrink-0"
            onClick={() => setTab(k)}
          >
            {l}
          </button>
        ))}
      </div>
      {hasC1 && tab === 'fuerza' && <ScopeSelector scope={scope} onChange={setScope} />}
      {!data ? (
        <p className="text-muted">Cargando…</p>
      ) : (
        <div key={tab} className={`space-y-6 ${dir ? 'slide-in' : ''}`} style={{ ['--dir' as string]: dir }}>
          {tab === 'ejercicios' && <Ejercicios allSets={data.allSets} />}
          {tab === 'musculos' && <Musculos data={data} />}
          {tab === 'fuerza' && <Fuerza data={data} scope={sc} />}
          {tab === 'cuerpo' && <Cuerpo data={data} />}
          {tab === 'nutricion' && <Nutricion data={data} />}
          {tab === 'recuperacion' && <Recuperacion data={data} />}
          {tab === 'volumen' && <Volumen data={data} />}
          <Insights />
        </div>
      )}
      {data && <ExerciseSheet allSets={data.allSets} />}
    </Page>
  );
}

function Fuerza(props: { data: AllData & { allSets: SetLog[] }; scope: Scope }) {
  // Una rutina sin pesas no tiene 1RM que seguir: sus avances son repeticiones.
  if (keyLifts(useProgram()).length) return <FuerzaConCargas {...props} />;
  return (
    <Empty>
      Tu rutina no usa pesas, así que no hay 1RM estimado. Tu progreso son más repeticiones con la misma
      técnica: lo ves en cada entreno y en Análisis.
    </Empty>
  );
}

function FuerzaConCargas({ data, scope }: { data: AllData & { allSets: SetLog[] }; scope: Scope }) {
  const program = useProgram();
  const cal = useCalendar();
  const adjs = useLoadAdjustments();
  const today = useToday();
  const rec = useCycle1Record();
  const { current: bw } = useTrend(today);
  const mains = keyLifts(program);
  const [ex, setEx] = useState(mains[0].id);
  const own = useMemo(
    () =>
      e1rmSeries(
        program,
        data.allSets.filter((s) => isReal(s)),
        ex,
      ),
    [program, data.allSets, ex],
  );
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
      series.push({
        label: 'Plan',
        color: 'rgb(var(--c-muted))',
        values: at(plan),
        dash: [2, 4],
        width: 1.5,
      });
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
      series.push({
        label: 'Meta S15',
        color: 'rgb(var(--c-warn))',
        values: dates.map(() => goal),
        width: 1,
      });
    const xBand: [number, number] | undefined =
      scope === 'todo' && rec ? [ts(rec.endDate), ts(cal.cfg.startDate)] : undefined;
    return { x: dates.map(ts), series, n: real.length + rep.length + conf.length, xBand };
  }, [cal, program, data.allSets, ex, adjs, bw, scope, rec]);
  return (
    <>
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4" role="group" aria-label="Ejercicio">
        {mains.map((m) => (
          <button key={m.id} className="chip shrink-0" aria-pressed={ex === m.id} onClick={() => setEx(m.id)}>
            {m.name.replace(/ con barra \(banco a 30°\)| \(30° bench\)| de pie$/, '')}
          </button>
        ))}
      </div>
      <TrendCard
        key={ex}
        title="1RM estimado"
        unit="kg"
        points={own}
        today={today}
        kind="line"
        mode="ultimo"
        good="sube"
        ranges={['mes', 'semestre']}
        initial="semestre"
        empty="Aún no hay series tuyas de este ejercicio."
      />
      <Section
        title={scope === 'c2' ? 'Contra el plan' : 'Desde el ciclo 1'}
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
            {scope !== 'c2' && <p>La franja gris marca la transición entre el ciclo 1 y el ciclo 2.</p>}
          </Info>
        }
      >
        {chart && chart.x.length ? (
          <LineChart x={chart.x} series={chart.series} xBand={chart.xBand} />
        ) : (
          <Empty>Sin datos todavía.</Empty>
        )}
        {chart && chart.n === 0 && (
          <p className="text-sm text-muted">Aún no has registrado este ejercicio con este plan.</p>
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
          color: 'rgb(var(--c-data))',
          values: dates.map((d) => trend.series.find((t) => t.date === d)?.trend ?? null),
          width: 3,
        },
        {
          label: 'Plan',
          color: 'rgb(var(--c-warn))',
          values: dates.map((d) => cps.find((c) => c.date === d)?.kg ?? null),
          points: true,
          dash: [6, 4],
        },
        ...(projPts.length
          ? [
              {
                label: `Proyección a ${target} kg`,
                color: 'rgb(var(--c-data))',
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
      <TrendCard
        title="Peso, tendencia"
        unit="kg"
        points={trend.series.map((t) => ({ date: t.date, v: t.trend }))}
        today={today}
        kind="line"
        mode="ultimo"
        ranges={['mes', 'semestre']}
        empty="Registra tu peso en ayunas para ver la tendencia."
      />
      {!program.builder && (
        <Section
          title="Camino a tu meta"
          right={
            <Info>
              <p>
                Tendencia = media móvil exponencial: tendencia de hoy = tendencia de ayer + 0.1 × (peso de hoy
                − tendencia de ayer). Los días sin pesaje se mantiene.
              </p>
              <p>
                Ritmo = pendiente de una regresión lineal sobre la tendencia de los 21 días antes de tu último
                pesaje. Pide al menos 4 pesajes y que el último sea de hace 14 días o menos.
              </p>
              <p>Proyección = días para llegar a la meta con ese ritmo (línea punteada azul).</p>
              <p>Las mediciones importadas del ciclo 1 son aproximadas y nunca reemplazan un pesaje tuyo.</p>
            </Info>
          }
        >
          {chart ? (
            <LineChart x={chart.x} series={chart.series} />
          ) : (
            <Empty>Registra tu peso en ayunas para ver la tendencia.</Empty>
          )}
          <div className="num grid grid-cols-3 gap-2 text-center text-sm">
            <Stat label="Tendencia" value={trend.hasData ? `${fmtKg(trend.current)} kg` : '–'} />
            <Stat
              label="Ritmo"
              value={rate ? `${rate.perWeek >= 0 ? '+' : ''}${rate.perWeek.toFixed(2)} kg/sem` : '–'}
              sub={rate ? `${rate.perMonth.toFixed(2)} kg/mes` : 'faltan pesajes'}
            />
            <Stat
              label={`Meta ${target} kg`}
              value={proj ? formatDate(proj) : '–'}
              sub={rate && !proj ? 'sin fecha a este ritmo' : undefined}
            />
          </div>
        </Section>
      )}
      {wa.length > 0 && (
        <Section title="Promedio semanal (lunes a domingo)">
          <ul className="num -my-2 divide-y divide-line">
            {wa.map((w) => (
              <li key={w.monday} className="flex items-baseline justify-between gap-3 py-2.5">
                <span>
                  Semana del {formatDayMonth(w.monday)}
                  <span className="block text-sm text-muted">
                    {w.n} {w.n === 1 ? 'pesaje' : 'pesajes'}
                  </span>
                </span>
                <span className="text-[20px] font-light">{w.avg.toFixed(2)} kg</span>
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
      </Section>
      {(
        [
          ['Grasa corporal', '%', fat.map((d) => ({ date: d.date, v: d.fatPct! }))],
          ['Cintura', 'cm', waist.map((d) => ({ date: d.date, v: d.waistCm! }))],
          ['Brazo contraído', 'cm', arm.map((d) => ({ date: d.date, v: d.armCm! }))],
        ] as const
      ).map(
        ([title, unit, points]) =>
          points.length > 0 && (
            <TrendCard
              key={title}
              title={title}
              unit={unit}
              points={points}
              today={today}
              kind="line"
              mode="ultimo"
              ranges={['mes', 'semestre']}
              initial="semestre"
              empty=""
            />
          ),
      )}
    </>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="text-left">
      <p className="text-sm text-muted">{label}</p>
      <p className="text-[17px] font-semibold leading-snug">{value}</p>
      {sub && <p className="text-sm text-muted">{sub}</p>}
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
  const takesCreatine = useTakesCreatine();
  const goalKnown = series.length > 0 || knowsWeight(program);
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
      <TrendCard
        title="Proteína"
        unit="g al día"
        digits={0}
        points={[...prot].map(([date, v]) => ({ date, v }))}
        today={today}
        band={goalKnown ? (program.targets.proteinGDay as [number, number]) : undefined}
        bandText={goalKnown ? `Tu rango: ${program.targets.proteinGDay.join('-')} g` : undefined}
        empty="Registra tus comidas para ver la proteína."
        info={
          goalKnown && (
            <Info>
              <p>
                Franja: {program.targets.proteinGDay[0]}-{program.targets.proteinGDay[1]} g/día (
                {program.targets.proteinGPerKg[0]}-{program.targets.proteinGPerKg[1]} g/kg). El cumplimiento
                usa el mínimo calculado con tu peso de tendencia de ese día. Los días sin registro no cuentan.
              </p>
            </Info>
          )
        }
      >
        <p className="mt-3 text-sm text-muted">
          {goalKnown
            ? `Cumpliste ${metP} de ${logged.length} días registrados en 28 días.`
            : 'Anota tu peso una vez si quieres ver una meta. Es opcional.'}
        </p>
      </TrendCard>
      <TrendCard
        title="Agua"
        unit="L al día"
        points={waterPoints(data)}
        today={today}
        empty="Registra agua para ver el cumplimiento."
      >
        <p className="mt-3 text-sm text-muted">
          Llegaste a la meta del día {metW} de {wLogged.length} días registrados en 28 días.
        </p>
      </TrendCard>
      {takesCreatine && (
        <section className="card" aria-label="Creatina">
          <h2 className="metric-label">Creatina</h2>
          <p className="num mt-1 text-[40px] font-light leading-none tracking-tight">
            {streak}{' '}
            <span className="text-[17px] text-muted">{streak === 1 ? 'día seguido' : 'días seguidos'}</span>
          </p>
        </section>
      )}
    </>
  );
}

const ZONE: Record<ReturnType<typeof acwrZone>, string> = {
  'sin datos': 'sin datos',
  baja: 'baja',
  óptima: 'óptima',
  alta: 'alta',
  'muy alta': 'muy alta',
};

function Recuperacion({ data }: { data: AllData }) {
  const today = useToday();
  const program = useProgram();
  const [sel, setSel] = useState<number | null>(null);
  const entries = loadEntries(data);
  const weeks = Array.from({ length: 8 }, (_, i) => addDays(mondayOf(today), -7 * (7 - i)));
  const weekly = weeks.map((m) => ({ from: m, v: loadInWindow(entries, addDays(m, 6), 7) }));
  const a = acwr(entries, loadDay(entries, today));
  const zone = acwrZone(a.ratio);
  const sleep = program.targets.sleepH as [number, number];
  const short = sleepShortfall(sleepPoints(data), today, sleep[0]);
  const reg = sleepRegularity(data.daily, today);
  return (
    <>
      <TrendCard
        title="Sueño"
        unit="h por noche"
        points={sleepPoints(data)}
        today={today}
        good="sube"
        band={sleep}
        bandText={`Tu meta: ${sleep.join('-')} h`}
        empty="Registra tu sueño o haz el check-in."
        info={
          <Info label="Sueño que te falta y regularidad">
            <p>
              «Te falta» suma lo que quedó por debajo de tu meta en los últimos 7 días y descuenta lo que
              dormiste de más. Solo cuenta las noches registradas.
            </p>
            <p>
              La variación dice cuánto se mueve la hora de acostarte y de levantarte. Un panel de expertos
              concluyó que la regularidad importa para la salud y el rendimiento (Sletten et al., 2023), pero
              no hay un límite exacto. Se calcula cuando anotas las dos horas en + → Sueño.
            </p>
          </Info>
        }
      >
        {(short || reg) && (
          <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-3">
            {short && (
              <div>
                <dt className="text-sm text-muted">Te falta, en 7 días</dt>
                <dd className="num text-[24px] font-light tracking-tight">
                  {fmtKg(short.hours)} <span className="text-sm text-muted">h</span>
                </dd>
              </div>
            )}
            {reg && (
              <div>
                <dt className="text-sm text-muted">Hora de acostarte</dt>
                <dd className="num text-[24px] font-light tracking-tight">
                  {reg.bed} <span className="text-sm text-muted">± {reg.bedSpread} min</span>
                </dd>
              </div>
            )}
          </dl>
        )}
      </TrendCard>
      <TrendCard
        title="Preparación"
        unit="de 100"
        digits={0}
        points={data.checkins.map((c) => ({ date: c.date, v: c.score }))}
        today={today}
        kind="line"
        good="sube"
        band={[75, 100]}
        bandText="Entrena según el plan: 75 o más"
        empty="Haz el check-in para ver cómo llegas a entrenar."
      />
      <section className="card" aria-label="Carga de entrenamiento">
        <div className="flex items-center justify-between">
          <h2 className="metric-label">Carga de entrenamiento</h2>
          <span className="-my-3 -mr-2">
            <Info>
              <p>
                sRPE = duración (min) × RPE de la sesión, para gimnasio y tu otro deporte. Carga semanal =
                suma de lunes a domingo.
              </p>
              <p>
                Contra tu mes (ACWR) = carga de los últimos 7 días / (carga de los últimos 28 días / 4). Banda
                orientativa 80-130 %. Aparece con 3 semanas de registros: antes, cualquier semana parecería un
                aumento brusco.
              </p>
              <p>
                El ACWR es una referencia discutida en la literatura, no una regla: úsalo junto a cómo te
                sientes.
              </p>
            </Info>
          </span>
        </div>
        {entries.length === 0 ? (
          <p className="mt-1 text-muted">Termina un entreno con su esfuerzo para ver tu carga.</p>
        ) : (
          <>
            <div aria-live="polite">
              <p className="num mt-1 text-[40px] font-light leading-none tracking-tight">
                {sel === null ? a.acute : weekly[sel].v}
              </p>
              <p className="mt-1.5 text-sm text-muted">
                {sel === null ? 'Últimos 7 días' : `Semana del ${formatDayMonth(weekly[sel].from)}`}
              </p>
            </div>
            <div className="mt-3">
              <TrendPlot
                slots={weekly}
                kind="bar"
                fmt={String}
                name="Carga por semana"
                slotName={(x) => `Semana del ${formatDayMonth(x.from)}`}
                axisName={(x, i) => (i === 7 ? 'esta' : i % 2 === 1 ? formatDayMonth(x.from) : null)}
                selected={sel}
                onSelect={setSel}
              />
            </div>
            <p className={`mt-3 text-sm ${a.ratio !== null && a.ratio > 1.5 ? 'text-warn' : 'text-muted'}`}>
              Contra tu mes:{' '}
              <b className="num">{a.ratio === null ? '–' : `${Math.round(a.ratio * 100)} %`}</b> ({ZONE[zone]}
              )
              {a.ratio !== null &&
                a.ratio > 1.5 &&
                ' · Subiste la carga muy rápido esta semana: vigila el sueño y el dolor.'}
            </p>
          </>
        )}
      </section>
    </>
  );
}

function Volumen({ data }: { data: AllData }) {
  const program = useProgram();
  const cal = useCalendar();
  const adjs = useLoadAdjustments();
  const today = useToday();
  const sports = useSports();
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
  const fatigueNow = addLoads(
    muscleFatigue(
      data.sets.filter((s) => isReal(s)).map((s) => ({ date: s.date, exerciseId: s.exerciseId, rir: s.rir })),
      today,
      program.exercises,
    ),
    sportFatigue(data.kick, today, sports),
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
  const shown = MUSCLES.filter((m) => (planned[m] ?? 0) > 0 || (real[m] ?? 0) > 0);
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
          <span className="text-sm">Semana del {formatDate(monday)}</span>
          <button
            className="btn-ghost btn-sm"
            onClick={() => setOffset((o) => o + 1)}
            aria-label="Semana siguiente"
          >
            →
          </button>
        </div>
        {shown.length === 0 && (
          <p className="text-sm text-muted">Sin series hechas ni planeadas esta semana.</p>
        )}
        <ul className="space-y-4">
          {shown.map((m) => {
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
                    <b className={ok ? 'text-ok' : v > hi ? 'text-warn' : ''}>{fmtKg(v, 1)}</b>{' '}
                    {!future && <span className="text-muted">/ plan {fmtKg(p, 1)}</span>}
                  </span>
                </div>
                <RangeBar v={v} max={max} ref2={[lo, hi]} />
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
