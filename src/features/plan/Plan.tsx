import { usePlanName } from '../../app/planName';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { OrdenSheet } from './Orden';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  useCalendar,
  useLoadAdjustments,
  useProgram,
  useSettings,
  useSports,
  useToday,
} from '../../app/context';
import { sportBy } from '../../domain/sports';
import { ofBlock } from '../../data/block';
import { db } from '../../data/db';
import { undoSuggestion } from '../../data/repo';
import {
  planFor,
  weekOf,
  type CalendarAdjustment,
  type DayPlan,
  type TimelineEntry,
} from '../../domain/calendar';
import {
  addDays,
  formatDate,
  formatDateLong,
  isoWeekday,
  isValidKey,
  mondayOf,
  parseKey,
  monthShort,
  WEEKDAYS,
} from '../../domain/dates';
import { holidayName } from '../../domain/holidays';
import {
  BLOCK_COLORS,
  blockOf,
  displayPrescription,
  effectiveRows,
  inOrder,
  loadText,
  supersetOf,
  noteText,
  restOf,
  dayName,
  setsRepsText,
  type LoadAdjustment,
  weekInfo,
} from '../../domain/program';
import type { DayId, Program } from '../../data/programSchema';
import { dayTemplateOf } from '../../data/programSchema';
import { Fold, Icon, Page, Sheet, toast } from '../../ui/ui';
import { Cycle1Plan, Cycle1Session, CyclesSection } from './Cycle1Plan';
import { StartCycle2Sheet, startPath, usePreCycleSlots, useWeekSlots } from '../hoy/TrainCards';
import type { WeekSlot } from '../../domain/calendar';

export default function Plan() {
  return (
    <Routes>
      <Route index element={<PlanHome />} />
      <Route path="s/:monday" element={<WeekView />} />
      <Route path="sesion/:week/:day" element={<SessionTable />} />
      <Route path="ciclo1" element={<Cycle1Plan />} />
      <Route path="ciclo1/:week/:day" element={<Cycle1Session />} />
    </Routes>
  );
}

const range = (m: string) => {
  const a = parseKey(m);
  const b = parseKey(addDays(m, 4));
  return a.m === b.m
    ? `${a.d}-${b.d} ${monthShort(a.m)}`
    : `${a.d} ${monthShort(a.m)}-${b.d} ${monthShort(b.m)}`;
};

function PlanHome() {
  const program = useProgram();
  const planName = usePlanName();
  const cal = useCalendar();
  const today = useToday();
  const slots = useWeekSlots(today);
  const adjs = useLoadAdjustments();
  const settings = useSettings();
  const calRows = useLiveQuery(() => db.calendarAdjustments.toArray(), []) ?? [];
  const calAdjs = ofBlock(calRows, settings);
  const acceptedRows =
    useLiveQuery(() => db.suggestions.where('status').equals('aceptada').toArray(), []) ?? [];
  const accepted = ofBlock(acceptedRows, settings);
  if (!cal) return null;
  const thisMonday = mondayOf(today);
  const ws = weekOf(today, cal.cfg, cal.timeline);
  // Antes de empezar, siete días de descanso no dicen nada: se ve la primera semana.
  const first = ws.status === 'preseason';
  const from = first ? mondayOf(cal.cfg.startDate) : thisMonday;
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  const w = ws.status === 'active' ? weekInfo(program, ws.week) : undefined;
  const line =
    ws.status === 'active'
      ? `${w?.name}. Llevas ${slots.filter((s) => s.doneId).length} de ${slots.length} sesiones; hazlas el día que quieras.`
      : ws.status === 'preseason'
        ? `${planName.name} empieza el ${formatDateLong(cal.cfg.startDate)}.`
        : ws.status === 'paused'
          ? 'Esta semana está pausada: el plan te espera.'
          : 'Ciclo terminado.';
  return (
    <Page title={ws.status === 'active' ? `Semana ${ws.week} de ${program.meta.weeks}` : 'Plan'}>
      <p className="-mt-2 mb-4 text-muted">{line}</p>
      {ws.status === 'active' && (
        <div className="mb-5 flex gap-1" aria-hidden>
          {Array.from({ length: program.meta.weeks }, (_, i) => (
            <span
              key={i}
              className={`h-1.5 flex-1 rounded-full ${
                i + 1 < ws.week ? 'bg-data' : i + 1 === ws.week ? 'bg-fg' : 'bg-raised'
              }`}
            />
          ))}
        </div>
      )}
      {first && <h2 className="metric-label mb-2 px-1">Tu primera semana</h2>}
      <ol className="group-list mb-6" aria-label={first ? 'Tu primera semana' : 'Esta semana'}>
        {days.map((d) => (
          <DayLine key={d} d={d} plan={planFor(d, cal.cfg, cal.timeline)} today={today} slots={slots} />
        ))}
      </ol>
      <div className="group-list">
        <Fold title="Calendario" note={`${program.meta.weeks} semanas`}>
          <ol className="space-y-1">
            {cal.timeline.map((t, i) => (
              <WeekRow key={i} t={t} current={t.monday === thisMonday} />
            ))}
          </ol>
        </Fold>
        <Fold title="Bloques">
          <BlocksDiagram />
        </Fold>
        {program.goals.length > 0 && (
          <Fold title="Metas de la semana 15">
            <table className="w-full text-sm">
              <thead>
                <tr className="thead-glass text-left">
                  <th className="p-2">Ejercicio</th>
                  <th className="p-2">Ciclo 1</th>
                  <th className="p-2">Meta</th>
                </tr>
              </thead>
              <tbody className="num">
                {program.goals.map((g) => {
                  const b = program.baselinePRs.find((x) => x.exerciseId === g.exerciseId);
                  const plus = g.loadType === 'bw_plus' ? '+' : '';
                  return (
                    <tr key={g.exerciseId} className="border-b border-line">
                      <td className="p-2">{program.exercises[g.exerciseId]?.name}</td>
                      <td className="p-2 text-muted">{b ? `${plus}${b.kg} kg ×${b.reps}` : 'se estancó'}</td>
                      <td className="p-2 font-semibold">
                        {plus}
                        {g.kg} kg ×{g.reps}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Fold>
        )}
        <Fold title="Ajustes aceptados" note={String(adjs.length + calAdjs.length)}>
          {!adjs.length && !calAdjs.length && (
            <p className="text-sm text-muted">Sin ajustes: estás siguiendo el plan tal cual.</p>
          )}
          <ul className="space-y-2">
            {adjs.map((a) => {
              const s = accepted.find((x) => x.loadAdjustmentId === a.id);
              return (
                <li key={a.id} className="flex items-center gap-2 rounded-2xl bg-surface p-3 text-sm">
                  <span className="flex-1">
                    <b>{program.exercises[a.exerciseId]?.name}</b>:{' '}
                    {a.deltaKg !== undefined
                      ? `${a.deltaKg > 0 ? '+' : ''}${a.deltaKg} kg`
                      : `${a.absoluteKg} kg`}{' '}
                    · semana {a.fromWeek}
                    {a.toWeek && a.toWeek !== a.fromWeek ? `-${a.toWeek}` : a.toWeek ? '' : ' en adelante'}
                    <span className="block text-xs text-muted">{a.reason}</span>
                  </span>
                  <button
                    className="btn-ghost btn-sm"
                    onClick={async () => {
                      if (s?.id) await undoSuggestion(s.id);
                      else await db.loadAdjustments.delete(a.id!);
                      toast('Ajuste deshecho');
                    }}
                  >
                    <Icon name="undo" size={18} /> Deshacer
                  </button>
                </li>
              );
            })}
            {calAdjs.map((a) => (
              <li key={a.id} className="flex items-center gap-2 rounded-2xl bg-surface p-3 text-sm">
                <span className="flex-1">{describeCal(a)}</span>
                <button
                  className="btn-ghost btn-sm"
                  onClick={async () => {
                    const s = await db.suggestions.filter((x) => x.calendarAdjustmentId === a.id).first();
                    if (s?.id) await undoSuggestion(s.id);
                    else await db.calendarAdjustments.delete(a.id!);
                    toast('Cambio de calendario deshecho');
                  }}
                >
                  <Icon name="undo" size={18} /> Deshacer
                </button>
              </li>
            ))}
          </ul>
        </Fold>
      </div>
      <div className="mt-6">
        <CyclesSection />
      </div>
    </Page>
  );
}

/** Un día de esta semana: qué toca y si ya lo hiciste. Hoy va resaltado. */
function DayLine({ d, plan, today, slots }: { d: string; plan: DayPlan; today: string; slots: WeekSlot[] }) {
  const program = useProgram();
  const sports = useSports();
  const now = d === today;
  const slot =
    plan.kind === 'gym' ? slots.find((s) => s.week === plan.week && s.day === plan.day) : undefined;
  const text =
    plan.kind === 'gym'
      ? `Día ${plan.day} · ${dayName(program, plan.week, plan.day)}`
      : plan.kind === 'kickboxing'
        ? sportBy(sports, plan.sport).name
        : 'Descanso';
  const row = (
    <>
      <span
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-semibold ${
          slot?.doneId ? 'bg-data text-ink' : now ? 'bg-fg text-ink' : 'bg-raised text-muted'
        }`}
      >
        {slot?.doneId ? (
          <Icon name="check" size={18} label="Hecha" />
        ) : plan.kind === 'gym' ? (
          <span aria-hidden>{plan.day}</span>
        ) : (
          <Icon name={plan.kind === 'kickboxing' ? sportBy(sports, plan.sport).icon : 'moon'} size={18} />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block text-sm ${now ? 'font-semibold' : 'text-muted'}`}>
          {now ? 'Hoy' : WEEKDAYS[isoWeekday(d) - 1]}
        </span>
        <span className={`block text-[17px] leading-snug ${plan.kind === 'gym' ? '' : 'text-muted'}`}>
          {text}
        </span>
      </span>
      {plan.kind === 'gym' && <Icon name="next" size={18} className="shrink-0 text-muted" />}
    </>
  );
  const cls = `flex min-h-[60px] items-center gap-3 px-4 py-2 ${now ? 'bg-raised' : ''}`;
  return (
    <li aria-current={now ? 'date' : undefined}>
      {plan.kind === 'gym' ? (
        <Link to={`/plan/sesion/${plan.week}/${plan.day}`} className={cls}>
          {row}
        </Link>
      ) : (
        <div className={cls}>{row}</div>
      )}
    </li>
  );
}

function describeCal(a: CalendarAdjustment) {
  switch (a.kind) {
    case 'pause':
      return `Semana del ${formatDate(a.monday)} pausada`;
    case 'repeat':
      return `Semana ${a.week} repetida`;
    case 'move':
      return `Sesión del ${formatDate(a.from)} movida al ${formatDate(a.to)}`;
    case 'deload':
      return `Descarga anticipada la semana del ${formatDate(a.monday)}`;
  }
}

function WeekRow({ t, current }: { t: TimelineEntry; current: boolean }) {
  const program = useProgram();
  const holidays = [0, 1, 2, 3, 4].map((i) => holidayName(addDays(t.monday, i))).filter(Boolean);
  if (t.kind === 'paused')
    return (
      <li className="flex items-center gap-3 rounded-xl border border-dashed border-line p-3 text-sm text-muted">
        <span className="num w-16">{range(t.monday)}</span>
        <span>Pausada{holidays.length ? ` · festivos: ${holidays.join(', ')}` : ''}</span>
      </li>
    );
  const b = blockOf(program, t.week);
  const w = weekInfo(program, t.week);
  return (
    <li>
      <Link
        to={`/plan/s/${t.monday}`}
        className={`flex items-center gap-3 rounded-xl p-3 ${current ? 'bg-raised ring-2 ring-b2' : 'bg-surface'}`}
        aria-current={current ? 'date' : undefined}
      >
        <span
          className="h-10 w-1.5 rounded-full"
          style={{ background: BLOCK_COLORS[b?.block ?? 1] }}
          aria-hidden
        />
        <span className="num w-8 text-xl font-bold">{t.week}</span>
        <span className="flex-1">
          <span className="block font-semibold">
            {w?.name}
            {t.repeat && !t.insertedDeload && ' (repetida)'}
            {t.insertedDeload && ' (descarga anticipada)'}
          </span>
          <span className="num block text-xs text-muted">
            {range(t.monday)}
            {holidays.length > 0 && <span className="text-warn"> · Festivo: {holidays.join(', ')}</span>}
          </span>
        </span>
        <Icon name="next" className="text-muted" />
      </Link>
    </li>
  );
}

export function BlocksDiagram() {
  const program = useProgram();
  return (
    <section aria-label="Bloques del macrociclo" className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        {program.blocks.map((b) => {
          const cp = program.bodyweightCheckpoints.find((c) => c.week === b.weeks[1]);
          return (
            <div
              key={b.block}
              className={`glass rounded-[20px] p-3 ${b.block === 4 ? 'ring-2 ring-b2' : ''}`}
              style={{ background: `${BLOCK_COLORS[b.block]}22` }}
            >
              <p className="flex items-center gap-1.5 text-xs font-bold">
                <span
                  aria-hidden
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{ background: BLOCK_COLORS[b.block] }}
                />
                {b.block} · {b.name}
              </p>
              <p className="num text-xs text-muted">
                Semanas {b.weeks[0]}-{b.weeks[1]}
              </p>
              <ul className="mt-1 text-sm">
                {b.summary.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
              {cp && <p className="num mt-1 text-sm font-semibold">~{cp.kg} kg</p>}
            </div>
          );
        })}
      </div>
      <p className="flex justify-between text-xs text-muted">
        <span>← Más volumen</span>
        <span>Más carga →</span>
      </p>
    </section>
  );
}

function WeekView() {
  const { monday } = useParams();
  const program = useProgram();
  const sports = useSports();
  const cal = useCalendar();
  const nav = useNavigate();
  const [moveFrom, setMoveFrom] = useState<string | null>(null);
  if (!cal || !monday) return null;
  const t = cal.timeline.find((x) => x.monday === monday);
  if (!t || t.kind !== 'week')
    return (
      <Page title="Semana" back={() => nav('/plan')}>
        No encontré esa semana.
      </Page>
    );
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const w = weekInfo(program, t.week)!;
  const b = blockOf(program, t.week)!;

  const addCal = async (a: CalendarAdjustment) => {
    await db.calendarAdjustments.add(a);
    toast('Calendario actualizado', {
      label: 'Deshacer',
      run: () =>
        void db.calendarAdjustments
          .orderBy('id')
          .last()
          .then((x) => {
            if (x?.id) void db.calendarAdjustments.delete(x.id);
          }),
    });
  };

  // Mover otra vez la misma sesión cambia ese ajuste; no deja dos.
  const moveTo = async (from: string, to: string) => {
    const old = cal.cfg.adjustments.filter((a) => a.kind === 'move' && a.from === from).pop();
    if (!old || old.kind !== 'move') return addCal({ kind: 'move', from, to, createdAt: Date.now() });
    const before = old.to;
    await db.calendarAdjustments.put({ ...old, to });
    toast('Calendario actualizado', {
      label: 'Deshacer',
      run: () => void db.calendarAdjustments.put({ ...old, to: before }),
    });
  };

  return (
    <Page title={`Semana ${t.week}`} back={() => nav('/plan')}>
      <div className="space-y-4">
        <div className="text-[17px] font-medium">
          {w.name}
          <span className="block text-sm font-normal text-muted">
            {formatDateLong(monday)} · Bloque {b.block} – {b.name}
          </span>
        </div>
        <p className="text-sm text-muted">{b.method}</p>
        {b.checkpoint && t.week === 7 && <p className="rounded-2xl bg-surface p-3 text-sm">{b.checkpoint}</p>}
        {b.testProtocol && t.week === 16 && (
          <p className="rounded-2xl bg-surface p-3 text-sm">{b.testProtocol}</p>
        )}
        <ul className="space-y-2">
          {days.map((d) => {
            const p = planFor(d, cal.cfg, cal.timeline);
            const h = holidayName(d);
            return (
              <li key={d} className="rounded-2xl bg-surface p-3">
                <div className="flex items-center gap-2">
                  <span className="flex-1">
                    <span className="font-semibold">{WEEKDAYS[days.indexOf(d)]}</span>{' '}
                    <span className="num text-sm text-muted">{formatDate(d)}</span>
                    {h && <span className="ml-1 text-xs text-warn">Festivo: {h}</span>}
                  </span>
                  {p.kind === 'gym' && (
                    <>
                      <Link to={`/plan/sesion/${p.week}/${p.day}`} className="btn-ghost btn-sm">
                        Día {p.day}
                      </Link>
                      <button
                        className="btn-ghost btn-sm"
                        onClick={() => setMoveFrom(p.movedFrom ?? d)}
                        aria-label={`Mover la sesión del ${formatDate(d)}`}
                      >
                        Mover
                      </button>
                    </>
                  )}
                </div>
                <p className="text-sm text-muted">
                  {p.kind === 'gym' &&
                    `${dayTemplateOf(program, p.day).name}${p.movedFrom ? ` (movida del ${formatDate(p.movedFrom)})` : ''}`}
                  {p.kind === 'kickboxing' && sportBy(sports, p.sport).name}
                  {p.kind === 'rest' &&
                    (p.movedTo ? `Sesión movida al ${formatDate(p.movedTo)}` : 'Descanso')}
                </p>
              </li>
            );
          })}
        </ul>
        <div className="grid grid-cols-2 gap-2">
          <button
            className="btn-ghost"
            onClick={() => addCal({ kind: 'pause', monday, createdAt: Date.now(), note: 'Pausada a mano' })}
          >
            Pausar esta semana
          </button>
          <button
            className="btn-ghost"
            onClick={() => addCal({ kind: 'repeat', week: t.week, createdAt: Date.now() })}
          >
            Repetir semana {t.week}
          </button>
        </div>
        <p className="text-xs text-muted">
          Pausar corre todo el plan una semana (útil en Semana Santa si el gimnasio cierra). Todo se puede
          deshacer desde Plan.
        </p>
      </div>
      <MoveSheet
        from={moveFrom}
        onClose={() => setMoveFrom(null)}
        onMove={(to) => moveFrom && void moveTo(moveFrom, to)}
      />
    </Page>
  );
}

function MoveSheet({
  from,
  onClose,
  onMove,
}: {
  from: string | null;
  onClose: () => void;
  onMove: (to: string) => void;
}) {
  const cal = useCalendar();
  const [to, setTo] = useState('');
  useEffect(() => setTo(''), [from]);
  /** Día de gimnasio en esa fecha, sin contar la sesión que estás moviendo. */
  const gymOn = (d: string) => {
    const p = cal && planFor(d, cal.cfg, cal.timeline);
    return p?.kind === 'gym' && d !== from && p.movedFrom !== from ? p.day : undefined;
  };
  const valid = isValidKey(to) && to !== from;
  const busy = valid ? gymOn(to) : undefined;
  const near = valid && !busy && (gymOn(addDays(to, -1)) ?? gymOn(addDays(to, 1)));
  return (
    <Sheet open={!!from} onClose={onClose} title="Mover sesión">
      <p className="mb-3 text-sm text-muted">Nunca juntes dos días de gimnasio seguidos.</p>
      <label htmlFor="mv" className="label">
        Nuevo día
      </label>
      <input
        id="mv"
        type="date"
        className="field"
        value={to}
        min={from ?? undefined}
        onChange={(e) => setTo(e.target.value)}
      />
      <p className="mt-2 text-sm text-warn" aria-live="polite">
        {busy
          ? `Ese día ya tiene el Día ${busy}. Elige otro.`
          : near
            ? `Queda pegada al Día ${near}: sin descanso en medio.`
            : ''}
      </p>
      <button
        className="btn-primary mt-3 w-full"
        disabled={!valid || !!busy}
        onClick={() => {
          onMove(to);
          onClose();
        }}
      >
        Mover
      </button>
    </Sheet>
  );
}

export function SessionTable() {
  const { week, day } = useParams();
  const program = useProgram();
  const adjs = useLoadAdjustments();
  const nav = useNavigate();
  const settings = useSettings();
  const [ordering, setOrdering] = useState(false);
  const w = Number(week);
  const d = day as DayId;
  const t = dayTemplateOf(program, d);
  return (
    <SessionDetail
      program={program}
      week={w}
      day={d}
      adjs={adjs}
      title={`S${w} · Día ${d}`}
      weekday={t.weekdayName}
      back={() => nav(-1)}
      order={settings?.order?.[d]}
      extra={
        <>
          <DoThisSession week={w} day={d} />
          <button className="text-link mb-2" onClick={() => setOrdering(true)}>
            Cambiar orden
          </button>
          {ordering && <OrdenSheet week={w} day={d} onClose={() => setOrdering(false)} />}
        </>
      }
    />
  );
}

/** Si la sesión es de esta semana, se puede empezar desde aquí, el día que quieras. */
function DoThisSession({ week, day }: { week: number; day: DayId }) {
  const today = useToday();
  const slot = useWeekSlots(today).find((s) => s.week === week && s.day === day);
  const pre = usePreCycleSlots(today).find((s) => s.week === week && s.day === day);
  const [chosen, setChosen] = useState<WeekSlot | null>(null);
  const plan = usePlanName();
  if (!slot && pre)
    return (
      <>
        <button className="btn-primary mb-4 w-full" onClick={() => setChosen(pre)}>
          <Icon name="play" /> Empezar {plan.the} con esta sesión
        </button>
        <StartCycle2Sheet slot={chosen} today={today} onClose={() => setChosen(null)} />
      </>
    );
  if (!slot) return null;
  if (slot.doneId)
    return (
      <Link to={`/entreno/${slot.doneId}`} className="btn-ghost mb-4 w-full">
        <Icon name="check" /> Ya la hiciste esta semana · ver resumen
      </Link>
    );
  return (
    <Link
      to={slot.openId ? `/entreno/${slot.openId}` : startPath(slot, today)}
      className="btn-primary mb-4 w-full"
    >
      <Icon name="play" /> {slot.openId ? 'Continuar esta sesión' : 'Hacer esta sesión hoy'}
    </Link>
  );
}

interface DetailRow {
  key: string;
  name: ReactNode;
  sr: string;
  load: ReactNode;
  rest: string;
  note: string;
  raw?: string;
  shown?: string;
}

/** Sesión tal como el manual: tabla en pantallas anchas, tarjetas por ejercicio en el iPhone. */
export function SessionDetail({
  program,
  week: w,
  day: d,
  adjs,
  title,
  weekday,
  back,
  extra,
  order,
}: {
  program: Program;
  week: number;
  day: DayId;
  adjs: LoadAdjustment[];
  title: string;
  weekday: string;
  back: () => void;
  extra?: ReactNode;
  /** Orden propio de la persona, si lo cambió. */
  order?: string[];
}) {
  const rows = inOrder(effectiveRows(program, w, d, adjs), order);
  const t = dayTemplateOf(program, d);
  if (!rows.length)
    return (
      <Page title="Sesión" back={back}>
        No hay sesión.
      </Page>
    );
  const showCardio = t.optionalCardio && !program.optional.cardio.skipWeeks.includes(w);
  const items: DetailRow[] = [
    {
      key: 'warm',
      name: program.warmups[t.warmup].name,
      sr: `${program.warmups[t.warmup].durationMin} min`,
      load: '—',
      rest: '—',
      note: 'Ver Protocolos estándar',
    },
    ...rows.map((r) => ({
      key: String(r.index),
      raw: r.raw,
      shown: displayPrescription(r),
      name:
        r.role === 'backoff' ? (
          <span className="pl-3 italic text-muted">Backoff · {r.exercise.name}</span>
        ) : (
          <>
            <span className={r.role === 'top' ? 'font-bold' : ''}>
              {supersetOf(r) && <span className="text-accent-text">{supersetOf(r)} </span>}
              {r.label}
            </span>
            {r.role === 'top' && <span className="ml-1 italic text-muted">Top</span>}
          </>
        ),
      sr: setsRepsText(r),
      load: (
        <>
          {loadText(r)}
          {r.adjusted && (
            <span className="ml-1 text-xs text-muted line-through">
              {r.load.type === 'bw_plus' ? '+' : ''}
              {r.originalKg} kg
            </span>
          )}
        </>
      ),
      rest: restOf(r),
      note: noteText(r, r.exercise),
    })),
    ...(t.optionalNeck
      ? [
          {
            key: 'neck',
            name: program.optional.neck.label,
            sr: '2×15',
            load: '—',
            rest: '45 s',
            note: program.optional.neck.prescription,
          },
        ]
      : []),
    ...(showCardio
      ? [
          {
            key: 'cardio',
            name: program.optional.cardio.label,
            sr: '20-30 min',
            load: '—',
            rest: '—',
            note: program.optional.cardio.prescription,
          },
        ]
      : []),
    {
      key: 'cool',
      name: program.warmups.cooldown.name,
      sr: `${program.warmups.cooldown.durationMin} min`,
      load: '—',
      rest: '—',
      note: 'Ver Protocolos estándar',
    },
  ];
  return (
    <Page title={title} back={back}>
      <h2 className="mb-3">
        <span className="font-bold text-accent-text">{weekday}</span>{' '}
        <span className="text-muted">– {dayName(program, w, d)}</span>
      </h2>
      {extra}
      {/* iPhone: tarjetas por ejercicio */}
      <ul className="group-list sm:hidden" aria-label={`Sesión semana ${w} día ${d}`}>
        {items.map((it) => (
          <li key={it.key} className="px-4 py-3" data-raw={it.raw} data-shown={it.shown}>
            <p className="font-semibold">{it.name}</p>
            <p className="num text-sm">
              {it.sr} · {it.load}
              {it.rest !== '—' && <span className="text-muted"> · descanso {it.rest}</span>}
            </p>
            {it.note && <p className="text-sm text-muted">{it.note}</p>}
          </li>
        ))}
      </ul>
      {/* Pantallas anchas: la tabla del manual */}
      <div className="hidden sm:block">
        <table className="w-full text-sm" aria-label={`Tabla de la sesión semana ${w} día ${d}`}>
          <thead>
            <tr className="thead-glass text-left">
              <th className="p-2">Ejercicio</th>
              <th className="p-2">Series×Reps</th>
              <th className="p-2">Carga</th>
              <th className="p-2">Descanso</th>
              <th className="p-2">Notas</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it) => (
              <tr key={it.key} className="border-b border-line align-top">
                <td className="p-2">{it.name}</td>
                <td className="num p-2">{it.sr}</td>
                <td className="num p-2">{it.load}</td>
                <td className="p-2 text-muted">{it.rest}</td>
                <td className="p-2 text-muted">{it.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Page>
  );
}
