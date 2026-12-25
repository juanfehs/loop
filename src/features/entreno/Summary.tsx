import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useLoadAdjustments, useProgram } from '../../app/context';
import { db, type Session } from '../../data/db';
import { canEditSession, sessionPRs } from '../../data/repo';
import { cycleOf, SE, sourceOf } from '../../data/sources';
import { formatDate, fmtKg } from '../../domain/dates';
import { dayName, effectiveRows } from '../../domain/program';
import { Icon, Page } from '../../ui/ui';
import { SuggestionsCard, TriedToday } from './Suggestions';
import { prCardBlob, shareOrDownload } from './prCard';
import { DeleteSessionSheet, SetsDone } from './SessionEdit';

export function Summary({ session }: { session: Session }) {
  const program = useProgram();
  const adjs = useLoadAdjustments();
  const nav = useNavigate();
  const [deleting, setDeleting] = useState(false);
  const editable = canEditSession(session);
  const sets =
    useLiveQuery(() => db.sets.where('sessionId').equals(session.id!).toArray(), [session.id]) ?? [];
  const prs = useLiveQuery(() => sessionPRs(program, session.id!), [session.id, sets.length]) ?? [];
  const rows = effectiveRows(program, session.week, session.day, adjs);
  const planned = rows.reduce((a, r) => a + r.sets, 0);
  const extras = sets.filter((s) => s.setIndex >= (rows[s.rowIndex]?.sets ?? 0)).length;
  const tonnage = sets.reduce((a, s) => a + (s.kg ?? 0) * (s.reps ?? 0), 0);
  // Sin equipo el kg es solo la mochila: se muestran las repeticiones en vez del tonelaje.
  const bodyweight = cycleOf(session) === SE;
  const totalReps = sets.reduce((a, s) => a + (s.reps ?? 0), 0);
  const mains = [
    ...new Set(sets.filter((s) => program.exercises[s.exerciseId]?.e1rm && s.e1rm).map((s) => s.exerciseId)),
  ];

  return (
    <Page
      title="Resumen de la sesión"
      right={
        <Link to="/" className="btn-ghost btn-sm">
          Hoy
        </Link>
      }
    >
      <div className="space-y-4">
        <section className="card">
          <p className="text-sm text-muted">
            {formatDate(session.date)} · Semana {session.week}
            {bodyweight && ' · sin equipo'}
          </p>
          <h2 className="h2">
            Día {session.day} – {dayName(program, session.week, session.day)}
          </h2>
          <dl className="num mt-3 grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-muted">Duración</dt>
              <dd className="text-xl font-bold">{session.durationMin ?? '–'} min</dd>
            </div>
            <div>
              <dt className="text-muted">RPE de sesión</dt>
              <dd className="text-xl font-bold">{session.rpe ?? '–'}</dd>
            </div>
            <div>
              <dt className="text-muted">Series</dt>
              <dd className="text-xl font-bold">
                {sets.length - extras}/{planned}
                {extras > 0 && <span className="ml-1 text-sm font-normal text-muted">+ {extras} extra</span>}
              </dd>
            </div>
            {bodyweight ? (
              <div>
                <dt className="text-muted">Repeticiones</dt>
                <dd className="text-xl font-bold">{totalReps.toLocaleString('es-CO')}</dd>
              </div>
            ) : (
              <div>
                <dt className="text-muted">Tonelaje</dt>
                <dd className="text-xl font-bold">{Math.round(tonnage).toLocaleString('es-CO')} kg</dd>
              </div>
            )}
          </dl>
        </section>

        {prs.length > 0 && (
          <section className="card pop space-y-2 ring-2 ring-b4" aria-label="Récords">
            <h2 className="h2 text-b4">Récords personales</h2>
            <ul className="space-y-2">
              {prs.map((p) => {
                const ex = program.exercises[p.exerciseId];
                const bw = sets.find((s) => s.exerciseId === p.exerciseId)?.bodyweightKg ?? 0;
                const shown = ex.bodyweightLoad ? p.e1rm - bw : p.e1rm;
                return (
                  <li key={p.exerciseId} className="flex items-center gap-2">
                    <div className="flex-1">
                      <p className="font-semibold">{ex.name}</p>
                      <p className="num text-sm text-muted">
                        {ex.bodyweightLoad ? '+' : ''}
                        {p.kg} kg × {p.reps} · e1RM {ex.bodyweightLoad ? '+' : ''}
                        {fmtKg(shown)} kg
                      </p>
                    </div>
                    <button
                      className="btn-ghost btn-sm"
                      aria-label={`Compartir récord de ${ex.name}`}
                      onClick={async () => {
                        const blob = await prCardBlob({
                          exercise: ex.name,
                          load: `${ex.bodyweightLoad ? '+' : ''}${p.kg} kg × ${p.reps}`,
                          detail: `e1RM ${ex.bodyweightLoad ? '+' : ''}${fmtKg(shown)} kg`,
                          date: formatDate(session.date),
                          week: session.week,
                        });
                        await shareOrDownload(blob, `loop-record-${p.exerciseId}.png`, 'Nuevo récord');
                      }}
                    >
                      <Icon name="share" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {mains.length > 0 && (
          <section className="card">
            <h2 className="mb-2 text-sm font-bold text-muted">e1RM de hoy</h2>
            <ul className="num space-y-1 text-sm">
              {mains.map((id) => {
                const best = sets
                  .filter((s) => s.exerciseId === id)
                  .sort((a, b) => (b.e1rm ?? 0) - (a.e1rm ?? 0))[0];
                const ex = program.exercises[id];
                const v = (best.e1rm ?? 0) - (ex.bodyweightLoad ? (best.bodyweightKg ?? 0) : 0);
                return (
                  <li key={id} className="flex justify-between">
                    <span>{ex.name}</span>
                    <span className="font-semibold">
                      {ex.bodyweightLoad ? '+' : ''}
                      {fmtKg(v)} kg
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <section className="card space-y-2" aria-label="Lo que hiciste">
          <h2 className="text-sm font-bold text-muted">Lo que hiciste</h2>
          <SetsDone sets={sets} rows={rows} />
        </section>

        <TriedToday sessionId={session.id!} />
        <SuggestionsCard sessionId={session.id} />
        {session.notes && <p className="card text-sm">{session.notes}</p>}
        <Link to="/" className="btn-primary w-full">
          Listo
        </Link>
        {editable ? (
          <div className="grid grid-cols-2 gap-2">
            <button
              className="btn-ghost"
              onClick={() => nav(`/entreno/${session.id}?editar=1`, { replace: true })}
            >
              <Icon name="edit" /> Editar sesión
            </button>
            <button className="btn-ghost !text-bad" onClick={() => setDeleting(true)}>
              <Icon name="trash" /> Borrar
            </button>
          </div>
        ) : (
          <p className="text-center text-xs text-muted">
            {sourceOf(session) === 'plan_importado' ? 'Sesión estimada' : 'Sesión reportada'} del historial
            del ciclo 1: no se edita aquí.
          </p>
        )}
        <DeleteSessionSheet session={session} open={deleting} onClose={() => setDeleting(false)} />
      </div>
    </Page>
  );
}
