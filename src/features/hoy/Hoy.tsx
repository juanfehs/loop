import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  useBottleMl,
  useCalendar,
  useCreatineG,
  useCycle1,
  useProgram,
  useSettings,
  sportOf,
  useSport,
  useShowKcal,
  useToday,
} from '../../app/context';
import { useDay, useEnergy, useTargets, useTrend } from '../../app/hooks';
import { db } from '../../data/db';
import { addWater, patchDaily, undoWater } from '../../data/repo';
import { planFor, weekOf, type DayPlan } from '../../domain/calendar';
import { gymAvailability, kickAvailability } from '../../domain/availability';
import { formatDateLong, formatDayShort, fmtKg } from '../../domain/dates';
import { blockOf, weekInfo } from '../../domain/program';
import { Icon, Info, toast } from '../../ui/ui';
import {
  CompactTrain,
  GymCard,
  KickboxingNotYet,
  PreCycleTrainCard,
  useTraining,
  VERDICT,
} from './TrainCards';
import type { QuickKind } from '../registro/QuickSheet';
import { SuggestionsCard } from '../entreno/Suggestions';
import { AnalysisPeek } from '../analisis/Peek';
import { DayRow, headlineOf, ReadinessHero, type DayHeadline } from './Home';
import {
  Cycle1TodayCard,
  ImportCycle1Card,
  TransitionTrain,
  useCycle1Today,
  useTransition,
} from './Cycle1Cards';
import { SinEquipoCard, useWhere } from './SinEquipo';

const NEUTRAL = 'bg-[var(--raised)] text-muted';

/**
 * Hoy, en tres partes y sin ruido: disponibilidad y recomendación, entreno rápido y tu día
 * (agua, creatina, proteína, calorías, sueño y peso). El detalle vive a un toque.
 */
export function Hoy({ onQuick }: { onQuick: (k: QuickKind) => void }) {
  const program = useProgram();
  const settings = useSettings();
  const cal = useCalendar();
  const today = useToday();
  const day = useDay(today);
  const targets = useTargets(today);
  const trend = useTrend(today);

  const c1Today = useCycle1Today(today);
  const training = useTraining(today);
  const slots = training.slots;
  const bottleMl = useBottleMl();
  const creatineG = useCreatineG();
  const showKcal = useShowKcal();
  const energyModel = useEnergy(today);
  const energy = showKcal ? energyModel : undefined;
  const kcalToday = Math.round(day.entries.reduce((a, e) => a + (e.kcal ?? 0), 0));
  const transition = useTransition(today);
  const c1 = useCycle1();
  const planNow = cal ? planFor(today, cal.cfg, cal.timeline) : undefined;
  // Sin gimnasio en el plan (y sin sesión del ciclo 1 hoy): se abre en sin equipo.
  const away = !!planNow && ['preseason', 'paused', 'finished'].includes(planNow.kind) && !c1Today;
  const [where, setWhere] = useWhere(today, away ? 'sin-equipo' : 'gym');
  if (!cal || !settings) return null;
  const ws = weekOf(today, cal.cfg, cal.timeline);
  const plan: DayPlan = planNow!;
  const week = ws.status === 'active' ? ws.week : undefined;
  const wInfo = week ? weekInfo(program, week) : undefined;
  const block = week ? blockOf(program, week) : undefined;
  const backupDays =
    settings.lastBackupAt || settings.lastExportAt
      ? Math.floor((Date.now() - Math.max(settings.lastBackupAt ?? 0, settings.lastExportAt ?? 0)) / 86400000)
      : null;

  const ck = day.checkin;
  const avInput = {
    checkin: ck ? { score: ck.score, knee: ck.answers.knee, lowBack: ck.answers.lowBack } : undefined,
    fatigue: training.fatigue,
    sessionMuscles: training.sessionMuscles,
    gymYesterday: training.gymYesterday,
  };
  const gym = gymAvailability(avInput);
  const kick = kickAvailability(avInput);
  const headline = headlineOf(
    training.coach,
    fallbackHeadline(plan, {
      c1Day:
        plan.kind !== 'gym' && c1Today ? `Ciclo 1 · Semana ${c1Today.week} · Día ${c1Today.day}` : undefined,
      daysToC2: plan.kind === 'preseason' ? transition?.daysToC2 : undefined,
      kickHint: kick?.hint,
      waterBonus: program.targets.waterLKickboxingBonus,
      sport: sportOf(settings).name,
    }),
  );

  const sleepH = day.daily?.sleepH;
  const weightKg = day.daily?.weightKg;
  const creatine = !!day.daily?.creatine;

  return (
    <main className="pt-chrome mx-auto max-w-xl space-y-5 px-4 pb-32">
      <header className="flex items-start gap-2 pt-2">
        <div className="flex-1">
          <p className="hud-label">
            {formatDayShort(today)}
            {ws.status === 'preseason' && c1Today && <> · Ciclo 1 · Semana {c1Today.week}</>}
            {week && <> · Semana {week}</>}
            {block && <> · Bloque {block.block}</>}
            {plan.holiday && <> · Festivo</>}
          </p>
          <h1 className="h1 mt-1">
            {ws.status === 'preseason' &&
              (c1Today && c1
                ? (c1.program.weeks.find((w) => w.week === c1Today.week)?.name ?? `Semana ${c1Today.week}`)
                : transition
                  ? 'Transición'
                  : 'Pretemporada')}
            {ws.status === 'finished' && 'Ciclo terminado'}
            {ws.status === 'paused' && 'Semana pausada'}
            {ws.status === 'active' && (wInfo?.name ?? `Semana ${week}`)}
            {ws.status === 'active' && ws.insertedDeload && ' (descarga anticipada)'}
          </h1>
          {plan.holiday && <p className="mt-0.5 text-sm text-muted">Festivo: {plan.holiday}</p>}
        </div>
        <Link to="/ajustes" className="btn-icon shrink-0" aria-label="Ajustes">
          <Icon name="gear" />
        </Link>
      </header>

      <ReadinessHero
        gym={gym}
        kick={kick}
        checkin={ck}
        coach={training.coach}
        headline={headline}
        askCheckin={ws.status !== 'finished'}
      />

      <ImportCycle1Card today={today} />

      {/* Entreno rápido */}
      <CompactTrain.Provider value>
        <section className="space-y-3" aria-label="Entreno rápido">
          <h2 className="hud-label px-1">Entreno rápido</h2>
          <div className="segmented [&>*]:min-h-[44px]" role="radiogroup" aria-label="Dónde entrenas hoy">
            <button role="radio" aria-checked={where === 'gym'} onClick={() => setWhere('gym')}>
              Gimnasio
            </button>
            <button role="radio" aria-checked={where === 'sin-equipo'} onClick={() => setWhere('sin-equipo')}>
              Sin equipo
            </button>
          </div>
          {where === 'sin-equipo' ? (
            <SinEquipoCard today={today} gymDay={plan.kind === 'gym'} />
          ) : plan.kind !== 'gym' && c1Today ? (
            <Cycle1TodayCard day={c1Today} />
          ) : plan.kind === 'preseason' && transition ? (
            <TransitionTrain today={today} />
          ) : slots.length > 0 || plan.kind === 'preseason' ? (
            <>
              {slots.length > 0 && <GymCard slots={slots} today={today} coach={training.coach} />}
              {plan.kind === 'preseason' && <PreCycleTrainCard today={today} />}
            </>
          ) : (
            <p className="card text-sm text-muted">
              {plan.kind === 'paused'
                ? 'Semana pausada: no hay sesión de gimnasio. Si entrenas, hazlo sin equipo.'
                : 'No hay sesión de gimnasio en el plan esta semana.'}
            </p>
          )}
          {sportOf(settings).on && (
            <KickQuick today={today} kickDay={plan.kind === 'kickboxing'} onQuick={onQuick} />
          )}
        </section>
      </CompactTrain.Provider>

      {/* Tu día */}
      <section className="card" aria-label="Tu día">
        <div className="-mb-1 flex items-center justify-between">
          <h2 className="hud-label">Tu día</h2>
          <Info label="Cómo se calculan las metas">
            <p>
              <b>Agua:</b> {program.targets.waterLBase} L base + {program.targets.waterLGymBonus} L en día de
              gimnasio
              {sportOf(settings).on &&
                ` + ${program.targets.waterLKickboxingBonus} L en día de ${sportOf(settings).lower}`}
              , con tope de {program.targets.waterLMax} L.
            </p>
            <p>
              <b>Proteína:</b> {program.targets.proteinGPerKg[0]}-{program.targets.proteinGPerKg[1]} g por kg
              de tu peso de tendencia ({fmtKg(trend.current)} kg) = {targets.protein[0]}-{targets.protein[1]}{' '}
              g. La barra se llena con el mínimo.
            </p>
            {energy && (
              <p>
                <b>Calorías:</b>{' '}
                {energy.confidence === 'baja'
                  ? 'meta aproximada; se ajusta sola con tus días completos y tus pesajes.'
                  : `gasto aprendido de ${energy.tdee.toLocaleString('es-CO')} ± ${energy.sd} kcal.`}
              </p>
            )}
            <p>
              <b>Sueño:</b> horas de anoche contra la meta del programa ({program.targets.sleepH[0]}-
              {program.targets.sleepH[1]} h).
            </p>
          </Info>
        </div>
        <ul className="group-rows">
          <DayRow
            label="Agua"
            value={(day.water / 1000).toFixed(1)}
            of={`/ ${targets.waterL} L`}
            pct={day.water / 1000 / targets.waterL}
            aria={`Agua: ${(day.water / 1000).toFixed(1)} / ${targets.waterL} L`}
            onOpen={() => onQuick('agua')}
            openLabel="Registrar agua"
            action={
              <button
                className="chip num shrink-0"
                aria-label={`+${bottleMl} ml · termo`}
                onClick={async () => {
                  await addWater(today, bottleMl);
                  toast(`+${bottleMl} ml de agua`, { label: 'Deshacer', run: () => void undoWater(today) });
                }}
              >
                <Icon name="drop" size={16} /> +{bottleMl}
              </button>
            }
          />
          <DayRow
            label="Creatina"
            value={creatine ? `${creatineG} g` : 'Pendiente'}
            aria={`Creatina: ${creatine ? 'tomada' : 'pendiente'}`}
            onOpen={() => onQuick('creatina')}
            openLabel="Registrar creatina"
            action={
              <button
                className="chip shrink-0"
                aria-pressed={creatine}
                aria-label="Marcar creatina tomada"
                onClick={async () => {
                  await patchDaily(today, { creatine: !creatine });
                  if (!creatine) toast('Creatina registrada');
                }}
              >
                <Icon name="check" size={18} />
              </button>
            }
          />
          <DayRow
            label="Proteína"
            value={`${day.entries.some((e) => e.estimated) ? '≈ ' : ''}${Math.round(day.protein)}`}
            of={`/ ${targets.protein[0]} g`}
            pct={day.protein / targets.protein[0]}
            aria={`Proteína: ${Math.round(day.protein)} / ${targets.protein[0]} g`}
            onOpen={() => onQuick('comida')}
            openLabel="Registrar comida"
          />
          {energy && (
            <DayRow
              label="Calorías"
              value={kcalToday.toLocaleString('es-CO')}
              of={`/ ${energy.target[0].toLocaleString('es-CO')}-${energy.target[1].toLocaleString('es-CO')}`}
              pct={kcalToday / energy.target[0]}
              aria={`Calorías: ${kcalToday} de ${energy.target[0]}-${energy.target[1]} kcal`}
              onOpen={() => onQuick('comida')}
              openLabel="Registrar comida"
            />
          )}
          <DayRow
            label="Sueño"
            value={sleepH ? `${fmtKg(sleepH)} h` : '—'}
            of={`/ ${program.targets.sleepH[0]} h`}
            pct={(sleepH ?? 0) / program.targets.sleepH[0]}
            aria={`Sueño: ${sleepH ? `${fmtKg(sleepH)} h` : 'sin registrar'}`}
            onOpen={() => onQuick('sueño')}
            openLabel="Registrar sueño"
          />
          <DayRow
            label="Peso"
            value={weightKg ? `${fmtKg(weightKg)} kg` : trend.hasData ? `${fmtKg(trend.current)} kg` : '—'}
            of={weightKg ? 'hoy' : trend.hasData ? 'tendencia' : 'sin pesajes'}
            aria={`Peso: ${weightKg ? `${weightKg} kg hoy` : 'sin pesaje hoy'}`}
            onOpen={() => onQuick('peso')}
            openLabel="Registrar peso"
            action={
              !weightKg && (
                <button className="chip shrink-0" onClick={() => onQuick('peso')}>
                  Pesar
                </button>
              )
            }
          />
        </ul>
      </section>

      <AnalysisPeek />

      <SuggestionsCard />

      <nav className="flex flex-wrap gap-2" aria-label="Más">
        <Link to="/analisis" className="chip gap-1.5">
          <Icon name="bolt" size={16} /> Análisis
        </Link>
        <Link to="/progreso" className="chip gap-1.5">
          <Icon name="chart" size={16} /> Músculos
        </Link>
        <Link to="/revision" className="chip gap-1.5">
          <Icon name="calendar" size={16} /> Revisión
        </Link>
        <Link to="/fotos" className="chip gap-1.5">
          <Icon name="camera" size={16} /> Fotos
        </Link>
        <Link to="/reloj" className="chip gap-1.5">
          <Icon name="timer" size={16} /> Reloj
        </Link>
      </nav>

      {(backupDays === null || backupDays > 7) && (
        <Link to="/ajustes" className="flex items-center gap-2 px-1 text-sm text-muted">
          <Icon name="lock" size={16} className="text-warn" />
          {backupDays === null
            ? 'Aún no tienes un respaldo de tus datos.'
            : `Último respaldo hace ${backupDays} días.`}{' '}
          Haz uno en Ajustes.
        </Link>
      )}
    </main>
  );
}

/** Qué decir arriba cuando no hay recomendación del coach (fuera del ciclo o sin sesiones). */
function fallbackHeadline(
  plan: DayPlan,
  o: { c1Day?: string; daysToC2?: number; kickHint?: string; waterBonus: number; sport: string },
): DayHeadline {
  if (o.c1Day)
    return {
      icon: 'play',
      chip: 'Ciclo 1',
      cls: VERDICT.entrena.cls,
      title: o.c1Day,
      line:
        plan.kind === 'preseason'
          ? `Regístrala abajo. Faltan ${plan.daysUntil} días para el Ciclo 2.`
          : 'Regístrala abajo.',
    };
  if (o.daysToC2 !== undefined)
    return {
      icon: 'calendar',
      chip: 'Transición',
      cls: NEUTRAL,
      title: `Ciclo 1 terminado · faltan ${o.daysToC2} días para el Ciclo 2`,
      line: 'Entrena sin equipo donde estés, registra la semana 17 o empieza el Ciclo 2 abajo.',
    };
  switch (plan.kind) {
    case 'kickboxing':
      return {
        icon: 'glove',
        chip: o.sport,
        cls: VERDICT.entrena.cls,
        title: `Hoy toca ${o.sport.toLowerCase()}`,
        line: o.kickHint ?? `Tu meta de agua sube ${o.waterBonus} L.`,
      };
    case 'rest':
      return {
        icon: 'moon',
        chip: 'Descansa',
        cls: VERDICT.descansa.cls,
        title: plan.movedTo
          ? `Descanso · la sesión de hoy se movió al ${formatDateLong(plan.movedTo)}`
          : 'Día de descanso',
        line: plan.kickboxingFrom
          ? `${o.sport} desde el ${formatDateLong(plan.kickboxingFrom)}.`
          : 'Camina 20-40 min, come tu proteína y toma la creatina.',
      };
    case 'preseason':
      return {
        icon: 'calendar',
        chip: 'Pretemporada',
        cls: NEUTRAL,
        title: `Faltan ${plan.daysUntil} días para el Ciclo 2`,
        line: 'Entrena sin equipo donde estés o empieza esta semana con un entreno abajo.',
      };
    case 'paused':
      return {
        icon: 'pause',
        chip: 'Pausa',
        cls: NEUTRAL,
        title: 'Semana pausada',
        line: plan.note ?? 'Si puedes, haz las sesiones sin equipo: abajo.',
      };
    case 'finished':
      return {
        icon: 'star',
        chip: 'Fin',
        cls: NEUTRAL,
        title: 'Ciclo terminado',
        line: 'Una semana suave (gimnasio 2 días al 60 %) y arranca el ciclo 3 con tus nuevos singles.',
      };
    default:
      return { icon: 'play', chip: 'Entrena', cls: VERDICT.entrena.cls, title: 'Hoy toca gimnasio' };
  }
}

/** Kickboxing a un toque: registrar la clase y el reloj de rounds. */
function KickQuick({
  today,
  kickDay,
  onQuick,
}: {
  today: string;
  kickDay: boolean;
  onQuick: (k: QuickKind) => void;
}) {
  const kickToday = useLiveQuery(() => db.kickboxing.where('date').equals(today).first(), [today]);
  const sport = useSport();
  return (
    <section className="card flex flex-wrap items-center gap-2" aria-label={sport.name}>
      <span className="flex flex-1 items-center gap-2 font-semibold">
        <Icon name="glove" className="text-accent-text" />
        <span>
          {sport.name}
          <span className="block text-xs font-normal text-muted">
            {kickToday
              ? `Registrada: ${kickToday.minutes} min · RPE ${kickToday.rpe}${kickToday.sparring ? ' · sparring' : ''}`
              : kickDay
                ? 'Hoy toca clase'
                : 'Cuando entrenes'}
          </span>
        </span>
      </span>
      <Link to="/reloj" className="btn-ghost btn-sm" aria-label="Reloj de rounds">
        <Icon name="timer" size={18} />
      </Link>
      {!kickToday && (
        <button
          className={kickDay ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}
          onClick={() => onQuick('kickboxing')}
        >
          Registrar clase
        </button>
      )}
      {kickDay && !kickToday && (
        <div className="w-full">
          <KickboxingNotYet today={today} quiet />
        </div>
      )}
    </section>
  );
}

export function ReadinessBadge({ score, color }: { score: number; color: string }) {
  const bg = color === 'verde' ? 'bg-ok' : color === 'amarillo' ? 'bg-warn' : 'bg-bad';
  return (
    <div
      className={`num flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl ${bg} text-ink`}
      aria-label={`Readiness ${score}, ${color}`}
    >
      <span className="text-xl font-bold leading-none">{score}</span>
      <span className="text-[10px] font-semibold uppercase">{color}</span>
    </div>
  );
}
