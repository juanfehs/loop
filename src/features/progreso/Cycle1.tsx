import { keyLifts } from '../../builder/routine';
import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useCycle1, useCycle1Record, useProgram } from '../../app/context';
import { db, type SetLog } from '../../data/db';
import {
  C1,
  C1_MAIN_LIFTS,
  completeReportedReps,
  confirmRow,
  correctRow,
  cycleOf,
  isReal,
  markWeekReviewed,
  sourceOf,
} from '../../data/cycles';
import { SOURCE_LABEL } from '../../data/sources';
import { baselineE1rm } from '../../data/analytics';
import { formatDate, formatDateLong, fmtKg } from '../../domain/dates';
import { useSheets } from './sheets';
import { Icon, Info, NumberInput, Section, Sheet, toast } from '../../ui/ui';

export type Scope = 'c1' | 'c2' | 'todo';

/** Selector Ciclo 1 · Ciclo 2 · Todo (solo si el ciclo 1 está importado). */
export function ScopeSelector({ scope, onChange }: { scope: Scope; onChange: (s: Scope) => void }) {
  const opts: [Scope, string][] = [
    ['c1', 'Ciclo 1'],
    ['c2', 'Ciclo 2'],
    ['todo', 'Todo'],
  ];
  return (
    <div className="segmented mb-3" role="radiogroup" aria-label="Ciclo">
      {opts.map(([k, l]) => (
        <button key={k} role="radio" aria-checked={scope === k} onClick={() => onChange(k)}>
          {l}
        </button>
      ))}
    </div>
  );
}

export const COLORS = {
  estimado: '#94A3B8',
  reportado: '#D4A72C',
  confirmado: '#2BB07F',
  registrado: 'rgb(var(--c-data))',
};

export function SourceLegend() {
  const item = (c: string, label: string, desc: string, dashed?: boolean) => (
    <li className="flex items-start gap-2">
      <span
        aria-hidden
        className="mt-1.5 inline-block h-0 w-5 shrink-0"
        style={{ borderTop: `3px ${dashed ? 'dashed' : 'solid'} ${c}` }}
      />
      <span>
        <b>{label}</b> <span className="text-muted">{desc}</span>
      </span>
    </li>
  );
  return (
    <ul className="space-y-1 text-xs" aria-label="Leyenda">
      {item(COLORS.estimado, 'Estimado', '— ciclo 1 según el manual (no es un récord).', true)}
      {item(COLORS.reportado, 'Reportado', '— marcas que contaste (punto).')}
      {item(COLORS.confirmado, 'Confirmado', '— lo revisaste en "Revisa tu ciclo 1" (punto).')}
      {item(COLORS.registrado, 'Registrado', '— series anotadas en la app.')}
    </ul>
  );
}

/** Resumen del ciclo 1 con lo que hay en la base (estimado y real separados). */
export function Cycle1Numbers() {
  const c1 = useCycle1();
  const rec = useCycle1Record();
  const sessions = useLiveQuery(() => db.sessions.where('cycleId').equals(C1).toArray(), []) ?? [];
  const sets = useLiveQuery(() => db.sets.where('cycleId').equals(C1).toArray(), []) ?? [];
  const weights =
    useLiveQuery(
      async () =>
        rec
          ? (
              await db.dailyLogs.where('date').between(rec.startDate, rec.endDate, true, true).toArray()
            ).filter((d) => d.weightKg)
          : [],
      [rec?.startDate, rec?.endDate],
    ) ?? [];
  if (!c1 || !rec) return null;
  const done = sessions.filter((s) => s.status === 'done');
  const realSets = sets.filter(isReal).length;
  const tonnage = sets
    .filter((s) => s.kg && s.reps && !c1.program.exercises[s.exerciseId]?.bodyweightLoad && s.rowIndex >= 0)
    .reduce((a, s) => a + s.kg! * s.reps!, 0);
  const w0 = weights[0]?.weightKg;
  const w1 = weights[weights.length - 1]?.weightKg;
  const stat = (label: string, value: string, sub?: string) => (
    <div className="rounded-2xl bg-surface p-2">
      <p className="text-xs text-muted">{label}</p>
      <p className="font-bold">{value}</p>
      {sub && <p className="text-xs text-muted">{sub}</p>}
    </div>
  );
  return (
    <Section
      title="Ciclo 1 en números"
      right={
        <Info>
          <p>
            Las sesiones importadas son estimaciones del manual (rangos al valor menor). El volumen total es
            estimado y no cuenta para récords, hallazgos ni adherencia.
          </p>
        </Info>
      }
    >
      <div className="num grid grid-cols-2 gap-2 text-center text-sm">
        {stat('Sesiones', `${done.length}`, `${rec.startDate.slice(5)} → ${rec.endDate.slice(5)}`)}
        {stat('Semanas revisadas', `${rec.reviewedWeeks?.length ?? 0}/${c1.history.weeks.length}`)}
        {stat('Volumen (estimado)', `${Math.round(tonnage / 1000)} t`, 'kg × reps')}
        {stat('Series reales', `${realSets}`, 'reportadas o confirmadas')}
        {w0 && w1 && stat('Peso', `${fmtKg(w0)} → ${fmtKg(w1)} kg`, 'aprox.')}
      </div>
    </Section>
  );
}

interface Best {
  v: number;
  set?: SetLog;
  source: string;
}

/** Récords: máximo entre línea base, reportado, confirmado y registrado (con la fuente). */
export function RecordsBoard({ allSets, bw }: { allSets: SetLog[]; bw: number }) {
  const program = useProgram();
  const [fix, setFix] = useState<SetLog | null>(null);
  const [reps, setReps] = useState('');
  const rows = useMemo(() => {
    // Con el catálogo del creador hay muchos ejercicios: solo los de tu plan y los que ya hiciste.
    const shown = program.builder
      ? new Set([...keyLifts(program).map((e) => e.id), ...allSets.filter(isReal).map((s) => s.exerciseId)])
      : null;
    return Object.values(program.exercises)
      .filter((e) => e.e1rm && (!shown || shown.has(e.id)))
      .map((e) => {
        const cands: Best[] = [];
        const base = baselineE1rm(program, e.id, bw);
        if (base) cands.push({ v: base, source: 'línea base' });
        for (const s of allSets) {
          if (s.exerciseId !== e.id || !s.e1rm || !isReal(s)) continue;
          cands.push({
            v: e.bodyweightLoad ? s.e1rm - (s.bodyweightKg ?? 0) : s.e1rm,
            set: s,
            source: `${SOURCE_LABEL[sourceOf(s)]}${cycleOf(s) === C1 ? ' · ciclo 1' : ''}`,
          });
        }
        const best = cands.sort((a, b) => b.v - a.v)[0];
        const noReps = allSets.filter(
          (s) =>
            s.exerciseId === e.id && sourceOf(s) === 'reportado' && (s.reps === null || s.reps === undefined),
        );
        return { e, best, noReps };
      });
  }, [program, allSets, bw]);
  const { openExercise } = useSheets();
  return (
    <Section
      title="Récords (e1RM)"
      right={
        <Info>
          <p>
            El mejor e1RM entre la línea base del programa, tus marcas reportadas, las series confirmadas y lo
            registrado en la app. Lo estimado del ciclo 1 no cuenta.
          </p>
        </Info>
      }
    >
      <ul className="group-list text-sm">
        {rows.map(({ e, best, noReps }) => {
          const plus = e.bodyweightLoad ? '+' : '';
          return (
            <li key={e.id} className="relative px-3 py-2.5">
              <div className="flex items-baseline justify-between gap-2">
                {best?.set ? (
                  <button
                    className="flex items-center gap-1 text-left after:absolute after:inset-0"
                    onClick={() => openExercise(e.id)}
                  >
                    {e.name} <Icon name="next" size={14} className="shrink-0 text-muted" />
                  </button>
                ) : (
                  <span>{e.name}</span>
                )}
                <span className="num whitespace-nowrap font-semibold">
                  {best ? `${plus}${fmtKg(best.v)} kg` : '–'}
                </span>
              </div>
              {best && (
                <p className="num text-xs text-muted">
                  {best.source}
                  {best.set &&
                    ` · ${plus}${fmtKg(best.set.kg ?? 0)} × ${best.set.reps} · ${formatDate(best.set.date)}`}
                </p>
              )}
              {noReps.map((s) => (
                <p key={s.id} className="num mt-1 flex items-center justify-between gap-2 text-xs">
                  <span>
                    {plus}
                    {fmtKg(s.kg ?? 0)} kg (reps sin registrar) · {formatDate(s.date)}
                  </span>
                  <button
                    className="btn-ghost btn-sm relative z-10"
                    onClick={() => {
                      setFix(s);
                      setReps('');
                    }}
                  >
                    Completar reps
                  </button>
                </p>
              ))}
            </li>
          );
        })}
      </ul>
      <Sheet open={!!fix} onClose={() => setFix(null)} title="Completar repeticiones">
        {fix && (
          <div className="space-y-4">
            <p className="text-sm">
              {program.exercises[fix.exerciseId]?.name}: {fmtKg(fix.kg ?? 0)} kg el {formatDateLong(fix.date)}
              . Se calcula el e1RM con RIR 0 (serie al fallo).
            </p>
            <NumberInput label="Repeticiones" value={reps} onChange={setReps} />
            <button
              className="btn-primary w-full"
              disabled={!(Number(reps) >= 1)}
              onClick={async () => {
                await completeReportedReps(fix.id!, Math.round(Number(reps)));
                setFix(null);
                toast('Marca completada');
              }}
            >
              Guardar
            </button>
          </div>
        )}
      </Sheet>
    </Section>
  );
}

/* ---------- Asistente "Revisa tu ciclo 1" ---------- */

export function Cycle1Review() {
  const c1 = useCycle1();
  const rec = useCycle1Record();
  const [open, setOpen] = useState(false);
  const [week, setWeek] = useState<number | null>(null);
  if (!c1 || !rec?.importedAt) return null;
  const total = c1.history.weeks.length;
  const reviewed = new Set(rec.reviewedWeeks ?? []);
  const next = c1.history.weeks.map((w) => w.week).find((w) => !reviewed.has(w));
  const cur = week ?? next ?? 1;
  return (
    <Section title="Revisa tu ciclo 1">
      <p className="text-sm text-muted">
        Semana por semana: confirma las series clave ("Así fue") o corrígelas. Lo confirmado cuenta como real.
        Puedes dejarlo a medias.
      </p>
      <div className="flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface" aria-hidden>
          <div
            className="h-2 rounded-full bg-accent-text"
            style={{ width: `${(reviewed.size / total) * 100}%` }}
          />
        </div>
        <span className="num text-sm font-semibold">
          Semanas revisadas: {reviewed.size}/{total}
        </span>
      </div>
      <button
        className="btn-primary w-full"
        onClick={() => {
          setWeek(next ?? 1);
          setOpen(true);
        }}
      >
        {reviewed.size ? (next ? `Seguir con la semana ${next}` : 'Revisar otra vez') : 'Empezar la revisión'}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={`Ciclo 1 · Semana ${cur}`}>
        <ReviewWeek
          week={cur}
          reviewed={reviewed.has(cur)}
          total={total}
          onWeek={setWeek}
          onDone={async () => {
            await markWeekReviewed(cur);
            if (cur < total) setWeek(cur + 1);
            else {
              setOpen(false);
              toast('Revisión del ciclo 1 terminada');
            }
          }}
        />
      </Sheet>
    </Section>
  );
}

function ReviewWeek({
  week,
  reviewed,
  total,
  onWeek,
  onDone,
}: {
  week: number;
  reviewed: boolean;
  total: number;
  onWeek: (w: number) => void;
  onDone: () => void;
}) {
  const c1 = useCycle1();
  const sessions =
    useLiveQuery(
      async () =>
        (await db.sessions.where('cycleId').equals(C1).toArray())
          .filter((s) => s.week === week)
          .sort((a, b) => (a.date < b.date ? -1 : 1)),
      [week],
    ) ?? [];
  const sets =
    useLiveQuery(
      async () => (await db.sets.where('cycleId').equals(C1).toArray()).filter((s) => s.week === week),
      [week],
    ) ?? [];
  if (!c1) return null;
  return (
    <div className="space-y-4">
      {sessions.length === 0 && (
        <p className="text-sm text-muted">No hay sesiones importadas en esta semana.</p>
      )}
      {sessions.map((s) => {
        const rows = new Map<number, SetLog[]>();
        for (const x of sets)
          if (
            x.sessionId === s.id &&
            C1_MAIN_LIFTS.includes(x.exerciseId) &&
            x.rowIndex >= 0 &&
            x.role !== 'backoff'
          )
            rows.set(x.rowIndex, [...(rows.get(x.rowIndex) ?? []), x]);
        return (
          <section key={s.id} aria-label={`Día ${s.day}`}>
            <h3 className="eyebrow mb-1">
              Día {s.day} · {formatDateLong(s.date)}
            </h3>
            <ul className="group-list text-sm">
              {[...rows.entries()]
                .sort(([a], [b]) => a - b)
                .map(([rowIndex, list]) => (
                  <ReviewRow
                    key={rowIndex}
                    sessionId={s.id!}
                    rowIndex={rowIndex}
                    sets={list}
                    name={c1.program.exercises[list[0].exerciseId]?.name ?? list[0].exerciseId}
                  />
                ))}
              {rows.size === 0 && <li className="px-3 py-2 text-muted">Sin básicos en esta sesión.</li>}
            </ul>
          </section>
        );
      })}
      <div className="flex gap-2">
        <button className="btn-ghost flex-1" disabled={week <= 1} onClick={() => onWeek(week - 1)}>
          ← Semana {week - 1 || ''}
        </button>
        <button className="btn-primary flex-[2]" onClick={onDone}>
          {reviewed ? 'Revisada · seguir' : week < total ? 'Semana revisada · seguir' : 'Terminar'}
        </button>
      </div>
    </div>
  );
}

function ReviewRow({
  sessionId,
  rowIndex,
  sets,
  name,
}: {
  sessionId: number;
  rowIndex: number;
  sets: SetLog[];
  name: string;
}) {
  const first = [...sets].sort((a, b) => a.setIndex - b.setIndex)[0];
  const [edit, setEdit] = useState(false);
  const [kg, setKg] = useState('');
  const [reps, setReps] = useState('');
  const [rir, setRir] = useState('');
  const src = sourceOf(first);
  const num = (v: string) => (v.trim() === '' ? null : Number(v.replace(',', '.')));
  return (
    <li className="space-y-2 px-3 py-2">
      <div className="flex items-baseline justify-between gap-2">
        <span>{name}</span>
        <span className="num whitespace-nowrap font-semibold">
          {sets.length} × {first.kg !== null && first.kg !== undefined ? `${fmtKg(first.kg)} kg × ` : ''}
          {first.reps ?? '–'}
          {first.rir !== null && first.rir !== undefined ? ` · RIR ${first.rir}` : ''}
        </span>
      </div>
      <p className="text-xs text-muted">
        {SOURCE_LABEL[src]}
        {first.unverified ? ' · por confirmar' : ''}
      </p>
      {edit ? (
        <div className="space-y-2">
          <div className="grid grid-cols-3 gap-2">
            <NumberInput label="kg" value={kg} onChange={setKg} />
            <NumberInput label="Reps" value={reps} onChange={setReps} />
            <NumberInput label="RIR" value={rir} onChange={setRir} />
          </div>
          <div className="flex gap-2">
            <button className="btn-ghost btn-sm flex-1" onClick={() => setEdit(false)}>
              Cancelar
            </button>
            <button
              className="btn-primary btn-sm flex-1"
              onClick={async () => {
                await correctRow(sessionId, rowIndex, { kg: num(kg), reps: num(reps), rir: num(rir) });
                setEdit(false);
                toast('Corregido y confirmado');
              }}
            >
              Guardar
            </button>
          </div>
        </div>
      ) : (
        <div className="flex gap-2">
          <button
            className="btn-ghost btn-sm flex-1"
            disabled={src !== 'plan_importado'}
            onClick={() => void confirmRow(sessionId, rowIndex)}
          >
            {src === 'plan_importado' ? 'Así fue' : 'Confirmado'}
          </button>
          <button
            className="btn-ghost btn-sm flex-1"
            onClick={() => {
              setKg(first.kg?.toString() ?? '');
              setReps(first.reps?.toString() ?? '');
              setRir(first.rir?.toString() ?? '');
              setEdit(true);
            }}
          >
            Cambiar
          </button>
        </div>
      )}
    </li>
  );
}
