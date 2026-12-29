import { usePlanName } from '../../app/planName';
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { whyLine } from '../../builder/answers';
import { db } from '../../data/db';
import { Link } from 'react-router-dom';
import {
  useBottleMl,
  useCalendar,
  useCreatineG,
  useTakesCreatine,
  useCycle1,
  useProgram,
  useSettings,
  sportOf,
  useToday,
} from '../../app/context';
import { useClassToday, useDay, useTargets } from '../../app/hooks';
import { addWater, patchDaily, saveQuickCheckin, undoQuickCheckin, undoWater } from '../../data/repo';
import { planFor, weekOf, type DayPlan } from '../../domain/calendar';
import { sportsText } from '../../domain/sports';
import { gymAvailability, kickAvailability } from '../../domain/availability';
import { diffDays, formatDateLong, formatDayShort, type DayKey } from '../../domain/dates';
import { weekInfo } from '../../domain/program';
import { Icon, MiniRing, Sheet, toast } from '../../ui/ui';
import { useTraining } from './TrainCards';
import type { QuickKind } from '../registro/QuickSheet';
import { SuggestionsCard, usePendingSuggestions } from '../entreno/Suggestions';
import { AnalysisPeek } from '../analisis/Peek';
import { headlineOf, ReadinessHero, type DayHeadline } from './Home';
import { ImportCycle1Card, useCycle1Today, useTransition } from './Cycle1Cards';
import { useWhere } from './SinEquipo';
import { TrainPanel } from './TrainPanel';
import { WeekStrip } from './WeekStrip';
import { DaySheet } from './DaySheet';

/**
 * Hoy: tu semana, cómo estás, tu entreno (en el gimnasio o sin equipo) y lo diario, a un toque.
 * Todo lo que se puede entrenar hoy está a la vista: nada de eso se esconde en una hoja.
 */
export function Hoy({ onQuick }: { onQuick: (k: QuickKind, sport?: string) => void }) {
  const program = useProgram();
  const settings = useSettings();
  const cal = useCalendar();
  const today = useToday();
  const day = useDay(today);
  const targets = useTargets(today);
  const c1Today = useCycle1Today(today);
  const training = useTraining(today);
  const bottleMl = useBottleMl();
  const creatineG = useCreatineG();
  const takesCreatine = useTakesCreatine();
  const planName = usePlanName();
  const transition = useTransition(today);
  const c1 = useCycle1();
  const pending = usePendingSuggestions().length;
  const [sheet, setSheet] = useState<'dia' | 'sugerencias' | null>(null);
  const planNow = cal ? planFor(today, cal.cfg, cal.timeline) : undefined;
  // Sin gimnasio en el plan (y sin sesión del ciclo 1 hoy): se abre en sin equipo.
  const away = !!planNow && ['preseason', 'paused', 'finished'].includes(planNow.kind) && !c1Today;
  const { going, gymDone, sport: lead, each } = useClassToday(today);
  const [where, setWhere] = useWhere(today, away ? 'sin-equipo' : 'gym');
  if (!cal || !settings) return null;
  const ws = weekOf(today, cal.cfg, cal.timeline);
  const plan: DayPlan = planNow!;
  const week = ws.status === 'active' ? ws.week : undefined;
  const wInfo = week ? weekInfo(program, week) : undefined;
  const sport = sportOf(settings);
  const did = each.filter((x) => x.logs.length > 0).map((x) => x.sport);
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
  const kicks = each.map((x) => ({
    sport: x.sport,
    a: kickAvailability({ ...avInput, sport: x.sport.kind }),
  }));
  const kick = kicks.find((x) => x.sport === lead)?.a;

  // El número grande es de lo que toca hoy: el otro deporte, si es su día y no hay que ir al gimnasio.
  const isKick = going && !['entrena', 'suave'].includes(training.coach?.verdict ?? '');
  const both: DayHeadline | undefined = !gymDone
    ? undefined
    : going
      ? {
          title: `Pesas hechas. Falta ${lead.lower}`,
          line: kick?.hint,
        }
      : did.length > 0
        ? {
            title: 'Día completo',
            line: `${sportsText([{ ...did[0], name: 'Pesas', lower: 'pesas' }, ...did])}: por hoy es suficiente. Come bien y duerme.`,
          }
        : undefined;
  const plain: DayHeadline =
    both ??
    headlineOf(
      // Un día del otro deporte sin gimnasio: la frase habla de lo que toca, no del descanso del gym.
      isKick ? undefined : training.coach,
      fallbackHeadline(plan, {
        c1Day:
          plan.kind !== 'gym' && c1Today
            ? `Ciclo 1 · Semana ${c1Today.week} · Día ${c1Today.day}`
            : undefined,
        daysToC2: plan.kind === 'preseason' ? transition?.daysToC2 : undefined,
        kickHint: kick?.hint,
        waterBonus: program.targets.waterLKickboxingBonus,
        planName: planName.the,
        cycle: planName.cycle,
        creatine: takesCreatine,
        sport: plan.kind === 'kickboxing' ? lead.name : sport.name,
      }),
    );

  const headline =
    where === 'sin-equipo' && !away && !isKick
      ? { title: 'Hoy, sin equipo', line: 'Con tu peso, lleva cada serie cerca del fallo.' }
      : plain;

  const place =
    ws.status === 'preseason'
      ? c1Today && c1
        ? `Ciclo 1 · Semana ${c1Today.week}`
        : transition
          ? 'Transición'
          : 'Pretemporada'
      : ws.status === 'finished'
        ? planName.cycle
          ? 'Ciclo terminado'
          : 'Bloque terminado'
        : ws.status === 'paused'
          ? 'Semana pausada'
          : `Semana ${week}${wInfo ? ` · ${wInfo.name}` : ''}${ws.status === 'active' && ws.insertedDeload ? ' (descarga anticipada)' : ''}`;

  const waterL = day.water / 1000;
  const creatine = !!day.daily?.creatine;

  return (
    <main className="pt-chrome pb-nav mx-auto max-w-xl px-4">
      <header className="flex items-center gap-2 pb-4 pt-2">
        <div className="min-w-0 flex-1">
          <h1 className="h1">{formatDayShort(today)}</h1>
          <p className="truncate text-muted">
            {place}
            {plan.holiday && ` · Festivo: ${plan.holiday}`}
          </p>
        </div>
        <Link to="/ajustes" className="btn-icon shrink-0" aria-label="Ajustes">
          <Icon name="gear" size={20} />
        </Link>
      </header>

      <WeekStrip today={today} />

      <ReadinessHero
        gym={gym}
        kicks={kicks}
        focus={isKick ? lead : undefined}
        checkin={ck}
        coach={training.coach}
        headline={headline}
        onGood={async () => {
          const row = await saveQuickCheckin(today, program.targets.sleepH[0]);
          if (row)
            toast('Check-in: día normal', { label: 'Deshacer', run: () => void undoQuickCheckin(row) });
        }}
      >
        {pending > 0 ? (
          <button className="foot-link" onClick={() => setSheet('sugerencias')}>
            <span className="min-w-0 flex-1 truncate">
              {pending === 1
                ? 'Tienes 1 sugerencia para tu plan'
                : `Tienes ${pending} sugerencias para tu plan`}
            </span>
            <Icon name="next" size={18} className="shrink-0 text-muted" />
          </button>
        ) : (
          // Hasta el check-in, espera: así el botón de empezar cabe en la primera pantalla.
          day.checkin && <AnalysisPeek />
        )}
      </ReadinessHero>

      {ws.status === 'active' && <Vuelve today={today} />}

      {ws.status === 'finished' && !c1Today && (
        <section className="card mt-4 space-y-3" aria-label="Lo que sigue">
          <h2 className="h2">Tu siguiente rutina</h2>
          <p className="text-muted">
            Responde unas preguntas y empieza otro bloque. Tus entrenos, cargas y récords se quedan.
          </p>
          {whyLine(settings?.motive) && (
            <p className="text-sm">
              Empezaste para: <b>{whyLine(settings?.motive)}</b>. ¿Sigue siendo tu motivo?
            </p>
          )}
          <Link to="/crear" className="btn-primary w-full">
            Crear mi siguiente rutina
          </Link>
        </section>
      )}

      <div className="mt-4">
        <h2 className="sr-only">Tu entreno</h2>
        <TrainPanel
          today={today}
          plan={plan}
          training={training}
          c1Today={c1Today}
          transition={!!transition}
          where={where}
          setWhere={setWhere}
          onQuick={onQuick}
        />
      </div>

      <section className="mt-6" aria-label="Registro del día">
        <div className="flex items-center justify-between">
          <h2 className="h2">Tu día</h2>
          <button className="hud-link" onClick={() => setSheet('dia')}>
            Ver todo <Icon name="next" size={16} />
          </button>
        </div>
        <div className={`grid gap-2 ${takesCreatine ? 'grid-cols-3' : 'grid-cols-2'}`}>
          <Tap
            icon="drop"
            label="Agua"
            value={waterL.toFixed(1)}
            of={`/ ${targets.waterL} L`}
            hint={`+${bottleMl} ml`}
            pct={waterL / targets.waterL}
            onClick={async () => {
              const ts = await addWater(today, bottleMl);
              toast(`+${bottleMl} ml de agua`, { label: 'Deshacer', run: () => void undoWater(today, ts) });
            }}
          />
          <Tap
            icon="food"
            label="Proteína"
            value={`${day.entries.some((e) => e.estimated) ? '≈ ' : ''}${Math.round(day.protein)}`}
            of={targets.protein ? `/ ${targets.protein[0]} g` : 'g'}
            hint="Anotar"
            pct={targets.protein ? day.protein / targets.protein[0] : 0}
            onClick={() => onQuick('comida')}
          />
          {takesCreatine && (
            <Tap
              icon="pill"
              label="Creatina"
              value={`${creatineG} g`}
              hint={creatine ? 'Tomada' : 'Marcar'}
              pct={creatine ? 1 : 0}
              pressed={creatine}
              onClick={async () => {
                await patchDaily(today, { creatine: !creatine });
                if (!creatine) toast('Creatina registrada');
              }}
            />
          )}
        </div>
      </section>

      <div className="mt-5">
        <ImportCycle1Card today={today} />
      </div>
      {(backupDays === null || backupDays > 7) && (
        <Link
          to="/ajustes/datos"
          className="mt-4 flex items-center gap-3 rounded-[24px] bg-card p-4 text-sm text-muted"
        >
          <Icon name="lock" size={16} className="shrink-0 text-warn" />
          <span>
            {backupDays === null
              ? 'Aún no tienes un respaldo de tus datos.'
              : `Último respaldo hace ${backupDays} días.`}{' '}
            Haz uno aquí.
          </span>
        </Link>
      )}

      <DaySheet open={sheet === 'dia'} onClose={() => setSheet(null)} today={today} onQuick={onQuick} />
      <Sheet open={sheet === 'sugerencias'} onClose={() => setSheet(null)} title="Sugerencias">
        <SuggestionsCard />
      </Sheet>
    </main>
  );
}

/** Un registro de un toque: qué es, cuánto llevas y qué hace el toque. */
function Tap({
  icon,
  label,
  value,
  of,
  hint,
  pct,
  pressed,
  onClick,
}: {
  icon: string;
  label: string;
  value: string;
  of?: string;
  hint: string;
  pct: number;
  pressed?: boolean;
  onClick: () => void;
}) {
  const full = pct >= 1;
  return (
    <button
      className="flex flex-col items-center rounded-[24px] bg-card px-1 pb-3 pt-4 transition active:scale-[0.97]"
      onClick={onClick}
      aria-pressed={pressed}
    >
      <MiniRing size={52} pct={pct}>
        <Icon name={full ? 'check' : icon} size={20} className={full ? 'text-data' : 'text-muted'} />
      </MiniRing>
      <span className="mt-2 text-sm text-muted">{label}</span>{' '}
      <span className="num whitespace-nowrap text-[16px] font-semibold">
        {value} {of && <span className="text-xs font-normal text-muted">{of}</span>}
      </span>{' '}
      <span className="num mt-2 rounded-full bg-raised px-3 py-1 text-sm font-semibold">{hint}</span>
    </button>
  );
}

/** Qué decir arriba cuando no hay recomendación del coach (fuera del ciclo o sin sesiones). */
function fallbackHeadline(
  plan: DayPlan,
  o: {
    c1Day?: string;
    daysToC2?: number;
    kickHint?: string;
    waterBonus: number;
    sport: string;
    planName: string;
    cycle: boolean;
    creatine: boolean;
  },
): DayHeadline {
  if (o.c1Day)
    return {
      title: o.c1Day,
      line:
        plan.kind === 'preseason'
          ? `Regístrala aquí. Faltan ${plan.daysUntil} días para el Ciclo 2.`
          : 'Regístrala aquí.',
    };
  if (o.daysToC2 !== undefined)
    return {
      title: `Ciclo 1 terminado · faltan ${o.daysToC2} días para el Ciclo 2`,
      line: 'Entrena sin equipo donde estés, registra la semana 17 o empieza el Ciclo 2.',
    };
  switch (plan.kind) {
    case 'kickboxing':
      return {
        title: `Hoy toca ${o.sport.toLowerCase()}`,
        line: o.kickHint ?? `Tu meta de agua sube ${o.waterBonus} L.`,
      };
    case 'rest':
      return {
        title: plan.movedTo
          ? `Descanso · la sesión de hoy se movió al ${formatDateLong(plan.movedTo)}`
          : 'Día de descanso',
        line: plan.kickboxingFrom
          ? `${o.sport} desde el ${formatDateLong(plan.kickboxingFrom)}.`
          : o.creatine
            ? 'Camina 20-40 min, come tu proteína y toma la creatina.'
            : 'Camina 20-40 min y duerme bien: hoy tu cuerpo se recupera.',
      };
    case 'preseason':
      return {
        title: o.cycle
          ? `${plan.daysUntil === 1 ? 'Falta 1 día' : `Faltan ${plan.daysUntil} días`} para el Ciclo 2`
          : `${o.planName[0].toUpperCase()}${o.planName.slice(1)} empieza ${plan.daysUntil === 1 ? 'mañana' : `en ${plan.daysUntil} días`}`,
        line: 'Entrena sin equipo donde estés o empieza esta semana con un entreno.',
      };
    case 'paused':
      return {
        title: 'Semana pausada',
        line: plan.note ?? 'Si puedes, haz las sesiones sin equipo.',
      };
    case 'finished':
      return {
        title: o.cycle ? 'Ciclo terminado' : '¡Terminaste tu bloque!',
        line: o.cycle
          ? 'Una semana suave (gimnasio 2 días al 60 %) y arranca el ciclo 3 con tus nuevos singles.'
          : 'Descansa unos días si lo necesitas y crea tu siguiente rutina.',
      };
    default:
      return { title: 'Hoy toca gimnasio' };
  }
}

/** Tras una semana sin entrenar, el motivo que escribió la persona. Sin rachas perdidas ni reproches. */
function Vuelve({ today }: { today: DayKey }) {
  const settings = useSettings();
  const line = whyLine(settings?.motive);
  const last = useLiveQuery(async () => {
    const all = [...(await db.sessions.toArray()), ...(await db.kickboxing.toArray())];
    return all.reduce((d, s) => (s.date > d ? s.date : d), '');
  }, []);
  if (!line || !settings || last === undefined) return null;
  const from = last > settings.startDate ? last : settings.startDate;
  const days = diffDays(from, today);
  if (days < 7) return null;
  return (
    <section className="card mt-4 space-y-1 p-4" aria-label="Tu motivo">
      <p className="text-sm text-muted">Hace {days} días de tu último entreno. Empezaste para:</p>
      <p className="text-[17px] font-semibold">{line}</p>
      <p className="text-sm text-muted">Hoy puede ser corto: con los dos primeros ejercicios ya cuenta.</p>
    </section>
  );
}

export function ReadinessBadge({ score, color }: { score: number; color: string }) {
  const bg = color === 'verde' ? 'bg-ok' : color === 'amarillo' ? 'bg-warn' : 'bg-bad';
  return (
    <div
      className={`num flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl ${bg} text-ink`}
      aria-label={`Preparación ${score}, ${color}`}
    >
      <span className="text-xl font-bold leading-none">{score}</span>
      <span className="text-xs font-semibold">{color}</span>
    </div>
  );
}
