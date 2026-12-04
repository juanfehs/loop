import { useLiveQuery } from 'dexie-react-hooks';
import { useProgram } from '../../app/context';
import { db, type Suggestion } from '../../data/db';
import { acceptSuggestion, ignoreSuggestion, undoSuggestion } from '../../data/repo';
import { toast } from '../../ui/ui';

export function SuggestionItem({ s }: { s: Suggestion }) {
  const program = useProgram();
  return (
    <li className="rounded-xl bg-raised p-3">
      <p className="font-semibold">{s.text}</p>
      <p className="text-sm text-muted">
        {s.detail} {s.kind !== 'deload' && s.week ? `Aplica desde la semana ${s.week}.` : ''}
      </p>
      {s.status === 'pendiente' ? (
        <div className="mt-2 flex gap-2">
          <button
            className="btn-primary btn-sm flex-1"
            onClick={async () => {
              await acceptSuggestion(program, s.id!);
              toast('Sugerencia aceptada', { label: 'Deshacer', run: () => void undoSuggestion(s.id!) });
            }}
          >
            Aceptar
          </button>
          <button className="btn-ghost btn-sm flex-1" onClick={() => ignoreSuggestion(s.id!)}>
            Ignorar
          </button>
        </div>
      ) : (
        <div className="mt-2 flex items-center justify-between text-sm">
          <span className={s.status === 'aceptada' ? 'text-ok' : 'text-muted'}>
            {s.status === 'aceptada' ? 'Aceptada' : 'Ignorada'}
          </span>
          <button className="btn-ghost btn-sm" onClick={() => undoSuggestion(s.id!)}>
            Deshacer
          </button>
        </div>
      )}
    </li>
  );
}

export function SuggestionsCard({ sessionId }: { sessionId?: number }) {
  const list =
    useLiveQuery(
      () =>
        sessionId
          ? db.suggestions.where('sessionId').equals(sessionId).toArray()
          : db.suggestions.where('status').equals('pendiente').toArray(),
      [sessionId],
    ) ?? [];
  if (!list.length) return null;
  return (
    <section className="card space-y-2" aria-label="Sugerencias para la próxima semana">
      <h2 className="text-sm font-bold uppercase tracking-wide text-muted">Sugerencias</h2>
      <p className="text-xs text-muted">El plan es la fuente de verdad: nada cambia hasta que aceptes.</p>
      <ul className="space-y-2">
        {list.map((s) => (
          <SuggestionItem key={s.id} s={s} />
        ))}
      </ul>
    </section>
  );
}
