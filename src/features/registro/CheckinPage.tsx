import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useProgram, useSports, useToday } from '../../app/context';
import { db, type Checkin, type DailyLog, type KickboxingLog } from '../../data/db';
import { patchDaily } from '../../data/repo';
import { addDays, parseNum, type DayKey } from '../../domain/dates';
import {
  biggestDeductions,
  CHECKIN_ANCHORS,
  NORMAL_DAY,
  readiness,
  readinessBaseline,
  READINESS_DISCLAIMER,
  SHORT_SLEEP_H,
  vsBaseline,
  type CheckinAnswers,
} from '../../domain/readiness';
import { ChipScale, NumberInput, Page, range } from '../../ui/ui';
import { ReadinessBadge } from '../hoy/Hoy';

/**
 * Espera a tener los datos del día antes de armar el formulario: así el sueño que ya registraste
 * (y la calidad) aparecen desde el principio, en vez de un campo vacío.
 */
export default function CheckinPage() {
  const today = useToday();
  const nav = useNavigate();
  const data = useLiveQuery(async () => {
    const [daily, checkin, kbYesterday, history] = await Promise.all([
      db.dailyLogs.get(today),
      db.checkins.get(today),
      db.kickboxing.where('date').equals(addDays(today, -1)).toArray(),
      db.checkins.where('date').between(addDays(today, -28), today, true, false).toArray(),
    ]);
    return { daily, checkin, kbYesterday, history: history.filter((c) => !c.demo) };
  }, [today]);
  if (!data)
    return (
      <Page title="Check-in" back={() => nav(-1)}>
        <p className="text-sm text-muted">Cargando…</p>
      </Page>
    );
  return <CheckinForm key={today} today={today} {...data} />;
}

function CheckinForm({
  today,
  daily,
  checkin,
  kbYesterday,
  history,
}: {
  today: DayKey;
  daily?: DailyLog;
  checkin?: Checkin;
  kbYesterday: KickboxingLog[];
  history: Checkin[];
}) {
  const fights = useSports().some((x) => x.kind === 'combate');
  const nav = useNavigate();
  const program = useProgram();
  const sleepTargetH = program.targets.sleepH[0];
  const prev = checkin?.answers;
  const loggedSleep = daily?.sleepH;
  // Desde "Algo va mal": parte de un día normal y cambias solo eso.
  const [params] = useSearchParams();
  const fromNormal = !prev && params.get('desde') === 'normal';
  const [sleepH, setSleepH] = useState(
    String((checkin?.sleepAssumed ? undefined : prev?.sleepH) ?? loggedSleep ?? ''),
  );
  const [a, setA] = useState<Partial<CheckinAnswers>>(
    prev ?? {
      ...(fromNormal ? NORMAL_DAY : { knee: 0, lowBack: 0 }),
      sleepQuality: daily?.sleepQuality ?? (fromNormal ? NORMAL_DAY.sleepQuality : undefined),
      hardSparringYesterday: undefined,
    },
  );
  const kbHard = kbYesterday.some((k) => k.hardSparring);
  const hard = a.hardSparringYesterday ?? kbHard;
  const set = (k: keyof CheckinAnswers) => (v: number) => setA((x) => ({ ...x, [k]: v }));
  const h = sleepH.trim() ? parseNum(sleepH) : NaN;
  const complete =
    h >= 0 &&
    h <= 16 &&
    a.sleepQuality &&
    a.soreness &&
    a.stress &&
    a.motivation &&
    a.knee !== undefined &&
    a.lowBack !== undefined;
  const result = complete
    ? readiness({ ...(a as CheckinAnswers), sleepH: h, hardSparringYesterday: hard }, { sleepTargetH })
    : null;
  const base = readinessBaseline(history.map((c) => c.score));
  const vs = result && base ? vsBaseline(result.score, base) : null;
  const sleepFromLog = loggedSleep !== undefined && parseNum(sleepH) === loggedSleep;

  const save = async () => {
    if (!result) return;
    const answers = { ...(a as CheckinAnswers), sleepH: h, hardSparringYesterday: hard };
    await db.checkins.put({
      date: today,
      answers,
      score: result.score,
      color: result.color,
      recommendation: result.message,
      ts: Date.now(),
    });
    // El check-in también es tu registro de sueño del día.
    await patchDaily(today, { sleepH: h, sleepQuality: a.sleepQuality });
    nav('/');
  };

  const scale = (k: keyof typeof CHECKIN_ANCHORS) =>
    range(1, 5).map((o) => ({ ...o, sub: CHECKIN_ANCHORS[k][o.v - 1] }));
  const deductions = result ? biggestDeductions(result.parts) : [];

  return (
    <Page title="Check-in" back={() => nav(-1)}>
      <div className="space-y-5">
        {fromNormal && (
          <p className="text-muted">Está puesto un día normal. Cambia solo lo que hoy va distinto.</p>
        )}
        <div>
          <NumberInput label="Horas de sueño" suffix="h" value={sleepH} onChange={setSleepH} />
          <p className="mt-1 text-xs text-muted">
            {sleepFromLog
              ? `De tu registro de sueño de hoy${daily?.bedTime && daily.wakeTime ? ` (${daily.bedTime} → ${daily.wakeTime})` : ''}. Si lo cambias, se actualiza allá también.`
              : loggedSleep !== undefined
                ? `Tu registro de sueño dice ${String(loggedSleep).replace('.', ',')} h; al guardar queda lo que escribas aquí.`
                : 'Lo que escribas queda también como tu registro de sueño de hoy.'}
          </p>
        </div>
        <Q label="Calidad del sueño">
          <ChipScale
            label="Calidad del sueño"
            value={a.sleepQuality}
            onChange={set('sleepQuality')}
            options={scale('sleepQuality')}
            row
          />
        </Q>
        <Q label="Dolor muscular">
          <ChipScale
            label="Dolor muscular"
            value={a.soreness}
            onChange={set('soreness')}
            options={scale('soreness')}
            row
          />
        </Q>
        <Q label="Estrés">
          <ChipScale label="Estrés" value={a.stress} onChange={set('stress')} options={scale('stress')} row />
        </Q>
        <Q label="Ganas de entrenar">
          <ChipScale
            label="Ganas de entrenar"
            value={a.motivation}
            onChange={set('motivation')}
            options={scale('motivation')}
            row
          />
        </Q>
        <Q label={`Dolor de rodilla: ${a.knee ?? 0}/10`}>
          <input
            type="range"
            min={0}
            max={10}
            step={1}
            value={a.knee ?? 0}
            onChange={(e) => set('knee')(Number(e.target.value))}
            className="h-11 w-full accent-[rgb(var(--c-accent))]"
            aria-label="Dolor de rodilla de 0 a 10"
          />
        </Q>
        <Q label={`Dolor lumbar: ${a.lowBack ?? 0}/10`}>
          <input
            type="range"
            min={0}
            max={10}
            step={1}
            value={a.lowBack ?? 0}
            onChange={(e) => set('lowBack')(Number(e.target.value))}
            className="h-11 w-full accent-[rgb(var(--c-accent))]"
            aria-label="Dolor lumbar de 0 a 10"
          />
        </Q>
        {/* Solo a quien pelea: a quien juega squash o corre, la pregunta no le dice nada. */}
        {(fights || hard) && (
          <Q label="¿Sparring fuerte ayer?">
            <div className="flex gap-2">
              <button
                className="chip flex-1"
                aria-pressed={hard}
                onClick={() => setA((x) => ({ ...x, hardSparringYesterday: true }))}
              >
                Sí
              </button>
              <button
                className="chip flex-1"
                aria-pressed={!hard}
                onClick={() => setA((x) => ({ ...x, hardSparringYesterday: false }))}
              >
                No
              </button>
            </div>
            {kbYesterday.length > 0 && a.hardSparringYesterday === undefined && (
              <p className="mt-1 text-xs text-muted">
                De tu registro de ayer ({kbHard ? 'con sparring fuerte' : 'sin sparring fuerte'}).
              </p>
            )}
          </Q>
        )}
        {result && (
          <div className="card flex items-start gap-3" aria-live="polite">
            <ReadinessBadge score={result.score} color={result.color} />
            <div className="space-y-1 text-sm">
              <p className="font-semibold">{result.message}</p>
              {result.sleepCapped && (
                <p className="text-warn">
                  Dormiste menos de {SHORT_SLEEP_H} h: hoy no sale verde aunque lo demás esté bien. Dormir
                  poco baja el rendimiento.
                </p>
              )}
              {result.kneeWarning && (
                <p className="text-warn">
                  Rodilla &gt; 3: reduce rango o carga en sentadilla, búlgara, saltos, Copenhagen y extensión.
                </p>
              )}
              {result.backWarning && (
                <p className="text-warn">
                  Lumbar &gt; 3: baja la carga un 20 % en peso muerto, sentadilla, hip thrust, power clean y
                  push press.
                </p>
              )}
              {deductions.length > 0 && (
                <p>Lo que más restó: {deductions.map((d) => `${d.label} (−${d.pts})`).join(' · ')}.</p>
              )}
              {base && vs ? (
                <p>
                  Tu normal: {base.mean} ({base.n} check-ins en 4 semanas).{' '}
                  {vs.below
                    ? `Hoy estás ${Math.abs(vs.delta)} por debajo: aunque el color diga otra cosa, escucha los primeros sets y, si pesan, quita una serie a los accesorios.`
                    : vs.above
                      ? `Hoy estás ${vs.delta} por encima.`
                      : 'Hoy estás en tu rango de siempre.'}
                </p>
              ) : (
                <p className="text-xs text-muted">
                  Con 7 check-ins te digo también cómo estás frente a tu normal (llevas {history.length}).
                </p>
              )}
              <p className="text-xs text-muted">
                Sueño {result.parts.sueño.toFixed(0)}/30 · Dolor {result.parts.dolor.toFixed(0)}/20 · Estrés{' '}
                {result.parts.estrés.toFixed(0)}/15 · Ganas {result.parts.ganas.toFixed(0)}/15 ·
                Articulaciones {result.parts.articulaciones.toFixed(0)}/20
                {result.parts.sparring ? ' · Sparring −10' : ''}. Meta de sueño: {sleepTargetH} h.
              </p>
              <p className="text-xs text-muted">{READINESS_DISCLAIMER}</p>
            </div>
          </div>
        )}
        <button className="btn-primary w-full text-lg" disabled={!result} onClick={save}>
          Guardar check-in
        </button>
      </div>
    </Page>
  );
}

function Q({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="label">{label}</p>
      {children}
    </div>
  );
}
