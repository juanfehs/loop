import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useCycle1, useProgram, useToday } from '../../app/context';
import { keyLifts, plannedIds } from '../../builder/routine';
import type { SetLog } from '../../data/db';
import type { Exercise } from '../../data/programSchema';
import { C1, cycleOf, isReal, sourceOf, SOURCE_LABEL } from '../../data/sources';
import { withSinEquipo } from '../../data/sinEquipo';
import { diffDays, fmtKg, formatDate, formatDayMonth, type DayKey } from '../../domain/dates';
import {
  byState,
  countStates,
  exerciseProgress,
  type ExerciseProgress,
  type ExerciseState,
  type Metric,
} from '../../domain/exercises';
import { exerciseImpact } from '../../domain/exerciseImpact';
import { norm } from '../../domain/estimate';
import { MUSCLE_NAMES, MUSCLES } from '../../domain/training';
import { Num } from '../../ui/Num';
import { ImpactFold } from '../../ui/Impact';
import { Sparkline } from '../../ui/Sparkline';
import { Delta, TrendPlot } from '../../ui/Trend';
import { Empty, Icon, Info, Sheet } from '../../ui/ui';
import { secondsText } from '../entreno/planned';
import { useSheets } from './sheets';

const METRIC: Record<Metric, { label: string; unit: string; digits: number }> = {
  '1rm': { label: '1RM estimado', unit: 'kg', digits: 1 },
  carga: { label: 'Carga máxima del día', unit: 'kg', digits: 1 },
  reps: { label: 'Repeticiones, mejor serie', unit: 'reps', digits: 0 },
  tiempo: { label: 'Tiempo, mejor serie', unit: 's', digits: 0 },
  distancia: { label: 'Distancia, mejor serie', unit: 'm', digits: 0 },
};

const GROUPS: [ExerciseState, string][] = [
  ['sube', 'Suben'],
  ['igual', 'Sin cambio claro'],
  ['baja', 'Bajan'],
  ['pocos', 'Pocos entrenos todavía'],
];

export type Row = ExerciseProgress<SetLog>;
type Names = Record<string, Exercise>;

export const agoText = (d: number) => (d <= 0 ? 'hoy' : d === 1 ? 'ayer' : `hace ${d} días`);

/** "82.5 kg × 5", "+20 kg × 5", "12 reps" o "30 s". */
export function setText(s: SetLog, ex?: Exercise) {
  const kg = s.kg ? `${ex?.bodyweightLoad ? '+' : ''}${fmtKg(s.kg)} kg` : '';
  if (s.seconds) return [kg, secondsText(s.seconds)].filter(Boolean).join(' · ');
  if (s.meters) return [kg, `${s.meters} m`].filter(Boolean).join(' · ');
  if (!s.reps) return kg || 'sin números';
  return kg ? `${kg} × ${s.reps}` : `${s.reps} reps`;
}

/** La serie que mejor cuenta un día: la de más 1RM estimado; sin él, la de más carga o repeticiones. */
export function bestSet(sets: SetLog[]) {
  const rank = (s: SetLog) => [s.e1rm ?? 0, s.kg ?? 0, s.reps ?? 0, s.seconds ?? 0, s.meters ?? 0];
  return sets.reduce((a, b) => {
    const [x, y] = [rank(a), rank(b)];
    const i = x.findIndex((v, k) => v !== y[k]);
    return i >= 0 && y[i] > x[i] ? b : a;
  });
}

/** Un día entero en una línea: "82.5 kg × 5, 5, 4 · 80 kg × 8". */
export function dayText(sets: SetLog[], ex?: Exercise) {
  const out: { kg: number; reps: (number | string)[] }[] = [];
  if (sets.some((s) => !s.reps)) return sets.map((s) => setText(s, ex)).join(' · ');
  for (const s of [...sets].sort((a, b) => a.ts - b.ts)) {
    const last = out[out.length - 1];
    if (last && last.kg === (s.kg ?? 0)) last.reps.push(s.reps!);
    else out.push({ kg: s.kg ?? 0, reps: [s.reps!] });
  }
  return out
    .map((g) =>
      g.kg
        ? `${ex?.bodyweightLoad ? '+' : ''}${fmtKg(g.kg)} kg × ${g.reps.join(', ')}`
        : `${g.reps.join(', ')} reps`,
    )
    .join(' · ');
}

/** El progreso de todo lo que has hecho, y lo que tu plan trae y aún no registras. Solo series reales. */
export function useExercises(allSets: SetLog[]) {
  const program = useProgram();
  const c1 = useCycle1();
  const today = useToday();
  return useMemo(() => {
    const exercises: Names = withSinEquipo(c1?.program.exercises ?? program.exercises);
    const list: Row[] = exerciseProgress(
      allSets.filter((s) => isReal(s)),
      exercises,
      today,
    )
      .filter((x) => exercises[x.id])
      .sort(byState);
    const done = new Set(list.map((x) => x.id));
    // Lo estimado del ciclo 1 se nombra como lo que es, y no entra en ninguna cuenta.
    const guess = new Map<string, SetLog>();
    for (const s of allSets)
      if (!isReal(s) && !done.has(s.exerciseId) && cycleOf(s) === C1) {
        const old = guess.get(s.exerciseId);
        if (!old || s.date > old.date || (s.date === old.date && bestSet([old, s]) === s))
          guess.set(s.exerciseId, s);
      }
    const planned = plannedIds(program);
    const missing = [...new Set([...planned, ...guess.keys()])]
      .filter((id) => !done.has(id) && exercises[id])
      .map((id) => ({ id, planned: planned.has(id), guess: guess.get(id) }))
      .sort((a, b) => exercises[a.id].name.localeCompare(exercises[b.id].name, 'es'));
    return { list, missing, exercises, today, leads: keyLifts(program).map((e) => e.id) };
  }, [allSets, c1, program, today]);
}

/** Una línea por ejercicio: qué hiciste, cómo va y dónde está. */
export function ExerciseRow({
  row,
  ex,
  today,
  i,
  note,
  onOpen,
  to,
}: {
  row: Row;
  ex: Exercise;
  today: DayKey;
  /** Su lugar en la lista, para que entre después que las de arriba. */
  i: number;
  note?: string;
  onOpen?: () => void;
  to?: string;
}) {
  const { unit, digits } = METRIC[row.metric];
  const fmt = (v: number) => fmtKg(v, digits);
  const clear = row.state === 'sube' || row.state === 'baja';
  const last = row.days[row.days.length - 1];
  const pts = row.points.slice(-12).map((p) => p.v);
  const body = (
    <>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-[17px] leading-snug">{ex.name}</span>{' '}
        <span className="num block truncate text-sm text-muted">
          {setText(bestSet(last.sets), ex)} · {note ?? agoText(diffDays(row.lastDate, today))}
        </span>
      </span>
      {pts.length > 1 && (
        <span aria-hidden className="shrink-0">
          <Sparkline values={pts} label="" width={56} height={28} i={i} />
        </span>
      )}{' '}
      <span className="num w-[76px] shrink-0 whitespace-nowrap text-right">
        <span className="block text-[20px] font-light leading-tight tracking-tight">
          {row.value === null ? '–' : fmt(row.value)}{' '}
          <span className="text-xs tracking-normal text-muted">{unit}</span>
        </span>{' '}
        {row.delta !== null && row.state !== 'pocos' && fmt(Math.abs(row.delta)) !== fmt(0) && (
          <span
            className={`block text-sm font-semibold ${
              clear ? (row.state === 'sube' ? 'text-ok' : 'text-warn') : 'text-muted'
            }`}
          >
            <span aria-hidden>{row.delta > 0 ? '▲ ' : '▼ '}</span>
            <span className="sr-only">{row.delta > 0 ? 'Más: ' : 'Menos: '}</span>
            {fmt(Math.abs(row.delta))}
          </span>
        )}
      </span>
    </>
  );
  const cls = 'rise flex min-h-[64px] w-full items-center gap-3 px-4 py-2.5 text-left';
  const style = { ['--i' as string]: i };
  return to ? (
    <Link to={to} state={{ sheet: true }} className={cls} style={style}>
      {body}
    </Link>
  ) : (
    <button className={cls} style={style} onClick={onOpen}>
      {body}
    </button>
  );
}

/** Cuántos suben, dicho en grande, y el resto en una línea. */
function Headline({ list, right }: { list: Row[]; right?: ReactNode }) {
  const n = countStates(list);
  const rated = list.length - n.pocos;
  const rest = [
    n.igual && `${n.igual} sin cambio claro`,
    n.baja && (n.baja === 1 ? '1 baja' : `${n.baja} bajan`),
    n.pocos && `${n.pocos} con pocos entrenos`,
  ].filter(Boolean);
  return (
    <div className="flex items-start justify-between gap-3">
      <div>
        <p className="num text-[40px] font-light leading-none tracking-tight">
          <Num>{String(rated ? n.sube : list.length)}</Num>{' '}
          <span className="text-[17px] tracking-normal text-muted">
            {rated
              ? `de ${rated} ${n.sube === 1 ? 'sube' : 'suben'}`
              : list.length === 1
                ? 'ejercicio con series'
                : 'ejercicios con series'}
          </span>
        </p>
        <p className="mt-1.5 text-sm text-muted">
          {rated ? rest.join(' · ') || 'Todo va para arriba' : 'Con 4 entrenos de cada uno verás si sube.'}
        </p>
      </div>
      {right}
    </div>
  );
}

/** En el resumen de Progreso: cuántos ejercicios suben y los más importantes. */
export function ExerciseGlance({ allSets }: { allSets: SetLog[] }) {
  const { list, exercises, today, leads } = useExercises(allSets);
  if (!list.some((x) => x.points.length > 1))
    return (
      <p className="card text-muted">
        Con dos entrenos del mismo ejercicio verás aquí cómo cambia tu fuerza.
      </p>
    );
  const rank = (x: Row) => (leads.includes(x.id) ? 0 : 1);
  const top = [...list]
    .filter((x) => x.points.length > 1)
    .sort((a, b) => rank(a) - rank(b) || b.days.length - a.days.length)
    .slice(0, 4);
  return (
    <section className="card !px-0 !pb-1" aria-label="Tus ejercicios">
      <div className="px-4">
        <h2 className="metric-label mb-2">Tus ejercicios</h2>
        <Headline list={list} />
      </div>
      <ul className="group-rows mt-2">
        {top.map((x, i) => (
          <li key={x.id}>
            <ExerciseRow
              row={x}
              ex={exercises[x.id]}
              today={today}
              i={i}
              to={`/progreso?tab=ejercicios&e=${x.id}`}
            />
          </li>
        ))}
      </ul>
      <Link
        to="/progreso?tab=ejercicios"
        className="flex min-h-[48px] items-center gap-1 border-t border-line px-4 text-sm font-semibold text-accent-text"
      >
        {list.length === 1 ? 'Ver el ejercicio' : `Ver los ${list.length} ejercicios`}
        <Icon name="next" size={16} />
      </Link>
    </section>
  );
}

/** Progreso → Ejercicios: todos, juntos por cómo van. */
export function Ejercicios({ allSets }: { allSets: SetLog[] }) {
  const { list, missing, exercises, today } = useExercises(allSets);
  const { openExercise } = useSheets();
  const [q, setQ] = useState('');
  const [muscle, setMuscle] = useState<string | null>(null);
  const [all, setAll] = useState(!list.some((x) => x.days.length > 1));
  const nq = norm(q.trim());
  const fits = (id: string) =>
    (!nq || norm(exercises[id].name).includes(nq)) && (!muscle || (exercises[id].muscles[muscle] ?? 0) >= 1);
  const seen = list.filter((x) => fits(x.id));
  const rest = missing.filter((x) => fits(x.id));
  const muscles = MUSCLES.filter((m) =>
    [...list, ...missing].some((x) => (exercises[x.id].muscles[m] ?? 0) >= 1),
  );
  let i = 0;
  return (
    <>
      {list.length > 0 ? (
        <section className="card" aria-label="Cómo van">
          <Headline
            list={list}
            right={
              <span className="-mr-2 -mt-2">
                <Info>
                  <p>
                    Cada ejercicio se sigue con una medida. Con peso, el <b>1RM estimado</b> de tu mejor serie
                    del día: carga × (1 + (repeticiones + RIR) / 30), hasta 12 repeticiones. Con más
                    repeticiones, la carga. Sin peso, las repeticiones o el tiempo.
                  </p>
                  <p>
                    <b>Sube</b> o <b>baja</b> cuando la tendencia de los últimos 6 meses es más grande que lo
                    que varías de un día a otro. Hacen falta 4 entrenos. El número junto a la flecha es lo de
                    ahora contra lo primero de esos meses. Si el plan cambió las repeticiones, no se comparan.
                  </p>
                  <p>Solo cuentan tus series reales, nunca lo estimado del ciclo 1.</p>
                </Info>
              </span>
            }
          />
        </section>
      ) : (
        <Empty>Aún no hay series tuyas. Esta lista se llena con tu primer entreno.</Empty>
      )}
      <div className="space-y-3">
        <label className="block">
          <span className="sr-only">Buscar ejercicio</span>
          <input
            className="field"
            type="search"
            placeholder="Buscar ejercicio"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <div
          className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4"
          role="group"
          aria-label="Filtrar por músculo"
        >
          {[null, ...muscles].map((m) => (
            <button
              key={m ?? 'todos'}
              className="chip shrink-0"
              aria-pressed={muscle === m}
              onClick={() => setMuscle(m)}
            >
              {m ? MUSCLE_NAMES[m] : 'Todos'}
            </button>
          ))}
        </div>
      </div>
      {GROUPS.map(([state, title]) => {
        const rows = seen.filter((x) => x.state === state);
        return (
          rows.length > 0 && (
            <section key={state} aria-label={title}>
              <h2 className="metric-label mb-2 flex justify-between px-1">
                {title} <span className="num">{rows.length}</span>
              </h2>
              <ul className="group-list">
                {rows.map((x) => (
                  <li key={x.id}>
                    <ExerciseRow
                      row={x}
                      ex={exercises[x.id]}
                      today={today}
                      i={i++}
                      onOpen={() => openExercise(x.id)}
                    />
                  </li>
                ))}
              </ul>
            </section>
          )
        );
      })}
      {seen.length === 0 && rest.length === 0 && <Empty>Ningún ejercicio con ese filtro.</Empty>}
      {rest.length > 0 && (
        <section aria-label="Aún sin series tuyas">
          <h2>
            <button
              className="metric-label flex min-h-[44px] w-full items-center justify-between px-1 text-left"
              aria-expanded={all}
              onClick={() => setAll(!all)}
            >
              Aún sin series tuyas
              <span className="num flex items-center gap-1">
                {rest.length}
                <Icon name="next" size={16} className={`transition-transform ${all ? 'rotate-90' : ''}`} />
              </span>
            </button>
          </h2>
          {all && (
            <ul className="group-list">
              {rest.map((x, k) => (
                <li key={x.id}>
                  <Link
                    to={`/guia/ejercicios/${x.id}`}
                    className="rise flex min-h-[56px] items-center gap-3 px-4 py-2.5"
                    style={{ ['--i' as string]: k }}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{exercises[x.id].name}</span>{' '}
                      <span className="num block truncate text-sm text-muted">
                        {x.guess ? `Ciclo 1, estimado: ${setText(x.guess, exercises[x.id])}` : 'En tu plan'}
                      </span>
                    </span>
                    <Icon name="next" size={18} className="shrink-0 text-muted" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  );
}

/** La ficha de un ejercicio, sobre lo que estuvieras mirando. */
export function ExerciseSheet({ allSets }: { allSets: SetLog[] }) {
  const { exercise, close } = useSheets();
  const { list, exercises, today } = useExercises(allSets);
  const row = list.find((x) => x.id === exercise);
  return (
    <Sheet open={!!row} onClose={close} title={row ? exercises[row.id].name : ''}>
      {row && <ExerciseCard key={row.id} row={row} ex={exercises[row.id]} today={today} />}
    </Sheet>
  );
}

const SHOWN = 24;

function ExerciseCard({ row, ex, today }: { row: Row; ex: Exercise; today: DayKey }) {
  const program = useProgram();
  const [sel, setSel] = useState<number | null>(null);
  const [more, setMore] = useState(false);
  const { label, unit, digits } = METRIC[row.metric];
  const fmt = (v: number) => fmtKg(v, digits);
  const pts = row.points.slice(-SHOWN);
  const slots = pts.map((p) => ({ from: p.date, v: p.v }));
  const picked = sel === null ? null : pts[sel];
  const days = [...row.days].reverse();
  const every = Math.max(1, Math.ceil(slots.length / 4));
  return (
    <div className="space-y-5">
      <div aria-live="polite">
        <p className="metric-label">{label}</p>
        <p className="num mt-1.5 text-[52px] font-light leading-none tracking-tight">
          <Num>{picked ? fmt(picked.v) : row.value === null ? '–' : fmt(row.value)}</Num>{' '}
          <span className="text-[17px] tracking-normal text-muted">{unit}</span>
        </p>
        <p className="num mt-2 min-h-[22px] text-sm text-muted">
          {picked ? (
            `${formatDate(picked.date)} · ${dayText(row.days.find((d) => d.date === picked.date)!.sets, ex)}`
          ) : row.delta !== null && row.since ? (
            <Delta
              v={row.delta}
              fmt={(v) => `${fmt(v)} ${unit}`}
              good={row.state === 'sube' || row.state === 'baja' ? 'sube' : undefined}
              than={`que el ${formatDayMonth(row.since)}`}
            />
          ) : (
            `Último entreno: ${agoText(diffDays(row.lastDate, today))}`
          )}
        </p>
      </div>
      {pts.length > 1 ? (
        <TrendPlot
          slots={slots}
          kind="line"
          fmt={(v) => `${fmt(v)} ${unit}`}
          name={`${ex.name}: ${label.toLowerCase()} por entreno`}
          slotName={(s) => formatDate(s.from)}
          axisName={(s, i) => (i % every === 0 ? formatDayMonth(s.from) : null)}
          selected={sel}
          onSelect={setSel}
        />
      ) : (
        <Empty>Con otro entreno verás aquí la línea.</Empty>
      )}
      <dl>
        {row.best && (
          <Fact
            label="Mejor marca"
            value={`${fmt(row.best.v)} ${unit} · ${formatDate(row.best.date)}`}
            mark={row.record}
          />
        )}
        <Fact label="Entrenos" value={String(row.days.length)} />
        <Fact label="Última vez" value={agoText(diffDays(row.lastDate, today))} />
      </dl>
      <ImpactFold impact={exerciseImpact(ex)} />
      <div>
        <h3 className="metric-label">Entreno por entreno</h3>
        <ul className="mt-1 divide-y divide-line">
          {(more ? days : days.slice(0, 6)).map((d) => (
            <li key={d.date} className="num flex items-baseline justify-between gap-4 py-2.5 text-sm">
              <span className="shrink-0 text-muted">
                {formatDate(d.date)}
                {sourceOf(d.sets[0]) !== 'registrado' && ` · ${SOURCE_LABEL[sourceOf(d.sets[0])]}`}
              </span>
              <span className="text-right">{dayText(d.sets, ex)}</span>
            </li>
          ))}
        </ul>
        {days.length > 6 && !more && (
          <button className="btn-ghost mt-2 w-full" onClick={() => setMore(true)}>
            Ver los {days.length}
          </button>
        )}
      </div>
      {withSinEquipo(program.exercises)[row.id] && (
        <Link to={`/guia/ejercicios/${row.id}`} className="btn-ghost w-full">
          Técnica y video
        </Link>
      )}
    </div>
  );
}

export function Fact({ label, value, mark }: { label: string; value: string; mark?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-line py-2.5">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="num text-right">
        {mark && <span className="mr-2 text-sm font-semibold text-ok">Récord</span>}
        {value}
      </dd>
    </div>
  );
}
