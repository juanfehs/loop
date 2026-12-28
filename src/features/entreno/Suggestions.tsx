import { useLiveQuery } from 'dexie-react-hooks';
import { useCalendar, useProgram, useSettings, useToday } from '../../app/context';
import { ofBlock } from '../../data/block';
import { db, type Suggestion } from '../../data/db';
import { acceptSuggestion, ignoreSuggestion, undoSuggestion } from '../../data/repo';
import { weekOf } from '../../domain/calendar';
import { isExpired } from '../../domain/followup';
import { followUps } from '../../data/followup';
import { outcomeText, ResultTag } from '../analisis/FollowUps';
import { toast } from '../../ui/ui';
import { say } from '../../i18n/t';

/** Sugerencias sin responder que todavía cambian algo: si su semana ya pasó, no se ofrecen. */
export function usePendingSuggestions(): Suggestion[] {
  const cal = useCalendar();
  const today = useToday();
  const settings = useSettings();
  const rows = useLiveQuery(() => db.suggestions.where('status').equals('pendiente').toArray(), []) ?? [];
  const all = ofBlock(rows, settings);
  const ws = cal ? weekOf(today, cal.cfg, cal.timeline) : undefined;
  const week = ws?.status === 'active' ? ws.week : undefined;
  return all.filter((s) => !isExpired(s, week));
}

export function SuggestionItem({ s }: { s: Suggestion }) {
  const program = useProgram();
  return (
    <li className="rounded-xl bg-raised p-3">
      <p className="font-semibold">{say(s.text)}</p>
      <p className="text-sm text-muted">
        {say(s.detail)} {s.kind !== 'deload' && s.week ? `Aplica desde la semana ${s.week}.` : ''}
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
  const pending = usePendingSuggestions();
  const ofSession =
    useLiveQuery(
      async () => (sessionId ? db.suggestions.where('sessionId').equals(sessionId).toArray() : []),
      [sessionId],
    ) ?? [];
  const list = sessionId ? ofSession : pending;
  if (!list.length) return null;
  return (
    <section className="card space-y-2" aria-label="Sugerencias para la próxima semana">
      <h2 className="text-sm font-bold text-muted">Sugerencias</h2>
      <p className="text-xs text-muted">El plan es la fuente de verdad: nada cambia hasta que aceptes.</p>
      <ul className="space-y-2">
        {list.map((s) => (
          <SuggestionItem key={s.id} s={s} />
        ))}
      </ul>
    </section>
  );
}

/** En el resumen: cómo salieron hoy las cargas que habías aceptado. */
export function TriedToday({ sessionId }: { sessionId: number }) {
  const res = useLiveQuery(followUps, []);
  const mine = res?.list.filter((f) => f.outcome?.sessionId === sessionId) ?? [];
  if (!mine.length) return null;
  return (
    <section className="card" aria-label="Lo que habías aceptado">
      <h2 className="text-sm font-bold text-muted">Lo que habías aceptado</h2>
      <ul className="divide-y divide-line">
        {mine.map((f) => (
          <li key={f.s.id} className="flex items-start gap-3 py-3 last:pb-0">
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] leading-snug">{say(f.s.text)}</span>
              <span className="num block text-sm text-muted">{outcomeText(f.outcome!)}</span>
            </span>
            <ResultTag outcome={f.outcome} />
          </li>
        ))}
      </ul>
    </section>
  );
}
