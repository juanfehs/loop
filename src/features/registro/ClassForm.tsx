import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useProgram, useToday } from '../../app/context';
import { db, type KickboxingLog } from '../../data/db';
import { addDays, formatDayMonth, inRange, parseNum } from '../../domain/dates';
import { sRPE } from '../../domain/training';
import { ChipScale, Icon, NumberInput, range, toast } from '../../ui/ui';

const lineOf = (k: KickboxingLog) =>
  `${k.minutes} min · RPE ${k.rpe}${k.hardSparring ? ' · sparring fuerte' : k.sparring ? ' · sparring' : ''}`;

/** Anotar una clase de hoy o de ayer, y corregir o borrar las últimas. */
export function ClassPanel({ onDone }: { onDone: () => void }) {
  const today = useToday();
  // Sin elegir nada: con una clase de hoy ya anotada se abre esa, para no anotarla dos veces.
  const [chosen, setChosen] = useState<KickboxingLog | 'nueva' | undefined>();
  const recent = useLiveQuery(
    async () =>
      (await db.kickboxing.orderBy('date').reverse().limit(12).toArray())
        .sort((a, b) => b.date.localeCompare(a.date) || b.id! - a.id!)
        .slice(0, 6),
    [],
  );
  if (!recent) return null;
  const pick = chosen ?? (recent[0]?.date === today ? recent[0] : 'nueva');
  const editing = pick === 'nueva' ? null : pick;
  return (
    <>
      <ClassForm key={editing?.id ?? 'nueva'} editing={editing} onDone={onDone} />
      {editing ? (
        <button
          className="min-h-[44px] w-full text-sm font-semibold text-muted"
          onClick={() => setChosen('nueva')}
        >
          Registrar otra clase
        </button>
      ) : (
        recent.length > 0 && (
          <section aria-label="Tus últimas clases" className="pt-3">
            <h3 className="metric-label mb-1">Tus últimas clases</h3>
            <ul className="divide-y divide-line">
              {recent.map((k) => (
                <li key={k.id}>
                  <button
                    className="num flex min-h-[48px] w-full items-center gap-3 text-left text-sm"
                    onClick={() => setChosen(k)}
                  >
                    <span className="w-16 shrink-0 text-muted">{formatDayMonth(k.date)}</span>{' '}
                    <span className="min-w-0 flex-1">{lineOf(k)}</span>
                    <Icon name="edit" size={16} className="shrink-0 text-muted" />
                    <span className="sr-only">Corregir</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )
      )}
    </>
  );
}

function ClassForm({ editing, onDone }: { editing: KickboxingLog | null; onDone: () => void }) {
  const today = useToday();
  const program = useProgram();
  const [date, setDate] = useState(editing?.date ?? today);
  const [min, setMin] = useState(String(editing?.minutes ?? 60).replace('.', ','));
  const [rpe, setRpe] = useState<number | null>(editing?.rpe ?? null);
  const [sparring, setSparring] = useState(editing?.sparring ?? false);
  const [hard, setHard] = useState(editing?.hardSparring ?? false);
  const [rounds, setRounds] = useState(editing?.rounds ? String(editing.rounds) : '');
  const [notes, setNotes] = useState(editing?.notes ?? '');

  const save = async () => {
    const m = parseNum(min);
    if (!inRange(m, 1, 600)) return toast('Escribe una duración entre 1 y 600 minutos');
    if (rounds && !inRange(parseNum(rounds), 0, 100)) return toast('Revisa las rondas');
    const row = {
      date,
      minutes: m,
      rpe: rpe!,
      sparring: sparring || hard,
      hardSparring: hard,
      rounds: rounds ? parseNum(rounds) : undefined,
      notes: notes.trim() || undefined,
      srpe: sRPE(m, rpe!),
    };
    if (editing) await db.kickboxing.update(editing.id!, row);
    else await db.kickboxing.add(row);
    toast(editing ? 'Clase corregida' : 'Clase registrada');
    onDone();
  };

  return (
    <>
      {editing ? (
        <p className="text-sm text-muted">Clase del {formatDayMonth(editing.date)}</p>
      ) : (
        <div role="group" aria-label="Día" className="segmented">
          {(
            [
              [today, 'Hoy'],
              [addDays(today, -1), 'Ayer'],
            ] as const
          ).map(([d, l]) => (
            <button key={d} aria-pressed={date === d} className="min-h-[44px]" onClick={() => setDate(d)}>
              {l}
            </button>
          ))}
        </div>
      )}
      <NumberInput label="Duración" suffix="min" value={min} onChange={setMin} />
      <p className="label">RPE de la clase</p>
      <ChipScale label="RPE" value={rpe} onChange={setRpe} options={range(1, 10)} />
      <div className="flex gap-2">
        <button
          className="chip flex-1"
          aria-pressed={sparring || hard}
          onClick={() => {
            setSparring(!(sparring || hard));
            setHard(false);
          }}
        >
          Hubo sparring
        </button>
        <button className="chip flex-1" aria-pressed={hard} onClick={() => setHard((x) => !x)}>
          Sparring fuerte
        </button>
      </div>
      <NumberInput label="Rondas (opcional)" value={rounds} onChange={setRounds} />
      <div>
        <label htmlFor="kbn" className="label">
          Notas
        </label>
        <textarea
          id="kbn"
          className="field"
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>
      {!editing && date === today && (
        <p className="text-xs text-muted">
          Recuerda: +{String(program.targets.waterLKickboxingBonus).replace('.', ',')} L de agua hoy.
        </p>
      )}
      <button className="btn-primary w-full" disabled={rpe === null || !(parseNum(min) > 0)} onClick={save}>
        {editing ? 'Guardar cambios' : 'Guardar clase'}
      </button>
      {editing && (
        <button
          className="btn-ghost w-full !text-bad"
          onClick={async () => {
            const row = await db.kickboxing.get(editing.id!);
            await db.kickboxing.delete(editing.id!);
            toast('Clase borrada', { label: 'Deshacer', run: () => void (row && db.kickboxing.put(row)) });
            onDone();
          }}
        >
          <Icon name="trash" /> Borrar clase
        </button>
      )}
    </>
  );
}
