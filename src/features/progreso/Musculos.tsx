import { plannedIds } from '../../builder/routine';
import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCycle1, useProgram, useToday } from '../../app/context';
import type { AllData } from '../../data/analytics';
import type { SetLog } from '../../data/db';
import { isReal } from '../../data/sources';
import { withSinEquipo } from '../../data/sinEquipo';
import { diffDays, formatDate, formatDayMonth, fmtKg, type DayKey } from '../../domain/dates';
import {
  muscleStats,
  plannedDirectRange,
  plannedRange,
  setBand,
  SET_BANDS,
  volumeVerdict,
  type MuscleStats,
} from '../../domain/muscles';
import { muscleFatigue, recoveryLevel, recoveryOf, type RecoveryState } from '../../domain/stimulus';
import { MUSCLE_NAMES, MUSCLES, plannedVolume } from '../../domain/training';
import { MapScale } from '../../ui/BodyMap';
import { Body3D, BodyStage } from '../../ui/body3d/Body3D';
import { TrendPlot } from '../../ui/Trend';
import { Num } from '../../ui/Num';
import { Icon, Info, Sheet } from '../../ui/ui';
import { ArmField } from '../registro/QuickSheet';
import { agoText, ExerciseRow, Fact, setText, useExercises } from './Ejercicios';
import { useSheets } from './sheets';

type Mode = 'semana' | '4sem' | 'rec';

const REC_LABEL: Record<RecoveryState, string> = {
  fresco: 'Fresco',
  recuperando: 'Recuperando',
  cargado: 'Cargado',
};

/** Series por semana de referencia para crecer (Pelland et al., 2026). */
const REF = [10, 20] as const;

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/**
 * Qué trabaja cada músculo. `science` solo donde hay un estudio detrás (la fuente está en la Guía → La
 * ciencia aplicada a ti); `plan` habla del programa de Loop y no sale con una rutina propia.
 */
const TIPS: Record<string, { text: string; science?: true; plan?: string }> = {
  biceps: {
    text: 'El curl inclinado y el bayesiano cargan el bíceps con el hombro atrás (estirado). Un ensayo de 2025 vio más crecimiento cerca del hombro con el inclinado y cerca del codo con el predicador: combinar ángulos ayuda a crecer parejo.',
    science: true,
  },
  triceps: {
    text: 'La extensión sobre la cabeza hizo crecer el tríceps ~1.4 veces más que la misma extensión con el brazo al lado (Maeo et al., 2023), sobre todo la cabeza larga, la más grande.',
    science: true,
    plan: 'Tu plan la tiene el Día A.',
  },
  hombros: {
    text: 'El press trabaja sobre todo la parte de adelante; las elevaciones laterales, la de los lados, que es la que da ancho.',
  },
  pecho: { text: 'Lo llevan los presses y los fondos.' },
  espalda: {
    text: 'Dominada y jalón tiran de arriba; los remos, de frente. Los dos ayudan también al bíceps.',
  },
  cuadriceps: { text: 'Sentadilla, búlgara, prensa y extensión de cuádriceps.' },
  isquios: { text: 'Curl femoral, nórdico y peso muerto.' },
  gluteos: { text: 'Hip thrust, sentadilla, búlgara y peso muerto.' },
  pantorrillas: {
    text: 'La elevación de talones es su trabajo directo. Correr y saltar también las cargan, y eso no se cuenta aquí.',
    plan: 'Por eso tu plan trae pocas series.',
  },
  core: { text: 'Rueda, Pallof, crunch en polea y elevaciones de piernas.' },
  aductores: { text: 'La plancha Copenhagen es su trabajo directo.' },
};

/** Series por músculo, recuperación y nombres de ejercicios, solo con tus series reales. */
function useMuscles(data: AllData & { allSets: SetLog[] }) {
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
  // Las series de antes de la ventana también cuentan para decir cuándo fue lo último.
  const lastEver = useMemo(
    () => real.reduce<DayKey | null>((a, s) => (a === null || s.date > a ? s.date : a), null),
    [real],
  );
  /** Hay historial importado que solo es una estimación: se dice, para que un cero no parezca un fallo. */
  const guessed = useMemo(() => data.allSets.some((s) => !isReal(s)), [data.allSets]);
  return { program, today, stats, fatigue, hasAny: real.length > 0, lastEver, guessed };
}

type Muscles = ReturnType<typeof useMuscles>;

/** Por qué el mapa está vacío. */
function emptyText({ lastEver, today, guessed }: Pick<Muscles, 'lastEver' | 'today' | 'guessed'>) {
  const first = lastEver
    ? `Tu última serie registrada fue ${agoText(diffDays(lastEver, today))}.`
    : 'El mapa se llena con lo que entrenes.';
  return guessed ? `${first} Lo estimado del ciclo 1 no cuenta aquí.` : first;
}

const names = (ms: string[]) => ms.map((m) => MUSCLE_NAMES[m].toLowerCase()).join(', ');

/** Qué dice el mapa en una frase. */
function headline(mode: Mode, stats: MuscleStats[], recOf: (m: string) => RecoveryState) {
  const n = stats.length;
  if (mode === 'rec') {
    const loaded = stats.filter((m) => recOf(m.muscle) === 'cargado').map((m) => m.muscle);
    const fresh = stats.filter((m) => recOf(m.muscle) === 'fresco').length;
    return {
      count: fresh,
      of: `de ${n} frescos`,
      line: loaded.length ? `Cargados: ${names(loaded)}` : 'Ninguno está cargado',
    };
  }
  if (mode === 'semana') {
    const on = stats.filter((m) => m.thisWeek > 0).length;
    return { count: on, of: `de ${n} trabajados`, line: 'La semana sigue en curso' };
  }
  const low = stats.filter((m) => m.usual.avg < REF[0]).map((m) => m.muscle);
  return {
    count: n - low.length,
    of: `de ${n} con ${REF[0]} o más series`,
    line: !low.length
      ? 'Todos llegan a la referencia'
      : low.length > 5
        ? 'Toca un músculo para ver el suyo'
        : `Con menos: ${names(low)}`,
  };
}

/** En el resumen de Progreso: el mapa de 4 semanas y su frase. Lleva a Músculos. */
export function MuscleGlance({ data }: { data: AllData & { allSets: SetLog[] } }) {
  const { stats, fatigue } = useMuscles(data);
  // Sin una semana completa, la que va en curso ya dice algo.
  const mode: Mode = stats[0].usual.weeks ? '4sem' : 'semana';
  const of = (m: MuscleStats) => (mode === '4sem' ? m.usual.avg : m.thisWeek);
  if (!stats.some((m) => of(m) > 0)) return null;
  const h = headline(mode, stats, (m) => recoveryOf(fatigue[m] ?? 0));
  return (
    <Link to="/progreso?tab=musculos" className="card flex items-center gap-4">
      <Body3D
        levels={Object.fromEntries(stats.map((m) => [m.muscle, setBand(of(m))]))}
        palette="stim"
        label=""
        names={MUSCLE_NAMES}
        className="h-[168px] w-[168px] shrink-0"
      />
      <span className="min-w-0 flex-1">
        <span className="metric-label block">Músculos</span>
        <span className="num mt-1 block text-[40px] font-light leading-none tracking-tight">
          <Num>{String(h.count)}</Num>
        </span>
        <span className="mt-1 block text-sm">{h.of}</span>
        <span className="mt-2 block text-sm text-muted">{h.line}</span>
      </span>
    </Link>
  );
}

export function Musculos({ data }: { data: AllData & { allSets: SetLog[] } }) {
  const mus = useMuscles(data);
  const { program, today, stats, fatigue, hasAny } = mus;
  const { muscle, openMuscle, turnMuscle, close, exercise } = useSheets();
  const [mode, setMode] = useState<Mode>(() =>
    !stats[0].usual.weeks && stats.some((m) => m.thisWeek > 0) ? 'semana' : '4sem',
  );
  /** Hacia qué lado se pasó de músculo: por ahí entra el nuevo. */
  const [dir, setDir] = useState(1);
  /** El que se ve encendido en el cuerpo, con su resumen; el detalle se abre aparte. */
  const [pick, setPick] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const seen = hover ?? pick;
  const byMuscle = new Map(stats.map((m) => [m.muscle, m]));
  const recOf = (m: string) => recoveryOf(fatigue[m] ?? 0);
  const valueOf = (m: string) => (mode === 'semana' ? byMuscle.get(m)!.thisWeek : byMuscle.get(m)!.usual.avg);
  const levels: Record<string, number> = {};
  for (const m of MUSCLES) levels[m] = mode === 'rec' ? recoveryLevel(recOf(m)) : setBand(valueOf(m));
  const h = headline(mode, stats, recOf);
  // De más a menos: se ve de una vez qué va sobrado y qué va corto.
  const order = [...MUSCLES].sort((a, b) =>
    mode === 'rec' ? (fatigue[b] ?? 0) - (fatigue[a] ?? 0) : valueOf(b) - valueOf(a),
  );
  const top = Math.max(REF[1] + 4, ...MUSCLES.map((m) => valueOf(m)));
  const sel = muscle && byMuscle.has(muscle) ? muscle : null;
  const empty = mode !== 'rec' && !MUSCLES.some((m) => valueOf(m) > 0);
  const turn = (step: 1 | -1) => {
    setDir(step);
    turnMuscle(order[(order.indexOf(sel!) + step + order.length) % order.length]);
  };

  const summary =
    mode === 'rec'
      ? `Recuperación por músculo. ${MUSCLES.map((m) => `${MUSCLE_NAMES[m]}: ${REC_LABEL[recOf(m)]}`).join('; ')}.`
      : `Series efectivas por semana ${mode === 'semana' ? 'esta semana' : 'en promedio de las últimas 4'}. ${MUSCLES.map(
          (m) => `${MUSCLE_NAMES[m]}: ${fmt(valueOf(m))}`,
        ).join('; ')}.`;

  return (
    <>
      <section className="card space-y-5" aria-label="Tus músculos">
        <div className="segmented [&>*]:min-h-[44px]" role="radiogroup" aria-label="Qué muestra el mapa">
          {(
            [
              ['4sem', '4 semanas'],
              ['semana', 'Semana'],
              ['rec', 'Recuperación'],
            ] as [Mode, string][]
          ).map(([k, l]) => (
            <button key={k} role="radio" aria-checked={mode === k} onClick={() => setMode(k)}>
              {l}
            </button>
          ))}
        </div>
        {/* Sin elegir, lo que dice el mapa; con un músculo bajo el dedo o elegido, el suyo. Mide lo mismo. */}
        <div className="relative flex min-h-[92px] items-start justify-between gap-3">
          {seen ? (
            <div key={seen} className="fade-in min-w-0 flex-1" aria-live="polite">
              <p className="metric-label">{MUSCLE_NAMES[seen]}</p>
              <p className="num mt-1.5 text-[40px] font-light leading-none tracking-tight">
                {mode === 'rec' ? (
                  <span className="text-[32px]">{REC_LABEL[recOf(seen)]}</span>
                ) : (
                  <>
                    <Num>{fmt(valueOf(seen))}</Num>{' '}
                    <span className="text-[17px] tracking-normal text-muted">series por semana</span>
                  </>
                )}
              </p>
              <p className="mt-1.5 text-sm text-muted">
                {mode === 'rec'
                  ? lastText(byMuscle.get(seen)!, today)
                  : rangeText(valueOf(seen), mode === 'semana')}
              </p>
            </div>
          ) : empty ? (
            <div aria-live="polite">
              <p className="text-[24px] font-light leading-tight tracking-tight">
                {mode === 'semana' ? 'Sin series esta semana' : 'Sin series en 4 semanas'}
              </p>
              <p className="mt-1.5 text-sm text-muted">{emptyText(mus)}</p>
            </div>
          ) : (
            <div aria-live="polite">
              <p className="num text-[40px] font-light leading-none tracking-tight">
                <Num>{String(h.count)}</Num>{' '}
                <span className="text-[17px] tracking-normal text-muted">{h.of}</span>
              </p>
              <p className="mt-1.5 text-sm text-muted">
                {hasAny ? h.line : 'Aún no hay series registradas: el mapa se llena con lo que entrenes.'}
              </p>
            </div>
          )}
          {pick && (
            <button
              className="absolute -right-1 -top-3 flex min-h-[44px] items-center gap-1 text-sm font-semibold text-accent-text"
              onClick={() => openMuscle(pick)}
            >
              Ver detalle <Icon name="next" size={16} />
            </button>
          )}
          <span className={pick ? 'hidden' : '-mr-2 -mt-2'}>
            <Info>
              <p>
                <b>Series efectivas fraccionales</b>: cada serie con RIR ≤ 4 cuenta 1 en el músculo que
                trabaja directo y 0.5 en el que ayuda (así las cuenta el meta-análisis más grande de volumen,
                Pelland et al., 2026). Solo tus series reales: lo estimado del ciclo 1 no cuenta.
              </p>
              <p>
                <b>Referencia</b>: 10-20 series fraccionales por semana es un rango razonable para crecer; tu
                programa apunta a {program.targets.weeklyHardSetsPerMuscle.join('-')}. Más puede seguir
                sumando, con rendimientos decrecientes.
              </p>
              <p>
                <b>Recuperación</b>: estimación con tus series de los últimos 3 días, no una medición.
              </p>
              <p className="text-sm text-muted">
                Cuerpo en 3D adaptado de BodyParts3D, © The Database Center for Life Science, con licencia CC
                BY 4.0.
              </p>
            </Info>
          </span>
        </div>
        <BodyStage
          levels={levels}
          palette={mode === 'rec' ? 'rec' : 'stim'}
          selected={pick}
          onSelect={setPick}
          onHover={setHover}
          sweepKey={mode}
          label={summary}
          names={MUSCLE_NAMES}
          className="h-[388px]"
        />
        <div>
          <MapScale
            palette={mode === 'rec' ? 'rec' : 'stim'}
            labels={mode === 'rec' ? Object.values(REC_LABEL) : SET_BANDS}
          />
          <p className="mt-1.5 text-center text-sm text-muted">
            {mode === 'rec' ? 'Gira el cuerpo y toca un músculo' : 'Series por semana · gira y toca'}
          </p>
        </div>
      </section>

      <section aria-label="Por músculo">
        <div className="mb-2 flex items-center justify-between px-1">
          <h2 className="metric-label">Por músculo</h2>
          {mode !== 'rec' && (
            <span className="flex items-center gap-2 text-sm text-muted">
              <span className="h-3 w-5 rounded-[4px] bg-data/20" aria-hidden /> Referencia {REF.join('-')}
            </span>
          )}
        </div>
        <ul className="group-list">
          {order.map((m, i) => {
            const s = byMuscle.get(m)!;
            const rec = recOf(m);
            return (
              <li key={m}>
                <button
                  className="rise block w-full px-4 py-3 text-left"
                  style={{ ['--i' as string]: i }}
                  onClick={() => openMuscle(m)}
                >
                  <span className="flex items-center justify-between gap-3">
                    <span className="text-[17px]">{MUSCLE_NAMES[m]}</span>{' '}
                    {mode === 'rec' ? (
                      <span className="flex items-center gap-2 text-sm text-muted">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ background: `var(--rec-${recoveryLevel(rec)})` }}
                          aria-hidden
                        />
                        {REC_LABEL[rec]}
                        {s.lastDate && ` · ${agoText(diffDays(s.lastDate, today))}`}
                      </span>
                    ) : (
                      <span className="num flex items-center gap-1.5 text-[20px] font-light">
                        {fmt(valueOf(m))}
                        <Icon name="next" size={16} className="text-muted" />
                      </span>
                    )}
                  </span>
                  {mode !== 'rec' && <RangeBar v={valueOf(m)} max={top} />}
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <ArmsFocus data={data} stats={byMuscle} />

      <Sheet
        open={sel !== null}
        // Con la ficha de un ejercicio encima, Escape cierra solo esa.
        onClose={() => !exercise && close()}
        title={sel ? MUSCLE_NAMES[sel] : ''}
        actions={
          <>
            <button className="btn-icon" onClick={() => turn(-1)} aria-label="Músculo anterior">
              <Icon name="back" size={18} />
            </button>
            <button className="btn-icon" onClick={() => turn(1)} aria-label="Músculo siguiente">
              <Icon name="next" size={18} />
            </button>
          </>
        }
      >
        {sel && (
          <MuscleDetail
            s={byMuscle.get(sel)!}
            rec={recOf(sel)}
            mus={mus}
            allSets={data.allSets}
            dir={dir}
            onTurn={turn}
            range={program.targets.weeklyHardSetsPerMuscle as [number, number]}
          />
        )}
      </Sheet>
    </>
  );
}

const lastText = (s: MuscleStats, today: DayKey) =>
  s.lastDate ? `Último trabajo: ${agoText(diffDays(s.lastDate, today))}` : 'Sin series registradas';

/** Dónde cae frente a la referencia. La semana en curso no se juzga: aún falta. */
const rangeText = (v: number, open: boolean) =>
  v >= REF[0]
    ? v > REF[1]
      ? `Por encima de ${REF.join('-')}`
      : `En la referencia de ${REF.join('-')}`
    : open
      ? 'La semana sigue en curso'
      : `Por debajo de la referencia de ${REF.join('-')}`;

/** Dónde cae un valor frente a la franja de referencia. */
export function RangeBar({
  v,
  max,
  ref2 = REF,
}: {
  v: number;
  max: number;
  ref2?: readonly [number, number];
}) {
  const pct = (n: number) => `${Math.min(100, (n / max) * 100)}%`;
  return (
    <span className="relative mt-2 block h-2.5" aria-hidden>
      <span className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-raised" />
      <span
        className="absolute inset-y-0 rounded-[4px] bg-data/20"
        style={{ left: pct(ref2[0]), width: pct(ref2[1] - ref2[0]) }}
      />
      <span
        className="absolute left-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-data transition-[width] duration-500"
        style={{ width: pct(v) }}
      />
      <span
        className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-data ring-2 ring-card transition-[left] duration-500"
        style={{ left: `max(5px, ${pct(v)})` }}
      />
    </span>
  );
}

const plural = (n: number, one: string, many: string) => `${fmt(n)} ${n === 1 ? one : many}`;

/** Un músculo a fondo. Se pasa al de al lado con los botones de arriba o deslizando sobre el cuerpo. */
function MuscleDetail({
  s,
  rec,
  mus,
  allSets,
  dir,
  onTurn,
  range,
}: {
  s: MuscleStats;
  rec: RecoveryState;
  mus: Muscles;
  allSets: SetLog[];
  dir: number;
  onTurn: (step: 1 | -1) => void;
  range: [number, number];
}) {
  const { program, today } = mus;
  const { openExercise } = useSheets();
  const [picked, setPicked] = useState<{ muscle: string; week: number } | null>(null);
  const from = useRef<{ x: number; y: number } | null>(null);
  const week = picked?.muscle === s.muscle ? picked.week : null;
  const last = s.weekly.length - 1;
  const any = s.weekly.some((v) => v > 0);
  const { weeks } = s.usual;
  const tip = TIPS[s.muscle];
  const planned = plannedRange(program.weeks, program.exercises, s.muscle);
  return (
    <div className="space-y-5">
      {/* La figura no se cambia al pasar de músculo: la cámara viaja de uno a otro. */}
      <div
        className="flex touch-pan-y items-center gap-4"
        onPointerDown={(e) => {
          from.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerCancel={() => {
          from.current = null;
        }}
        onPointerUp={(e) => {
          const a = from.current;
          from.current = null;
          const dx = a ? e.clientX - a.x : 0;
          if (a && Math.abs(dx) > 44 && Math.abs(dx) > 1.5 * Math.abs(e.clientY - a.y))
            onTurn(dx < 0 ? 1 : -1);
        }}
      >
        <Body3D
          levels={{ [s.muscle]: 3 }}
          palette="stim"
          label=""
          names={MUSCLE_NAMES}
          only={s.muscle}
          className="h-[190px] w-[136px] shrink-0"
        />
        <div
          key={s.muscle}
          className="slide-in min-w-0 flex-1"
          style={{ ['--dir' as string]: dir }}
          aria-live="polite"
        >
          {any ? (
            <>
              <p className="metric-label">Series por semana</p>
              <p className="num mt-1 text-[52px] font-light leading-none tracking-tight">
                <Num>{fmt(week !== null ? s.weekly[week] : weeks ? s.usual.avg : s.thisWeek)}</Num>
              </p>
              <p className="mt-1 text-sm text-muted">
                {week === last || (week === null && !weeks)
                  ? 'Esta semana, en curso'
                  : week !== null
                    ? `Semana del ${formatDayMonth(s.mondays[week])}`
                    : weeks === 1
                      ? 'La semana pasada'
                      : `Promedio de ${weeks} semanas`}
              </p>
              <p className="mt-3 text-sm">
                {weeks ? volumeVerdict(s.usual.avg, range) : 'Con una semana completa verás tu promedio.'}
              </p>
            </>
          ) : (
            <>
              <p className="text-[24px] font-light leading-tight tracking-tight">Sin series en 8 semanas</p>
              <p className="mt-2 text-sm text-muted">{emptyText(mus)}</p>
              {planned[1] > 0 && (
                <p className="num mt-3 text-sm">
                  Tu plan le da {[...new Set(planned.map(fmt))].join(' a ')} series por semana.
                </p>
              )}
            </>
          )}
        </div>
      </div>
      {any && (
        <>
          <TrendPlot
            slots={s.weekly.map((v, i) => ({ from: s.mondays[i], v }))}
            kind="bar"
            band={[REF[0], REF[1]]}
            fmt={(v) => plural(v, 'serie', 'series')}
            name={`${MUSCLE_NAMES[s.muscle]}: series efectivas por semana`}
            slotName={(x) => `Semana del ${formatDayMonth(x.from)}`}
            axisName={(x, i) => (i === last ? 'esta' : (last - i) % 2 === 0 ? formatDayMonth(x.from) : null)}
            selected={week}
            onSelect={(w) => setPicked(w === null ? null : { muscle: s.muscle, week: w })}
          />
          <dl>
            <Fact label="Esta semana" value={plural(s.thisWeek, 'serie', 'series')} />
            {s.usual.avg > 0 && (
              <>
                <Fact
                  label="Directas y de apoyo"
                  value={`${fmt(s.usual.direct)} + ${fmt(s.usual.indirect)} por semana`}
                />
                <Fact label="Frecuencia" value={`${plural(s.usual.freq, 'día', 'días')} por semana`} />
              </>
            )}
            {s.rirAvg !== null && <Fact label="Cerca del fallo" value={`RIR ${fmt(s.rirAvg)}`} />}
            <Fact
              label="Recuperación"
              value={`${REC_LABEL[rec]}${s.lastDate ? ` · ${agoText(diffDays(s.lastDate, today))}` : ''}`}
            />
          </dl>
        </>
      )}
      <MuscleExercises key={`e-${s.muscle}`} muscle={s.muscle} allSets={allSets} onOpen={openExercise} />
      {tip && (
        <div>
          <h3 className="metric-label">{tip.science ? 'Qué dice la ciencia' : 'Qué lo trabaja'}</h3>
          <p className="mt-1 text-sm leading-relaxed">
            {tip.text}
            {tip.plan && !program.builder && ` ${tip.plan}`}
          </p>
        </div>
      )}
    </div>
  );
}

const FEW = 6;

/** Todo lo que has hecho para un músculo; si aún no hay nada, lo que trae tu plan. */
function MuscleExercises({
  muscle,
  allSets,
  onOpen,
}: {
  muscle: string;
  allSets: SetLog[];
  onOpen: (id: string) => void;
}) {
  const { list, missing, exercises, today } = useExercises(allSets);
  const [all, setAll] = useState(false);
  const w = (id: string) => exercises[id].muscles[muscle] ?? 0;
  const mine = list
    .filter((x) => w(x.id) > 0)
    .sort((a, b) => w(b.id) - w(a.id) || b.days.length - a.days.length);
  const plan = missing.filter((x) => x.planned && w(x.id) >= 1);
  if (!mine.length && !plan.length) return null;
  return (
    <div>
      {mine.length > 0 && (
        <>
          <h3 className="metric-label">Tus ejercicios</h3>
          <ul className="group-rows -mx-4 mt-1">
            {(all ? mine : mine.slice(0, FEW)).map((x, i) => (
              <li key={x.id}>
                <ExerciseRow
                  row={x}
                  ex={exercises[x.id]}
                  today={today}
                  i={i}
                  note={w(x.id) < 1 ? 'de apoyo' : undefined}
                  onOpen={() => onOpen(x.id)}
                />
              </li>
            ))}
          </ul>
          {mine.length > FEW && !all && (
            <button className="btn-ghost mt-2 w-full" onClick={() => setAll(true)}>
              Ver los {mine.length}
            </button>
          )}
        </>
      )}
      {plan.length > 0 && (
        <p className={`text-sm leading-relaxed text-muted ${mine.length ? 'mt-3' : ''}`}>
          <b className="font-semibold text-fg">En tu plan, sin series aún:</b>{' '}
          {plan.map((x) => exercises[x.id].name).join(', ')}.
        </p>
      )}
    </div>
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
  const planned = plannedIds(program);
  const armExercises = Object.values(program.exercises).filter(
    (e) =>
      (planned.has(e.id) || data.allSets.some((s) => s.exerciseId === e.id && isReal(s))) &&
      ((e.muscles.biceps ?? 0) >= 1 || (e.muscles.triceps ?? 0) >= 1),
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
          {!program.builder && <p className="metric-label">Tu objetivo</p>}
          <h2 className="h2">{program.builder ? 'Brazos' : 'Brazos más grandes'}</h2>
        </div>
        <Info>
          <p>
            {program.builder
              ? 'Cuenta el trabajo directo de bíceps y tríceps y la mitad de lo que suman los básicos: remo y jalón al bíceps; press y fondos al tríceps.'
              : 'Tu programa trae trabajo directo de bíceps y tríceps los 3 días (A, B y C), con ejercicios que los cargan estirados y cerca del fallo (RIR 3 al reentrar, luego RIR 1). Los básicos suman como apoyo: dominada, remo y jalón al bíceps; press y fondos al tríceps.'}
          </p>
          <p>Detalle y fuentes en Guía → La ciencia aplicada a ti.</p>
        </Info>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {(['biceps', 'triceps'] as const).map((m) => {
          const s = stats.get(m)!;
          return (
            <div key={m} className="rounded-2xl bg-surface p-3">
              <p className="metric-label">{MUSCLE_NAMES[m]}</p>
              <p className="num mt-1 text-[32px] font-light leading-none tracking-tight">
                <Num>{fmt(s.usual.avg)}</Num>
              </p>
              <p className="mt-1 text-sm text-muted">series por semana</p>
              <p className="num mt-2 text-sm text-muted">
                Plan: {fmt(plan[m].total[0])}-{fmt(plan[m].total[1])}, {plan[m].direct.join('-')} directas
              </p>
            </div>
          );
        })}
      </div>

      <div>
        <h3 className="metric-label">Ejercicios de brazo del plan</h3>
        <ul className="mt-1 divide-y divide-line text-sm">
          {armExercises.map((e) => {
            const l = last(e.id);
            return (
              <li key={e.id}>
                <Link to={`/guia/ejercicios/${e.id}`} className="flex items-center gap-2 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{e.name}</span>
                    <span className="num block text-xs text-muted">
                      {(e.muscles.biceps ?? 0) >= 1 ? 'Bíceps' : 'Tríceps'}
                      {l ? ` · última: ${setText(l, e)} (${formatDate(l.date)})` : ' · aún sin registrar'}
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
          <h3 className="metric-label">Medida del brazo</h3>
          <button className="btn-ghost btn-sm" onClick={() => setMeasure(true)}>
            <Icon name="ruler" size={16} /> Medir
          </button>
        </div>
        {lastArm ? (
          <>
            <p className="num">
              <span className="text-[24px] font-light">{fmtKg(lastArm.armCm!)} cm</span>{' '}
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
