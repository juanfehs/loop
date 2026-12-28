import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useProgram } from '../../app/context';
import type { Session } from '../../data/db';
import { canEditSession } from '../../data/repo';
import { isReal, sourceOf } from '../../data/sources';
import { formatDate } from '../../domain/dates';
import { dayName } from '../../domain/program';
import { Num } from '../../ui/Num';
import { Icon, Page } from '../../ui/ui';
import { SuggestionsCard, TriedToday } from './Suggestions';
import { prCardBlob, shareOrDownload } from './prCard';
import { MUSCLE_NAMES } from '../../domain/training';
import { Body3D } from '../../ui/body3d/Body3D';
import { sessionLevels, topMuscles } from '../historia/story';
import { useSessionResult } from './result';
import { DeleteSessionSheet, SetsDone } from './SessionEdit';

export function Summary({ session }: { session: Session }) {
  const program = useProgram();
  const nav = useNavigate();
  const [deleting, setDeleting] = useState(false);
  const editable = canEditSession(session);
  const { sets, rows, prs, versus, compared, better, tonnage, totalReps, bodyweight, deload } =
    useSessionResult(session);
  const planned = rows.reduce((a, r) => a + r.sets, 0);
  const levels = sessionLevels(sets, program.exercises);
  const muscles = topMuscles(levels);
  const extras = sets.filter((s) => s.setIndex >= (rows[s.rowIndex]?.sets ?? 0)).length;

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
        {deload && sets.length > 0 ? (
          <section className="card" aria-label="Contra la última vez">
            <p className="text-[24px] font-light leading-tight tracking-tight">Descarga hecha</p>
            <p className="mt-1.5 text-sm text-muted">
              Esta semana toca levantar menos para recuperarte: hoy no se compara con la última vez.
            </p>
          </section>
        ) : (
          compared.length > 0 && (
            <section className="card" aria-label="Contra la última vez">
              {better > 0 ? (
                <p className="num text-[52px] font-light leading-none tracking-tight">
                  <Num>{String(better)}</Num>{' '}
                  <span className="text-[17px] tracking-normal text-muted">
                    de {compared.length} mejor que la última vez
                  </span>
                </p>
              ) : (
                <p className="text-[24px] font-light leading-tight tracking-tight">Entreno sumado</p>
              )}
              <p className="mt-2 text-sm text-muted">
                {better > 0
                  ? 'Compara la mejor serie de cada ejercicio con la del entreno anterior.'
                  : 'Hoy ningún ejercicio superó la última vez. Un día suelto no dice mucho: lo que cuenta es la línea de varias semanas, en Progreso.'}
              </p>
            </section>
          )
        )}
        <section className="card">
          {muscles.length > 0 && (
            <Body3D
              levels={levels}
              palette="stim"
              label={`Lo que más trabajaste: ${muscles.join(', ')}`}
              names={MUSCLE_NAMES}
              className="mb-4 h-[300px]"
            />
          )}
          <p className="text-sm text-muted">
            {formatDate(session.date)} · Semana {session.week}
            {bodyweight && ' · sin equipo'}
          </p>
          <h2 className="mt-0.5 text-[22px] font-semibold leading-tight tracking-tight">
            Día {session.day} – {dayName(program, session.week, session.day)}
          </h2>
          {muscles.length > 0 && <p className="mt-1 text-[15px] text-muted">{muscles.join(' · ')}</p>}
          <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-5">
            <Metric label="Duración" value={String(session.durationMin ?? '–')} unit="min" />
            <Metric
              label="Series"
              value={String(sets.length - extras)}
              unit={`de ${planned}${extras > 0 ? ` + ${extras} extra` : ''}`}
            />
            {bodyweight ? (
              <Metric label="Repeticiones" value={totalReps.toLocaleString('es-CO')} />
            ) : (
              <Metric label="Tonelaje" value={Math.round(tonnage).toLocaleString('es-CO')} unit="kg" />
            )}
            <Metric label="RPE de sesión" value={String(session.rpe ?? '–')} unit="de 10" />
          </dl>
          {sets.length > 0 && isReal(session) && (
            <Link to={`/historia/${session.id}`} className="btn-primary mt-5 w-full">
              <Icon name="share" /> Compartir en historias
            </Link>
          )}
        </section>

        {prs.length > 0 && (
          <section className="card pop" aria-label="Récords">
            <h2 className="h2">Récords personales</h2>
            <ul className="group-rows mt-1">
              {prs.map((p) => (
                <li key={p.id} className="flex items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] text-muted">{p.name}</p>
                    <p className="num text-[24px] font-light leading-tight tracking-tight">{p.load}</p>
                    <p className="num text-sm text-muted">1RM estimado: {p.e1rm}</p>
                  </div>
                  <button
                    className="btn-icon shrink-0"
                    aria-label={`Compartir récord de ${p.name}`}
                    onClick={async () => {
                      const blob = await prCardBlob({
                        exercise: p.name,
                        load: p.load,
                        detail: `e1RM ${p.e1rm}`,
                        date: formatDate(session.date),
                        week: session.week,
                      });
                      await shareOrDownload(blob, `loop-record-${p.id}.png`, 'Nuevo récord');
                    }}
                  >
                    <Icon name="share" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="card space-y-2" aria-label="Lo que hiciste">
          <h2 className="text-sm font-bold text-muted">Lo que hiciste</h2>
          <SetsDone
            sets={sets}
            rows={rows}
            versus={deload ? versus.map((x) => ({ ...x, delta: null })) : versus}
          />
        </section>

        <TriedToday sessionId={session.id!} />
        <SuggestionsCard sessionId={session.id} />
        {session.notes && <p className="card text-sm">{session.notes}</p>}
        <Link to="/" className="btn-ghost w-full">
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

function Metric({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div>
      <dt className="text-[15px] text-muted">{label}</dt>
      <dd className="num text-[36px] font-light leading-tight tracking-tight">
        {value}
        {unit && <span className="text-[15px] font-normal tracking-normal text-muted"> {unit}</span>}
      </dd>
    </div>
  );
}
