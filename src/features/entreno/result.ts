import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useLoadAdjustments, useProgram } from '../../app/context';
import { db, type Session } from '../../data/db';
import { sessionPRs } from '../../data/repo';
import { cycleOf, isReal, SE } from '../../data/sources';
import { fmtKg } from '../../domain/dates';
import { versusLast } from '../../domain/exercises';
import { effectiveRows, weekInfo } from '../../domain/program';

/** Lo que dejó un entreno terminado: lo usan el resumen y la imagen para compartir. */
export function useSessionResult(session: Session) {
  const program = useProgram();
  const adjs = useLoadAdjustments();
  const logged = useLiveQuery(() => db.sets.where('sessionId').equals(session.id!).toArray(), [session.id]);
  const sets = logged ?? [];
  const found = useLiveQuery(() => sessionPRs(program, session.id!), [program, session.id, sets.length]);
  const rows = effectiveRows(program, session.week, session.day, adjs);
  const ids = [...new Set(sets.map((s) => s.exerciseId))].sort();
  const history = useLiveQuery(
    async () => (await db.sets.where('exerciseId').anyOf(ids).toArray()).filter((s) => isReal(s)),
    [ids.join(), logged],
  );
  const versus = useMemo(
    () => versusLast(history ?? [], program.exercises, session.date).filter((x) => ids.includes(x.id)),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `ids` ya va dentro de `history`
    [history, program, session.date],
  );
  const compared = versus.filter((x) => x.delta !== null);
  const prs = (found ?? []).map((p) => {
    const ex = program.exercises[p.exerciseId];
    const plus = ex.bodyweightLoad ? '+' : '';
    const bw = sets.find((s) => s.exerciseId === p.exerciseId)?.bodyweightKg ?? 0;
    return {
      id: p.exerciseId,
      name: ex.name,
      load: `${plus}${p.kg} kg × ${p.reps}`,
      e1rm: `${plus}${fmtKg(ex.bodyweightLoad ? p.e1rm - bw : p.e1rm)} kg`,
      /** Cuánto subió, para saber cuál destacar. */
      gain: p.prev > 0 ? p.e1rm / p.prev - 1 : 0,
    };
  });
  return {
    ready: logged !== undefined && found !== undefined && history !== undefined,
    sets,
    rows,
    prs,
    versus,
    compared,
    better: compared.filter((x) => x.delta! > 0.05).length,
    tonnage: sets.reduce((a, s) => a + (s.kg ?? 0) * (s.reps ?? 0), 0),
    totalReps: sets.reduce((a, s) => a + (s.reps ?? 0), 0),
    /** Sin equipo el kg es solo la mochila: se muestran las repeticiones en vez del tonelaje. */
    bodyweight: cycleOf(session) === SE,
    /** En una descarga se levanta menos a propósito: compararla sería decir que empeoraste. */
    deload: !!weekInfo(program, session.week)?.deload,
  };
}
