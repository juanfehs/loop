import { useLiveQuery } from 'dexie-react-hooks';
import { useProgram } from '../../app/context';
import { followUps, resumeRaises, type FollowUp } from '../../data/followup';
import { dayKey, formatDayMonth } from '../../domain/dates';
import type { Outcome } from '../../domain/followup';
import { Info, Section, toast } from '../../ui/ui';
import { say } from '../../i18n/t';

const RESULT: Record<Outcome['result'], [string, string]> = {
  salio: ['Salió', 'text-ok'],
  falto: ['No salió', 'text-warn'],
  otra: ['Otra carga', 'text-muted'],
};
const SHOWN = 6;

/** "13 feb · 62.5 kg · 3 de 3 series completas". */
export function outcomeText(o: Outcome): string {
  const what =
    o.result === 'otra'
      ? 'por debajo de lo sugerido'
      : `${o.done} de ${o.total} ${o.total === 1 ? 'serie completa' : 'series completas'}`;
  return `${formatDayMonth(o.date)} · ${o.kg} kg · ${what}`;
}

export function ResultTag({ outcome }: { outcome: Outcome | null }) {
  const [text, cls] = outcome ? RESULT[outcome.result] : ['Sin probar', 'text-muted'];
  return <span className={`shrink-0 text-sm font-semibold ${cls}`}>{text}</span>;
}

function Row({ f }: { f: FollowUp }) {
  const no = f.s.status === 'ignorada';
  return (
    <li className="flex items-start gap-3 py-3">
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] leading-snug">{say(f.s.text)}</span>
        {f.outcome && <span className="num block text-sm text-muted">{outcomeText(f.outcome)}</span>}
      </span>
      {no ? (
        <span className="shrink-0 text-sm text-muted">Dijiste que no</span>
      ) : (
        <ResultTag outcome={f.outcome} />
      )}
    </li>
  );
}

const triedText = (good: number, n: number) =>
  n === 1
    ? `La que probaste ${good ? 'salió' : 'no salió'}.`
    : good
      ? `${good === 1 ? 'Salió 1' : `Salieron ${good}`} de las ${n} que probaste.`
      : `No salió ninguna de las ${n} que probaste.`;

/** Lo que Loop sugirió sobre tus cargas y cómo salió. Sin sugerencias respondidas no aparece. */
export function FollowUps() {
  const program = useProgram();
  const res = useLiveQuery(followUps, []);
  if (!res?.list.length) return null;
  const { list, paused } = res;
  const yes = list.filter((f) => f.s.status === 'aceptada');
  const tried = yes.filter((f) => f.outcome && f.outcome.result !== 'otra');
  const good = tried.filter((f) => f.outcome!.result === 'salio').length;
  return (
    <Section
      title="Lo que te sugerí"
      right={
        <Info label="Cómo sé si salió">
          <p>
            Miro la primera sesión con la carga que aceptaste. Salió si completaste las repeticiones en más de
            la mitad de las series, sin técnica rota y sin llegar al fallo cuando el plan pedía reserva.
          </p>
          <p>
            Si un accesorio no sale, propongo volver a la carga de antes. Si dices que no dos veces seguidas a
            subir un ejercicio, dejo de ofrecerlo 4 semanas. Repetir, bajar o descargar sí te lo sigo
            diciendo.
          </p>
        </Info>
      }
    >
      <p className="text-[17px] leading-snug">
        {tried.length
          ? triedText(good, tried.length)
          : yes.length
            ? 'Aún no pruebas las que aceptaste.'
            : 'Todavía no has aceptado ninguna.'}
      </p>
      {[...paused].map(([id, until]) => (
        <div key={id} className="flex items-center gap-3 rounded-[20px] bg-raised p-3 pl-4">
          <p className="min-w-0 flex-1 text-[15px] leading-snug">
            No te sugiero subir {program.exercises[id]?.name ?? id}
            <span className="block text-sm text-muted">
              Dijiste que no dos veces. Hasta el {formatDayMonth(dayKey(new Date(until)))}.
            </span>
          </p>
          <button
            className="btn-ghost btn-sm shrink-0"
            aria-label={`Volver a sugerir subir ${program.exercises[id]?.name ?? id}`}
            onClick={async () => {
              await resumeRaises(id);
              toast('Listo: te lo vuelvo a sugerir cuando toque');
            }}
          >
            Reactivar
          </button>
        </div>
      ))}
      <ul className="group-rows">
        {list.slice(0, SHOWN).map((f) => (
          <Row key={f.s.id} f={f} />
        ))}
      </ul>
    </Section>
  );
}
