import type { Metric, VersusLast } from '../../domain/exercises';
import { usePlanName } from '../../app/planName';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useCycle1, useCycle1Record, useProgram, useSettings, useToday } from '../../app/context';
import { db, type Session, type SetLog } from '../../data/db';
import {
  deleteSession,
  moveSession,
  patchSettings,
  plannedMondayOf,
  restoreSession,
  type SessionSnapshot,
} from '../../data/repo';
import { isPastBlock } from '../../data/block';
import { C1, C2, cycleOf, sourceOf } from '../../data/sources';
import { fmtKg, addDays, formatDateLong, isValidKey, mondayOf, type DayKey } from '../../domain/dates';
import type { EffectiveRow } from '../../domain/program';
import { secondsText } from './planned';
import { ChipScale, Icon, Sheet, Stepper, range, toast } from '../../ui/ui';

/** "80 kg × 8 · RIR 2", "+10 kg × 6", "PC × 12", "45 s", "40 m". */
export function setText(s: Pick<SetLog, 'kg' | 'reps' | 'rir' | 'seconds' | 'meters' | 'bodyweightKg'>) {
  const rir = s.rir !== null && s.rir !== undefined ? ` · RIR ${s.rir >= 4 ? '4+' : s.rir}` : '';
  if (s.seconds !== null && s.seconds !== undefined) return `${secondsText(s.seconds)}${rir}`;
  if (s.meters !== null && s.meters !== undefined) return `${s.meters} m${s.kg ? ` · ${s.kg} kg` : ''}`;
  // Con lastre: peso corporal + kg. Sin carga anotada: solo las repeticiones.
  if (s.bodyweightKg !== undefined) return `${s.kg ? `+${s.kg} kg` : 'PC'} × ${s.reps ?? '–'}${rir}`;
  if (!s.kg) return `${s.reps ?? '–'} reps${rir}`;
  return `${s.kg} kg × ${s.reps ?? '–'}${rir}`;
}

/** Lo que hiciste en la sesión, ejercicio por ejercicio, en el orden del plan. */
const UNIT: Record<Metric, string> = { '1rm': 'kg', carga: 'kg', reps: 'reps', tiempo: 's', distancia: 'm' };

/** El 1RM estimado de hoy y el cambio contra la última vez. Bajar un día es normal: va en gris, no en rojo. */
function Versus({ x, added }: { x: VersusLast; added?: boolean }) {
  const change = x.delta === null ? 0 : Math.round(Math.abs(x.delta) * 10) / 10;
  const up = (x.delta ?? 0) > 0;
  return (
    <span className="num shrink-0 whitespace-nowrap text-right text-sm text-muted">
      {x.metric === '1rm' && (
        <span>
          1RM {added && x.v > 0 ? '+' : ''}
          {fmtKg(x.v, 1)} kg{' '}
        </span>
      )}
      {x.delta === null ? (
        !x.prev && 'Primera vez'
      ) : !change ? (
        'Igual'
      ) : (
        <span className={up ? 'font-semibold text-ok' : ''}>
          <span aria-hidden>{up ? '▲ ' : '▼ '}</span>
          <span className="sr-only">{up ? 'Más: ' : 'Menos: '}</span>
          {fmtKg(change, 1)}{' '}
          {x.metric === '1rm' ? '' : x.metric === 'reps' && change === 1 ? 'rep' : UNIT[x.metric]}
        </span>
      )}
    </span>
  );
}

export function SetsDone({
  sets,
  rows,
  versus = [],
}: {
  sets: SetLog[];
  rows: EffectiveRow[];
  versus?: VersusLast[];
}) {
  const program = useProgram();
  const byRow = new Map<number, SetLog[]>();
  for (const s of [...sets].sort((a, b) => a.setIndex - b.setIndex))
    byRow.set(s.rowIndex, [...(byRow.get(s.rowIndex) ?? []), s]);
  const order = [...byRow.keys()].sort((a, b) => a - b);
  if (!order.length) return <p className="text-sm text-muted">No anotaste series en esta sesión.</p>;
  return (
    <ul className="space-y-3">
      {order.map((ri) => {
        const list = byRow.get(ri)!;
        const planned = rows[ri]?.sets ?? 0;
        const id = list[0].exerciseId;
        const name = program.exercises[id]?.name ?? id;
        // La serie principal y las de después son el mismo ejercicio: el cambio se dice una vez.
        const first = order.find((k) => byRow.get(k)![0].exerciseId === id) === ri;
        const x = first ? versus.find((v) => v.id === id) : undefined;
        return (
          <li key={ri}>
            <div className="flex items-baseline justify-between gap-3">
              <p className="font-semibold">{name}</p>
              {x && <Versus x={x} added={!!program.exercises[id]?.bodyweightLoad} />}
            </div>
            <ol className="num mt-1 flex flex-wrap gap-1.5 text-sm">
              {list.map((s, i) => (
                <li
                  key={s.id ?? i}
                  className={`rounded-lg px-2 py-1 ${s.setIndex >= planned ? 'ring-1 ring-accent' : 'bg-raised'}`}
                >
                  {setText(s)}
                  {s.setIndex >= planned && <span className="ml-1 text-xs text-accent-text">extra</span>}
                  {s.broken && <span className="ml-1 text-xs text-bad">técnica rota</span>}
                </li>
              ))}
            </ol>
          </li>
        );
      })}
    </ul>
  );
}

/** Fecha, duración, RPE y notas de una sesión terminada (modo editar). */
export function SessionDetailsCard({ session }: { session: Session }) {
  const today = useToday();
  const program = useProgram();
  const c1 = useCycle1();
  const rec = useCycle1Record();
  const isC2 = cycleOf(session) === C2;
  const bounds = useLiveQuery(async () => {
    if (isPastBlock(session.cycleId)) {
      // Un bloque ya terminado: dentro de la misma semana.
      const mon = mondayOf(session.date);
      const end = addDays(mon, 6);
      return { min: mon, max: end < today ? end : today };
    }
    if (!isC2) {
      const min = rec?.startDate ?? c1?.history.cycle.startDate ?? session.date;
      return { min: min < session.date ? min : session.date, max: today };
    }
    // Ciclo 2: dentro de su semana del plan, para que siga contando como hecha esa semana.
    const mon = await plannedMondayOf(program, session.week);
    if (!mon) return { min: session.date, max: session.date };
    const sun = addDays(mon, 6);
    const max = sun < today ? sun : today;
    return max < mon ? { min: session.date, max: session.date } : { min: mon, max };
  }, [isC2, program, session.week, session.date, today, rec?.startDate, c1]);
  const [date, setDate] = useState<DayKey>(session.date);
  const [notes, setNotes] = useState(session.notes ?? '');
  useEffect(() => setDate(session.date), [session.date]);
  const ok = (v: string) => !!bounds && isValidKey(v) && v >= bounds.min && v <= bounds.max;
  const patch = (p: Partial<Session>) => db.sessions.update(session.id!, p);

  return (
    <section className="card space-y-4" aria-label="Datos de la sesión">
      <h2 className="h2">Datos de la sesión</h2>
      <label className="block">
        <span className="label">Fecha en que la hiciste</span>
        <input
          type="date"
          className="field"
          value={date}
          min={bounds?.min}
          max={bounds?.max}
          onChange={async (e) => {
            const v = e.target.value;
            setDate(v);
            if (ok(v)) {
              await moveSession(session.id!, v);
              toast(`Fecha cambiada al ${formatDateLong(v)}`);
            }
          }}
        />
        {bounds && (
          <span className={`mt-1 block text-xs ${date && !ok(date) ? 'text-warn' : 'text-muted'}`}>
            {isC2
              ? `Dentro de la semana ${session.week}: del ${formatDateLong(bounds.min)} al ${formatDateLong(bounds.max)}.`
              : `Entre el ${formatDateLong(bounds.min)} y hoy.`}
          </span>
        )}
      </label>
      <div>
        <p className="label">Duración (minutos)</p>
        <Stepper
          value={session.durationMin ?? 0}
          onChange={(v) => patch({ durationMin: Math.max(1, v) })}
          step={5}
          label="Duración"
          suffix="min"
        />
      </div>
      <div>
        <p className="label">RPE de la sesión (1 = muy fácil, 10 = máximo)</p>
        <ChipScale
          label="RPE de la sesión"
          value={session.rpe ?? null}
          onChange={(v) => patch({ rpe: v })}
          options={range(1, 10)}
        />
      </div>
      <label className="block">
        <span className="label">Notas</span>
        <textarea
          className="field"
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          onBlur={() => patch({ notes: notes.trim() || undefined })}
        />
      </label>
    </section>
  );
}

/**
 * Borrar (sesión terminada) o descartar (en curso). Hay deshacer. Si la sesión fue la que arrancó
 * el ciclo 2 y no queda otra, ofrece volver a la fecha de inicio de antes.
 */
export function DeleteSessionSheet({
  session,
  open,
  onClose,
}: {
  session: Session;
  open: boolean;
  onClose: () => void;
}) {
  const nav = useNavigate();
  const settings = useSettings();
  const plan = usePlanName();
  const [busy, setBusy] = useState(false);
  const [revert, setRevert] = useState(true);
  const setsCount =
    useLiveQuery(() => db.sets.where('sessionId').equals(session.id!).count(), [session.id]) ?? 0;
  const isC2 = cycleOf(session) === C2;
  const othersC2 =
    useLiveQuery(
      () =>
        db.sessions
          .filter((s) => s.id !== session.id && cycleOf(s) === C2 && sourceOf(s) === 'registrado')
          .count(),
      [session.id],
    ) ?? 1;
  const lastC2 = isC2 && othersC2 === 0;
  const prev = settings?.prevStartDate;
  const canRevert = lastC2 && !!prev && !!settings && prev !== settings.startDate;
  const done = session.status === 'done';

  return (
    <Sheet open={open} onClose={onClose} title={done ? 'Borrar esta sesión' : 'Descartar esta sesión'}>
      <div className="space-y-4 text-sm">
        <p>
          Se borran el{' '}
          <b>
            Día {session.day} · Semana {session.week}
          </b>{' '}
          del {formatDateLong(session.date)} y sus <b>{setsCount}</b> series. Deja de contar en récords,
          gráficas y el mapa de músculos.
        </p>
        {session.cycleId === C1 && (
          <p className="text-muted">
            La versión estimada del ciclo 1 se queda en el historial como estaba (sin contar), y puedes volver
            a registrar esta sesión cuando la hagas.
          </p>
        )}
        {canRevert && (
          <label className="flex min-h-[44px] items-center gap-3">
            <input
              type="checkbox"
              className="h-6 w-6"
              checked={revert}
              onChange={(e) => setRevert(e.target.checked)}
            />
            <span>
              Volver a empezar {plan.the} el <b>{formatDateLong(prev!)}</b>, como estaba antes
            </span>
          </label>
        )}
        {lastC2 && !canRevert && settings && (
          <p className="text-muted">
            La semana 1 {plan.of} sigue empezando el {formatDateLong(settings.startDate)}. Si no quieres
            empezar todavía, cambia la fecha en Ajustes → Perfil.
          </p>
        )}
        <button
          className="btn w-full border border-bad text-bad"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const snap: SessionSnapshot | undefined = await deleteSession(session.id!);
              if (!snap) return toast('Esta sesión no se puede borrar.');
              const before = settings?.startDate;
              const reverted = canRevert && revert && !!before;
              if (reverted) await patchSettings({ startDate: prev!, prevStartDate: undefined });
              onClose();
              nav('/', { replace: true });
              toast(done ? 'Sesión borrada' : 'Sesión descartada', {
                label: 'Deshacer',
                run: async () => {
                  await restoreSession(snap);
                  if (reverted) await patchSettings({ startDate: before!, prevStartDate: prev });
                  toast('Sesión recuperada');
                },
              });
            } finally {
              setBusy(false);
            }
          }}
        >
          <Icon name="trash" /> {done ? 'Borrar sesión' : 'Descartar sesión'}
        </button>
        <button className="btn-ghost w-full" onClick={onClose}>
          Cancelar
        </button>
      </div>
    </Sheet>
  );
}
