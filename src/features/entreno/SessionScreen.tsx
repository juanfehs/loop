import { entryOf, onBar, rowWith, swapOptions } from '../../builder/routine';
import { OwnForm } from '../crear/Propias';
import { OrdenSheet } from '../plan/Orden';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ProgramScope, useLoadAdjustments, usePlateSetup, useProgram, useSettings } from '../../app/context';
import { useClassToday, useTrend } from '../../app/hooks';
import { cardioToday } from '../../domain/doubleDay';
import { db, type Session, type SetLog } from '../../data/db';
import {
  canEditSession,
  finishSession,
  lastLoadFor,
  pauseSession,
  resumeSession,
  saveSet,
  patchSettings,
} from '../../data/repo';
import { addDays, formatDate } from '../../domain/dates';
import {
  displayPrescription,
  effectiveRows,
  executionOrder,
  noteText,
  restOf,
  dayName,
  restSeconds,
  rirText,
  supersetOf,
  type EffectiveRow,
} from '../../domain/program';
import { C2, SE, cycleOf } from '../../data/sources';
import { takesBackpack } from '../../data/sinEquipo';
import { nextSetLoad, type NextLoad } from '../../domain/nextSet';
import { isDeload } from '../../domain/progression';
import { jointWarnings } from '../../domain/readiness';
import { kgToLb, lbToKg, nearestLoadable } from '../../domain/strength';
import { ChipScale, Icon, Sheet, Stepper, range, toast } from '../../ui/ui';
import { fmtClock, unlockAudio, useRestTimer, useWakeLock } from './timer';
import { PlatesSheet } from './Plates';
import { BigRestClock, RestBar, RestPresetsSheet } from './RestClock';
import { Summary } from './Summary';
import { FocusView } from './Focus';
import { loadLabel, pendingFrom, plannedFor, secondsText, type Planned, type Slot } from './planned';
import { dayTemplateOf } from '../../data/programSchema';
import { LbHint, NextLoadCard, Ramp } from './SetParts';
import { DeleteSessionSheet, SessionDetailsCard } from './SessionEdit';
import { say } from '../../i18n/t';

export default function SessionScreen() {
  const { id } = useParams();
  const sid = Number(id);
  const [params] = useSearchParams();
  const session = useLiveQuery(
    async () => (Number.isInteger(sid) ? db.sessions.get(sid) : undefined),
    [sid],
    null as Session | undefined | null,
  );
  if (session === null) return null;
  if (!session)
    return (
      <main className="pt-chrome-4 px-6">
        <h1 className="h1">No encontré esa sesión</h1>
        <p className="mt-2 text-muted">Puede que la hayas borrado.</p>
        <Link to="/" className="btn-ghost mt-4">
          Volver a Hoy
        </Link>
      </main>
    );
  return (
    <ProgramScope cycleId={session.cycleId}>
      {session.status === 'done' && !(params.get('editar') === '1' && canEditSession(session)) ? (
        <Summary session={session} />
      ) : (
        <ActiveSession session={session} edit={session.status === 'done'} />
      )}
    </ProgramScope>
  );
}

/**
 * La sesión en curso. Con edit (sesión terminada) es el mismo formulario sin reloj de descanso:
 * corriges series, agregas extras, cambias la fecha o la borras.
 */
function ActiveSession({ session, edit = false }: { session: Session; edit?: boolean }) {
  const program = useProgram();
  const settings = useSettings();
  const adjs = useLoadAdjustments();
  const nav = useNavigate();
  const saved = useLiveQuery(() => db.sets.where('sessionId').equals(session.id!).toArray(), [session.id]);
  const loaded = saved !== undefined;
  const sets = saved ?? [];
  const checkin = useLiveQuery(() => db.checkins.get(session.date), [session.date]);
  const kickYesterday =
    useLiveQuery(
      () => db.kickboxing.where('date').equals(addDays(session.date, -1)).toArray(),
      [session.date],
    ) ?? [];
  const classToday = useClassToday(session.date);
  const sleepH = useLiveQuery(() => db.dailyLogs.get(session.date), [session.date])?.sleepH;
  const cardio = cardioToday({
    classToday: classToday.going || classToday.logs.length > 0,
    sport: classToday.sport.lower,
    sleepH,
    prescription: program.optional.cardio.prescription,
  });
  const { current: bw } = useTrend(session.date);
  const subs = useMemo(() => session.substitutions ?? {}, [session.substitutions]);
  const rows = useMemo(
    () =>
      effectiveRows(program, session.week, session.day, adjs).map((r) => rowWith(program, r, subs[r.index])),
    [program, session.week, session.day, adjs, subs],
  );
  // Solo la rutina en curso tiene orden propio: un bloque anterior se abre como era.
  const order = cycleOf(session) === C2 ? settings?.order?.[session.day] : undefined;
  const groups = useMemo(() => executionOrder(rows, order), [rows, order]);
  const exIdOf = (r: EffectiveRow) => subs[r.index] ?? r.exerciseId;

  const isC2 = cycleOf(session) === C2;
  const lastLoads =
    useLiveQuery(async () => {
      const out: Record<string, number | undefined> = {};
      for (const r of rows) {
        const id = subs[r.index] ?? r.exerciseId;
        if (r.load.type === 'auto' || id !== r.exerciseId || takesBackpack(r.exercise))
          out[id] = await lastLoadFor(id, isC2 ? session.week : undefined);
      }
      return out;
    }, [rows, subs, isC2, session.week]) ?? {};

  const testRef = useMemo(() => {
    const out: Record<string, number> = {};
    for (const r of effectiveRows(program, 15, session.day, adjs))
      if (r.role === 'top' && r.plannedKg !== undefined) out[r.exerciseId] = r.plannedKg + 2.5;
    return out;
  }, [program, session.day, adjs]);

  const timer = useRestTimer(settings?.sound ?? true);
  const wake = useWakeLock(session.status === 'active');
  const [editing, setEditing] = useState<{ row: number; set: number } | null>(null);
  const [plates, setPlates] = useState<number | null>(null);
  const [subFor, setSubFor] = useState<number | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [bigClock, setBigClock] = useState(false);
  const [presets, setPresets] = useState(false);
  const [ordering, setOrdering] = useState(false);
  const [warmOpen, setWarmOpen] = useState(!(session.warmupDone ?? []).length);
  const [discarding, setDiscarding] = useState(false);
  const elapsed = useElapsed(session);
  const [view, setView] = useView();
  const ps = usePlateSetup();
  /** Cargas elegidas para una serie que viene ("fila-serie"): mandan sobre el plan. */
  const [chosen, setChosen] = useState<Record<string, number>>({});

  const tmpl = dayTemplateOf(program, session.day);
  const warm = program.warmups[tmpl.warmup];
  const knee = (checkin?.answers.knee ?? 0) > 3;
  const back = (checkin?.answers.lowBack ?? 0) > 3;
  const hardSparring = checkin?.answers.hardSparringYesterday || kickYesterday.some((k) => k.hardSparring);
  const allSlots = groups.flatMap((g) => g.slots);
  const setAt = (r: number, s: number) => sets.find((x) => x.rowIndex === r && x.setIndex === s);
  /** Serie más allá de las que pide el plan para ese ejercicio. */
  const isExtra = (r: number, s: number) => s >= (rows[r]?.sets ?? 0);
  const doneCount = sets.filter((x) => !isExtra(x.rowIndex, x.setIndex)).length;
  const extraCount = sets.length - doneCount;
  const seriesText = `${doneCount}/${allSlots.length} series${extraCount ? ` + ${extraCount} extra` : ''}`;
  /** Índices a mostrar de un ejercicio: los del plan y, después, los extra que anotaste. */
  const indicesOf = (ri: number) => [
    ...Array.from({ length: rows[ri].sets }, (_, i) => i),
    ...sets
      .filter((x) => x.rowIndex === ri && isExtra(ri, x.setIndex))
      .map((x) => x.setIndex)
      .sort((a, b) => a - b),
  ];
  const nextExtraIndex = (ri: number) =>
    Math.max(rows[ri].sets - 1, ...sets.filter((x) => x.rowIndex === ri).map((x) => x.setIndex)) + 1;
  /** Última serie anotada de un ejercicio (para pre-llenar una extra). */
  const lastOf = (ri: number) =>
    sets.filter((x) => x.rowIndex === ri).sort((a, b) => b.setIndex - a.setIndex)[0];

  const slotKey = (s: Slot) => `${s.rowIndex}-${s.setIndex}`;
  const choose = (s: Slot, kg: number) => setChosen((c) => ({ ...c, [slotKey(s)]: kg }));
  /** Tu última serie de ese ejercicio en esa línea del plan: la siguiente parte de su carga. */
  const lastIn = (ri: number) =>
    sets.filter((x) => x.rowIndex === ri && x.exerciseId === exIdOf(rows[ri])).sort((a, b) => b.ts - a.ts)[0];

  /** Lo que pide una serie, con la carga que elegiste para ella si la cambiaste. */
  const plannedAt = (row: EffectiveRow, si: number): Planned => {
    const p = plannedFor(row, si, lastLoads, testRef, exIdOf(row));
    const ri = row.index;
    // Si cambiaste la carga de una serie, las que le siguen en esa línea continúan con ella.
    const from = Object.keys(chosen)
      .map((k) => k.split('-').map(Number))
      .filter(([r, s]) => r === ri && s <= si)
      .sort((a, b) => b[1] - a[1])[0]?.[1];
    const kg =
      from === undefined
        ? undefined
        : setAt(ri, from)
          ? lastIn(ri)?.kg
          : chosen[slotKey({ rowIndex: ri, setIndex: from })];
    return kg == null ? p : { ...p, kg };
  };

  /** Si la serie anterior se apartó del plan, con qué carga haría la siguiente (domain/nextSet.ts). */
  const proposalFor = (sl: Slot): NextLoad | null => {
    const row = rows[sl.rowIndex];
    if (edit || setAt(sl.rowIndex, sl.setIndex) || row.load.type === 'test' || takesBackpack(row.exercise))
      return null;
    const exId = exIdOf(row);
    const same = lastIn(sl.rowIndex);
    const top =
      row.role === 'backoff'
        ? sets
            .filter((x) => x.exerciseId === exId && x.role === 'top' && x.rowIndex !== row.index)
            .sort((a, b) => b.ts - a.ts)[0]
        : undefined;
    const last = same ?? top;
    if (!last) return null;
    return nextSetLoad({
      last,
      base: same ? same.kg : plannedFor(row, sl.setIndex, lastLoads, testRef, exId).kg,
      sameRow: !!same,
      canRaise:
        !(isC2 && isDeload(program, session.week)) &&
        // Una sola subida por ejercicio: si hoy ya cambió la carga, no sube más.
        new Set(sets.filter((x) => x.rowIndex === row.index && x.exerciseId === exId).map((x) => x.kg))
          .size <= 1 &&
        !(checkin && checkin.color !== 'verde') &&
        !hardSparring &&
        !jointWarnings(row.exerciseId, knee, back).length,
      fit:
        ps.unit === 'lb' &&
        (program.exercises[exId].equipment === 'barra' || onBar(program, program.exercises[exId]))
          ? (kg) => Math.round(lbToKg(nearestLoadable(kgToLb(kg), ps.bar, ps.plates)) * 10) / 10
          : undefined,
    });
  };

  /** "Press banca · serie 2 · 77.5 kg × 8": lo que sigue, para leerlo durante el descanso. */
  const describe = (sl: Slot) => {
    const row = rows[sl.rowIndex];
    const exId = exIdOf(row);
    const plan = plannedAt(row, sl.setIndex);
    const p = { ...plan, kg: chosen[slotKey(sl)] ?? lastIn(sl.rowIndex)?.kg ?? plan.kg };
    const load = p.kg !== null && p.kg !== undefined ? ` · ${loadLabel(row, p.kg)}` : '';
    const reps = p.repsLabel ? ` × ${p.repsLabel}` : '';
    return `${program.exercises[exId].name} · serie ${sl.setIndex + 1}${load}${reps}`;
  };

  const log = async (
    row: EffectiveRow,
    setIndex: number,
    v: Planned & { broken?: boolean },
    { existing, keepExisting = false }: { existing?: SetLog; keepExisting?: boolean } = {},
  ) => {
    unlockAudio();
    const exId = exIdOf(row);
    const ex = program.exercises[exId];
    const isBw = ex.bodyweightLoad || row.load.type === 'bw_plus';
    await saveSet(
      {
        id: existing?.id,
        sessionId: session.id!,
        date: session.date,
        week: session.week,
        exerciseId: exId,
        plannedExerciseId: exId !== row.exerciseId ? row.exerciseId : undefined,
        rowIndex: row.index,
        setIndex,
        role: row.role,
        targetReps: row.repsMin,
        targetRepsMax: row.repsMax,
        targetKg: row.plannedKg,
        targetRir: row.rirTarget,
        reps: v.reps ?? null,
        kg: v.kg ?? null,
        bodyweightKg: isBw ? Math.round(bw * 10) / 10 : undefined,
        rir: v.rir ?? null,
        seconds: v.seconds ?? null,
        meters: v.meters ?? null,
        broken: v.broken,
        extra: setIndex >= row.sets || undefined,
        // Editando una sesión pasada, una serie nueva no debe pasar por "lo último que hiciste".
        ts: existing?.ts ?? (edit ? (session.endedAt ?? session.startedAt) : Date.now()),
      },
      { keepExisting },
    );
    if (existing || edit) return;
    const idx = allSlots.findIndex((sl) => sl.rowIndex === row.index && sl.setIndex === setIndex);
    const next = [...allSlots.slice(idx + 1), ...allSlots.slice(0, idx)].find(
      (sl) => !setAt(sl.rowIndex, sl.setIndex) && !(sl.rowIndex === row.index && sl.setIndex === setIndex),
    );
    const nextName = next ? describe(next) : null;
    const rest = restSeconds(exId === row.exerciseId ? restOf(row) : ex.rest, row.role);
    const label = row.contrast
      ? `Contraste a los 20-30 s: ${row.contrast}. Luego descansa.`
      : nextName
        ? `Ahora: ${nextName}`
        : '';
    // Tras la última serie no hay nada que esperar.
    if (!label) return timer.skip();
    timer.start(rest, label);
  };

  // El descanso dice lo que sigue con la carga de verdad, aunque la cambies mientras corre.
  const lastSet = [...sets].sort((a, b) => b.ts - a.ts)[0];
  const upNext = pendingFrom(
    allSlots,
    (s) => !!setAt(s.rowIndex, s.setIndex),
    Math.max(
      0,
      allSlots.findIndex((s) => s.rowIndex === lastSet?.rowIndex && s.setIndex === lastSet?.setIndex),
    ),
  );
  const resting =
    timer.timer && upNext && /^(Ahora|Now):/.test(timer.timer.label)
      ? { ...timer, timer: { ...timer.timer, label: `Ahora: ${describe(upNext)}` } }
      : timer;

  const toggleWarm = async (step: string) => {
    unlockAudio();
    const cur = new Set(session.warmupDone ?? []);
    if (cur.has(step)) cur.delete(step);
    else cur.add(step);
    await db.sessions.update(session.id!, { warmupDone: [...cur] });
  };

  const pause = async () => {
    await pauseSession(session.id!);
    nav('/');
  };

  if (session.status === 'paused')
    return (
      <main className="pt-chrome-4 mx-auto max-w-xl space-y-4 px-4">
        <h1 className="h1">Sesión en pausa</h1>
        <p className="text-muted">
          Día {session.day} – {dayName(program, session.week, session.day)} · Semana {session.week}
          {cycleOf(session) === SE ? ' · sin equipo' : ''}. Llevas {doneCount} series.
        </p>
        <button className="btn-primary w-full" onClick={() => resumeSession(session.id!)}>
          <Icon name="play" /> Reanudar
        </button>
        <button className="btn-ghost w-full" onClick={() => nav('/')}>
          Volver a Hoy
        </button>
        <button className="btn-ghost w-full !text-bad" onClick={() => setDiscarding(true)}>
          <Icon name="trash" /> No la hice: descartar
        </button>
        <DeleteSessionSheet session={session} open={discarding} onClose={() => setDiscarding(false)} />
      </main>
    );

  const focus = !edit && view === 'foco';
  const list = (
    <>
      <header className="glass-bar top-chrome sticky z-20 border-b border-line">
        <div className="mx-auto max-w-xl px-4 pb-2 pt-2">
          <div className="flex items-center gap-2">
            {edit ? (
              <>
                <span className="flex-1" />
                <button
                  className="btn-primary btn-sm"
                  onClick={() => nav(`/entreno/${session.id}`, { replace: true })}
                >
                  Listo
                </button>
              </>
            ) : (
              <>
                <button className="btn-icon" onClick={pause} aria-label="Pausar sesión">
                  <Icon name="pause" size={18} />
                </button>
                <button className="btn-icon" onClick={() => setPresets(true)} aria-label="Descanso a mano">
                  <Icon name="timer" size={18} />
                </button>
                <span className="flex-1" />
                <button className="btn-ghost btn-sm whitespace-nowrap" onClick={() => setView('foco')}>
                  Una a una
                </button>
                <button className="btn-ghost btn-sm" onClick={() => setFinishing(true)}>
                  Terminar
                </button>
              </>
            )}
          </div>
          <h1 className="mt-1 truncate text-[18px] font-semibold">
            Día {session.day} – {dayName(program, session.week, session.day)}
          </h1>
          {edit ? (
            <p className="text-sm text-muted">
              Editando · Semana {session.week} · {formatDate(session.date)} · {seriesText}
            </p>
          ) : (
            <p className="text-sm text-muted">
              {cycleOf(session) === SE && 'Sin equipo · '}
              Semana {session.week} · <span className="num">{fmtClock(elapsed)}</span> · {seriesText}
              {wake && <span className="sr-only"> · pantalla encendida</span>}
            </p>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-xl space-y-4 px-4 pb-48 pt-3">
        {edit && (
          <p className="text-sm text-muted">
            Toca una serie para corregirla o borrarla, o agrega series extra. Los cambios se guardan solos.
          </p>
        )}
        {!edit && checkin && (
          <p
            className={`rounded-xl p-3 text-sm ring-1 ${checkin.color === 'verde' ? 'ring-ok' : checkin.color === 'amarillo' ? 'ring-warn' : 'ring-bad'}`}
          >
            Preparación {checkin.score}: {checkin.recommendation}
          </p>
        )}
        {!edit && hardSparring && (
          <p className="rounded-xl p-3 text-sm ring-1 ring-warn">
            Sparring duro ayer: quita 1 serie a cada ejercicio, pero no al calentamiento ni al core.
          </p>
        )}

        <section className={`card ${edit ? 'hidden' : ''}`}>
          <button
            className="flex w-full items-center justify-between"
            onClick={() => setWarmOpen((x) => !x)}
            aria-expanded={warmOpen}
          >
            <span className="h2">
              {warm.name} <span className="text-sm font-normal text-muted">{warm.durationMin} min</span>
            </span>
            <span className="num text-sm text-muted">
              {(session.warmupDone ?? []).length}/{warm.steps.length}
            </span>
          </button>
          {warmOpen && (
            <ul className="mt-2 space-y-1">
              {warm.steps.map((st) => {
                const on = (session.warmupDone ?? []).includes(st);
                return (
                  <li key={st}>
                    <button
                      className="flex min-h-[44px] w-full items-center gap-3 text-left"
                      onClick={() => toggleWarm(st)}
                      aria-pressed={on}
                    >
                      <span
                        className={`flex h-6 w-6 items-center justify-center rounded-md border ${on ? 'border-ok bg-ok text-ink' : 'border-line'}`}
                      >
                        {on && <Icon name="check" size={16} />}
                      </span>
                      <span className={on ? 'text-muted line-through' : ''}>{st}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {isC2 && groups.length > 1 && (
          <button className="text-link" onClick={() => setOrdering(true)}>
            Cambiar orden
          </button>
        )}
        {ordering && <OrdenSheet week={session.week} day={session.day} onClose={() => setOrdering(false)} />}
        {groups.map((g, gi) => (
          <section key={gi} className={`space-y-3 ${g.group ? 'rounded-2xl border-l-4 border-b2 pl-2' : ''}`}>
            {g.group && g.rows.length > 1 && (
              <p className="text-xs font-bold text-accent-text">
                Superserie {g.group}: alterna serie a serie
              </p>
            )}
            {g.rows
              .filter((ri, i, a) => a.indexOf(ri) === i)
              .map((ri) => {
                const row = rows[ri];
                const exId = exIdOf(row);
                const ex = program.exercises[exId];
                const warnings = jointWarnings(row.exerciseId, knee, back);
                const firstPlanned = plannedFor(row, 0, lastLoads, testRef, exId);
                const showRamp =
                  onBar(program, ex) &&
                  (row.role === 'top' ||
                    (row.role === 'straight' &&
                      rows.findIndex((x) => x.exerciseId === row.exerciseId) === ri)) &&
                  (firstPlanned.kg ?? 0) > 20 &&
                  row.load.type !== 'bw_plus';
                return (
                  <article key={ri} className="card space-y-2" aria-label={ex.name}>
                    <div className="flex items-start gap-2">
                      <div className="flex-1">
                        <h2 className="font-bold">
                          {supersetOf(row) && (
                            <span className="mr-1 text-accent-text">{supersetOf(row)}</span>
                          )}
                          {ex.name}
                          {row.role === 'top' && (
                            <span className="ml-1 text-sm font-normal italic text-muted">Top</span>
                          )}
                          {row.role === 'backoff' && (
                            <span className="ml-1 text-sm font-normal italic text-muted">Backoff</span>
                          )}
                        </h2>
                        {exId !== row.exerciseId && (
                          <p className="text-xs text-warn">Sustituye a {row.exercise.name}</p>
                        )}
                        <p className="num text-sm font-semibold">
                          {displayPrescription(row)}
                          {row.adjusted && (
                            <span className="ml-2 text-xs text-muted line-through">{row.raw}</span>
                          )}
                          {rirText(row) && !/RIR/.test(row.raw) && (
                            <span className="ml-2 text-muted">{rirText(row)}</span>
                          )}
                        </p>
                        {(row.variant || row.modifier) && (
                          <p className="text-xs text-muted">
                            {[row.variant, row.modifier].filter(Boolean).join(' · ')}
                          </p>
                        )}
                        <p className="text-sm text-muted">
                          {noteText(row, ex)} · Descanso{' '}
                          {exIdOf(row) === row.exerciseId ? restOf(row) : ex.rest}
                        </p>
                        {row.contrast && (
                          <p className="mt-1 text-sm font-semibold text-accent-text">
                            Después de cada backoff: {row.contrast} a los 20-30 s.
                          </p>
                        )}
                        {warnings.map((w) => (
                          <p key={w} className="mt-1 text-sm font-semibold text-warn" role="note">
                            {w}
                          </p>
                        ))}
                      </div>
                      <div className="flex flex-col gap-1">
                        <a
                          className="btn-ghost btn-sm"
                          href={ex.videoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Video de ${ex.name}`}
                        >
                          <Icon name="video" size={18} />
                        </a>
                        <button
                          className="btn-ghost btn-sm"
                          aria-label={`Sustituir ${ex.name}`}
                          onClick={() => setSubFor(ri)}
                        >
                          <Icon name="swap" size={18} />
                        </button>
                        {(row.load.type === 'kg' || row.load.type === 'test') && (
                          <button
                            className="btn-ghost btn-sm"
                            aria-label="Calculadora de discos"
                            onClick={() => setPlates(firstPlanned.kg ?? 60)}
                          >
                            <Icon name="weights" size={18} />
                          </button>
                        )}
                      </div>
                    </div>
                    {showRamp && (
                      <Ramp
                        topKg={firstPlanned.kg!}
                        barKg={settings?.barKg ?? 20}
                        steps={program.warmups.rampSets}
                      />
                    )}
                    <ul className="space-y-1">
                      {indicesOf(ri).map((si, pos) => {
                        const done = setAt(ri, si);
                        const extra = isExtra(ri, si);
                        const p = plannedAt(row, si);
                        const shown = done
                          ? {
                              reps: done.reps ?? undefined,
                              kg: done.kg,
                              rir: done.rir,
                              seconds: done.seconds ?? undefined,
                              meters: done.meters ?? undefined,
                            }
                          : p;
                        return (
                          <li
                            key={si}
                            className={`flex items-center gap-2 rounded-2xl px-2 transition ${done ? 'bg-ok/10' : 'bg-[var(--raised)]'}`}
                          >
                            <button
                              className="num flex min-h-[52px] flex-1 items-center gap-3 text-left"
                              onClick={() => setEditing({ row: ri, set: si })}
                            >
                              {/* El nombre accesible incluye lo que se ve (WCAG 2.5.3): sin aria-label. */}
                              <span className="sr-only">
                                {`Editar serie ${pos + 1}${extra ? ' (extra)' : ''} de ${ex.name}: `}
                              </span>
                              <span className="w-6 text-sm text-muted" aria-hidden>
                                {pos + 1}
                              </span>
                              <span className="font-semibold">
                                {shown.seconds !== undefined && shown.seconds !== null
                                  ? secondsText(shown.seconds)
                                  : shown.meters !== undefined && shown.meters !== null
                                    ? `${shown.meters} m`
                                    : done
                                      ? `${shown.reps ?? '–'}${row.perSide ? '/lado' : ''}`
                                      : (p.repsLabel ?? '–')}
                              </span>
                              <span className="text-muted">× {loadLabel(row, shown.kg)}</span>
                              {shown.rir !== null && shown.rir !== undefined && (
                                <span className="text-xs text-muted">
                                  RIR {shown.rir >= 4 ? '4+' : shown.rir}
                                </span>
                              )}
                              {done?.broken && <span className="text-xs text-bad">técnica rota</span>}
                              {extra && <span className="text-xs text-accent-text">extra</span>}
                            </button>
                            <button
                              className={`flex h-12 w-12 items-center justify-center rounded-full transition ${done ? 'bg-ok text-ink' : 'border-2 border-line text-muted'}`}
                              aria-label={
                                done
                                  ? `Serie ${pos + 1} registrada`
                                  : `Registrar serie ${pos + 1} como planeada`
                              }
                              aria-pressed={!!done}
                              onClick={() =>
                                done
                                  ? setEditing({ row: ri, set: si })
                                  : log(row, si, p, { keepExisting: true })
                              }
                            >
                              <Icon name="check" />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                    {(() => {
                      const si = indicesOf(ri).find((x) => !setAt(ri, x));
                      const p = si === undefined ? null : proposalFor({ rowIndex: ri, setIndex: si });
                      return p ? (
                        <NextLoadCard
                          p={p}
                          using={plannedAt(row, si!).kg === p.kg}
                          onPick={(kg) => choose({ rowIndex: ri, setIndex: si! }, kg)}
                        />
                      ) : null;
                    })()}
                    <button
                      className="btn-ghost btn-sm w-full"
                      onClick={() => setEditing({ row: ri, set: nextExtraIndex(ri) })}
                      aria-label={`Serie extra de ${ex.name}`}
                    >
                      <Icon name="plus" size={18} /> Serie extra
                    </button>
                  </article>
                );
              })}
          </section>
        ))}

        <section className="card space-y-2 text-sm">
          {tmpl.optionalNeck && (
            <p>
              <b>{program.optional.neck.label}:</b> {program.optional.neck.prescription}
            </p>
          )}
          {tmpl.optionalCardio && !program.optional.cardio.skipWeeks.includes(session.week) && (
            <p>
              <b>{program.optional.cardio.label}:</b> {cardio}
            </p>
          )}
          <p>
            <b>{program.warmups.cooldown.name}</b> ({program.warmups.cooldown.durationMin} min):{' '}
            {program.warmups.cooldown.steps.join(' · ')}
          </p>
        </section>
        {edit ? (
          <>
            <SessionDetailsCard session={session} />
            <button
              className="btn-primary w-full"
              onClick={() => nav(`/entreno/${session.id}`, { replace: true })}
            >
              Listo
            </button>
            <button className="btn-ghost w-full !text-bad" onClick={() => setDiscarding(true)}>
              <Icon name="trash" /> Borrar esta sesión
            </button>
          </>
        ) : (
          <>
            <button className="btn-primary w-full" onClick={() => setFinishing(true)}>
              Terminar sesión
            </button>
            <button className="btn-ghost w-full !text-bad" onClick={() => setDiscarding(true)}>
              <Icon name="trash" /> No la hice: descartar
            </button>
          </>
        )}
      </main>
      {!edit && <RestBar timer={resting} onExpand={() => setBigClock(true)} />}
    </>
  );

  return (
    <div className={`pt-chrome min-h-[100dvh] ${timer.flash ? 'flash' : ''}`} onPointerDown={unlockAudio}>
      {focus ? (
        <FocusView
          title={`Día ${session.day} · ${fmtClock(elapsed)}`}
          sessionId={session.id!}
          warm={warm}
          warmupDone={session.warmupDone ?? []}
          onWarm={toggleWarm}
          rows={rows}
          slots={allSlots}
          sets={sets}
          loaded={loaded}
          exerciseOf={(row) => program.exercises[exIdOf(row)]}
          planned={(row, si) => plannedFor(row, si, lastLoads, testRef, exIdOf(row))}
          chosen={(s) => chosen[slotKey(s)]}
          onChoose={choose}
          proposalFor={proposalFor}
          warningsOf={(row) => jointWarnings(row.exerciseId, knee, back)}
          notice={
            hardSparring
              ? 'Sparring duro ayer: quita 1 serie a cada ejercicio, menos al core.'
              : checkin && checkin.color !== 'verde'
                ? checkin.recommendation
                : undefined
          }
          rampSteps={program.warmups.rampSets}
          barKg={settings?.barKg ?? 20}
          cooldown={
            <>
              <b className="font-semibold text-fg">{program.warmups.cooldown.name}</b> (
              {program.warmups.cooldown.durationMin} min): {program.warmups.cooldown.steps.join(' · ')}
              {tmpl.optionalNeck && `. ${program.optional.neck.label}: ${program.optional.neck.prescription}`}
              {tmpl.optionalCardio &&
                !program.optional.cardio.skipWeeks.includes(session.week) &&
                `. ${program.optional.cardio.label}: ${cardio}`}
            </>
          }
          timer={resting}
          log={log}
          onEdit={(row, set) => setEditing({ row, set })}
          onExtra={(row) => setEditing({ row, set: nextExtraIndex(row) })}
          onSubstitute={setSubFor}
          onPlates={setPlates}
          onPresets={() => setPresets(true)}
          onList={() => setView('lista')}
          onPause={pause}
          onFinish={() => setFinishing(true)}
        />
      ) : (
        list
      )}

      <DeleteSessionSheet session={session} open={discarding} onClose={() => setDiscarding(false)} />
      {bigClock && <BigRestClock timer={resting} onClose={() => setBigClock(false)} />}
      <RestPresetsSheet
        open={presets}
        onClose={() => setPresets(false)}
        onPick={(sec) => {
          unlockAudio();
          const next = allSlots.find((sl) => !setAt(sl.rowIndex, sl.setIndex));
          timer.start(sec, next ? `Ahora: ${describe(next)}` : 'Descanso');
          setPresets(false);
        }}
      />

      {editing && (
        <SetEditor
          key={`${editing.row}-${editing.set}`}
          row={rows[editing.row]}
          setLabel={
            isExtra(editing.row, editing.set)
              ? `serie ${indicesOf(editing.row).indexOf(editing.set) + 1 || indicesOf(editing.row).length + 1} · extra`
              : `serie ${editing.set + 1}`
          }
          exName={program.exercises[exIdOf(rows[editing.row])].name}
          initial={(() => {
            const d = setAt(editing.row, editing.set);
            const last = lastOf(editing.row);
            if (!d && isExtra(editing.row, editing.set) && last)
              return {
                reps: last.reps ?? undefined,
                kg: last.kg,
                rir: last.rir,
                seconds: last.seconds ?? undefined,
                meters: last.meters ?? undefined,
              };
            const p = plannedAt(rows[editing.row], editing.set);
            return d
              ? {
                  reps: d.reps ?? p.reps,
                  kg: d.kg ?? p.kg,
                  rir: d.rir,
                  seconds: d.seconds ?? p.seconds,
                  meters: d.meters ?? p.meters,
                  broken: d.broken,
                }
              : p;
          })()}
          existing={setAt(editing.row, editing.set)}
          onClose={() => setEditing(null)}
          onSave={async (v) => {
            await log(rows[editing.row], editing.set, v, {
              existing: setAt(editing.row, editing.set),
            });
            setEditing(null);
          }}
        />
      )}
      <PlatesSheet kg={plates} onClose={() => setPlates(null)} />
      {subFor !== null && (
        <SubstituteSheet
          row={rows[subFor]}
          current={exIdOf(rows[subFor])}
          onClose={() => setSubFor(null)}
          onPick={async (exId) => {
            const next = { ...subs };
            if (exId === rows[subFor].exerciseId) delete next[subFor];
            else next[subFor] = exId;
            await db.sessions.update(session.id!, { substitutions: next });
            // Otro ejercicio, otra carga: lo elegido para el anterior ya no vale.
            setChosen((c) =>
              Object.fromEntries(Object.entries(c).filter(([k]) => !k.startsWith(`${subFor}-`))),
            );
            setSubFor(null);
            toast('Sustitución registrada');
          }}
        />
      )}
      <FinishSheet
        open={finishing}
        onClose={() => setFinishing(false)}
        onFinish={async (rpe, notes) => {
          timer.skip();
          await finishSession(program, session.id!, rpe, notes);
          setFinishing(false);
        }}
        onDiscard={() => {
          setFinishing(false);
          setDiscarding(true);
        }}
        done={sets.length}
        planned={allSlots.length}
      />
    </div>
  );
}

const VIEW_KEY = 'loop.entreno.vista';
type View = 'foco' | 'lista';

/** Cómo ves el entreno: una serie a la vez o la lista completa. Se recuerda en este dispositivo. */
function useView(): [View, (v: View) => void] {
  const [view, setView] = useState<View>(() => {
    try {
      return localStorage.getItem(VIEW_KEY) === 'lista' ? 'lista' : 'foco';
    } catch {
      return 'foco';
    }
  });
  return [
    view,
    (v) => {
      setView(v);
      window.scrollTo(0, 0);
      try {
        localStorage.setItem(VIEW_KEY, v);
      } catch {
        /* sin almacenamiento: vale para esta vez */
      }
    },
  ];
}

function useElapsed(session: Session) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const loop = () => {
      setNow(Date.now());
      t = setTimeout(loop, 1000);
    };
    t = setTimeout(loop, 1000);
    return () => clearTimeout(t);
  }, []);
  return Math.max(0, now - session.startedAt - (session.pausedMs ?? 0));
}

function SetEditor({
  row,
  setLabel,
  exName,
  initial,
  existing,
  onSave,
  onClose,
}: {
  row: EffectiveRow;
  setLabel: string;
  exName: string;
  initial: Planned & { broken?: boolean };
  existing?: SetLog;
  onSave: (v: Planned & { broken?: boolean }) => void;
  onClose: () => void;
}) {
  const [reps, setReps] = useState(initial.reps ?? 0);
  const [kg, setKg] = useState<number>(initial.kg ?? 0);
  const [rir, setRir] = useState<number | null>(initial.rir ?? null);
  const [sec, setSec] = useState(initial.seconds ?? 0);
  const [m, setM] = useState(initial.meters ?? 0);
  const [broken, setBroken] = useState(!!initial.broken);
  const ps = usePlateSetup();
  const backpack = takesBackpack(row.exercise);
  const hasKg =
    row.load.type !== 'bodyweight' || row.exercise.bodyweightLoad || row.exerciseId === 'dips' || backpack;
  const bwPlus = row.load.type === 'bw_plus' || row.exercise.bodyweightLoad;
  return (
    <Sheet open onClose={onClose} title={`${exName} · ${setLabel}`}>
      <div className="space-y-4">
        {row.durationMin !== undefined ? (
          <div>
            <p className="label">
              {row.durationMin >= 120 ? 'Minutos' : 'Segundos'}
              {row.perSide ? ' por lado' : ''}
            </p>
            {row.durationMin >= 120 ? (
              <Stepper
                value={Math.round(sec / 60)}
                onChange={(v) => setSec(v * 60)}
                step={1}
                label="Minutos"
                suffix="min"
              />
            ) : (
              <Stepper value={sec} onChange={setSec} step={5} label="Segundos" suffix="s" />
            )}
          </div>
        ) : row.distanceMin !== undefined ? (
          <div>
            <p className="label">Metros{row.perSide ? ' por lado' : ''}</p>
            <Stepper value={m} onChange={setM} step={5} label="Metros" suffix="m" />
          </div>
        ) : (
          <div>
            <p className="label">Repeticiones{row.perSide ? ' por lado' : ''}</p>
            <Stepper value={reps} onChange={setReps} step={1} label="Repeticiones" />
          </div>
        )}
        {(hasKg || row.distanceMin !== undefined) && (
          <div>
            <p className="label">
              {backpack ? 'Mochila (kg, opcional)' : bwPlus ? 'Lastre (kg)' : 'Carga (kg)'}
            </p>
            <Stepper
              value={kg}
              onChange={setKg}
              step={backpack ? 1 : 2.5}
              label={backpack ? 'Mochila' : 'Carga'}
              suffix="kg"
            />
            {ps.unit === 'lb' && kg > 0 && (
              <LbHint kg={kg} barbell={row.exercise.equipment === 'barra'} onUse={setKg} />
            )}
          </div>
        )}
        <div>
          <p className="label">RIR (repeticiones en reserva)</p>
          <ChipScale
            label="RIR"
            value={rir}
            onChange={setRir}
            options={[...range(0, 3), { v: 4, t: '4+' }]}
          />
        </div>
        <label className="flex min-h-[44px] items-center gap-3">
          <input
            type="checkbox"
            className="h-6 w-6"
            checked={broken}
            onChange={(e) => setBroken(e.target.checked)}
          />
          Se rompió la técnica
        </label>
        <div className="flex gap-2">
          <button
            className="btn-primary flex-1"
            onClick={() =>
              onSave({
                reps: row.durationMin === undefined && row.distanceMin === undefined ? reps : undefined,
                kg: hasKg || row.distanceMin !== undefined ? kg : null,
                rir,
                seconds: row.durationMin !== undefined ? sec : undefined,
                meters: row.distanceMin !== undefined ? m : undefined,
                broken,
              })
            }
          >
            Guardar serie
          </button>
          {existing && (
            <button
              className="btn-ghost"
              onClick={async () => {
                const copy = existing;
                await db.sets.delete(existing.id!);
                onClose();
                toast('Serie borrada', { label: 'Deshacer', run: () => void db.sets.put(copy) });
              }}
            >
              <Icon name="trash" /> Borrar
            </button>
          )}
        </div>
      </div>
    </Sheet>
  );
}

function SubstituteSheet({
  row,
  current,
  onPick,
  onClose,
}: {
  row: EffectiveRow;
  current: string;
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  const program = useProgram();
  const settings = useSettings();
  const machines = settings?.machines ?? [];
  const { same: alts, mine } = swapOptions(program, row.exerciseId, machines);
  const [adding, setAdding] = useState(false);
  return (
    <Sheet open onClose={onClose} title={`Sustituir ${row.exercise.name}`}>
      <p className="mb-3 text-sm text-muted">
        Alternativas del mismo patrón ({row.exercise.pattern}). Queda registrada como sustitución.
      </p>
      <ul className="space-y-2">
        {current !== row.exerciseId && (
          <li>
            <button className="btn-ghost w-full justify-start" onClick={() => onPick(row.exerciseId)}>
              Volver a {row.exercise.name}
            </button>
          </li>
        )}
        {alts.map((a) => (
          <li key={a.id}>
            <button
              className="btn-ghost w-full justify-start"
              aria-pressed={current === a.id}
              onClick={() => onPick(a.id)}
            >
              {a.name} <span className="text-xs text-muted">· {say(a.equipment)}</span>
            </button>
          </li>
        ))}
        {!alts.length && (
          <li className="text-sm text-muted">
            {program.builder
              ? 'Con el equipo que marcaste no hay otro parecido. Si ahora tienes más, crea una rutina nueva en Ajustes.'
              : 'No hay otro ejercicio de este patrón en el programa. Usa la variante más parecida que tengas libre y anótala al terminar.'}
          </li>
        )}
      </ul>
      {mine.length > 0 && (
        <>
          <p className="label mt-5">Tus otras máquinas</p>
          <ul className="space-y-2">
            {mine.map((a) => (
              <li key={a.id}>
                <button
                  className="btn-ghost w-full justify-start"
                  aria-pressed={current === a.id}
                  onClick={() => onPick(a.id)}
                >
                  {a.name} <span className="text-xs text-muted">· {a.pattern}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="mt-5">
        {adding ? (
          <OwnForm
            taken={machines}
            slot={entryOf(program, row.exerciseId)?.slot}
            onAdd={async (m) => {
              await patchSettings({ machines: [...machines, m] });
              onPick(m.id);
            }}
            onCancel={() => setAdding(false)}
          />
        ) : (
          <button className="btn-ghost w-full" onClick={() => setAdding(true)}>
            <Icon name="plus" size={18} /> Usar una máquina que no está
          </button>
        )}
      </div>
    </Sheet>
  );
}

function FinishSheet({
  open,
  onClose,
  onFinish,
  onDiscard,
  done,
  planned,
}: {
  open: boolean;
  onClose: () => void;
  onFinish: (rpe: number, notes?: string) => void;
  onDiscard: () => void;
  done: number;
  planned: number;
}) {
  const [rpe, setRpe] = useState<number | null>(null);
  const [notes, setNotes] = useState('');
  return (
    <Sheet open={open} onClose={onClose} title="Terminar sesión">
      {done ? (
        <p className="mb-3 text-sm text-muted">
          Hiciste {done} de {planned} series.
        </p>
      ) : (
        <div className="mb-4 space-y-3">
          <p>No anotaste ninguna serie. Si no la hiciste, descártala: así no cuenta como entreno.</p>
          <button className="btn-line" onClick={onDiscard}>
            No la hice: descartar
          </button>
        </div>
      )}
      <p className="label">RPE de la sesión (1 = muy fácil, 10 = máximo)</p>
      <ChipScale label="RPE de la sesión" value={rpe} onChange={setRpe} options={range(1, 10)} />
      <label htmlFor="notes" className="label mt-4">
        Notas (opcional)
      </label>
      <textarea
        id="notes"
        className="field"
        rows={2}
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
      />
      <button
        className="btn-primary mt-4 w-full"
        disabled={rpe === null}
        onClick={() => rpe !== null && onFinish(rpe, notes.trim() || undefined)}
      >
        Guardar y ver resumen
      </button>
    </Sheet>
  );
}
