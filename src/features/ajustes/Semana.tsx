import { useState } from 'react';
import { sportOf, useProgram, useSports } from '../../app/context';
import type { Settings } from '../../data/db';
import { patchSettings } from '../../data/repo';
import { dayIdsOf, dayTemplateOf, type DayId } from '../../data/programSchema';
import { moved, Reorder } from '../../ui/Reorder';
import { buildSchedule, scheduleTypes, type DayType, type ScheduleEntry } from '../../domain/calendar';
import { isOf, sportBy, type Sport } from '../../domain/sports';
import { formatDateLong, isValidKey, parseNum, WEEKDAYS } from '../../domain/dates';
import { SportPicker, useAddSport } from '../registro/AddSport';
import { Icon, NumberInput, Section, toast } from '../../ui/ui';

const TYPES: [DayType, string][] = [
  ['gym', 'Gym'],
  ['kickboxing', 'Kick'],
  ['rest', 'Libre'],
];

/** Las sesiones en el orden en que caen en la semana. */
function sequence(schedule: ScheduleEntry[], ids: DayId[]): DayId[] {
  const now = [...schedule]
    .sort((a, b) => a.weekday - b.weekday)
    .flatMap((e) => (e.day && ids.includes(e.day) ? [e.day] : []));
  return new Set(now).size === ids.length ? now : ids;
}

const sportOfDays = (schedule: ScheduleEntry[]) =>
  Array.from({ length: 7 }, (_, k) => schedule.find((e) => e.weekday === k + 1)?.sport);

/** Con varios deportes no caben en un control de tres: una lista con los nombres completos. */
function DaySelect({
  name,
  sports,
  type,
  tag,
  onPick,
}: {
  name: string;
  sports: Sport[];
  type: DayType;
  tag?: string;
  onPick: (type: DayType, tag?: string) => void;
}) {
  const at = type === 'kickboxing' ? sports.indexOf(sportBy(sports, tag)) : -1;
  return (
    <select
      className="field min-h-[44px] flex-1 !py-2"
      aria-label={name}
      value={type === 'kickboxing' ? `d${at}` : type}
      onChange={(e) => {
        const v = e.target.value;
        if (v === 'gym' || v === 'rest') onPick(v);
        else onPick('kickboxing', sports[Number(v.slice(1))].tag);
      }}
    >
      <option value="gym">Gym</option>
      {sports.map((x, i) => (
        <option key={x.name} value={`d${i}`}>
          {x.name}
        </option>
      ))}
      <option value="rest">Libre</option>
    </select>
  );
}

/** Tu semana tipo, cuándo empiezas kickboxing y tu dosis de creatina. */
export function TuSemana({ s }: { s: Settings }) {
  const program = useProgram();
  const sport = sportOf(s);
  const sports = useSports();
  const [types, setTypes] = useState<DayType[]>(scheduleTypes(s.schedule ?? program.weeklySchedule));
  /** De qué deporte es cada día; vacío, el principal. */
  const [which, setWhich] = useState(() => sportOfDays(s.schedule ?? program.weeklySchedule));
  const put = (k: number, type: DayType, tag?: string) => {
    setTypes(types.map((x, i) => (i === k ? type : x)));
    setWhich(which.map((x, i) => (i === k ? tag : x)));
  };
  const [kb, setKb] = useState(s.kickboxingFrom ?? '');
  const [creatine, setCreatine] = useState(String(s.creatineG ?? 3));
  const [bottle, setBottle] = useState(String(s.bottleMl ?? 600));
  const gyms = types.filter((t) => t === 'gym').length;
  const ids = dayIdsOf(program);
  const [seq, setSeq] = useState(() => sequence(s.schedule ?? program.weeklySchedule, ids));
  const schedule = buildSchedule(
    types,
    seq,
    // Un deporte que ya quitaste de la lista no se guarda como día.
    which.map((x) => (x && sports.some((y) => isOf(y, x)) ? x : undefined)),
  );
  const changed = JSON.stringify(schedule) !== JSON.stringify(s.schedule ?? program.weeklySchedule);
  const letters = (() => {
    let i = 0;
    return types.map((t) => (t === 'gym' ? (seq[i++] ?? '?') : ''));
  })();
  return (
    <Section title="Tu semana">
      <p className="text-sm text-muted">
        Marca qué días sueles ir al gym ({ids.length})
        {sport.on ? `, a ${sports.length > 1 ? 'tus otros deportes' : sport.lower}` : ''} o ninguno. Solo
        sirve para sugerirte cuándo: si un día no puedes, Hoy te muestra la sesión que falta y la haces otro
        día de la semana.
      </p>
      <ul className="space-y-2" aria-label="Semana tipo">
        {WEEKDAYS.map((name, k) => (
          <li key={name} className="flex items-center gap-2">
            <span className="w-24 text-sm">
              {name}
              {letters[k] && <b className="ml-1 text-accent-text">{letters[k]}</b>}
            </span>
            {sports.length > 1 ? (
              <DaySelect
                name={name}
                sports={sports}
                type={types[k]}
                tag={which[k]}
                onPick={(t, tag) => put(k, t, tag)}
              />
            ) : (
              <div className="segmented flex-1" role="radiogroup" aria-label={name}>
                {TYPES.filter(([t]) => t !== 'kickboxing' || sport.on).map(([t, l]) => (
                  <button key={t} role="radio" aria-checked={types[k] === t} onClick={() => put(k, t)}>
                    {t === 'kickboxing'
                      ? sport.name.length > 6
                        ? sport.name.slice(0, 5) + '.'
                        : sport.name
                      : l}
                  </button>
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>
      {ids.length > 1 && (
        <div>
          <p className="label">Qué sesión va primero en la semana</p>
          <Reorder
            label="Orden de las sesiones"
            items={seq.map((d) => ({ id: d, name: `${d} · ${dayTemplateOf(program, d).name}` }))}
            onMove={(i, by) => setSeq(moved(seq, i, by))}
          />
        </div>
      )}
      {gyms !== ids.length && (
        <p className="text-sm text-warn">
          Elige exactamente {ids.length} días de gym (tienes {gyms}).
        </p>
      )}
      <div className="flex gap-2">
        <button
          className="btn-primary flex-1"
          disabled={!schedule || !changed}
          onClick={async () => {
            await patchSettings({ schedule: schedule! });
            toast('Semana guardada');
          }}
        >
          Guardar semana
        </button>
        {s.schedule && (
          <button
            className="btn-ghost"
            onClick={async () => {
              await patchSettings({ schedule: undefined });
              setTypes(scheduleTypes(program.weeklySchedule));
              setWhich(sportOfDays(program.weeklySchedule));
              setSeq(sequence(program.weeklySchedule, ids));
              toast('Semana del programa');
            }}
          >
            La del programa
          </button>
        )}
      </div>

      <div hidden={!sport.on}>
        <label htmlFor="aj-kbfrom" className="label">
          Empiezo {sport.lower} el
        </label>
        <div className="flex gap-2">
          <input
            id="aj-kbfrom"
            type="date"
            className="field flex-1"
            aria-describedby="aj-kbfrom-help"
            value={kb}
            onChange={(e) => setKb(e.target.value)}
          />
          <button
            className="btn-ghost"
            disabled={(kb || undefined) === s.kickboxingFrom || (!!kb && !isValidKey(kb))}
            onClick={async () => {
              await patchSettings({ kickboxingFrom: kb || undefined });
              toast(kb ? `${sport.name} desde el ${formatDateLong(kb)}` : `${sport.name} desde el inicio`);
            }}
          >
            Guardar
          </button>
        </div>
        <p id="aj-kbfrom-help" className="mt-1 text-xs text-muted">
          Vacío = ya entrenas. Antes de esa fecha los días de {sport.lower} cuentan como descanso.
        </p>
      </div>

      <label className="flex min-h-[44px] items-center gap-3">
        <input
          type="checkbox"
          className="h-5 w-5 accent-[rgb(var(--c-accent))]"
          checked={!s.noCreatine}
          onChange={(e) => patchSettings({ noCreatine: !e.target.checked || undefined })}
        />
        Tomo creatina y quiero marcarla cada día
      </label>
      {!s.noCreatine && (
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <NumberInput label="Creatina que tomas" suffix="g" value={creatine} onChange={setCreatine} />
          </div>
          <button
            className="btn-ghost"
            disabled={
              parseNum(creatine) === (s.creatineG ?? 3) ||
              !(parseNum(creatine) > 0 && parseNum(creatine) <= 20)
            }
            onClick={async () => {
              await patchSettings({ creatineG: parseNum(creatine) });
              toast(`Creatina: ${parseNum(creatine)} g`);
            }}
          >
            Guardar
          </button>
        </div>
      )}

      <div className="flex items-end gap-2">
        <div className="flex-1">
          <NumberInput label="Tu termo de agua" suffix="ml" value={bottle} onChange={setBottle} />
        </div>
        <button
          className="btn-ghost"
          disabled={
            parseNum(bottle) === (s.bottleMl ?? 600) || !(parseNum(bottle) >= 100 && parseNum(bottle) <= 3000)
          }
          onClick={async () => {
            await patchSettings({ bottleMl: Math.round(parseNum(bottle)) });
            toast(`Termo: ${Math.round(parseNum(bottle))} ml`);
          }}
        >
          Guardar
        </button>
      </div>
    </Section>
  );
}

/** Comida: por defecto solo proteína, sin contar calorías (para que registrar no se vuelva una dieta). */
export function ComidaAjustes({ s }: { s: Settings }) {
  const mode = s.nutritionMode ?? 'proteina';
  const opts: [NonNullable<Settings['nutritionMode']>, string, string][] = [
    [
      'proteina',
      'Solo proteína (recomendado)',
      'Escribes lo que comes y ves si cubriste la proteína. Sin calorías ni metas de comida: la tendencia de peso dice si comes suficiente.',
    ],
    [
      'completo',
      'Proteína y calorías',
      'Muestra kcal, la meta de calorías y el modelo de gasto. Útil solo si quieres precisión y te sientes bien contando.',
    ],
  ];
  return (
    <Section title="Comida">
      <div role="radiogroup" aria-label="Qué mostrar de la comida" className="space-y-2">
        {opts.map(([k, title, text]) => (
          <button
            key={k}
            role="radio"
            aria-checked={mode === k}
            className={`flex w-full items-start gap-3 rounded-2xl p-3 text-left ${mode === k ? 'bg-accent/10 ring-1 ring-accent' : 'bg-surface'}`}
            onClick={async () => {
              await patchSettings({ nutritionMode: k });
              toast(k === 'proteina' ? 'Solo proteína' : 'Proteína y calorías');
            }}
          >
            <span
              aria-hidden
              className={`mt-0.5 h-5 w-5 shrink-0 rounded-full border-2 ${mode === k ? 'border-accent bg-accent' : 'border-line'}`}
            />
            <span>
              <b className="block text-sm">{title}</b>
              <span className="block text-xs text-muted">{text}</span>
            </span>
          </button>
        ))}
      </div>
      <p className="text-xs text-muted">
        Cambiar esto no borra nada: tus kcal registradas siguen guardadas y vuelven a verse si lo activas.
      </p>
    </Section>
  );
}

/** Los deportes que haces además de las pesas: el principal se cambia en Perfil; aquí se suman otros. */
export function TusDeportes({ s }: { s: Settings }) {
  const sports = useSports();
  const [adding, setAdding] = useState(false);
  const addSport = useAddSport();
  const extra = sports.filter((x) => x.tag);
  return (
    <Section title="Tus deportes">
      <p className="text-sm text-muted">
        {sports.length
          ? 'Cada uno tiene su registro, sus días en la semana y su parte en el análisis.'
          : 'Suma el que hagas además de las pesas y Loop lo tiene en cuenta en tu semana.'}
      </p>
      {sports.length > 0 && (
        <ul className="group-rows">
          {sports.map((x) => (
            <li key={x.name} className="flex min-h-[52px] items-center gap-3">
              <Icon name={x.icon} size={20} className="shrink-0 text-muted" />
              <span className="min-w-0 flex-1 truncate">{x.name}</span>
              {x.tag ? (
                <button
                  className="btn-icon"
                  aria-label={`Quitar ${x.lower}`}
                  onClick={async () => {
                    const before = s.moreSports;
                    await patchSettings({ moreSports: extra.filter((y) => y !== x).map((y) => y.name) });
                    toast(`${x.name} ya no sale. Lo que anotaste sigue guardado.`, {
                      label: 'Deshacer',
                      run: () => void patchSettings({ moreSports: before }),
                    });
                  }}
                >
                  <Icon name="x" size={18} />
                </button>
              ) : (
                <span className="text-sm text-muted">principal</span>
              )}
            </li>
          ))}
        </ul>
      )}
      {adding ? (
        <SportPicker
          onPick={(x) => {
            setAdding(false);
            void addSport(x.name).then(() => toast(`${x.name}: listo para anotar`));
          }}
        />
      ) : (
        <button className="btn-ghost w-full" onClick={() => setAdding(true)}>
          <Icon name="plus" size={18} /> Agregar un deporte
        </button>
      )}
    </Section>
  );
}
