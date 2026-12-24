import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  useBottleMl,
  useCalendar,
  useCreatineG,
  useCycle1,
  useLoadAdjustments,
  useProgram,
  useSettings,
  useSinEquipoProgram,
  sportOf,
  useToday,
} from '../../app/context';
import { useDay, useTargets } from '../../app/hooks';
import { db } from '../../data/db';
import { addWater, patchDaily, saveQuickCheckin, undoQuickCheckin, undoWater } from '../../data/repo';
import { planFor, weekOf, type DayPlan } from '../../domain/calendar';
import { gymAvailability, kickAvailability } from '../../domain/availability';
import { formatDateLong, formatDayShort } from '../../domain/dates';
import { effectiveRows, estimateMinutes, weekInfo } from '../../domain/program';
import { Icon, Sheet, toast } from '../../ui/ui';
import { useTraining } from './TrainCards';
import type { QuickKind } from '../registro/QuickSheet';
import { SuggestionsCard } from '../entreno/Suggestions';
import { AnalysisPeek } from '../analisis/Peek';
import { headlineOf, ReadinessHero, type DayHeadline } from './Home';
import { ImportCycle1Card, useCycle1Today, useTransition } from './Cycle1Cards';
import { useSinEquipoSlots, useWhere } from './SinEquipo';
import { nextStep } from './nextStep';
import { TrainSheet } from './TrainSheet';
import { DaySheet } from './DaySheet';
import { C1, cycleOf } from '../../data/sources';

/**
 * Hoy: cómo estás, qué te toca y un botón para empezar. Lo diario (agua, proteína y creatina) se anota
 * con un toque; lo demás está a un toque, en dos hojas: "Otro entreno" y "Todo tu día".
 */
export function Hoy({ onQuick }: { onQuick: (k: QuickKind) => void }) {
  const program = useProgram();
  const seProgram = useSinEquipoProgram();
  const adjs = useLoadAdjustments();
  const settings = useSettings();
  const cal = useCalendar();
  const today = useToday();
  const day = useDay(today);
  const targets = useTargets(today);
  const c1Today = useCycle1Today(today);
  const training = useTraining(today);
  const seSlots = useSinEquipoSlots(today);
  const bottleMl = useBottleMl();
  const creatineG = useCreatineG();
  const transition = useTransition(today);
  const c1 = useCycle1();
  const c1Session = useLiveQuery(
    () =>
      db.sessions
        .where('date')
        .equals(today)
        .and((s) => cycleOf(s) === C1 && s.source === 'registrado')
        .first(),
    [today],
  );
  const pending = useLiveQuery(() => db.suggestions.where('status').equals('pendiente').count(), []) ?? 0;
  const [sheet, setSheet] = useState<'entreno' | 'dia' | 'sugerencias' | null>(null);
  const planNow = cal ? planFor(today, cal.cfg, cal.timeline) : undefined;
  // Sin gimnasio en el plan (y sin sesión del ciclo 1 hoy): se abre en sin equipo.
  const away = !!planNow && ['preseason', 'paused', 'finished'].includes(planNow.kind) && !c1Today;
  const [where, setWhere] = useWhere(today, away ? 'sin-equipo' : 'gym');
  if (!cal || !settings) return null;
  const ws = weekOf(today, cal.cfg, cal.timeline);
  const plan: DayPlan = planNow!;
  const week = ws.status === 'active' ? ws.week : undefined;
  const wInfo = week ? weekInfo(program, week) : undefined;
  const sport = sportOf(settings);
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

  const next = nextStep({
    today,
    planKind: plan.kind,
    where,
    slots: training.slots,
    coach: training.coach,
    seSlots,
    c1: c1Today && {
      day: c1Today.day,
      openId: c1Session && c1Session.status !== 'done' ? c1Session.id : undefined,
      doneId: c1Session?.status === 'done' ? c1Session.id : undefined,
    },
    sport: sport.on ? sport.lower : '',
    sportDone: !!day.kick,
    minutes: (w, d, se) => {
      const rows = effectiveRows(se ? seProgram : program, w, d, se ? [] : adjs);
      return estimateMinutes(rows, se ? 9 : undefined);
    },
  });
  const isKick = next.kind === 'quick';
  const plain: DayHeadline = headlineOf(
    // Un día del otro deporte sin gimnasio: la frase habla de lo que toca, no del descanso del gym.
    isKick ? undefined : training.coach,
    fallbackHeadline(plan, {
      c1Day:
        plan.kind !== 'gym' && c1Today ? `Ciclo 1 · Semana ${c1Today.week} · Día ${c1Today.day}` : undefined,
      daysToC2: plan.kind === 'preseason' ? transition?.daysToC2 : undefined,
      kickHint: kick?.hint,
      waterBonus: program.targets.waterLKickboxingBonus,
      sport: sport.name,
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
        ? 'Ciclo terminado'
        : ws.status === 'paused'
          ? 'Semana pausada'
          : `Semana ${week}${wInfo ? ` · ${wInfo.name}` : ''}${ws.status === 'active' && ws.insertedDeload ? ' (descarga anticipada)' : ''}`;

  const waterL = day.water / 1000;
  const creatine = !!day.daily?.creatine;
  const mainCls = next.calm ? 'btn-line' : 'btn-main';

  return (
    <main className="pt-chrome pb-nav mx-auto max-w-xl px-4">
      <header className="flex items-center gap-2 pb-3 pt-2">
        <div className="min-w-0 flex-1">
          <h1 className="text-[17px] font-semibold">{formatDayShort(today)}</h1>
          <p className="truncate text-muted">
            {place}
            {plan.holiday && ` · Festivo: ${plan.holiday}`}
          </p>
        </div>
        <Link
          to="/ajustes"
          className="flex h-11 w-11 shrink-0 items-center justify-center text-muted"
          aria-label="Ajustes"
        >
          <Icon name="gear" />
        </Link>
      </header>

      <ReadinessHero
        gym={gym}
        kick={kick}
        focus={isKick ? 'kick' : 'gym'}
        checkin={ck}
        coach={training.coach}
        headline={headline}
        onGood={async () => {
          const row = await saveQuickCheckin(today, program.targets.sleepH[0]);
          if (row)
            toast('Check-in: día normal', { label: 'Deshacer', run: () => void undoQuickCheckin(row) });
        }}
      />

      <div className="mt-1 text-center">
        {pending > 0 ? (
          <button className="text-link gap-1" onClick={() => setSheet('sugerencias')}>
            {pending === 1
              ? 'Tienes 1 sugerencia para tu plan'
              : `Tienes ${pending} sugerencias para tu plan`}
            <Icon name="next" size={16} />
          </button>
        ) : (
          <AnalysisPeek />
        )}
      </div>

      <div className="mt-5">
        {next.kind === 'link' ? (
          <Link to={next.to} className={mainCls}>
            {next.label}
          </Link>
        ) : (
          <button
            className={mainCls}
            onClick={() => (next.kind === 'quick' ? onQuick('kickboxing') : setSheet('entreno'))}
          >
            {next.label}
          </button>
        )}
      </div>

      <section className="mt-4 grid grid-cols-3 border-y border-line" aria-label="Registro del día">
        <Tap
          label="Agua"
          value={`${waterL.toFixed(1)} / ${targets.waterL} L`}
          hint={`+${bottleMl} ml`}
          pct={waterL / targets.waterL}
          onClick={async () => {
            await addWater(today, bottleMl);
            toast(`+${bottleMl} ml de agua`, { label: 'Deshacer', run: () => void undoWater(today) });
          }}
        />
        <Tap
          label="Proteína"
          value={`${day.entries.some((e) => e.estimated) ? '≈ ' : ''}${Math.round(day.protein)} / ${targets.protein[0]} g`}
          hint="Anotar"
          pct={day.protein / targets.protein[0]}
          onClick={() => onQuick('comida')}
        />
        <Tap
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
      </section>

      <div className="mt-1 flex justify-between">
        <button className="text-link" onClick={() => setSheet('entreno')}>
          Otro entreno
        </button>
        <button className="text-link" onClick={() => setSheet('dia')}>
          Todo tu día
        </button>
      </div>

      <div className="mt-5">
        <ImportCycle1Card today={today} />
      </div>
      {(backupDays === null || backupDays > 7) && (
        <Link to="/ajustes" className="mt-4 flex items-center gap-2 text-sm text-muted">
          <Icon name="lock" size={16} className="shrink-0 text-warn" />
          <span>
            {backupDays === null
              ? 'Aún no tienes un respaldo de tus datos.'
              : `Último respaldo hace ${backupDays} días.`}{' '}
            Haz uno en Ajustes.
          </span>
        </Link>
      )}

      <TrainSheet
        open={sheet === 'entreno'}
        onClose={() => setSheet(null)}
        today={today}
        plan={plan}
        training={training}
        c1Today={c1Today}
        transition={!!transition}
        where={where}
        setWhere={setWhere}
        onQuick={onQuick}
      />
      <DaySheet open={sheet === 'dia'} onClose={() => setSheet(null)} today={today} onQuick={onQuick} />
      <Sheet open={sheet === 'sugerencias'} onClose={() => setSheet(null)} title="Sugerencias">
        <SuggestionsCard />
      </Sheet>
    </main>
  );
}

/** Un registro de un toque: qué es, cuánto llevas y qué hace el toque. */
function Tap({
  label,
  value,
  hint,
  pct,
  pressed,
  onClick,
}: {
  label: string;
  value: string;
  hint: string;
  pct: number;
  pressed?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      className="flex min-h-[84px] flex-col items-center justify-center gap-0.5 transition active:bg-raised"
      onClick={onClick}
      aria-pressed={pressed}
    >
      <span className="text-sm text-muted">{label}</span> <span className="num text-[16px]">{value}</span>{' '}
      <span className="flex items-center gap-1 text-[16px] font-semibold">
        {pct >= 1 && <Icon name="check" size={14} className="text-ok" />}
        {hint}
      </span>
    </button>
  );
}

/** Qué decir arriba cuando no hay recomendación del coach (fuera del ciclo o sin sesiones). */
function fallbackHeadline(
  plan: DayPlan,
  o: { c1Day?: string; daysToC2?: number; kickHint?: string; waterBonus: number; sport: string },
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
          : 'Camina 20-40 min, come tu proteína y toma la creatina.',
      };
    case 'preseason':
      return {
        title: `Faltan ${plan.daysUntil} días para el Ciclo 2`,
        line: 'Entrena sin equipo donde estés o empieza esta semana con un entreno.',
      };
    case 'paused':
      return {
        title: 'Semana pausada',
        line: plan.note ?? 'Si puedes, haz las sesiones sin equipo.',
      };
    case 'finished':
      return {
        title: 'Ciclo terminado',
        line: 'Una semana suave (gimnasio 2 días al 60 %) y arranca el ciclo 3 con tus nuevos singles.',
      };
    default:
      return { title: 'Hoy toca gimnasio' };
  }
}

export function ReadinessBadge({ score, color }: { score: number; color: string }) {
  const bg = color === 'verde' ? 'bg-ok' : color === 'amarillo' ? 'bg-warn' : 'bg-bad';
  return (
    <div
      className={`num flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl ${bg} text-ink`}
      aria-label={`Readiness ${score}, ${color}`}
    >
      <span className="text-xl font-bold leading-none">{score}</span>
      <span className="text-xs font-semibold">{color}</span>
    </div>
  );
}
