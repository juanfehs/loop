import { useState } from 'react';
import { Link, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useCalendar, useLoadAdjustments, useProgram, useToday } from '../../app/context';
import { db } from '../../data/db';
import { undoSuggestion } from '../../data/repo';
import { planFor, type CalendarAdjustment, type TimelineEntry } from '../../domain/calendar';
import {
  addDays,
  formatDate,
  formatDateLong,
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
  loadText,
  noteText,
  setsRepsText,
  weekInfo,
} from '../../domain/program';
import type { DayId } from '../../data/programSchema';
import { Icon, Page, Section, Sheet, toast } from '../../ui/ui';

export default function Plan() {
  return (
    <Routes>
      <Route index element={<PlanHome />} />
      <Route path="s/:monday" element={<WeekView />} />
      <Route path="sesion/:week/:day" element={<SessionTable />} />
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
  const cal = useCalendar();
  const today = useToday();
  const adjs = useLoadAdjustments();
  const calAdjs = useLiveQuery(() => db.calendarAdjustments.toArray(), []) ?? [];
  const accepted = useLiveQuery(() => db.suggestions.where('status').equals('aceptada').toArray(), []) ?? [];
  if (!cal) return null;
  const thisMonday = mondayOf(today);
  return (
    <Page title="Plan">
      <div className="space-y-6">
        <BlocksDiagram />
        <Section title="Calendario">
          <ol className="space-y-1">
            {cal.timeline.map((t, i) => (
              <WeekRow key={i} t={t} current={t.monday === thisMonday} />
            ))}
          </ol>
        </Section>

        <Section title="Metas de la semana 15">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-navy text-left text-white">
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
                  <tr key={g.exerciseId} className="border-b border-line odd:bg-surface">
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
        </Section>

        <Section title="Ajustes aceptados">
          {!adjs.length && !calAdjs.length && (
            <p className="text-sm text-muted">Sin ajustes: estás siguiendo el plan tal cual.</p>
          )}
          <ul className="space-y-2">
            {adjs.map((a) => {
              const s = accepted.find((x) => x.loadAdjustmentId === a.id);
              return (
                <li key={a.id} className="flex items-center gap-2 rounded-xl bg-surface p-3 text-sm">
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
              <li key={a.id} className="flex items-center gap-2 rounded-xl bg-surface p-3 text-sm">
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
        </Section>
      </div>
    </Page>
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
              className={`rounded-2xl p-3 ${b.block === 4 ? 'ring-2 ring-b2' : 'ring-1 ring-line'}`}
              style={{ background: `${BLOCK_COLORS[b.block]}22` }}
            >
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase">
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
        <span>← Más volumen, carga moderada</span>
        <span>Menos volumen, carga máxima →</span>
      </p>
    </section>
  );
}

function WeekView() {
  const { monday } = useParams();
  const program = useProgram();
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

  return (
    <Page title={`Semana ${t.week}`} back={() => nav('/plan')}>
      <div className="space-y-4">
        <div
          className="rounded-xl p-3 text-center font-semibold text-white"
          style={{ background: '#13233F' }}
        >
          SEMANA {t.week} | {w.name}
          <span className="block text-xs font-normal text-slate-300">
            {formatDateLong(monday)} · Bloque {b.block} – {b.name}
          </span>
        </div>
        <p className="text-sm text-muted">{b.method}</p>
        {b.checkpoint && t.week === 7 && <p className="rounded-xl bg-surface p-3 text-sm">{b.checkpoint}</p>}
        {b.testProtocol && t.week === 16 && (
          <p className="rounded-xl bg-surface p-3 text-sm">{b.testProtocol}</p>
        )}
        <ul className="space-y-2">
          {days.map((d) => {
            const p = planFor(d, cal.cfg, cal.timeline);
            const h = holidayName(d);
            return (
              <li key={d} className="rounded-xl bg-surface p-3">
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
                    `${program.dayTemplates[p.day].name}${p.movedFrom ? ` (movida del ${formatDate(p.movedFrom)})` : ''}`}
                  {p.kind === 'kickboxing' && 'Kickboxing'}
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
        onMove={(to) => moveFrom && addCal({ kind: 'move', from: moveFrom, to, createdAt: Date.now() })}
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
  const [to, setTo] = useState('');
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
      <button
        className="btn-primary mt-3 w-full"
        disabled={!isValidKey(to) || to === from}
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
  const w = Number(week);
  const d = day as DayId;
  const rows = effectiveRows(program, w, d, adjs);
  const t = program.dayTemplates[d];
  if (!rows.length)
    return (
      <Page title="Sesión" back={() => nav(-1)}>
        No hay sesión.
      </Page>
    );
  const showCardio = t.optionalCardio && !program.optional.cardio.skipWeeks.includes(w);
  return (
    <Page title={`S${w} · Día ${d}`} back={() => nav(-1)}>
      <h2 className="mb-2">
        <span className="font-bold text-accent-text">{t.weekdayName}</span>{' '}
        <span className="text-muted">– {t.name}</span>
      </h2>
      <div className="-mx-4 overflow-x-auto px-4">
        <table className="w-full min-w-[620px] text-sm" aria-label={`Sesión semana ${w} día ${d}`}>
          <thead>
            <tr className="bg-navy text-left text-white">
              <th className="p-2">Ejercicio</th>
              <th className="p-2">Series×Reps</th>
              <th className="p-2">Carga</th>
              <th className="p-2">Descanso</th>
              <th className="p-2">Notas</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-line">
              <td className="p-2">{program.warmups[t.warmup].name}</td>
              <td className="p-2">{program.warmups[t.warmup].durationMin} min</td>
              <td className="p-2">—</td>
              <td className="p-2">—</td>
              <td className="p-2 text-muted">Ver Protocolos estándar</td>
            </tr>
            {rows.map((r) => (
              <tr
                key={r.index}
                className="border-b border-line align-top"
                data-raw={r.raw}
                data-shown={displayPrescription(r)}
              >
                <td className="p-2">
                  {r.role === 'backoff' ? (
                    <span className="pl-3 italic text-muted">Backoff</span>
                  ) : (
                    <>
                      <span className={r.role === 'top' ? 'font-bold text-[#7FA3C4]' : ''}>
                        {r.exercise.superset && (
                          <span className="text-accent-text">{r.exercise.superset} </span>
                        )}
                        {r.label}
                      </span>
                      {r.role === 'top' && <span className="ml-1 italic text-muted">Top</span>}
                    </>
                  )}
                </td>
                <td className="num p-2">{setsRepsText(r)}</td>
                <td className="num p-2">
                  {loadText(r)}
                  {r.adjusted && (
                    <span className="ml-1 text-xs text-muted line-through">
                      {r.load.type === 'bw_plus' ? '+' : ''}
                      {r.originalKg} kg
                    </span>
                  )}
                </td>
                <td className="p-2 text-muted">{r.exercise.rest}</td>
                <td className="p-2 text-muted">{noteText(r, r.exercise)}</td>
              </tr>
            ))}
            {t.optionalNeck && (
              <tr className="border-b border-line">
                <td className="p-2">{program.optional.neck.label}</td>
                <td className="p-2">2×15</td>
                <td className="p-2">—</td>
                <td className="p-2">45 s</td>
                <td className="p-2 text-muted">{program.optional.neck.prescription}</td>
              </tr>
            )}
            {showCardio && (
              <tr className="border-b border-line">
                <td className="p-2">{program.optional.cardio.label}</td>
                <td className="p-2">20-30 min</td>
                <td className="p-2">—</td>
                <td className="p-2">—</td>
                <td className="p-2 text-muted">{program.optional.cardio.prescription}</td>
              </tr>
            )}
            <tr>
              <td className="p-2">{program.warmups.cooldown.name}</td>
              <td className="p-2">{program.warmups.cooldown.durationMin} min</td>
              <td className="p-2">—</td>
              <td className="p-2">—</td>
              <td className="p-2 text-muted">Ver Protocolos estándar</td>
            </tr>
          </tbody>
        </table>
      </div>
    </Page>
  );
}
