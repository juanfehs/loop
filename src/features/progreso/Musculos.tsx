import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCycle1, useProgram, useToday } from '../../app/context';
import type { AllData } from '../../data/analytics';
import type { SetLog } from '../../data/db';
import { isReal } from '../../data/sources';
import { withSinEquipo } from '../../data/sinEquipo';
import { diffDays, formatDate, fmtKg, isoWeekday, WEEKDAYS, type DayKey } from '../../domain/dates';
import {
  muscleStats,
  plannedDirectRange,
  setBand,
  SET_BANDS,
  volumeVerdict,
  type BestSet,
  type MuscleStats,
} from '../../domain/muscles';
import { muscleFatigue, recoveryLevel, recoveryOf, type RecoveryState } from '../../domain/stimulus';
import { MUSCLE_NAMES, MUSCLES, plannedVolume } from '../../domain/training';
import { BodyMap } from '../../ui/BodyMap';
import { Icon, Info, Section, Sheet } from '../../ui/ui';
import { ArmField } from '../registro/QuickSheet';

type Mode = 'semana' | '4sem' | 'rec';

const REC_LABEL: Record<RecoveryState, string> = {
  fresco: 'Fresco',
  recuperando: 'Recuperando',
  cargado: 'Cargado',
};

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const weekday = (d: DayKey) => WEEKDAYS[isoWeekday(d) - 1].toLowerCase();

/** Lo que dice la evidencia, por músculo (con la fuente en la Guía → La ciencia aplicada a ti). */
const TIPS: Record<string, string> = {
  biceps:
    'El curl inclinado y el bayesiano cargan el bíceps con el hombro atrás (estirado). Un ensayo de 2025 vio más crecimiento cerca del hombro con el inclinado y cerca del codo con el predicador: combinar ángulos ayuda a crecer parejo.',
  triceps:
    'La extensión sobre la cabeza hizo crecer el tríceps ~1.4 veces más que la misma extensión con el brazo al lado (Maeo et al., 2023), sobre todo la cabeza larga, la más grande. Tu plan la tiene el Día A.',
  hombros:
    'Las elevaciones laterales son el trabajo directo del deltoide lateral (el que da ancho); los presses cuentan como indirecto.',
  pecho: 'Press y fondos llevan el pecho; con 10 o más series efectivas por semana va bien cubierto.',
  espalda:
    'Dominadas, jalón y remo: tracción vertical y horizontal. Los remos también suman al bíceps (0.5).',
  cuadriceps: 'Sentadilla, búlgara y extensión de cuádriceps; la extensión lo trabaja estirado al fondo.',
  isquios: 'Curl femoral sentado (estirado), nórdico y peso muerto.',
  gluteos: 'Hip thrust, sentadilla y búlgara.',
  pantorrillas:
    'Pocas series en el plan, a propósito: correr, saltar y los deportes de pies ya les dan mucho trabajo.',
  core: 'Rueda, Pallof, crunch en polea y elevaciones: anti-extensión, anti-rotación y flexión.',
  aductores: 'Plancha Copenhagen y búlgara; importante para la rodilla.',
};

export function Musculos({ data }: { data: AllData & { allSets: SetLog[] } }) {
  const program = useProgram();
  const c1 = useCycle1();
  const today = useToday();
  const exercises = useMemo(() => withSinEquipo(c1?.program.exercises ?? program.exercises), [c1, program]);
  const real = useMemo(
    () =>
      data.allSets
        .filter((s) => isReal(s))
        .map((s) => ({
          date: s.date,
          exerciseId: s.exerciseId,
          rir: s.rir,
          kg: s.kg,
          reps: s.reps,
          e1rm: s.e1rm,
        })),
    [data.allSets],
  );
  const stats = useMemo(() => muscleStats(real, exercises, today), [real, exercises, today]);
  const fatigue = useMemo(() => muscleFatigue(real, today, exercises), [real, today, exercises]);
  const [mode, setMode] = useState<Mode>('4sem');
  const [sel, setSel] = useState<string>('biceps');
  const byMuscle = new Map(stats.map((m) => [m.muscle, m]));
  const recOf = (m: string) => recoveryOf(fatigue[m] ?? 0);
  const valueOf = (m: string) => (mode === 'semana' ? byMuscle.get(m)!.thisWeek : byMuscle.get(m)!.avg4);
  const levels: Record<string, number> = {};
  for (const m of MUSCLES) levels[m] = mode === 'rec' ? recoveryLevel(recOf(m)) : setBand(valueOf(m));
  const hasAny = real.length > 0;

  const summary =
    mode === 'rec'
      ? `Recuperación por músculo. ${MUSCLES.map((m) => `${MUSCLE_NAMES[m]}: ${REC_LABEL[recOf(m)]}`).join('; ')}.`
      : `Series efectivas por semana ${mode === 'semana' ? 'esta semana' : 'en promedio de las últimas 4'}. ${MUSCLES.map(
          (m) => `${MUSCLE_NAMES[m]}: ${fmt(valueOf(m))}`,
        ).join('; ')}.`;

  return (
    <>
      <section className="card space-y-3" aria-label="Tus músculos">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wide text-muted">Tus músculos</h2>
          <Info>
            <p>
              <b>Series efectivas fraccionales</b>: cada serie con RIR ≤ 4 cuenta 1 en el músculo que trabaja
              directo y 0.5 en el que ayuda (así las cuenta el meta-análisis más grande de volumen, Pelland et
              al., 2026). Solo tus series reales: lo estimado del ciclo 1 no cuenta.
            </p>
            <p>
              <b>Referencia</b>: 10-20 series fraccionales por semana es un rango razonable para crecer; tu
              programa apunta a {program.targets.weeklyHardSetsPerMuscle.join('-')}. Más puede seguir sumando,
              con rendimientos decrecientes.
            </p>
            <p>
              <b>Recuperación</b>: estimación con tus series de los últimos 3 días, no una medición.
            </p>
          </Info>
        </div>
        <div className="segmented [&>*]:min-h-[44px]" role="radiogroup" aria-label="Qué muestra el mapa">
          {(
            [
              ['semana', 'Esta semana'],
              ['4sem', '4 semanas'],
              ['rec', 'Recuperación'],
            ] as [Mode, string][]
          ).map(([k, l]) => (
            <button key={k} role="radio" aria-checked={mode === k} onClick={() => setMode(k)}>
              {l}
            </button>
          ))}
        </div>
        <BodyMap
          levels={levels}
          palette={mode === 'rec' ? 'rec' : 'stim'}
          selected={sel}
          onSelect={(m) => setSel(m)}
          label={summary}
          names={MUSCLE_NAMES}
        />
        <div
          className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-muted"
          aria-hidden
        >
          {(mode === 'rec' ? Object.values(REC_LABEL) : SET_BANDS.map((b) => `${b}`)).map((t, i) => (
            <span key={t} className="inline-flex items-center gap-1">
              <span
                className="inline-block h-3 w-3 rounded-[4px]"
                style={{ background: `var(--${mode === 'rec' ? 'rec' : 'heat'}-${i})` }}
              />
              {t}
            </span>
          ))}
          {mode !== 'rec' && <span>series/semana</span>}
        </div>
        {!hasAny && (
          <p className="text-center text-sm text-muted">
            Aún no hay series registradas: el mapa se llena con lo que entrenes.
          </p>
        )}
        <MuscleDetail
          s={byMuscle.get(sel)!}
          rec={recOf(sel)}
          today={today}
          exercises={exercises}
          range={program.targets.weeklyHardSetsPerMuscle as [number, number]}
        />
      </section>

      <ArmsFocus data={data} stats={byMuscle} />

      <Section title="Todos los músculos">
        <div className="overflow-x-auto">
          <table className="num w-full text-sm">
            <caption className="sr-only">
              Series efectivas por músculo: esta semana, promedio de 4 semanas, días por semana y RIR medio
            </caption>
            <thead>
              <tr className="text-left text-xs text-muted">
                <th className="py-1 font-semibold">Músculo</th>
                <th className="py-1 text-right font-semibold">Semana</th>
                <th className="py-1 text-right font-semibold">4 sem</th>
                <th className="py-1 text-right font-semibold">Días</th>
                <th className="py-1 text-right font-semibold">RIR</th>
              </tr>
            </thead>
            <tbody>
              {stats.map((m) => (
                <tr
                  key={m.muscle}
                  className={`border-t border-line/60 ${sel === m.muscle ? 'bg-surface' : ''}`}
                >
                  <td className="py-1.5">
                    <button
                      className="min-h-[36px] text-left font-semibold"
                      onClick={() => {
                        setSel(m.muscle);
                        document
                          .querySelector('[aria-label="Tus músculos"]')
                          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }}
                    >
                      {MUSCLE_NAMES[m.muscle]}
                    </button>
                  </td>
                  <td className="py-1.5 text-right">{fmt(m.thisWeek)}</td>
                  <td className="py-1.5 text-right">{fmt(m.avg4)}</td>
                  <td className="py-1.5 text-right">{fmt(m.freq4)}</td>
                  <td className="py-1.5 text-right">{m.rirAvg === null ? '–' : fmt(m.rirAvg)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted">
          Semana = la actual (en curso). 4 sem = promedio por semana de las 4 anteriores. Días = días por
          semana con trabajo directo. RIR = qué tan lejos del fallo quedaron tus series directas.
        </p>
      </Section>
    </>
  );
}

function MuscleDetail({
  s,
  rec,
  today,
  exercises,
  range,
}: {
  s: MuscleStats;
  rec: RecoveryState;
  today: DayKey;
  exercises: Record<string, { name: string }>;
  range: [number, number];
}) {
  const ago = s.lastDate ? diffDays(s.lastDate, today) : null;
  return (
    <div className="space-y-3 rounded-2xl bg-surface p-3" aria-live="polite">
      <div className="flex items-center justify-between gap-2">
        <h3 className="h2">{MUSCLE_NAMES[s.muscle]}</h3>
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-bold ${
            rec === 'cargado'
              ? 'bg-bad/15 text-bad'
              : rec === 'recuperando'
                ? 'bg-warn/15 text-warn'
                : 'bg-ok/15 text-ok'
          }`}
        >
          {REC_LABEL[rec]}
        </span>
      </div>
      <dl className="num grid grid-cols-2 gap-2 text-sm">
        <Stat label="Esta semana" value={`${fmt(s.thisWeek)} series`} sub="en curso" />
        <Stat
          label="Promedio 4 semanas"
          value={`${fmt(s.avg4)}/sem`}
          sub={`${fmt(s.direct4)} directas + ${fmt(s.indirect4)} de apoyo`}
        />
        <Stat label="Frecuencia" value={`${fmt(s.freq4)} días/sem`} sub="con trabajo directo" />
        <Stat
          label="Cerca del fallo"
          value={s.rirAvg === null ? '–' : `RIR ${fmt(s.rirAvg)}`}
          sub={s.rirN ? `${s.rirN} series directas` : 'sin RIR anotado'}
        />
      </dl>
      <p className="text-sm">{volumeVerdict(s.avg4, range)}</p>
      <WeekBars s={s} />
      {ago !== null && (
        <p className="text-xs text-muted">
          Último trabajo: {weekday(s.lastDate!)} {formatDate(s.lastDate!)}
          {ago === 0 ? ' (hoy)' : ago === 1 ? ' (ayer)' : ` (hace ${ago} días)`}.
        </p>
      )}
      {s.exercises.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">
            Ejercicios (8 semanas)
          </p>
          <ul className="space-y-1.5 text-sm">
            {s.exercises.slice(0, 5).map((e) => (
              <li key={e.exerciseId} className="flex items-baseline justify-between gap-2">
                <span className="min-w-0">
                  <span className="block truncate">{exercises[e.exerciseId]?.name ?? e.exerciseId}</span>
                  <span className="num block text-xs text-muted">
                    {e.sets} series{e.last ? ` · última: ${setText(e.last)}` : ''}
                  </span>
                </span>
                {e.changePct !== undefined && (
                  <span
                    className={`num shrink-0 text-sm font-semibold ${e.changePct > 0 ? 'text-ok' : e.changePct < 0 ? 'text-warn' : 'text-muted'}`}
                  >
                    {e.changePct > 0 ? '+' : ''}
                    {fmt(e.changePct)} %
                  </span>
                )}
              </li>
            ))}
          </ul>
          <p className="mt-1 text-xs text-muted">
            % = cambio del 1RM estimado entre tu primera y tu última sesión.
          </p>
        </div>
      )}
      {TIPS[s.muscle] && (
        <p className="flex gap-2 text-sm">
          <span className="mt-0.5 shrink-0 self-start rounded-md bg-[var(--raised)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
            Ciencia
          </span>
          <span>{TIPS[s.muscle]}</span>
        </p>
      )}
    </div>
  );
}

function setText(b: BestSet) {
  const load = b.kg !== null && b.kg !== undefined ? `${fmtKg(b.kg)} kg` : 'sin carga';
  return `${load}${b.reps ? ` × ${b.reps}` : ''}${b.rir !== null && b.rir !== undefined ? ` · RIR ${b.rir}` : ''}`;
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl bg-[var(--raised)] p-2">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="font-bold">{value}</dd>
      {sub && <dd className="text-xs text-muted">{sub}</dd>}
    </div>
  );
}

/** 8 semanas de series efectivas, con la franja 10-20 de referencia. La última va en curso. */
function WeekBars({ s }: { s: MuscleStats }) {
  const max = Math.max(22, ...s.weekly);
  const h = 96;
  const y = (v: number) => h - (v / max) * h;
  return (
    <figure className="space-y-1">
      <figcaption className="text-xs font-semibold uppercase tracking-wide text-muted">
        Series por semana
      </figcaption>
      <div
        role="img"
        aria-label={`Series efectivas por semana: ${s.weekly
          .map((v, i) => `semana del ${formatDate(s.mondays[i])}: ${fmt(v)}`)
          .join('; ')}. La última está en curso.`}
        className="relative"
        style={{ height: h + 18 }}
      >
        <div
          className="absolute inset-x-0 rounded bg-[#2BB07F]/15"
          style={{ top: y(20), height: y(10) - y(20) }}
          aria-hidden
        />
        <span className="absolute right-0 text-[10px] text-muted" style={{ top: y(20) }} aria-hidden>
          10-20
        </span>
        <div className="absolute inset-x-0 top-0 flex items-end gap-[2px]" style={{ height: h }} aria-hidden>
          {s.weekly.map((v, i) => {
            const last = i === s.weekly.length - 1;
            return (
              <div key={s.mondays[i]} className="flex h-full flex-1 flex-col justify-end">
                {v > 0 && <span className="num mb-0.5 text-center text-[10px] text-muted">{fmt(v)}</span>}
                <div
                  className={`rounded-t-[4px] ${last ? 'bg-accent-text/45' : 'bg-accent-text'}`}
                  style={{ height: `${(v / max) * 100}%`, minHeight: v > 0 ? 2 : 0 }}
                />
              </div>
            );
          })}
        </div>
        <div className="num absolute inset-x-0 bottom-0 flex gap-[2px] text-[10px] text-muted" aria-hidden>
          {s.mondays.map((m, i) => (
            <span key={m} className="flex-1 text-center">
              {i === s.mondays.length - 1 ? 'esta' : formatDate(m).replace(/ \d{4}$/, '')}
            </span>
          ))}
        </div>
      </div>
    </figure>
  );
}

/** Tu objetivo: brazos. Lo que trae el plan, lo que estás haciendo y la medida del brazo. */
function ArmsFocus({
  data,
  stats,
}: {
  data: AllData & { allSets: SetLog[] };
  stats: Map<string, MuscleStats>;
}) {
  const program = useProgram();
  const [measure, setMeasure] = useState(false);
  const plan = useMemo(() => {
    const out: Record<string, { direct: [number, number]; total: [number, number] }> = {};
    for (const m of ['biceps', 'triceps']) {
      const totals = program.weeks.map(
        (w) =>
          plannedVolume(
            Object.values(w.days)
              .flat()
              .map((r) => ({ exerciseId: r.exerciseId, sets: r.sets })),
            program.exercises,
          )[m] ?? 0,
      );
      out[m] = {
        direct: plannedDirectRange(program.weeks, program.exercises, m),
        total: [Math.min(...totals), Math.max(...totals)],
      };
    }
    return out;
  }, [program]);
  const armExercises = Object.values(program.exercises).filter(
    (e) => (e.muscles.biceps ?? 0) >= 1 || (e.muscles.triceps ?? 0) >= 1,
  );
  const last = (id: string) => {
    const sets = data.allSets.filter((s) => s.exerciseId === id && isReal(s));
    if (!sets.length) return undefined;
    const date = sets.reduce((a, s) => (s.date > a ? s.date : a), sets[0].date);
    const day = sets.filter((s) => s.date === date);
    return day.reduce((a, s) =>
      (s.e1rm ?? 0) > (a.e1rm ?? 0) || (!a.e1rm && (s.reps ?? 0) > (a.reps ?? 0)) ? s : a,
    );
  };
  const arms = data.daily.filter((d) => d.armCm).sort((a, b) => (a.date < b.date ? -1 : 1));
  const waists = data.daily.filter((d) => d.waistCm).sort((a, b) => (a.date < b.date ? -1 : 1));
  const firstArm = arms[0];
  const lastArm = arms[arms.length - 1];
  const waistNear = (date: DayKey) => [...waists].reverse().find((w) => w.date <= date) ?? waists[0];
  const armDelta = firstArm && lastArm && lastArm !== firstArm ? lastArm.armCm! - firstArm.armCm! : null;
  const wFirst = firstArm ? waistNear(firstArm.date) : undefined;
  const wLast = lastArm ? waistNear(lastArm.date) : undefined;
  const waistDelta = wFirst && wLast && wFirst !== wLast ? wLast.waistCm! - wFirst.waistCm! : null;

  return (
    <section className="card space-y-4" aria-label="Brazos">
      <div className="flex items-center justify-between">
        <div>
          <p className="eyebrow text-accent-text">Tu objetivo</p>
          <h2 className="h2">Brazos más grandes</h2>
        </div>
        <Info>
          <p>
            Tu ciclo 2 trae trabajo directo de bíceps y tríceps los 3 días (A, B y C), con ejercicios que los
            cargan estirados y cerca del fallo (RIR 3 al reentrar, luego RIR 1). Los básicos suman como apoyo:
            dominada, remo y jalón al bíceps; press y fondos al tríceps.
          </p>
          <p>Detalle y fuentes en Guía → La ciencia aplicada a ti.</p>
        </Info>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {(['biceps', 'triceps'] as const).map((m) => {
          const s = stats.get(m)!;
          return (
            <div key={m} className="rounded-2xl bg-surface p-3 text-sm">
              <p className="font-bold">{MUSCLE_NAMES[m]}</p>
              <p className="num mt-1">
                <b className="text-2xl">{fmt(s.avg4)}</b> <span className="text-muted">series/sem</span>
              </p>
              <p className="num text-xs text-muted">
                Plan: {plan[m].direct[0]}-{plan[m].direct[1]} directas · {fmt(plan[m].total[0])}-
                {fmt(plan[m].total[1])} en total
              </p>
              <p className="num text-xs text-muted">
                Esta semana {fmt(s.thisWeek)} · RIR {s.rirAvg === null ? '–' : fmt(s.rirAvg)}
              </p>
            </div>
          );
        })}
      </div>

      <div>
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">
          Ejercicios de brazo del plan
        </p>
        <ul className="group-list text-sm">
          {armExercises.map((e) => {
            const l = last(e.id);
            return (
              <li key={e.id}>
                <Link to={`/guia/ejercicios/${e.id}`} className="flex items-center gap-2 px-3 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{e.name}</span>
                    <span className="num block text-xs text-muted">
                      {(e.muscles.biceps ?? 0) >= 1 ? 'Bíceps' : 'Tríceps'}
                      {l ? ` · última: ${setText(l)} (${formatDate(l.date)})` : ' · aún sin registrar'}
                    </span>
                  </span>
                  <Icon name="next" size={16} className="text-muted" />
                </Link>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="space-y-2 rounded-2xl bg-surface p-3 text-sm">
        <div className="flex items-center justify-between gap-2">
          <p className="font-semibold">Medida del brazo</p>
          <button className="btn-ghost btn-sm" onClick={() => setMeasure(true)}>
            <Icon name="ruler" size={16} /> Medir
          </button>
        </div>
        {lastArm ? (
          <>
            <p className="num">
              <b className="text-xl">{fmtKg(lastArm.armCm!)} cm</b>{' '}
              <span className="text-muted">
                ({formatDate(lastArm.date)}
                {armDelta !== null &&
                  `, ${armDelta >= 0 ? '+' : ''}${fmtKg(Math.round(armDelta * 10) / 10)} cm desde el ${formatDate(firstArm.date)}`}
                )
              </span>
            </p>
            {armDelta !== null && waistDelta !== null && (
              <p className="text-xs text-muted">
                Cintura en ese tiempo: {waistDelta >= 0 ? '+' : ''}
                {fmtKg(Math.round(waistDelta * 10) / 10)} cm.{' '}
                {armDelta > 0 && waistDelta <= 0.5
                  ? 'El brazo sube y la cintura casi no: lo más probable es que sea músculo.'
                  : armDelta > 0
                    ? 'El brazo sube, pero la cintura también: parte puede ser grasa; revisa el superávit.'
                    : 'Una medida sola cambia poco; mira la tendencia de varias semanas.'}
              </p>
            )}
          </>
        ) : (
          <p className="text-muted">
            Mídelo cada 2 semanas (contraído, parte más ancha, mismo brazo, en la mañana). Es la forma más
            directa de ver si los brazos crecen.
          </p>
        )}
      </div>
      <Sheet open={measure} onClose={() => setMeasure(false)} title="Brazo">
        <ArmField onDone={() => setMeasure(false)} />
      </Sheet>
    </section>
  );
}
