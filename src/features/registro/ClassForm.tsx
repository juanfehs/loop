import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useProgram, useSports, useToday } from '../../app/context';
import { db, type KickboxingLog } from '../../data/db';
import { addDays, formatDayMonth, inRange, parseNum } from '../../domain/dates';
import { isOf, paceText, sessionLine, sportBy, type Sport } from '../../domain/sports';
import { isEnglish } from '../../i18n/t';
import { sRPE } from '../../domain/training';
import { useAddSport } from './AddSport';
import { sportImpact } from '../../domain/sportLoad';
import { ImpactFold } from '../../ui/Impact';
import { ChipScale, Icon, NumberInput, range, toast } from '../../ui/ui';

/** Solo los deportes de combate tienen "clase"; un partido de squash no lo es. */
export const classTitle = (s: Sport) => (s.kind === 'combate' ? `Clase de ${s.lower}` : s.name);

/** Anotar una sesión de un deporte, de hoy o de otro día, y corregir o borrar las últimas. */
export function ClassPanel({
  tag,
  onChange,
  onDone,
}: {
  /** Cuál deporte; sin valor, el principal. */
  tag?: string;
  /** Volver a elegir el deporte. */
  onChange: () => void;
  onDone: () => void;
}) {
  const today = useToday();
  const sports = useSports();
  const asked = sportBy(sports, tag);
  // Sin elegir nada: con uno de hoy ya anotado se abre ese, para no anotarlo dos veces.
  const [chosen, setChosen] = useState<KickboxingLog | 'nueva' | undefined>();
  const all = useLiveQuery(() => db.kickboxing.orderBy('date').reverse().limit(120).toArray(), []);
  if (!all) return null;
  const mine = (k: KickboxingLog) => isOf(asked, k.sport);
  // Lo de un deporte que ya quitaste de tu lista se sigue pudiendo corregir desde cualquiera.
  const recent = all
    .filter((k) => mine(k) || !sports.some((x) => isOf(x, k.sport)))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id! - a.id!);
  const pick = chosen ?? recent.find((k) => k.date === today && mine(k)) ?? 'nueva';
  const editing = pick === 'nueva' ? null : pick;
  const sport = editing ? sportBy(sports, editing.sport) : asked;
  const combat = sport.kind === 'combate';
  const lastTitle = combat ? 'Tus últimas clases' : 'Lo último que anotaste';
  return (
    <>
      <button className="chip gap-1.5" onClick={onChange}>
        <Icon name={sport.icon} size={16} /> {sport.name}
        <span className="font-normal text-muted">· Cambiar</span>
      </button>
      <ImpactFold impact={sportImpact(sport)} />
      <ClassForm
        key={`${editing?.id ?? 'nueva'}-${sport.name}`}
        sport={sport}
        editing={editing}
        usual={recent.find(mine)?.minutes}
        onDone={onDone}
      />
      {editing ? (
        <button
          className="min-h-[44px] w-full text-sm font-semibold text-muted"
          onClick={() => setChosen('nueva')}
        >
          {combat ? 'Registrar otra clase' : 'Registrar otra sesión'}
        </button>
      ) : (
        recent.length > 0 && (
          <section aria-label={lastTitle} className="pt-3">
            <h3 className="metric-label mb-1">{lastTitle}</h3>
            <ul className="divide-y divide-line">
              {recent.slice(0, 6).map((k) => (
                <li key={k.id}>
                  <button
                    className="num flex min-h-[48px] w-full items-center gap-3 text-left text-sm"
                    onClick={() => setChosen(k)}
                  >
                    <span className="w-16 shrink-0 text-muted">{formatDayMonth(k.date)}</span>{' '}
                    <span className="min-w-0 flex-1">
                      {mine(k) ? '' : `${sportBy(sports, k.sport).name} · `}
                      {sessionLine({ ...k, sport: sportBy(sports, k.sport) })}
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

const EFFORT = ['Muy suave', 'Suave', 'Medio', 'Duro', 'Al límite'];
const text = (n: number | undefined) =>
  n === undefined ? '' : isEnglish() ? String(n) : String(n).replace('.', ',');
const num = (s: string) => (s.trim() ? parseNum(s) : undefined);
const bad = (n: number | undefined, max: number) => n !== undefined && !inRange(n, 0, max);

function ClassForm({
  sport,
  editing,
  usual,
  onDone,
}: {
  sport: Sport;
  editing: KickboxingLog | null;
  /** Lo que duró la última vez: casi siempre dura lo mismo. */
  usual?: number;
  onDone: () => void;
}) {
  const combat = sport.kind === 'combate';
  const { detail } = sport;
  const perKm = detail === 'm' ? 1000 : 1;
  const sports = useSports();
  const addSport = useAddSport();
  const today = useToday();
  const yesterday = addDays(today, -1);
  const program = useProgram();
  const [date, setDate] = useState(editing?.date ?? today);
  const [other, setOther] = useState(!!editing && editing.date < yesterday);
  const [min, setMin] = useState(text(editing?.minutes ?? usual ?? 60));
  const [rpe, setRpe] = useState<number | null>(editing?.rpe ?? null);
  const [sparring, setSparring] = useState(editing?.sparring ?? false);
  const [hard, setHard] = useState(editing?.hardSparring ?? false);
  const [rounds, setRounds] = useState(text(editing?.rounds));
  const [won, setWon] = useState(text(editing?.won));
  const [lost, setLost] = useState(text(editing?.lost));
  const [dist, setDist] = useState(text(editing?.km && Math.round(editing.km * perKm * 100) / 100));
  /** Al corregir: anotado con el deporte que no era. */
  const [as, setAs] = useState(sport.name);
  const [notes, setNotes] = useState(editing?.notes ?? '');

  const save = async () => {
    const m = parseNum(min);
    if (!date || date > today) return toast('Elige un día que ya pasó, o hoy');
    if (!inRange(m, 1, 600)) return toast('Escribe una duración entre 1 y 600 minutos');
    const [r, w, l, d] = [num(rounds), num(won), num(lost), num(dist)];
    if (bad(r, 100)) return toast('Revisa las rondas');
    if (bad(w, 999) || bad(l, 999)) return toast('Revisa el resultado');
    if (bad(d, 500 * perKm)) return toast('Revisa la distancia');
    // Con uno solo de los dos escrito, el otro es cero.
    const score = w !== undefined || l !== undefined;
    const real = sports.find((x) => x.name === as) ?? sport;
    const known = sports.some((x) => isOf(x, real.tag));
    const tag = known ? real.tag : await addSport(real.name);
    const row = {
      date,
      sport: tag,
      minutes: m,
      rpe: rpe!,
      sparring: sparring || hard,
      hardSparring: hard,
      rounds: detail === 'juegos' && score ? (w ?? 0) + (l ?? 0) : r,
      won: score ? (w ?? 0) : undefined,
      lost: score ? (l ?? 0) : undefined,
      km: d ? d / perKm : undefined,
      notes: notes.trim() || undefined,
      srpe: sRPE(m, rpe!),
    };
    if (editing) await db.kickboxing.update(editing.id!, row);
    else await db.kickboxing.add(row);
    toast(editing ? `${real.name}: corregido` : `${real.name}: registrado`);
    onDone();
  };

  const pace = paceText(sport, parseNum(min), parseNum(dist));
  return (
    <>
      {editing && sports.length > 1 && (
        <div>
          <label htmlFor="kbs" className="label">
            Deporte de este registro
          </label>
          <select id="kbs" className="field" value={as} onChange={(e) => setAs(e.target.value)}>
            {(sports.some((x) => x.name === sport.name) ? sports : [sport, ...sports]).map((x) => (
              <option key={x.name}>{x.name}</option>
            ))}
          </select>
        </div>
      )}
      <div role="group" aria-label="Día" className="segmented">
        {(
          [
            [today, 'Hoy'],
            [yesterday, 'Ayer'],
          ] as const
        ).map(([d, l]) => (
          <button
            key={d}
            aria-pressed={!other && date === d}
            className="min-h-[44px]"
            onClick={() => {
              setDate(d);
              setOther(false);
            }}
          >
            {l}
          </button>
        ))}
        <button aria-pressed={other} className="min-h-[44px]" onClick={() => setOther(true)}>
          Otro día
        </button>
      </div>
      {other && (
        <input
          type="date"
          className="field"
          aria-label="Qué día fue"
          max={today}
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      )}
      <NumberInput label="Duración" suffix="min" value={min} onChange={setMin} />
      <div className="grid grid-cols-4 gap-2" role="group" aria-label="Duraciones comunes">
        {[30, 45, 60, 90].map((m) => (
          <button
            key={m}
            className="chip num whitespace-nowrap !px-1"
            aria-pressed={parseNum(min) === m}
            onClick={() => setMin(`${m}`)}
          >
            {m} min
          </button>
        ))}
      </div>
      <p className="label !flex justify-between">
        <span>Qué tan duro fue</span>{' '}
        <span className="text-fg" aria-live="polite">
          {rpe ? EFFORT[Math.ceil(rpe / 2) - 1] : ''}
        </span>
      </p>
      <ChipScale label="RPE" value={rpe} onChange={setRpe} options={range(1, 10)} row cols={5} />
      {(combat || sparring || hard) && (
        <div className="flex gap-2 pt-1">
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
      {detail === 'rondas' && <NumberInput label="Rondas (opcional)" value={rounds} onChange={setRounds} />}
      {(detail === 'juegos' || detail === 'marcador') && (
        <div className="grid grid-cols-2 gap-3">
          <NumberInput
            label={detail === 'juegos' ? 'Juegos ganados' : 'Tu equipo'}
            placeholder="Opcional"
            value={won}
            onChange={setWon}
          />
          <NumberInput
            label={detail === 'juegos' ? 'Juegos perdidos' : 'Rival'}
            placeholder="Opcional"
            value={lost}
            onChange={setLost}
          />
        </div>
      )}
      {(detail === 'km' || detail === 'm') && (
        <div>
          <NumberInput
            label="Distancia (opcional)"
            suffix={detail === 'm' ? 'm' : 'km'}
            value={dist}
            onChange={setDist}
          />
          {pace && <p className="num mt-1.5 text-sm text-muted">{pace}</p>}
        </div>
      )}
      <div>
        <label htmlFor="kbn" className="sr-only">
          Notas (opcional)
        </label>
        <textarea
          id="kbn"
          className="field"
          rows={1}
          placeholder="Notas (opcional)"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>
      <button className="btn-primary w-full" disabled={rpe === null || !(parseNum(min) > 0)} onClick={save}>
        {editing ? 'Guardar cambios' : combat ? 'Guardar clase' : 'Guardar'}
      </button>
      {!editing && date === today && (
        <p className="text-center text-xs text-muted">
          Recuerda: +{text(program.targets.waterLKickboxingBonus)} L de agua hoy.
        </p>
      )}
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
