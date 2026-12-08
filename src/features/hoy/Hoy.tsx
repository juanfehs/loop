import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  useBottleMl,
  useCalendar,
  useCreatineG,
  useCycle1,
  useProgram,
  useSettings,
  useToday,
} from '../../app/context';
import { useDay, useEnergy, useTargets, useTrend } from '../../app/hooks';
import { db } from '../../data/db';
import { addWater, patchDaily, undoWater } from '../../data/repo';
import { nextGym, planFor, weekOf, type DayPlan } from '../../domain/calendar';
import {
  diffDays,
  formatDateLong,
  formatDayShort,
  fmtKg,
  parseNum,
  WEEKDAYS,
  isoWeekday,
} from '../../domain/dates';
import { blockOf, weekInfo, BLOCK_COLORS } from '../../domain/program';
import { READINESS_DISCLAIMER } from '../../domain/readiness';
import { Icon, Info, Ring, toast } from '../../ui/ui';
import { GymCard, KickboxingNotYet, PreCycleTrainCard, useTraining } from './TrainCards';
import { StimulusCard } from './Stimulus';
import type { QuickKind } from '../registro/QuickSheet';
import { SuggestionsCard } from '../entreno/Suggestions';
import {
  Cycle1TodayCard,
  ImportCycle1Card,
  TransitionCard,
  useCycle1Today,
  useTransition,
} from './Cycle1Cards';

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
  const energy = useEnergy(today);
  const kcalToday = Math.round(day.entries.reduce((a, e) => a + (e.kcal ?? 0), 0));
  const transition = useTransition(today);
  const c1 = useCycle1();
  if (!cal || !settings) return null;
  const ws = weekOf(today, cal.cfg, cal.timeline);
  const plan: DayPlan = planFor(today, cal.cfg, cal.timeline);
  const week = ws.status === 'active' ? ws.week : undefined;
  const wInfo = week ? weekInfo(program, week) : undefined;
  const block = week ? blockOf(program, week) : undefined;
  const next = nextGym(today, cal.cfg);
  const backupDays =
    settings.lastBackupAt || settings.lastExportAt
      ? Math.floor((Date.now() - Math.max(settings.lastBackupAt ?? 0, settings.lastExportAt ?? 0)) / 86400000)
      : null;
  const hasData = trend.hasData;

  return (
    <main className="pt-chrome mx-auto max-w-xl space-y-4 px-4 pb-32">
      <header className="flex items-start gap-2 pt-2">
        <div className="flex-1">
          <p className="text-sm text-muted">
            {formatDayShort(today)}
            {ws.status === 'preseason' && c1Today && <> · Ciclo 1 · Semana {c1Today.week}</>}
            {week && (
              <>
                {' '}
                · Semana {week}
                {block && (
                  <>
                    {' '}
                    · Bloque {block.block} – {block.name}
                  </>
                )}
              </>
            )}
            {plan.holiday && <> · Festivo: {plan.holiday}</>}
          </p>
          <h1 className="h1">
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
        </div>
        <Link to="/ajustes" className="btn-icon shrink-0" aria-label="Ajustes">
          <Icon name="gear" />
        </Link>
      </header>

      {block && (
        <div
          className="h-1 w-14 rounded-full"
          style={{ background: BLOCK_COLORS[block.block] }}
          aria-hidden
        />
      )}

      {/* Check-in */}
      {day.checkin ? (
        <section className="card flex items-start gap-3" aria-label="Check-in de hoy">
          <ReadinessBadge score={day.checkin.score} color={day.checkin.color} />
          <div className="flex-1 text-sm">
            <p className="font-semibold">{day.checkin.recommendation}</p>
            {day.checkin.answers.knee > 3 && (
              <p className="text-warn">
                Rodilla {day.checkin.answers.knee}/10: verás avisos en los ejercicios afectados.
              </p>
            )}
            {day.checkin.answers.lowBack > 3 && (
              <p className="text-warn">
                Lumbar {day.checkin.answers.lowBack}/10: baja la carga un 20 % en bisagra y sentadilla.
              </p>
            )}
            <p className="mt-1 text-xs text-muted">{READINESS_DISCLAIMER}</p>
          </div>
        </section>
      ) : (
        ws.status !== 'finished' && (
          <Link to="/checkin" className="card flex items-center gap-3 ring-1 ring-b2">
            <Icon name="heart" className="text-accent-text" />
            <span className="flex-1">
              <b>Check-in de 30 s</b>
              <span className="block text-sm text-muted">
                Sueño, dolor y ganas: te digo cómo entrenar hoy.
              </span>
            </span>
            <Icon name="next" />
          </Link>
        )
      )}

      <ImportCycle1Card today={today} />

      {plan.kind !== 'gym' && c1Today ? (
        <>
          <Cycle1TodayCard day={c1Today} />
          {plan.kind === 'preseason' && (
            <p className="px-1 text-sm text-muted">
              Faltan <span className="num font-semibold text-fg">{plan.daysUntil}</span> días para el Ciclo 2.
            </p>
          )}
        </>
      ) : plan.kind === 'preseason' && transition ? (
        <TransitionCard daysToC2={transition.daysToC2} today={today} />
      ) : (
        <>
          {slots.length > 0 && <GymCard slots={slots} today={today} coach={training.coach} />}
          {plan.kind !== 'gym' && !(plan.kind === 'rest' && slots.some((x) => !x.doneId)) && (
            <DayCard plan={plan} today={today} onQuick={onQuick} />
          )}
        </>
      )}

      {/* Anillos */}
      <section className="card" aria-label="Metas del día">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wide text-muted">Hoy</h2>
          <Info>
            <p>
              <b>Proteína:</b> {program.targets.proteinGPerKg[0]}-{program.targets.proteinGPerKg[1]} g por kg
              de tu peso de tendencia ({fmtKg(trend.current)} kg) = {targets.protein[0]}-{targets.protein[1]}{' '}
              g. El anillo se llena con el mínimo.
            </p>
            <p>
              <b>Agua:</b> {program.targets.waterLBase} L base + {program.targets.waterLGymBonus} L en día de
              gimnasio + {program.targets.waterLKickboxingBonus} L en día de kickboxing, con tope de{' '}
              {program.targets.waterLMax} L.
            </p>
            <p>
              <b>Sueño:</b> horas de anoche contra 8 h (meta {program.targets.sleepH[0]}-
              {program.targets.sleepH[1]} h).
            </p>
          </Info>
        </div>
        <div className="grid grid-cols-4 gap-1">
          <button onClick={() => onQuick('comida')}>
            <span className="sr-only">Registrar comida:</span>
            <Ring
              value={day.protein}
              max={targets.protein[0]}
              label="Proteína"
              sub={`${Math.round(day.protein)}/${targets.protein[0]} g`}
            />
          </button>
          <button onClick={() => onQuick('agua')}>
            <span className="sr-only">Registrar agua:</span>
            <Ring
              value={day.water / 1000}
              max={targets.waterL}
              label="Agua"
              sub={`${(day.water / 1000).toFixed(1)} / ${targets.waterL} L`}
              color="#0A84FF"
            />
          </button>
          <button onClick={() => onQuick('sueño')}>
            <span className="sr-only">Registrar sueño:</span>
            <Ring
              value={day.daily?.sleepH ?? 0}
              max={8}
              label="Sueño"
              sub={day.daily?.sleepH ? `${fmtKg(day.daily.sleepH)} h` : '–'}
              color="#BF5AF2"
            />
          </button>
          <button
            aria-pressed={!!day.daily?.creatine}
            onClick={async () => {
              await patchDaily(today, { creatine: !day.daily?.creatine });
              if (!day.daily?.creatine) toast('Creatina registrada');
            }}
          >
            <span className="sr-only">Marcar creatina tomada:</span>
            <span
              className="flex flex-col items-center gap-1"
              role="img"
              aria-label={`Creatina: ${day.daily?.creatine ? 'tomada' : 'pendiente'}`}
            >
              <span
                aria-hidden
                className={`flex h-[76px] w-[76px] items-center justify-center rounded-full transition ${
                  day.daily?.creatine
                    ? 'bg-[#2BB07F] text-white shadow-[0_0_14px_rgba(43,176,127,0.45)]'
                    : 'border-[3px] border-dashed border-[#2BB07F]/50 text-[#2BB07F]/60'
                }`}
              >
                <Icon name="check" size={30} />
              </span>
              <span className="text-xs font-semibold">Creatina</span>
              <span className="num text-xs text-muted">
                {day.daily?.creatine ? `${creatineG} g` : 'pendiente'}
              </span>
            </span>
          </button>
        </div>
        <button
          className="btn-ghost mt-3 w-full"
          onClick={async () => {
            await addWater(today, bottleMl);
            toast(`+${bottleMl} ml de agua`, { label: 'Deshacer', run: () => void undoWater(today) });
          }}
        >
          <Icon name="drop" className="text-[#0A84FF]" /> +{bottleMl} ml · termo
        </button>
        {energy && (
          <button
            className="mt-3 block w-full rounded-2xl bg-surface px-3 py-2 text-left"
            onClick={() => onQuick('comida')}
          >
            <span className="sr-only">Registrar comida:</span>
            <span className="flex items-baseline justify-between text-sm">
              <span className="font-semibold">Calorías</span>
              <span className="num">
                <b>{kcalToday.toLocaleString('es-CO')}</b>
                <span className="text-muted">
                  {' '}
                  / {energy.target[0].toLocaleString('es-CO')}-{energy.target[1].toLocaleString('es-CO')} kcal
                </span>
              </span>
            </span>
            <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-[var(--raised)]" aria-hidden>
              <span
                className="block h-full rounded-full bg-[#FF9F0A]"
                style={{ width: `${Math.min(100, (kcalToday / energy.target[0]) * 100)}%` }}
              />
            </span>
            <span className="mt-1 block text-xs text-muted">
              {energy.confidence === 'baja'
                ? 'Meta aproximada: se ajusta sola con tus días completos y tus pesajes.'
                : `Gasto aprendido: ${energy.tdee.toLocaleString('es-CO')} ± ${energy.sd} kcal.`}
            </span>
          </button>
        )}
      </section>

      {slots.length > 0 && (
        <StimulusCard
          stimulus={training.stimulus}
          fatigue={training.fatigue}
          detailLink="/progreso?tab=volumen"
          compact
        />
      )}

      <WeightQuick today={today} current={trend.current} hasData={hasData} existing={day.daily?.weightKg} />

      <SuggestionsCard />

      {next && slots.length === 0 && (
        <p className="text-sm text-muted">
          Próximo: {WEEKDAYS[isoWeekday(next.date) - 1].toLowerCase()}
          {diffDays(today, next.date) > 6 && ` ${formatDateLong(next.date)}`} · Día{' '}
          {next.plan.kind === 'gym' && next.plan.day} –{' '}
          {next.plan.kind === 'gym' && program.dayTemplates[next.plan.day].name}
        </p>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Link to="/revision" className="btn-ghost">
          <Icon name="calendar" /> Revisión
        </Link>
        <Link to="/fotos" className="btn-ghost">
          <Icon name="camera" /> Fotos
        </Link>
      </div>

      {(backupDays === null || backupDays > 7) && (
        <Link to="/ajustes" className="card flex items-center gap-3 text-sm">
          <Icon name="lock" className="text-warn" />
          <span className="flex-1">
            {backupDays === null
              ? 'Aún no tienes un respaldo de tus datos.'
              : `Último respaldo hace ${backupDays} días.`}{' '}
            Haz uno en Ajustes.
          </span>
        </Link>
      )}
    </main>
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

function DayCard({
  plan,
  today,
  onQuick,
}: {
  plan: DayPlan;
  today: string;
  onQuick: (k: QuickKind) => void;
}) {
  const program = useProgram();
  const settings = useSettings();
  const creatineG = useCreatineG();
  const kickToday = useLiveQuery(() => db.kickboxing.where('date').equals(today).first(), [today]);
  if (plan.kind === 'kickboxing')
    return (
      <section className="card space-y-3" aria-label="Kickboxing hoy">
        <h2 className="h2">Kickboxing</h2>
        <p className="text-sm text-muted">
          Hoy toca clase. Tu meta de agua sube {program.targets.waterLKickboxingBonus} L.
        </p>
        {kickToday ? (
          <p className="text-sm">
            Registrada: {kickToday.minutes} min · RPE {kickToday.rpe}
            {kickToday.sparring && ' · sparring'}
          </p>
        ) : (
          <>
            <button className="btn-primary w-full" onClick={() => onQuick('kickboxing')}>
              <Icon name="glove" /> Registrar clase
            </button>
            <div className="flex flex-wrap gap-2">
              <Link to="/reloj" className="btn-ghost btn-sm">
                <Icon name="timer" /> Reloj de rounds
              </Link>
              <KickboxingNotYet today={today} />
            </div>
          </>
        )}
      </section>
    );
  if (plan.kind === 'rest')
    return (
      <section className="card space-y-2" aria-label="Descanso">
        <h2 className="h2">Descanso</h2>
        {plan.movedTo && (
          <p className="text-sm text-warn">La sesión de hoy se movió al {formatDateLong(plan.movedTo)}.</p>
        )}
        {plan.kickboxingFrom && (
          <p className="text-sm text-muted">Kickboxing desde el {formatDateLong(plan.kickboxingFrom)}.</p>
        )}
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
          <li>Camina 20-40 min y haz movilidad suave si quieres.</li>
          <li>
            Proteína completa y {program.targets.sleepH[0]}-{program.targets.sleepH[1]} h de sueño: es cuando
            se construye el músculo.
          </li>
          <li>Creatina {creatineG} g también hoy.</li>
        </ul>
      </section>
    );
  if (plan.kind === 'preseason') {
    return (
      <>
        <PreCycleTrainCard today={today} />
        <section className="card space-y-2 ring-1 ring-b2" aria-label="Pretemporada">
          <h2 className="h2">
            Faltan <span className="num text-accent-text">{plan.daysUntil}</span> días
          </h2>
          <p className="text-sm text-muted">
            El Macrociclo 2 empieza el {formatDateLong(settings?.startDate ?? program.meta.defaultStartDate)},
            o esta semana si empiezas un entreno arriba. Mientras tanto, registra peso, cintura, sueño y
            comida para tener tu línea base.
          </p>
          <Link to="/ajustes" className="btn-ghost btn-sm">
            Cambiar fecha de inicio
          </Link>
        </section>
      </>
    );
  }
  if (plan.kind === 'paused')
    return (
      <section className="card" aria-label="Semana pausada">
        <h2 className="h2">Semana pausada</h2>
        <p className="text-sm text-muted">{plan.note ?? 'El plan sigue la próxima semana.'}</p>
      </section>
    );
  return (
    <section className="card space-y-2" aria-label="Ciclo terminado">
      <h2 className="h2">Ciclo terminado</h2>
      <p className="text-sm text-muted">
        Toma una semana suave (gimnasio 2 días al 60 %, kickboxing normal) y arranca el ciclo 3 con tus nuevos
        singles como base.
      </p>
      <Link to="/progreso" className="btn-ghost btn-sm">
        Ver récords
      </Link>
    </section>
  );
}

function WeightQuick({
  today,
  current,
  hasData,
  existing,
}: {
  today: string;
  current: number;
  hasData: boolean;
  existing?: number;
}) {
  const [v, setV] = useState('');
  const save = async () => {
    const n = parseNum(v);
    if (!(n > 30 && n < 250)) return toast('Peso no válido');
    await patchDaily(today, { weightKg: n });
    setV('');
    toast(`Peso ${n} kg guardado`);
  };
  return (
    <section className="card flex items-end gap-3" aria-label="Peso de hoy">
      <div className="flex-1">
        <label htmlFor="w-today" className="label">
          Peso en ayunas {existing ? `(hoy: ${existing} kg)` : ''}
        </label>
        <input
          id="w-today"
          inputMode="decimal"
          className="field num"
          placeholder={existing ? String(existing) : 'kg'}
          value={v}
          onChange={(e) => setV(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && save()}
        />
      </div>
      <button className="btn-primary" onClick={save} disabled={!v}>
        Guardar
      </button>
      <div className="w-24 text-right">
        <p className="text-xs text-muted">Tendencia</p>
        <p className="num text-lg font-bold">{hasData ? `${fmtKg(current)} kg` : '–'}</p>
      </div>
    </section>
  );
}
