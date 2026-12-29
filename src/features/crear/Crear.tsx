import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  AGE_NAMES,
  AGES,
  AREA_NAMES,
  AREAS,
  DOSE_NAMES,
  DOSES,
  EXTRA_NAMES,
  EXTRAS,
  GOAL_NAMES,
  GOALS,
  HEALTH_QUESTIONS,
  LEVEL_NAMES,
  MINUTES,
  PLACE_NAMES,
  PLACES,
  PRIORITIES,
  PRIORITY_NAMES,
  SKILL_NAMES,
  SKILLS,
  STOP_NAMES,
  STOPS,
  STYLE_NAMES,
  STYLES,
  whyLine,
  type Answers,
  type HealthId,
} from '../../builder/answers';
import { alternatives, buildProgram, equipmentOf, type BuildResult } from '../../builder/build';
import {
  CATALOG_BY_ID,
  EQUIPMENT_GROUPS,
  EQUIPMENT_NAMES,
  EQUIPMENT_SETS,
  ownEntry,
  type Equipment,
  type OwnExercise,
} from '../../builder/catalog';
import type { About } from '../../builder/save';
import { dayIdsOf, type DayId, type Program } from '../../data/programSchema';
import { fetchTemplate } from '../../data/userProgram';
import { formatDateLong, WEEKDAYS, WEEKDAYS_SHORT, parseNum, type DayKey } from '../../domain/dates';
import { validEmail } from '../../domain/email';
import { moved, Reorder } from '../../ui/Reorder';
import { Icon, Sheet, toast } from '../../ui/ui';
import { sameSport } from '../../domain/sports';
import { MotiveForm, type Motive } from './Motivo';
import { OwnForm, OwnPicker } from './Propias';
import { say } from '../../i18n/t';

/**
 * "Crear mi rutina": one question per screen, then the plan with its reasons.
 * Nothing is saved until the person taps "Empezar con esta rutina"; `onSave` does the saving.
 */

type Step =
  | 'you'
  | 'goal'
  | 'why'
  | 'style'
  | 'level'
  | 'days'
  | 'minutes'
  | 'place'
  | 'health'
  | 'avoid'
  | 'sport'
  | 'priority'
  | 'stops'
  | 'about'
  | 'plan';

const ORDER: Step[] = [
  'you',
  'goal',
  'why',
  'style',
  'level',
  'days',
  'minutes',
  'place',
  'health',
  'avoid',
  'sport',
  'priority',
  'stops',
  'about',
  'plan',
];

const GOAL_HINTS: Record<Answers['goal'], string> = {
  musculo: 'Más masa muscular',
  fuerza: 'Levantar más',
  ambas: 'Las dos cosas',
  grasa: 'Fuerza y cardio, sin dietas',
  resistencia: 'Más cardio, con fuerza para sostenerlo',
  salud: 'Energía y fuerza para tu día a día',
  movilidad: 'Movilidad y fuerza suave',
  deporte: 'Fuerza y potencia para tu deporte',
};

const STYLE_HINTS: Record<Answers['style'], string> = {
  pesas: 'Barras, mancuernas o máquinas; también con bandas o en casa',
  calistenia: 'Con tu peso, en barras, anillas o el piso',
  funcional: 'Cuerpo entero: potencia, fuerza y cargar cosas',
  suave: 'Moverte mejor, sin agotarte',
};

/** What calisthenics can use. */
const CALI_PLACES: Answers['place'][] = ['parque', 'gimnasio', 'nada', 'elegir'];
const CALI_GROUPS = EQUIPMENT_GROUPS.filter((g) => g.items.includes('barra_fija'));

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
  const [step, setStep] = useState<Step>('you');
  const [saving, setSaving] = useState(false);
  const [goal, setGoal] = useState<Answers['goal'] | null>(initial?.goal ?? null);
  const [age, setAge] = useState<Answers['age']>(initial?.age);
  const [dose, setDose] = useState<Answers['dose']>(initial?.dose ?? 0);
  const [level, setLevel] = useState<Answers['level'] | null>(initial?.level ?? null);
  const [weekdays, setWeekdays] = useState<number[]>(initial?.weekdays ?? [1, 3, 5]);
  const [minutes, setMinutes] = useState<Answers['minutes'] | null>(initial?.minutes ?? null);
  const [place, setPlace] = useState<Answers['place'] | null>(initial?.place ?? null);
  const [equipment, setEquipment] = useState<Equipment[]>(initial?.equipment ?? []);
  const [health, setHealth] = useState<HealthId[]>([]);
  const [avoid, setAvoid] = useState<Answers['avoid']>([
    ...new Set([...(initial?.avoid ?? []), ...(initial?.recover ?? [])]),
  ]);
  const [recover, setRecover] = useState<Answers['recover']>(initial?.recover ?? []);
  const [cleared, setCleared] = useState<boolean | null>(null);
  const [motive, setMotive] = useState<Motive>(about?.motive ?? { why: [], whyText: '' });
  const [stops, setStops] = useState<Answers['stops']>(initial?.stops ?? []);
  const [style, setStyle] = useState<Answers['style'] | null>(initial?.style ?? null);
  const [skill, setSkill] = useState<Answers['skill']>(initial?.skill);
  const [extras, setExtras] = useState<Answers['extras']>(initial?.extras ?? []);
  const [machines, setMachines] = useState<OwnExercise[]>(about?.machines ?? []);
  const [own, setOwn] = useState<string[]>(initial?.own ?? []);
  const [dayOrder, setDayOrder] = useState<string[]>(initial?.dayOrder ?? []);
  const [order, setOrder] = useState<Record<string, string[]>>(initial?.order ?? {});
  /** Siempre hay al menos una casilla; las vacías no cuentan. */
  const [sports, setSports] = useState<Answers['moreSports']>(() => {
    // Quien ya usa Loop parte de sus Ajustes: el principal sigue siendo el principal.
    const all = about?.sports ?? (initial?.sport ? [initial.sport, ...(initial.moreSports ?? [])] : []);
    return all.length ? all : [{ name: '', weekdays: [] }];
  });
  const mySports = sports
    .map((x) => ({ ...x, name: x.name.trim() }))
    .filter((x, i, all) => x.name && all.findIndex((y) => sameSport(x.name, y.name)) === i);
  const setSport = (i: number, patch: Partial<Answers['moreSports'][number]>) =>
    setSports((xs) => xs.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  const [priority, setPriority] = useState<Answers['priority']>(initial?.priority);
  const [name, setName] = useState(about?.name ?? '');
  const [email, setEmail] = useState(about?.email ?? '');
  const [weight, setWeight] = useState(initial?.weightKg ? String(initial.weightKg) : '');
  const [creatine, setCreatine] = useState(about?.creatine ?? false);
  const [swaps, setSwaps] = useState<Record<string, string>>(initial?.swaps ?? {});
  const kg = parseNum(weight);
  const teen = age === 'joven';
  const emailOk = validEmail(email);
  const weightOk = !weight.trim() || (kg >= 30 && kg <= 250);

  useEffect(() => {
    if (template) return;
    fetchTemplate()
      .then(setTemplate)
      .catch((e: Error) => setLoadErr(e.message));
  }, [template]);

  const answers: Answers | null =
    goal && style && level && minutes && place
      ? {
          goal,
          ...(age ? { age } : {}),
          level,
          weekdays,
          minutes,
          place,
          equipment: place === 'elegir' ? equipment : [],
          style,
          ...(style === 'calistenia' && skill ? { skill } : {}),
          extras,
          dose: health.length && dose > 0 ? 0 : dose,
          avoid: avoid.filter((x) => !recover.includes(x)),
          recover,
          cleared: recover.length > 0 && !!cleared,
          own,
          why: motive.why as Answers['why'],
          whyText: motive.whyText,
          stops,
          dayOrder,
          order,
          health,
          priority,
          swaps,
          ...(!teen && weight.trim() && weightOk ? { weightKg: kg } : {}),
          ...(mySports.length ? { sport: mySports[0] } : {}),
          moreSports: mySports.slice(1),
        }
      : null;

  const result = useMemo(
    () => (step === 'plan' && answers && template ? buildProgram(answers, template, today, machines) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [step, template, today, JSON.stringify(answers), machines],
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

  const addOwn = (m: OwnExercise) => {
    setMachines((xs) => [...xs, m]);
    setOwn((xs) => [...xs, m.id]);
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

      {step === 'you' && (
        <Question
          title="Empecemos por ti"
          hint="Todo es opcional. Se queda en este teléfono: Loop no tiene cuentas ni envía correos."
        >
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
            <label htmlFor="cr-email" className="label">
              Tu correo
            </label>
            <input
              id="cr-email"
              type="email"
              className="field"
              autoComplete="email"
              maxLength={120}
              value={email}
              aria-describedby="cr-email-hint"
              aria-invalid={!emailOk}
              onChange={(e) => setEmail(e.target.value)}
            />
            <p id="cr-email-hint" className={`mt-1 text-sm ${emailOk ? 'text-muted' : 'text-bad'}`}>
              {emailOk ? 'Queda guardado en tu perfil.' : 'Revisa el correo o bórralo.'}
            </p>
          </div>
          <div>
            <p className="label">Tu edad</p>
            <div className="flex gap-2" role="radiogroup" aria-label="Tu edad">
              {AGES.map((x) => (
                <button
                  key={x}
                  className="chip flex-1 whitespace-nowrap px-2"
                  role="radio"
                  aria-checked={age === x}
                  onClick={() => {
                    setAge(age === x ? undefined : x);
                    if (x === 'joven' && goal === 'grasa') setGoal(null);
                  }}
                >
                  {AGE_NAMES[x]}
                </button>
              ))}
            </div>
            <p className="mt-2 text-sm text-muted">
              {teen
                ? 'Entrena con un adulto que sepa y pueda corregirte. Loop es desde los 13 años.'
                : 'Ajusta la exigencia y los ejercicios. Loop es desde los 13 años.'}
            </p>
          </div>
          <button className="btn-primary w-full" disabled={!emailOk} onClick={next}>
            {name.trim() || email.trim() || age ? 'Continuar' : 'Saltar'}
          </button>
        </Question>
      )}

      {step === 'goal' && (
        <Question title="¿Qué quieres lograr?">
          {GOALS.filter((g) => !(teen && g === 'grasa')).map((g) => (
            <Choice key={g} selected={goal === g} onClick={() => pick(setGoal)(g)} hint={GOAL_HINTS[g]}>
              {GOAL_NAMES[g]}
            </Choice>
          ))}
        </Question>
      )}

      {step === 'why' && (
        <Question title="¿Por qué quieres entrenar?" hint="Loop te lo recuerda si un día cuesta. Opcional.">
          <MotiveForm value={motive} onChange={setMotive} />
          <button className="btn-primary w-full" onClick={next}>
            {motive.why.length || motive.whyText.trim() ? 'Continuar' : 'Saltar'}
          </button>
        </Question>
      )}

      {step === 'stops' && (
        <Question
          title="¿Qué te ha hecho parar antes?"
          hint="Para que esta vez sea más fácil seguir. Opcional."
        >
          <div className="flex flex-wrap gap-2" role="group" aria-label="Lo que te frenó">
            {STOPS.map((x) => (
              <button
                key={x}
                className="chip"
                aria-pressed={stops.includes(x)}
                onClick={() => setStops(toggle(stops, x))}
              >
                {STOP_NAMES[x]}
              </button>
            ))}
          </div>
          <button className="btn-primary w-full" onClick={next}>
            {stops.length ? 'Continuar' : 'Nada de esto'}
          </button>
        </Question>
      )}

      {step === 'style' && (
        <Question title="¿Cómo quieres entrenar?">
          {STYLES.map((x) => (
            <Choice
              key={x}
              selected={style === x}
              hint={STYLE_HINTS[x]}
              onClick={() => (x === 'calistenia' ? setStyle(x) : pick(setStyle)(x))}
            >
              {STYLE_NAMES[x]}
            </Choice>
          ))}
          {style === 'calistenia' && (
            <>
              <p className="label !mb-0">¿Quieres practicar una habilidad?</p>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Habilidad">
                {SKILLS.map((x) => (
                  <button
                    key={x}
                    className="chip"
                    role="radio"
                    aria-checked={skill === x}
                    onClick={() => setSkill(skill === x ? undefined : x)}
                  >
                    {SKILL_NAMES[x]}
                  </button>
                ))}
              </div>
              <button className="btn-primary w-full" onClick={next}>
                {skill ? 'Continuar' : 'Continuar sin habilidad'}
              </button>
            </>
          )}
        </Question>
      )}

      {step === 'level' && (
        <Question
          title={
            style === 'calistenia'
              ? '¿Cuánto llevas entrenando con tu peso?'
              : '¿Cuánto llevas entrenando fuerza?'
          }
        >
          {([1, 2, 3] as const).map((l) => (
            <Choice key={l} selected={level === l} onClick={() => pick(setLevel)(l)}>
              {LEVEL_NAMES[l]}
            </Choice>
          ))}
        </Question>
      )}

      {step === 'days' && (
        <Question title="¿Qué días puedes entrenar?" hint="Elige de 1 a 6. Mejor si no son todos seguidos.">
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
            disabled={weekdays.length < 1 || weekdays.length > 6}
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
          {(style === 'calistenia' ? CALI_PLACES : PLACES).map((p) => (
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
              <EquipmentPicker
                groups={style === 'calistenia' ? CALI_GROUPS : EQUIPMENT_GROUPS}
                value={equipment}
                onChange={setEquipment}
              />
              <OwnPicker
                machines={machines}
                value={own}
                onChange={setOwn}
                onAdd={addOwn}
                loaded={style !== 'calistenia'}
              />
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
          title="¿Alguna zona que cuidar o recuperar?"
          hint="Una articulación o un músculo. Loop cambia los ejercicios que más la cargan. Opcional."
        >
          <div className="flex flex-wrap gap-2" role="group" aria-label="Zonas">
            {AREAS.map((x) => (
              <button
                key={x}
                className="chip"
                aria-pressed={avoid.includes(x)}
                onClick={() => {
                  setAvoid(toggle(avoid, x));
                  setRecover(recover.filter((y) => y !== x));
                }}
              >
                {AREA_NAMES[x]}
              </button>
            ))}
          </div>
          {avoid.map((x) => (
            <div key={x} className="flex items-center gap-3">
              <span className="w-24 shrink-0 text-[15px]">{AREA_NAMES[x]}</span>
              <div className="segmented flex-1" role="radiogroup" aria-label={AREA_NAMES[x]}>
                {[false, true].map((back) => (
                  <button
                    key={String(back)}
                    role="radio"
                    aria-checked={recover.includes(x) === back}
                    onClick={() =>
                      setRecover(back ? [...new Set([...recover, x])] : recover.filter((y) => y !== x))
                    }
                  >
                    {back ? 'Recuperar' : 'Cuidar'}
                  </button>
                ))}
              </div>
            </div>
          ))}
          {recover.length > 0 && (
            <div className="space-y-3 pt-2">
              <p className="font-semibold">¿Un profesional ya la revisó y te dijo que puedes moverla?</p>
              <div className="flex gap-2" role="radiogroup" aria-label="Revisión profesional">
                {[true, false].map((v) => (
                  <button
                    key={String(v)}
                    className="chip flex-1"
                    role="radio"
                    aria-checked={cleared === v}
                    onClick={() => setCleared(v)}
                  >
                    {v ? 'Sí' : 'Todavía no'}
                  </button>
                ))}
              </div>
              {cleared && (
                <OwnPicker rehab machines={machines} value={own} onChange={setOwn} onAdd={addOwn} />
              )}
              {cleared === false && (
                <p className="text-sm">
                  Loop no pone ejercicios para recuperarla hasta que la revisen. Mientras, entrenas lo demás.
                </p>
              )}
            </div>
          )}
          <p className="text-sm text-muted">
            Loop no diagnostica ni trata lesiones. Si hubo un golpe fuerte, está hinchada, no puedes apoyarte,
            o sientes hormigueo o pérdida de fuerza, ve al médico antes de entrenar.
          </p>
          <button
            className="btn-primary w-full"
            disabled={recover.length > 0 && cleared === null}
            onClick={next}
          >
            {avoid.length ? 'Continuar' : 'Ninguna'}
          </button>
        </Question>
      )}

      {step === 'sport' && (
        <Question
          title="¿Haces otro deporte?"
          hint="Opcional. Loop intenta no poner pierna esos días ni el día antes."
        >
          {sports.map((x, i) => (
            <div key={i} className="space-y-2">
              <input
                className="field"
                aria-label={i ? `Tu deporte ${i + 1}` : 'Tu deporte'}
                placeholder={i ? 'Otro más' : 'Ej.: fútbol, squash, jiu jitsu'}
                value={x.name}
                maxLength={40}
                onChange={(e) => setSport(i, { name: e.target.value })}
              />
              {x.name.trim() && (
                <div
                  className="grid grid-cols-7 gap-1.5"
                  role="group"
                  aria-label={i ? `Días de ${x.name.trim()}` : 'Días de tu deporte'}
                >
                  {WEEKDAYS_SHORT.map((d, k) => (
                    <button
                      key={d + k}
                      className="chip px-0"
                      aria-pressed={x.weekdays.includes(k + 1)}
                      aria-label={WEEKDAYS[k]}
                      onClick={() => setSport(i, { weekdays: toggle(x.weekdays, k + 1).sort() })}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
          {sports.length < 4 && sports[sports.length - 1].name.trim() && (
            <button
              className="btn-ghost w-full"
              onClick={() => setSports((xs) => [...xs, { name: '', weekdays: [] }])}
            >
              <Icon name="plus" size={18} /> Hago otro más
            </button>
          )}
          <button className="btn-primary w-full" onClick={next}>
            {mySports.length ? 'Continuar' : 'No hago otro'}
          </button>
          <button className="btn-ghost w-full" disabled={!template} onClick={() => go('plan')}>
            Saltar lo que falta y ver mi rutina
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
          <p className="label !mb-0 pt-2">Y al final de cada día, sumar</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Sumar al final">
            {EXTRAS.map((x) => (
              <button
                key={x}
                className="chip"
                aria-pressed={extras.includes(x)}
                onClick={() => setExtras(toggle(extras, x))}
              >
                {EXTRA_NAMES[x]}
              </button>
            ))}
          </div>
          <p className="label !mb-0 pt-2">Cuánto trabajo por semana</p>
          <div className="segmented" role="radiogroup" aria-label="Cuánto trabajo">
            {DOSES.filter((x) => !(health.length && x > 0)).map((x) => (
              <button key={x} role="radio" aria-checked={dose === x} onClick={() => setDose(x)}>
                {DOSE_NAMES[x]}
              </button>
            ))}
          </div>
          <button className="btn-primary w-full" onClick={next}>
            Continuar
          </button>
        </Question>
      )}

      {step === 'about' && (
        <Question
          title={teen ? 'Todo listo' : 'Lo último'}
          hint={
            teen
              ? 'A tu edad, Loop no pone metas de peso ni de proteína. Come variado y duerme bien.'
              : 'Todo es opcional y se queda en este teléfono.'
          }
        >
          {!teen && (
            <>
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
            </>
          )}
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
          own={machines}
          why={whyLine(motive)}
          saving={saving}
          onAddOwn={(m, picked) => {
            addOwn(m);
            setSwaps((s) => ({ ...s, [picked]: m.id }));
          }}
          onDays={setDayOrder}
          onOrder={(day, ids) => setOrder((o) => ({ ...o, [day]: ids }))}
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
          onAdjust={() => go('you')}
          onSave={async () => {
            setSaving(true);
            try {
              await onSave(result, answers, { name, email, creatine, motive, machines });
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

function EquipmentPicker({
  groups,
  value,
  onChange,
}: {
  groups: typeof EQUIPMENT_GROUPS;
  value: Equipment[];
  onChange: (v: Equipment[]) => void;
}) {
  return (
    <div className="space-y-5 pt-2">
      {groups.map((g) => {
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
  own,
  onAddOwn,
  onSwap,
  onMissing,
  onClose,
}: {
  own: OwnExercise[];
  onAddOwn: (m: OwnExercise, picked: string) => void;
  id: string;
  picked: string;
  a: Answers;
  taken: string[];
  onSwap: (from: string, to: string) => void;
  onMissing: (items: Equipment[]) => void;
  onClose: () => void;
}) {
  const mine = own.filter((m) => !m.hidden && a.own.includes(m.id)).map(ownEntry);
  const cur = CATALOG_BY_ID[id] ?? mine.find((m) => m.id === id)!;
  const [adding, setAdding] = useState(false);
  const options = alternatives(id, equipmentOf(a), [...a.avoid, ...a.recover], mine).filter(
    (e) => !taken.includes(e.id),
  );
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
                  {e.id === picked ? 'elección de Loop' : say(e.equipment)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted">Con tu equipo no hay otro ejercicio para este movimiento.</p>
      )}
      <div className="mt-4">
        {adding ? (
          <OwnForm
            taken={own}
            slot={cur.slot}
            loaded={a.style !== 'calistenia'}
            onAdd={(m) => {
              onAddOwn(m, picked);
              onClose();
            }}
            onCancel={() => setAdding(false)}
          />
        ) : (
          <button className="btn-ghost w-full" onClick={() => setAdding(true)}>
            <Icon name="plus" size={18} /> Usar una máquina que no está
          </button>
        )}
      </div>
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
  own,
  why,
  saving,
  workouts,
  onAddOwn,
  onDays,
  onOrder,
  onSwap,
  onMissing,
  onAdjust,
  onSave,
}: {
  r: BuildResult;
  a: Answers;
  own: OwnExercise[];
  why: string;
  onAddOwn: (m: OwnExercise, picked: string) => void;
  /** Names of the days in their new order. */
  onDays: (names: string[]) => void;
  onOrder: (day: string, ids: string[]) => void;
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
  const [sorting, setSorting] = useState(false);
  const names = dayIdsOf(p).map((d) => p.dayTemplates[d]!.name);
  return (
    <section className="space-y-4">
      <div>
        <p className="eyebrow text-accent-text">Tu rutina</p>
        <h1 className="h1 mt-1">{p.meta.title}</h1>
        <p className="mt-1 text-muted">
          8 semanas desde el {formatDateLong(p.meta.defaultStartDate)}. La semana 8 es de descarga.
        </p>
        {why && (
          <p className="mt-1">
            Para: <b>{why}</b>
          </p>
        )}
        <div className="mt-1 flex items-center justify-between gap-3">
          <p className="text-muted">
            {sorting ? 'Mueve días y ejercicios con las flechas.' : 'Toca un ejercicio para cambiarlo.'}
          </p>
          <button className="text-link shrink-0" aria-pressed={sorting} onClick={() => setSorting(!sorting)}>
            {sorting ? 'Listo' : 'Cambiar orden'}
          </button>
        </div>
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
        {dayIdsOf(p).map((d, di) => {
          const t = p.dayTemplates[d]!;
          return (
            <li key={d} className="card p-4">
              <div className="flex items-baseline justify-between gap-3">
                <p className="font-semibold">
                  {t.weekdayName} · {t.name}
                </p>
                <p className="num shrink-0 text-sm text-muted">~{r.minutes[d]} min</p>
              </div>
              {sorting ? (
                <>
                  <div className="mt-2 flex gap-2">
                    {([-1, 1] as const).map((by) => (
                      <button
                        key={by}
                        className="chip flex-1"
                        aria-label={`Mover ${t.name} ${by < 0 ? 'antes' : 'después'}`}
                        disabled={by < 0 ? di === 0 : di === names.length - 1}
                        onClick={() => onDays(moved(names, di, by))}
                      >
                        {by < 0 ? 'Día antes' : 'Día después'}
                      </button>
                    ))}
                  </div>
                  <Reorder
                    label={`Ejercicios de ${t.name}`}
                    items={(week.days[d] ?? []).map((row) => ({ id: row.exerciseId, name: row.label }))}
                    onMove={(i, by) =>
                      onOrder(
                        t.name,
                        moved(
                          (week.days[d] ?? []).map((row) => row.exerciseId),
                          i,
                          by,
                        ),
                      )
                    }
                  />
                </>
              ) : (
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
              )}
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
          own={own}
          onAddOwn={onAddOwn}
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
