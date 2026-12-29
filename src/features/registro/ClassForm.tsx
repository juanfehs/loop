import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useProgram, useSports, useToday } from '../../app/context';
import { db, type KickboxingLog } from '../../data/db';
import { addDays, formatDayMonth, inRange, parseNum } from '../../domain/dates';
import { isOf, sportBy, type Sport } from '../../domain/sports';
import { sRPE } from '../../domain/training';
import { AddSport } from './AddSport';
import { ChipScale, Icon, NumberInput, range, toast } from '../../ui/ui';

const lineOf = (k: KickboxingLog) =>
  `${k.minutes} min · RPE ${k.rpe}${k.hardSparring ? ' · sparring fuerte' : k.sparring ? ' · sparring' : ''}`;

/** Solo los deportes de combate tienen "clase"; un partido de squash no lo es. */
export const classTitle = (s: Sport) => (s.kind === 'combate' ? `Clase de ${s.lower}` : s.name);

/** Anotar un entreno de otro deporte, de hoy o de ayer, y corregir o borrar los últimos. */
export function ClassPanel({
  tag,
  onTag,
  onDone,
}: {
  /** Cuál de tus deportes; sin valor, el principal. */
  tag?: string;
  onTag: (tag?: string) => void;
  onDone: () => void;
}) {
  const today = useToday();
  const sports = useSports();
  const sport = sportBy(sports, tag);
  const many = sports.length > 1;
  const [adding, setAdding] = useState(false);
  // Sin elegir nada: con uno de hoy ya anotado se abre ese, para no anotarlo dos veces.
  const [chosen, setChosen] = useState<KickboxingLog | 'nueva' | undefined>();
  const recent = useLiveQuery(
    async () =>
      (await db.kickboxing.orderBy('date').reverse().limit(24).toArray()).sort(
        (a, b) => b.date.localeCompare(a.date) || b.id! - a.id!,
      ),
    [],
  );
  if (!recent) return null;
  const pick = chosen ?? recent.find((k) => k.date === today && isOf(sport, k.sport)) ?? 'nueva';
  const editing = pick === 'nueva' ? null : pick;
  return (
    <>
      {!editing && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Qué deporte">
          {many &&
            sports.map((x) => (
              <button
                key={x.name}
                className="chip gap-1.5"
                aria-pressed={x === sport}
                onClick={() => {
                  setChosen(undefined);
                  onTag(x.tag);
                }}
              >
                <Icon name={x.icon} size={16} /> {x.name}
              </button>
            ))}
          <button className="chip gap-1.5" aria-expanded={adding} onClick={() => setAdding((x) => !x)}>
            <Icon name="plus" size={16} /> {many ? 'Otro' : 'Otro deporte'}
          </button>
        </div>
      )}
      {!editing && adding && (
        <AddSport
          onAdded={(name) => {
            setAdding(false);
            onTag(name);
          }}
        />
      )}
      <ClassForm
        key={`${editing?.id ?? 'nueva'}-${sport.name}`}
        sport={editing ? sportBy(sports, editing.sport) : sport}
        editing={editing}
        onDone={onDone}
      />
      {editing ? (
        <button
          className="min-h-[44px] w-full text-sm font-semibold text-muted"
          onClick={() => setChosen('nueva')}
        >
          {many || sport.kind !== 'combate' ? 'Registrar otro' : 'Registrar otra clase'}
        </button>
      ) : (
        recent.length > 0 && (
          <section
            aria-label={many || sport.kind !== 'combate' ? 'Lo último que anotaste' : 'Tus últimas clases'}
            className="pt-3"
          >
            <h3 className="metric-label mb-1">
              {many || sport.kind !== 'combate' ? 'Lo último que anotaste' : 'Tus últimas clases'}
            </h3>
            <ul className="divide-y divide-line">
              {recent.slice(0, 6).map((k) => (
                <li key={k.id}>
                  <button
                    className="num flex min-h-[48px] w-full items-center gap-3 text-left text-sm"
                    onClick={() => setChosen(k)}
                  >
                    <span className="w-16 shrink-0 text-muted">{formatDayMonth(k.date)}</span>{' '}
                    <span className="min-w-0 flex-1">
                      {many && <b className="font-semibold">{sportBy(sports, k.sport).name}</b>}
                      {many && ' · '}
                      {lineOf(k)}
                    </span>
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

function ClassForm({
  sport,
  editing,
  onDone,
}: {
  sport: Sport;
  editing: KickboxingLog | null;
  onDone: () => void;
}) {
  const combat = sport.kind === 'combate';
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
    if (rounds && !inRange(parseNum(rounds), 0, 100))
      return toast(sport.kind === 'raqueta' ? 'Revisa los juegos' : 'Revisa las rondas');
    const row = {
      date,
      ...(sport.tag ? { sport: sport.tag } : {}),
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
    toast(editing ? `${sport.name}: corregido` : `${sport.name}: registrado`);
    onDone();
  };

  return (
    <>
      {editing ? (
        <p className="text-sm text-muted">
          {sport.name} · {formatDayMonth(editing.date)}
        </p>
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
      <p className="label">Qué tan duro fue (RPE, 10 = lo máximo)</p>
      <ChipScale label="RPE" value={rpe} onChange={setRpe} options={range(1, 10)} />
      {(combat || sparring || hard) && (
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
      )}
      <NumberInput
        label={sport.kind === 'raqueta' ? 'Juegos (opcional)' : 'Rondas (opcional)'}
        value={rounds}
        onChange={setRounds}
      />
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
        {editing ? 'Guardar cambios' : combat ? 'Guardar clase' : 'Guardar'}
      </button>
      {editing && (
        <button
          className="btn-ghost w-full !text-bad"
          onClick={async () => {
            const row = await db.kickboxing.get(editing.id!);
            await db.kickboxing.delete(editing.id!);
            toast(`${sport.name}: borrado`, {
              label: 'Deshacer',
              run: () => void (row && db.kickboxing.put(row)),
            });
            onDone();
          }}
        >
          <Icon name="trash" /> {combat ? 'Borrar clase' : 'Borrar'}
        </button>
      )}
    </>
  );
}
