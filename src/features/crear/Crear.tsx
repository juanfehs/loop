import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  AREA_NAMES,
  AREAS,
  GOAL_NAMES,
  GOALS,
  HEALTH_QUESTIONS,
  LEVEL_NAMES,
  MINUTES,
  PLACE_NAMES,
  PLACES,
  PRIORITIES,
  PRIORITY_NAMES,
  type Answers,
  type HealthId,
} from '../../builder/answers';
import { alternatives, buildProgram, equipmentOf, type BuildResult } from '../../builder/build';
import {
  CATALOG_BY_ID,
  EQUIPMENT_GROUPS,
  EQUIPMENT_NAMES,
  EQUIPMENT_SETS,
  type Equipment,
} from '../../builder/catalog';
import type { About } from '../../builder/save';
import { dayIdsOf, type DayId, type Program } from '../../data/programSchema';
import { fetchTemplate } from '../../data/userProgram';
import { formatDateLong, WEEKDAYS, WEEKDAYS_SHORT, parseNum, type DayKey } from '../../domain/dates';
import { Icon, Sheet, toast } from '../../ui/ui';

/**
 * "Crear mi rutina": one question per screen, then the plan with its reasons.
 * Nothing is saved until the person taps "Empezar con esta rutina"; `onSave` does the saving.
 */

type Step =
  | 'goal'
  | 'level'
  | 'days'
  | 'minutes'
  | 'place'
  | 'health'
  | 'avoid'
  | 'sport'
  | 'priority'
  | 'about'
  | 'plan';

const ORDER: Step[] = [
  'goal',
  'level',
  'days',
  'minutes',
  'place',
  'health',
  'avoid',
  'sport',
  'priority',
  'about',
  'plan',
];

const GOAL_HINTS: Record<Answers['goal'], string> = {
  musculo: 'Más masa muscular',
  fuerza: 'Levantar más',
  ambas: 'Las dos cosas',
  salud: 'Moverte mejor y sentirte bien',
  deporte: 'Fuerza y potencia para tu deporte',
};

export interface CrearProps {
  today: DayKey;
  /** Template to build from. Without it, the public template is loaded. */
  template?: Program;
  /** Answers of the last routine, to start from them. Health is always asked again. */
  initial?: Answers;
  about?: About;
  /** Workouts done with the current routine: says where they go. */
  workouts?: number;
  onSave: (r: BuildResult, a: Answers, about: About) => Promise<void>;
  onCancel?: () => void;
}

export function CrearRutina({
  today,
  template: given,
  initial,
  about,
  workouts = 0,
  onSave,
  onCancel,
}: CrearProps) {
  const [template, setTemplate] = useState<Program | null>(given ?? null);
  const [loadErr, setLoadErr] = useState('');
  const [step, setStep] = useState<Step>('goal');
  const [saving, setSaving] = useState(false);
  const [goal, setGoal] = useState<Answers['goal'] | null>(initial?.goal ?? null);
  const [level, setLevel] = useState<Answers['level'] | null>(initial?.level ?? null);
  const [weekdays, setWeekdays] = useState<number[]>(initial?.weekdays ?? [1, 3, 5]);
  const [minutes, setMinutes] = useState<Answers['minutes'] | null>(initial?.minutes ?? null);
  const [place, setPlace] = useState<Answers['place'] | null>(initial?.place ?? null);
  const [equipment, setEquipment] = useState<Equipment[]>(initial?.equipment ?? []);
  const [health, setHealth] = useState<HealthId[]>([]);
  const [avoid, setAvoid] = useState<Answers['avoid']>(initial?.avoid ?? []);
  const [sportName, setSportName] = useState(initial?.sport?.name ?? '');
  const [sportDays, setSportDays] = useState<number[]>(initial?.sport?.weekdays ?? []);
  const [priority, setPriority] = useState<Answers['priority']>(initial?.priority);
  const [name, setName] = useState(about?.name ?? '');
  const [weight, setWeight] = useState(initial?.weightKg ? String(initial.weightKg) : '');
  const [creatine, setCreatine] = useState(about?.creatine ?? false);
  const [swaps, setSwaps] = useState<Record<string, string>>(initial?.swaps ?? {});
  const kg = parseNum(weight);
  const weightOk = !weight.trim() || (kg >= 30 && kg <= 250);

  useEffect(() => {
    if (template) return;
    fetchTemplate()
      .then(setTemplate)
      .catch((e: Error) => setLoadErr(e.message));
  }, [template]);

  const answers: Answers | null =
    goal && level && minutes && place
      ? {
          goal,
          level,
          weekdays,
          minutes,
          place,
          equipment: place === 'elegir' ? equipment : [],
          avoid,
          health,
          priority,
          swaps,
          ...(weight.trim() && weightOk ? { weightKg: kg } : {}),
          ...(sportName.trim() ? { sport: { name: sportName.trim(), weekdays: sportDays } } : {}),
        }
      : null;

  const result = useMemo(
    () => (step === 'plan' && answers && template ? buildProgram(answers, template, today) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [step, template, today, JSON.stringify(answers)],
  );

  const index = ORDER.indexOf(step);
  const go = (s: Step) => {
    setStep(s);
    window.scrollTo(0, 0);
  };
  const next = () => go(ORDER[Math.min(ORDER.length - 1, index + 1)]);
  const back = () => (index === 0 ? onCancel?.() : go(ORDER[index - 1]));
  const pick =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      next();
    };

  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  return (
    <main className="pt-chrome mx-auto min-h-[100dvh] max-w-xl px-5 pb-10">
      <div className="flex items-center gap-3 pb-4 pt-4">
        {(index > 0 || onCancel) && (
          <button className="btn-icon" aria-label={index === 0 ? 'Cancelar' : 'Atrás'} onClick={back}>
            <Icon name="back" />
          </button>
        )}
        {step !== 'plan' && (
          <div
            className="h-1 flex-1 overflow-hidden rounded-full bg-fg/10"
            role="progressbar"
            aria-label="Avance"
            aria-valuemin={1}
            aria-valuemax={ORDER.length - 1}
            aria-valuenow={index + 1}
          >
            <div
              className="h-full bg-accent transition-all"
              style={{ width: `${((index + 1) / (ORDER.length - 1)) * 100}%` }}
            />
          </div>
        )}
      </div>

      {step === 'goal' && (
        <Question title="¿Qué quieres lograr?">
          {GOALS.map((g) => (
            <Choice key={g} selected={goal === g} onClick={() => pick(setGoal)(g)} hint={GOAL_HINTS[g]}>
              {GOAL_NAMES[g]}
            </Choice>
          ))}
        </Question>
      )}

      {step === 'level' && (
        <Question title="¿Cuánto llevas entrenando fuerza?">
          {([1, 2, 3] as const).map((l) => (
            <Choice key={l} selected={level === l} onClick={() => pick(setLevel)(l)}>
              {LEVEL_NAMES[l]}
            </Choice>
          ))}
        </Question>
      )}

      {step === 'days' && (
        <Question title="¿Qué días puedes entrenar?" hint="Elige de 2 a 6. Mejor si no son todos seguidos.">
          <div className="grid grid-cols-7 gap-1.5" role="group" aria-label="Días">
            {WEEKDAYS_SHORT.map((d, k) => (
              <button
                key={d + k}
                className="chip px-0"
                aria-pressed={weekdays.includes(k + 1)}
                aria-label={WEEKDAYS[k]}
                onClick={() => setWeekdays(toggle(weekdays, k + 1).sort())}
              >
                {d}
              </button>
            ))}
          </div>
          <p className="text-sm text-muted" aria-live="polite">
            {weekdays.length} {weekdays.length === 1 ? 'día' : 'días'} por semana
          </p>
          <button
            className="btn-primary w-full"
            disabled={weekdays.length < 2 || weekdays.length > 6}
            onClick={next}
          >
            Continuar
          </button>
        </Question>
      )}

      {step === 'minutes' && (
        <Question title="¿Cuánto tiempo tienes cada día?" hint="Con calentamiento incluido.">
          {MINUTES.map((m) => (
            <Choice key={m} selected={minutes === m} onClick={() => pick(setMinutes)(m)}>
              {m === 75 ? '75 minutos o más' : `${m} minutos`}
            </Choice>
          ))}
        </Question>
      )}

      {step === 'place' && (
        <Question title="¿Dónde entrenas?" hint="Si tu gimnasio no tiene todo, elige máquina por máquina.">
          {PLACES.map((p) => (
            <Choice
              key={p}
              selected={place === p}
              onClick={() => {
                if (p !== 'elegir') return pick(setPlace)(p);
                // Starts from what the last choice included, so most people only take a few away.
                if (!equipment.length && place && place !== 'elegir')
                  setEquipment([...EQUIPMENT_SETS[place]]);
                setPlace(p);
              }}
            >
              {PLACE_NAMES[p]}
            </Choice>
          ))}
          {place === 'elegir' && (
            <>
              <EquipmentPicker value={equipment} onChange={setEquipment} />
              <button className="btn-primary w-full" onClick={next}>
                {equipment.length ? 'Continuar' : 'Continuar sin equipo'}
              </button>
            </>
          )}
        </Question>
      )}

      {step === 'health' && (
        <Question
          title="Antes de armar tu rutina"
          hint="Marca lo que aplique. Es solo para que tu rutina sea segura: se queda en este teléfono y no se guarda con tu plan."
        >
          <ul className="space-y-2">
            {HEALTH_QUESTIONS.map((q) => (
              <li key={q.id}>
                <label className="card flex cursor-pointer items-start gap-3 p-4">
                  <input
                    type="checkbox"
                    className="mt-1 h-5 w-5 accent-[rgb(var(--c-accent))]"
                    checked={health.includes(q.id)}
                    onChange={() => setHealth(toggle(health, q.id))}
                  />
                  <span className="text-[15px]">{q.text}</span>
                </label>
              </li>
            ))}
          </ul>
          <button className="btn-primary w-full" onClick={next}>
            {health.length ? 'Continuar' : 'Ninguna aplica'}
          </button>
          <p className="text-xs text-muted">Preguntas basadas en el PAR-Q+. Loop no diagnostica nada.</p>
        </Question>
      )}

      {step === 'avoid' && (
        <Question
          title="¿Alguna zona que cuidar?"
          hint="Loop cambia los ejercicios que más la cargan. Opcional."
        >
          <div className="flex flex-wrap gap-2" role="group" aria-label="Zonas">
            {AREAS.map((x) => (
              <button
                key={x}
                className="chip"
                aria-pressed={avoid.includes(x)}
                onClick={() => setAvoid(toggle(avoid, x))}
              >
                {AREA_NAMES[x]}
              </button>
            ))}
          </div>
          <p className="text-sm text-muted">
            Si algo te duele, consulta a un profesional de la salud antes de entrenar.
          </p>
          <button className="btn-primary w-full" onClick={next}>
            {avoid.length ? 'Continuar' : 'Ninguna'}
          </button>
        </Question>
      )}

      {step === 'sport' && (
        <Question
          title="¿Haces otro deporte?"
          hint="Opcional. Loop intenta no poner pierna esos días ni el día antes."
        >
          <input
            className="field"
            aria-label="Tu deporte"
            placeholder="Ej.: fútbol, squash, jiu jitsu"
            value={sportName}
            maxLength={40}
            onChange={(e) => setSportName(e.target.value)}
          />
          {sportName.trim() && (
            <div className="grid grid-cols-7 gap-1.5" role="group" aria-label="Días de tu deporte">
              {WEEKDAYS_SHORT.map((d, k) => (
                <button
                  key={d + k}
                  className="chip px-0"
                  aria-pressed={sportDays.includes(k + 1)}
                  aria-label={WEEKDAYS[k]}
                  onClick={() => setSportDays(toggle(sportDays, k + 1).sort())}
                >
                  {d}
                </button>
              ))}
            </div>
          )}
          <button className="btn-primary w-full" onClick={next}>
            {sportName.trim() ? 'Continuar' : 'No hago otro'}
          </button>
        </Question>
      )}

      {step === 'priority' && (
        <Question title="¿Algo que quieras priorizar?" hint="Opcional. Recibe unas series más por semana.">
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Prioridad">
            {PRIORITIES.map((x) => (
              <button
                key={x}
                className="chip"
                role="radio"
                aria-checked={priority === x}
                onClick={() => setPriority(priority === x ? undefined : x)}
              >
                {PRIORITY_NAMES[x]}
              </button>
            ))}
          </div>
          <button className="btn-primary w-full" onClick={next}>
            Continuar
          </button>
        </Question>
      )}

      {step === 'about' && (
        <Question title="Sobre ti" hint="Todo es opcional y se queda en este teléfono.">
          <div>
            <label htmlFor="cr-name" className="label">
              Cómo te llamas
            </label>
            <input
              id="cr-name"
              className="field"
              autoComplete="given-name"
              maxLength={40}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="cr-kg" className="label">
              Tu peso (kg)
            </label>
            <input
              id="cr-kg"
              className="field num"
              inputMode="decimal"
              value={weight}
              aria-describedby="cr-kg-hint"
              aria-invalid={!weightOk}
              onChange={(e) => setWeight(e.target.value)}
            />
            <p id="cr-kg-hint" className={`mt-1 text-sm ${weightOk ? 'text-muted' : 'text-bad'}`}>
              {weightOk
                ? 'Solo para calcular tu proteína. Si no lo pones, Loop no te muestra una meta.'
                : 'Escribe un peso entre 30 y 250 kg.'}
            </p>
          </div>
          <label className="card flex cursor-pointer items-center gap-3 p-4">
            <input
              type="checkbox"
              className="h-5 w-5 accent-[rgb(var(--c-accent))]"
              checked={creatine}
              onChange={(e) => setCreatine(e.target.checked)}
            />
            <span className="text-[15px]">Tomo creatina y quiero marcarla cada día</span>
          </label>
          <button className="btn-primary w-full" disabled={!template || !weightOk} onClick={next}>
            {template ? 'Ver mi rutina' : 'Cargando…'}
          </button>
          {loadErr && (
            <p role="alert" className="text-sm text-bad">
              No pude cargar la base de la rutina: {loadErr}. Revisa tu conexión e inténtalo de nuevo.
            </p>
          )}
        </Question>
      )}

      {step === 'plan' && result && answers && (
        <Plan
          r={result}
          a={answers}
          saving={saving}
          workouts={workouts}
          onSwap={(from, to) =>
            setSwaps((s) => {
              const { [from]: _, ...rest } = s;
              return from === to ? rest : { ...rest, [from]: to };
            })
          }
          onMissing={(items) => {
            setEquipment(equipmentOf(answers).filter((e) => !items.includes(e)));
            setPlace('elegir');
            toast(`Rutina rehecha sin ${items.map((e) => EQUIPMENT_NAMES[e].toLowerCase()).join(' ni ')}`);
          }}
          onAdjust={() => go('goal')}
          onSave={async () => {
            setSaving(true);
            try {
              await onSave(result, answers, { name, creatine });
            } finally {
              setSaving(false);
            }
          }}
        />
      )}
    </main>
  );
}

function Question({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h1 className="h1" tabIndex={-1}>
        {title}
      </h1>
      {hint && <p className="text-muted">{hint}</p>}
      <div className="space-y-3 pt-2">{children}</div>
    </section>
  );
}

function Choice({
  selected,
  onClick,
  hint,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <button
      className={`card flex w-full items-center justify-between p-4 text-left transition active:scale-[0.99] ${selected ? 'ring-2 ring-fg' : ''}`}
      aria-pressed={selected}
      onClick={onClick}
    >
      <span>
        <span className="block text-[17px] font-semibold">{children}</span>
        {hint && <span className="block text-sm text-muted">{hint}</span>}
      </span>
      <Icon name="next" size={18} className="text-muted" />
    </button>
  );
}

function EquipmentPicker({ value, onChange }: { value: Equipment[]; onChange: (v: Equipment[]) => void }) {
  return (
    <div className="space-y-5 pt-2">
      {EQUIPMENT_GROUPS.map((g) => {
        const all = g.items.every((e) => value.includes(e));
        return (
          <div key={g.name} role="group" aria-label={g.name}>
            <div className="flex items-center justify-between">
              <p className="label !mb-0">{g.name}</p>
              <button
                className="text-link"
                aria-label={`${all ? 'Quitar' : 'Marcar'} todo: ${g.name}`}
                onClick={() =>
                  onChange(
                    all ? value.filter((e) => !g.items.includes(e)) : [...new Set([...value, ...g.items])],
                  )
                }
              >
                {all ? 'Quitar todo' : 'Marcar todo'}
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {g.items.map((e) => (
                <button
                  key={e}
                  className="chip"
                  aria-pressed={value.includes(e)}
                  onClick={() => onChange(value.includes(e) ? value.filter((x) => x !== e) : [...value, e])}
                >
                  {EQUIPMENT_NAMES[e]}
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Change one exercise before saving, or say the gym does not have what it needs. */
function SwapSheet({
  id,
  picked,
  a,
  taken,
  onSwap,
  onMissing,
  onClose,
}: {
  id: string;
  picked: string;
  a: Answers;
  taken: string[];
  onSwap: (from: string, to: string) => void;
  onMissing: (items: Equipment[]) => void;
  onClose: () => void;
}) {
  const cur = CATALOG_BY_ID[id];
  const options = alternatives(id, equipmentOf(a), a.avoid).filter((e) => !taken.includes(e.id));
  return (
    <Sheet open onClose={onClose} title={`Cambiar ${cur.name}`}>
      {options.length ? (
        <ul className="space-y-2">
          {options.map((e) => (
            <li key={e.id}>
              <button
                className="btn-ghost h-auto w-full !justify-between gap-3 !py-3 text-left"
                onClick={() => {
                  onSwap(picked, e.id);
                  onClose();
                }}
              >
                <span>{e.name}</span>
                <span className="shrink-0 text-xs text-muted">
                  {e.id === picked ? 'elección de Loop' : e.equipment}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted">Con tu equipo no hay otro ejercicio para este movimiento.</p>
      )}
      {cur.needs.length > 0 && (
        <div className="mt-5 border-t border-[var(--line)] pt-4">
          <p className="label">¿No lo hay donde entrenas?</p>
          <div className="flex flex-wrap gap-2">
            {cur.needs.map((e) => (
              <button
                key={e}
                className="chip"
                onClick={() => {
                  onMissing([e]);
                  onClose();
                }}
              >
                No hay {e === 'smith' ? 'Smith' : EQUIPMENT_NAMES[e].toLowerCase()}
              </button>
            ))}
          </div>
          <p className="mt-2 text-sm text-muted">Loop rehace la rutina sin eso.</p>
        </div>
      )}
    </Sheet>
  );
}

function Plan({
  r,
  a,
  saving,
  workouts,
  onSwap,
  onMissing,
  onAdjust,
  onSave,
}: {
  r: BuildResult;
  a: Answers;
  saving: boolean;
  workouts: number;
  onSwap: (from: string, to: string) => void;
  onMissing: (items: Equipment[]) => void;
  onAdjust: () => void;
  onSave: () => void;
}) {
  const p = r.program;
  const week = p.weeks[2];
  const [doctorOk, setDoctorOk] = useState(!r.seeDoctor);
  const [swap, setSwap] = useState<{ day: DayId; id: string } | null>(null);
  return (
    <section className="space-y-4">
      <div>
        <p className="eyebrow text-accent-text">Tu rutina</p>
        <h1 className="h1 mt-1">{p.meta.title}</h1>
        <p className="mt-1 text-muted">
          8 semanas desde el {formatDateLong(p.meta.defaultStartDate)}. La semana 8 es de descarga.
        </p>
        <p className="mt-1 text-muted">Toca un ejercicio para cambiarlo.</p>
      </div>

      {r.seeDoctor && (
        <div className="card border border-warn/40 p-4" role="alert">
          <p className="font-semibold">Antes de empezar, habla con un médico</p>
          <p className="mt-1 text-sm">
            Por lo que respondiste, lo mejor es que un médico te dé el visto bueno antes de entrenar. Tu
            rutina es suave mientras tanto.
          </p>
          <label className="mt-3 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={doctorOk} onChange={(e) => setDoctorOk(e.target.checked)} />
            Entiendo
          </label>
        </div>
      )}

      <ol className="space-y-3" aria-label="Tu semana">
        {dayIdsOf(p).map((d) => {
          const t = p.dayTemplates[d]!;
          return (
            <li key={d} className="card p-4">
              <div className="flex items-baseline justify-between gap-3">
                <p className="font-semibold">
                  {t.weekdayName} · {t.name}
                </p>
                <p className="num shrink-0 text-sm text-muted">~{r.minutes[d]} min</p>
              </div>
              <ul className="mt-1 text-[15px]">
                {(week.days[d] ?? []).map((row) => (
                  <li key={row.exerciseId}>
                    <button
                      className="flex min-h-[44px] w-full items-center justify-between gap-3 py-1 text-left leading-snug"
                      aria-label={`Cambiar ${row.label}`}
                      onClick={() => setSwap({ day: d, id: row.exerciseId })}
                    >
                      <span>{row.label}</span>
                      <span className="num flex shrink-0 items-center gap-1 text-muted">
                        {row.raw.split(' · ')[0]}
                        <Icon name="next" size={14} />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ol>

      <section aria-labelledby="why" className="space-y-2">
        <h2 id="why" className="h2">
          Por qué es así
        </h2>
        <ul className="space-y-2">
          {r.reasons
            .filter((x) => x.id !== 'medico')
            .map((x) => (
              <li key={x.id} className="card p-4">
                <p className="font-semibold">{x.title}</p>
                <p className="mt-1 text-sm">{x.text}</p>
                <p className="mt-1 text-xs text-muted">{x.source}</p>
              </li>
            ))}
        </ul>
      </section>

      {swap && (
        <SwapSheet
          id={swap.id}
          picked={r.picks[`${swap.day}:${swap.id}`] ?? swap.id}
          a={a}
          taken={(week.days[swap.day] ?? []).map((x) => x.exerciseId)}
          onSwap={onSwap}
          onMissing={onMissing}
          onClose={() => setSwap(null)}
        />
      )}

      {workouts > 0 && (
        <p className="card p-4 text-sm">
          Tus {workouts === 1 ? 'entreno' : `${workouts} entrenos`} de ahora se guardan aparte con su plan. No
          se borra nada: tus cargas, récords y progreso siguen contando.
        </p>
      )}

      <div className="space-y-2 pt-2">
        <button className="btn-primary w-full text-lg" disabled={saving || !doctorOk} onClick={onSave}>
          {saving ? 'Guardando…' : 'Empezar con esta rutina'}
        </button>
        <button className="btn-ghost w-full" onClick={onAdjust}>
          Cambiar respuestas
        </button>
      </div>
    </section>
  );
}
