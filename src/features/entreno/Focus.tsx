import { useProgram } from '../../app/context';
import { onBar } from '../../builder/routine';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { usePlateSetup } from '../../app/context';
import { db, type SetLog } from '../../data/db';
import { isReal } from '../../data/sources';
import { formatDayMonth } from '../../domain/dates';
import { takesBackpack } from '../../data/sinEquipo';
import type { Exercise, Program } from '../../data/programSchema';
import { noteText, rirText, supersetOf, type EffectiveRow } from '../../domain/program';
import { ChipScale, Icon, Sheet, range } from '../../ui/ui';
import { bestOfLast, loadLabel, pendingFrom, setText, takesKg, type Planned, type Slot } from './planned';
import type { NextLoad } from '../../domain/nextSet';
import { LbHint, NextLoadCard, Ramp } from './SetParts';
import { fmtClock, type useRestTimer } from './timer';

type LogFn = (
  row: EffectiveRow,
  setIndex: number,
  v: Planned & { broken?: boolean },
  o?: { existing?: SetLog; keepExisting?: boolean },
) => Promise<void>;

const SIZE = 228;
const STROKE = 7;
const R = (SIZE - STROKE) / 2;
const C = 2 * Math.PI * R;

/**
 * El entreno, una serie a la vez: el ejercicio, la carga y "Hecho". Después, el mismo anillo es el
 * descanso. La lista completa queda a un toque.
 */
export function FocusView(props: {
  title: string;
  sessionId: number;
  warm: Program['warmups']['A'];
  warmupDone: string[];
  onWarm: (step: string) => void;
  rows: EffectiveRow[];
  slots: Slot[];
  sets: SetLog[];
  loaded: boolean;
  exerciseOf: (row: EffectiveRow) => Exercise;
  planned: (row: EffectiveRow, setIndex: number) => Planned;
  /** La carga que elegiste para una serie que viene, y la propuesta si la anterior se apartó del plan. */
  chosen: (s: Slot) => number | undefined;
  onChoose: (s: Slot, kg: number) => void;
  proposalFor: (s: Slot) => NextLoad | null;
  warningsOf: (row: EffectiveRow) => string[];
  notice?: string;
  rampSteps: { pct: number; reps: number | string; label?: string }[];
  barKg: number;
  cooldown: ReactNode;
  timer: ReturnType<typeof useRestTimer>;
  log: LogFn;
  onEdit: (row: number, set: number) => void;
  onExtra: (row: number) => void;
  onSubstitute: (row: number) => void;
  onPlates: (kg: number) => void;
  onPresets: () => void;
  onList: () => void;
  onPause: () => void;
  onFinish: () => void;
}) {
  const { rows, slots, sets, timer } = props;
  const [warmed, setWarmed] = useState(false);
  const [cursor, setCursor] = useState<number | null>(null);
  const [more, setMore] = useState(false);

  const setOf = (s: Slot) => sets.find((x) => x.rowIndex === s.rowIndex && x.setIndex === s.setIndex);
  const done = (s: Slot) => !!setOf(s);
  const last = [...sets].sort((a, b) => b.ts - a.ts)[0];
  const lastAt = last
    ? slots.findIndex((s) => s.rowIndex === last.rowIndex && s.setIndex === last.setIndex)
    : -1;
  const cur = pendingFrom(slots, done, cursor ?? Math.max(0, lastAt));

  const order = [...new Set(slots.map((s) => s.rowIndex))];
  const open = order.filter((ri) => slots.some((s) => s.rowIndex === ri && !done(s)));
  const go = (step: 1 | -1) => {
    if (!cur || open.length < 2) return;
    const at = open.indexOf(cur.rowIndex);
    const ri = open[(at + step + open.length) % open.length];
    setCursor(slots.findIndex((s) => s.rowIndex === ri && !done(s)));
  };

  if (!props.loaded) return null;

  const resting = !!timer.timer && timer.remaining > 0;
  const nDone = slots.filter(done).length;
  const header = (
    <header className="mx-auto max-w-xl px-4 pt-2">
      <div className="flex items-center justify-between">
        <button className="btn-icon" onClick={props.onPause} aria-label="Pausar sesión">
          <Icon name="pause" size={18} />
        </button>
        <p className="num text-muted">
          {props.title} · {nDone}/{slots.length} series
        </p>
        <button className="btn-ghost btn-sm" onClick={props.onList}>
          Lista
        </button>
      </div>
      <span className="meter mt-2" aria-hidden>
        <span style={{ width: `${slots.length ? (nDone / slots.length) * 100 : 0}%` }} />
      </span>
    </header>
  );

  if (!sets.length && !warmed && !resting)
    return (
      <>
        {header}
        <Body
          foot={
            <button className="btn-main" onClick={() => setWarmed(true)}>
              Empezar las series
            </button>
          }
        >
          <h1 className="h1">{props.warm.name}</h1>
          <p className="mt-1 text-muted">{props.warm.durationMin} minutos</p>
          {props.notice && <p className="mt-3 text-warn">{props.notice}</p>}
          <ul className="mt-5 divide-y divide-line border-y border-line">
            {props.warm.steps.map((st) => {
              const on = props.warmupDone.includes(st);
              return (
                <li key={st}>
                  <button
                    className="flex min-h-[56px] w-full items-center gap-3 py-2 text-left text-[17px]"
                    aria-pressed={on}
                    onClick={() => props.onWarm(st)}
                  >
                    <span className={`flex-1 ${on ? 'text-muted' : ''}`}>{st}</span>
                    {on && <Icon name="check" size={20} className="text-ok" />}
                  </button>
                </li>
              );
            })}
          </ul>
        </Body>
      </>
    );

  if (!cur)
    return (
      <>
        {header}
        <Body
          foot={
            <>
              <button className="btn-main" onClick={props.onFinish}>
                Terminar sesión
              </button>
              {last && (
                <button
                  className="text-link w-full justify-center"
                  onClick={() => props.onEdit(last.rowIndex, last.setIndex)}
                >
                  Corregir la última serie
                </button>
              )}
            </>
          }
        >
          <h1 className="h1">Hiciste las {slots.length} series</h1>
          <p className="mt-3 text-[17px] leading-relaxed text-muted">{props.cooldown}</p>
        </Body>
      </>
    );

  const row = rows[cur.rowIndex];
  const ex = props.exerciseOf(row);
  const ofRow = slots.filter((s) => s.rowIndex === cur.rowIndex);
  const proposal = props.proposalFor(cur);

  if (resting)
    return (
      <>
        {header}
        <Rest
          key={last ? `${last.rowIndex}-${last.setIndex}` : 'manual'}
          timer={timer}
          last={last}
          lastName={last && props.exerciseOf(rows[last.rowIndex]).name}
          onRir={(rir) =>
            last &&
            void props.log(
              rows[last.rowIndex],
              last.setIndex,
              {
                reps: last.reps ?? undefined,
                kg: last.kg,
                rir,
                seconds: last.seconds ?? undefined,
                meters: last.meters ?? undefined,
                broken: last.broken,
              },
              { existing: last },
            )
          }
          onEdit={() => last && props.onEdit(last.rowIndex, last.setIndex)}
          // En una superserie sigue otro ejercicio: la propuesta espera a que le toque.
          proposal={proposal && last?.exerciseId === ex.id ? proposal : null}
          using={!!proposal && props.chosen(cur) === proposal.kg}
          onPick={(kg) => props.onChoose(cur, kg)}
        />
      </>
    );

  return (
    <>
      {header}
      <SetView
        // Con otra serie (o una sustitución) los números empiezan de nuevo.
        key={`${cur.rowIndex}-${cur.setIndex}-${ex.id}`}
        sessionId={props.sessionId}
        row={row}
        ex={ex}
        slot={cur}
        position={`Ejercicio ${order.indexOf(cur.rowIndex) + 1} de ${order.length}`}
        doneFlags={ofRow.map(done)}
        currentAt={ofRow.indexOf(cur)}
        planned={props.planned(row, cur.setIndex)}
        lastKg={
          sets
            .filter((x) => x.rowIndex === cur.rowIndex && x.exerciseId === ex.id)
            .sort((a, b) => b.ts - a.ts)[0]?.kg
        }
        chosenKg={props.chosen(cur)}
        proposal={proposal}
        warnings={props.warningsOf(row)}
        canMove={open.length > 1}
        onMove={go}
        onMore={() => setMore(true)}
        onDone={async (v) => {
          await props.log(row, cur.setIndex, v, { keepExisting: true });
          setCursor(null);
        }}
      />
      <MoreSheet
        open={more}
        onClose={() => setMore(false)}
        row={row}
        ex={ex}
        planned={props.planned(row, cur.setIndex)}
        rampSteps={props.rampSteps}
        barKg={props.barKg}
        onPick={(what) => {
          setMore(false);
          if (what === 'editar') props.onEdit(cur.rowIndex, cur.setIndex);
          else if (what === 'extra') props.onExtra(cur.rowIndex);
          else if (what === 'sustituir') props.onSubstitute(cur.rowIndex);
          else if (what === 'discos') props.onPlates(props.planned(row, cur.setIndex).kg ?? 60);
          else if (what === 'descanso') props.onPresets();
          else props.onFinish();
        }}
      />
    </>
  );
}

/** Contenido centrado y el botón principal abajo, al alcance del pulgar. */
function Body({ children, foot }: { children: ReactNode; foot: ReactNode }) {
  return (
    <main
      className="mx-auto flex max-w-xl flex-col px-4 pt-5"
      style={{ minHeight: 'calc(100dvh - var(--chrome-h) - 64px)' }}
    >
      <div className="flex-1">{children}</div>
      <div className="pb-safe-3">
        <div className="h-4" />
        {foot}
      </div>
    </main>
  );
}

/** Un arco por serie: hechas, la de ahora y las que faltan. */
function SetRing({ flags, at, children }: { flags: boolean[]; at: number; children: ReactNode }) {
  const n = flags.length;
  const gap = n > 1 ? 16 : 0;
  const arc = C / n - gap;
  return (
    <div className="relative mx-auto flex items-center justify-center" style={{ width: SIZE, height: SIZE }}>
      <svg width={SIZE} height={SIZE} className="absolute inset-0 -rotate-90" aria-hidden>
        {flags.map((d, i) => (
          <circle
            key={i}
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={R}
            fill="none"
            stroke={d ? 'rgb(var(--c-data))' : i === at ? 'rgb(var(--c-accent))' : 'var(--line)'}
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeDasharray={`${arc} ${C}`}
            strokeDashoffset={-(i * (arc + gap) + gap / 2)}
          />
        ))}
      </svg>
      <div className="flex flex-col items-center">{children}</div>
    </div>
  );
}

function SetView({
  sessionId,
  row,
  ex,
  slot,
  position,
  doneFlags,
  currentAt,
  planned,
  lastKg,
  chosenKg,
  proposal,
  warnings,
  canMove,
  onMove,
  onMore,
  onDone,
}: {
  sessionId: number;
  row: EffectiveRow;
  ex: Exercise;
  slot: Slot;
  position: string;
  doneFlags: boolean[];
  currentAt: number;
  planned: Planned;
  /** La carga de tu serie anterior en este ejercicio: si la cambiaste, la siguiente parte de ahí. */
  lastKg?: number | null;
  /** La que elegiste durante el descanso. */
  chosenKg?: number;
  proposal: NextLoad | null;
  warnings: string[];
  canMove: boolean;
  onMove: (step: 1 | -1) => void;
  onMore: () => void;
  onDone: (v: Planned) => Promise<void>;
}) {
  // Lo que cambias a mano manda; lo demás sigue al plan aunque la última carga llegue después.
  const [draft, setDraft] = useState<Planned>({});
  const [saving, setSaving] = useState(false);
  const ps = usePlateSetup();
  const startKg = chosenKg ?? lastKg;
  const v: Planned = { ...planned, ...(startKg != null ? { kg: startKg } : {}), ...draft };
  const timed = row.durationMin !== undefined;
  const distance = row.distanceMin !== undefined;
  const hasKg = takesKg(row);
  const backpack = takesBackpack(row.exercise);
  const side = row.perSide ? ' por lado' : '';
  // Un cardio se cuenta en minutos; una plancha, en segundos.
  const long = timed && (row.durationMin ?? 0) >= 120;
  const amount = timed
    ? long
      ? { n: Math.round((v.seconds ?? 0) / 60), unit: `minutos${side}` }
      : { n: v.seconds ?? 0, unit: `segundos${side}` }
    : distance
      ? { n: v.meters ?? 0, unit: `metros${side}` }
      : { n: v.reps ?? 0, unit: `${v.reps === 1 ? 'repetición' : 'repeticiones'}${side}` };
  const bigKg = hasKg && v.kg !== null && v.kg !== undefined && v.kg > 0;
  const set = (patch: Planned) => setDraft((d) => ({ ...d, ...patch }));
  const step = (n: number, by: number) => Math.max(0, Math.round((n + by) * 100) / 100);
  const target = [
    planned.repsLabel && !timed && !distance ? `Plan: ${planned.repsLabel} rep` : null,
    planned.kg != null && (planned.kg > 0 || hasKg) ? loadLabel(row, planned.kg) : null,
    rirText(row),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Body
      foot={
        <>
          <button
            className="btn-main"
            disabled={saving}
            onClick={async () => {
              setSaving(true);
              try {
                await onDone(v);
              } finally {
                setSaving(false);
              }
            }}
          >
            Hecho
          </button>
          <button className="text-link w-full justify-center" onClick={onMore}>
            Más opciones
          </button>
        </>
      }
    >
      <div className="flex items-center">
        {canMove && (
          <button
            className="-ml-3 flex h-11 w-11 items-center justify-center text-muted"
            aria-label="Ejercicio anterior"
            onClick={() => onMove(-1)}
          >
            <Icon name="back" size={20} />
          </button>
        )}
        <p className="flex-1 text-center text-muted">
          {supersetOf(row) && `${supersetOf(row)} · `}
          {position}
        </p>
        {canMove && (
          <button
            className="-mr-3 flex h-11 w-11 items-center justify-center text-muted"
            aria-label="Ejercicio siguiente"
            onClick={() => onMove(1)}
          >
            <Icon name="next" size={20} />
          </button>
        )}
      </div>
      <h1 className="text-center text-[26px] font-semibold leading-tight tracking-tight">{ex.name}</h1>
      <p className="mt-1 text-center text-muted">{target}</p>
      <LastTime exerciseId={ex.id} sessionId={sessionId} />

      <div className="mt-4">
        <SetRing flags={doneFlags} at={currentAt}>
          <span className="big-num" aria-live="polite">
            {bigKg ? v.kg : amount.n}
          </span>
          <span className="mt-2 text-[17px]">
            {bigKg ? `kg${backpack ? ' de mochila' : ''}, ${amount.n} ${amount.unit}` : amount.unit}
          </span>
          <span className="text-muted">
            Serie {slot.setIndex + 1} de {doneFlags.length}
          </span>
        </SetRing>
      </div>
      {ps.unit === 'lb' && bigKg && (
        <LbHint kg={v.kg!} barbell={row.exercise.equipment === 'barra'} onUse={(kg) => set({ kg })} />
      )}

      {proposal && (
        <NextLoadCard
          className="mt-4"
          p={proposal}
          using={v.kg === proposal.kg}
          onPick={(kg) => set({ kg })}
        />
      )}

      <div className="mt-4 divide-y divide-line rounded-[24px] bg-card px-4">
        {hasKg && (
          <Adjust
            label={backpack ? 'Mochila' : row.load.type === 'bw_plus' ? 'Lastre' : 'Carga'}
            value={v.kg === null || v.kg === undefined ? 'sin anotar' : `${v.kg} kg`}
            by={backpack ? 1 : 2.5}
            onStep={(by) => set({ kg: step(v.kg ?? 0, by) })}
          />
        )}
        {timed ? (
          <Adjust
            label={long ? 'Minutos' : 'Segundos'}
            value={`${amount.n} ${long ? 'min' : 's'}`}
            by={long ? 1 : 5}
            onStep={(by) => set({ seconds: step(amount.n, by) * (long ? 60 : 1) })}
          />
        ) : distance ? (
          <Adjust
            label="Metros"
            value={`${amount.n} m`}
            by={5}
            onStep={(by) => set({ meters: step(amount.n, by) })}
          />
        ) : (
          <Adjust
            label="Repeticiones"
            value={String(amount.n)}
            by={1}
            onStep={(by) => set({ reps: step(amount.n, by) })}
          />
        )}
      </div>
      <div className="mt-2 space-y-1 text-center text-[16px]">
        {warnings.map((w) => (
          <p key={w} className="text-warn" role="note">
            {w}
          </p>
        ))}
        {ex.id !== row.exerciseId && <p className="text-muted">Sustituye a {row.exercise.name}</p>}
        <p className="text-muted">{noteText(row, ex)}</p>
      </div>
    </Body>
  );
}

/** Lo que hiciste la última vez en este ejercicio: tu mejor serie de ese día. */
function LastTime({ exerciseId, sessionId }: { exerciseId: string; sessionId: number }) {
  const best = useLiveQuery(async () => {
    const all = await db.sets.where('exerciseId').equals(exerciseId).toArray();
    return bestOfLast(all.filter((s) => isReal(s) && s.sessionId !== sessionId));
  }, [exerciseId, sessionId]);
  if (!best) return null;
  return (
    <p className="num mt-1 text-center text-[16px] text-data">
      La última vez, el {formatDayMonth(best.date)}: {setText(best)}
    </p>
  );
}

function Adjust({
  label,
  value,
  by,
  onStep,
}: {
  label: string;
  value: string;
  by: number;
  onStep: (by: number) => void;
}) {
  return (
    <div className="flex min-h-[64px] items-center gap-2" role="group" aria-label={label}>
      <span className="flex-1 text-[17px]">
        {label} <span className="num text-muted">{value}</span>
      </span>
      <button
        className="btn-ghost h-[52px] w-[60px] text-[24px] font-normal"
        aria-label={`${label} menos ${by}`}
        onClick={() => onStep(-by)}
      >
        −
      </button>
      <button
        className="btn-ghost h-[52px] w-[60px] text-[24px] font-normal"
        aria-label={`${label} más ${by}`}
        onClick={() => onStep(by)}
      >
        +
      </button>
    </div>
  );
}

/** El descanso: el anillo se vacía y, mientras tanto, puedes decir cuántas te quedaban. */
function Rest({
  timer,
  last,
  lastName,
  onRir,
  onEdit,
  proposal,
  using,
  onPick,
}: {
  timer: ReturnType<typeof useRestTimer>;
  /** Sin series todavía (descanso a mano) no hay nada que preguntar. */
  last?: SetLog;
  lastName?: string;
  onRir: (rir: number) => void;
  onEdit: () => void;
  proposal: NextLoad | null;
  using: boolean;
  onPick: (kg: number) => void;
}) {
  // "Empezar ya" queda donde estaba "Hecho": un doble toque no debe saltarse el descanso.
  const shown = useRef(Date.now());
  useEffect(() => {
    shown.current = Date.now();
  }, []);
  const total = (timer.timer?.total ?? 1) * 1000;
  const f = Math.max(0, Math.min(1, timer.remaining / total));
  return (
    <Body
      foot={
        <div className="space-y-2">
          <button
            className="btn-main"
            onClick={() => {
              if (Date.now() - shown.current > 700) timer.skip();
            }}
          >
            Empezar ya
          </button>
          <button className="btn-line" onClick={() => timer.add(30)}>
            Sumar 30 s
          </button>
        </div>
      }
    >
      <h1 className="text-center text-[26px] font-semibold tracking-tight">Descansa</h1>
      <div
        className="relative mx-auto mt-5 flex items-center justify-center"
        style={{ width: SIZE, height: SIZE }}
        role="timer"
        aria-live="off"
      >
        <svg width={SIZE} height={SIZE} className="absolute inset-0 -rotate-90" aria-hidden>
          <circle cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" stroke="var(--line)" strokeWidth={STROKE} />
          <circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={R}
            fill="none"
            stroke="rgb(var(--c-data))"
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - f)}
            style={{ transition: 'stroke-dashoffset 0.25s linear' }}
          />
        </svg>
        <span className="big-num !text-[72px]">{fmtClock(timer.remaining)}</span>
      </div>
      <p className="mt-5 text-center text-[17px] [text-wrap:balance]">
        {timer.timer?.label.replace(/^Ahora:/, 'Sigue:')}
      </p>
      {last && (
        <div className="mt-6 border-t border-line pt-4">
          <p className="mb-2 text-muted">¿Cuántas más podías en {lastName}?</p>
          <ChipScale
            row
            label="RIR"
            value={last.rir}
            onChange={onRir}
            options={[...range(0, 3), { v: 4, t: '4+' }]}
          />
          {proposal && <NextLoadCard className="mt-3" p={proposal} using={using} onPick={onPick} />}
          <button className="text-link" onClick={onEdit}>
            Corregir esa serie
          </button>
        </div>
      )}
    </Body>
  );
}

type MoreAction = 'editar' | 'extra' | 'sustituir' | 'discos' | 'descanso' | 'terminar';

function MoreSheet({
  open,
  onClose,
  row,
  ex,
  planned,
  rampSteps,
  barKg,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  row: EffectiveRow;
  ex: Exercise;
  planned: Planned;
  rampSteps: { pct: number; reps: number | string; label?: string }[];
  barKg: number;
  onPick: (a: MoreAction) => void;
}) {
  const program = useProgram();
  const plates =
    row.load.type === 'kg' || row.load.type === 'test' || (row.load.type === 'auto' && onBar(program, ex));
  const cls = 'flex min-h-[56px] w-full items-center gap-3 text-left text-[17px]';
  const item = (icon: string, label: string, a: MoreAction) => (
    <li>
      <button className={cls} onClick={() => onPick(a)}>
        <Icon name={icon} size={20} className="text-muted" /> {label}
      </button>
    </li>
  );
  return (
    <Sheet open={open} onClose={onClose} title={ex.name}>
      {plates && onBar(program, ex) && (planned.kg ?? 0) > 20 && (
        <div className="mb-2">
          <Ramp topKg={planned.kg!} barKg={barKg} steps={rampSteps} />
        </div>
      )}
      <ul className="divide-y divide-line">
        <li>
          <Link to={`/guia/ejercicios/${ex.id}`} className={cls}>
            <Icon name="book" size={20} className="text-muted" /> Cómo se hace
          </Link>
        </li>
        <li>
          <a href={ex.videoUrl} target="_blank" rel="noopener noreferrer" className={cls}>
            <Icon name="video" size={20} className="text-muted" /> Ver video
          </a>
        </li>
        {item('swap', 'Sustituir ejercicio', 'sustituir')}
        {plates && item('weights', 'Calculadora de discos', 'discos')}
        {item('edit', 'Anotar con detalle', 'editar')}
        {item('plus', 'Serie extra', 'extra')}
        {item('timer', 'Descanso a mano', 'descanso')}
        {item('check', 'Terminar sesión', 'terminar')}
      </ul>
    </Sheet>
  );
}
