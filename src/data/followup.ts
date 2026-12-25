import { outcomeOf, pausedRaises, type FollowSet, type Outcome } from '../domain/followup';
import { ofBlock } from './block';
import { db, type Session, type SetLog, type Suggestion } from './db';
import { C2, cycleOf, isReal } from './sources';

/** Series que dicen si una sugerencia salió: reales, del ciclo 2, de sesiones terminadas y del plan. */
export function followSets(sets: SetLog[], sessions: Session[]): FollowSet[] {
  const done = new Set(
    sessions.filter((s) => s.status === 'done' && cycleOf(s) === C2 && isReal(s)).map((s) => s.id),
  );
  return sets.filter((x) => done.has(x.sessionId) && isReal(x) && !x.extra && !x.plannedExerciseId);
}

export interface FollowUp {
  s: Suggestion;
  outcome: Outcome | null;
}

/** Lo que Loop sugirió sobre tus cargas, de lo último a lo primero, y cómo salió. */
export async function followUps(): Promise<{ list: FollowUp[]; paused: Map<string, number> }> {
  const [all, sets, sessions, settings] = await Promise.all([
    db.suggestions.toArray(),
    db.sets.toArray(),
    db.sessions.toArray(),
    db.settings.get('main'),
  ]);
  const real = followSets(sets, sessions);
  return {
    list: ofBlock(all, settings)
      .filter((s) => s.exerciseId && s.status !== 'pendiente')
      .sort((a, b) => (b.resolvedAt ?? 0) - (a.resolvedAt ?? 0))
      .map((s) => ({ s, outcome: outcomeOf(s, real) })),
    paused: pausedRaises(all, Date.now(), settings?.raisesResumed),
  };
}

/** "Volver a sugerir": lo que rechazaste antes deja de contar para ese ejercicio. */
export async function resumeRaises(exerciseId: string) {
  await db.transaction('rw', db.settings, async () => {
    const s = await db.settings.get('main');
    if (s)
      await db.settings.update('main', {
        raisesResumed: { ...(s.raisesResumed ?? {}), [exerciseId]: Date.now() },
      });
  });
}
