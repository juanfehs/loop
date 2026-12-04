import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useToday } from '../../app/context';
import { useDay } from '../../app/hooks';
import { db } from '../../data/db';
import { patchDaily } from '../../data/repo';
import { addDays, parseNum } from '../../domain/dates';
import { readiness, READINESS_DISCLAIMER, type CheckinAnswers } from '../../domain/readiness';
import { ChipScale, NumberInput, Page, range } from '../../ui/ui';
import { ReadinessBadge } from '../hoy/Hoy';

export default function CheckinPage() {
  const today = useToday();
  const nav = useNavigate();
  const { daily, checkin } = useDay(today);
  const kbYesterday =
    useLiveQuery(() => db.kickboxing.where('date').equals(addDays(today, -1)).toArray(), [today]) ?? [];
  const prev = checkin?.answers;
  const [sleepH, setSleepH] = useState(String(prev?.sleepH ?? daily?.sleepH ?? ''));
  const [a, setA] = useState<Partial<CheckinAnswers>>(
    prev ?? { sleepQuality: daily?.sleepQuality, knee: 0, lowBack: 0, hardSparringYesterday: undefined },
  );
  const hard = a.hardSparringYesterday ?? kbYesterday.some((k) => k.hardSparring);
  const set = (k: keyof CheckinAnswers) => (v: number) => setA((x) => ({ ...x, [k]: v }));
  const h = parseNum(sleepH);
  const complete =
    h >= 0 &&
    a.sleepQuality &&
    a.soreness &&
    a.stress &&
    a.motivation &&
    a.knee !== undefined &&
    a.lowBack !== undefined;
  const result = complete
    ? readiness({ ...(a as CheckinAnswers), sleepH: h, hardSparringYesterday: hard })
    : null;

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
    await patchDaily(today, { sleepH: h, sleepQuality: a.sleepQuality });
    nav('/');
  };

  const five = range(1, 5);
  return (
    <Page title="Check-in" back={() => nav(-1)}>
      <div className="space-y-5">
        <NumberInput label="Horas de sueño" suffix="h" value={sleepH} onChange={setSleepH} />
        <Q label="Calidad del sueño (1 = mala, 5 = excelente)">
          <ChipScale
            label="Calidad del sueño"
            value={a.sleepQuality}
            onChange={set('sleepQuality')}
            options={five}
            row
          />
        </Q>
        <Q label="Dolor muscular (1 = nada, 5 = mucho)">
          <ChipScale
            label="Dolor muscular"
            value={a.soreness}
            onChange={set('soreness')}
            options={five}
            row
          />
        </Q>
        <Q label="Estrés (1 = tranquilo, 5 = mucho)">
          <ChipScale label="Estrés" value={a.stress} onChange={set('stress')} options={five} row />
        </Q>
        <Q label="Ganas de entrenar (1 = ninguna, 5 = muchas)">
          <ChipScale
            label="Ganas de entrenar"
            value={a.motivation}
            onChange={set('motivation')}
            options={five}
            row
          />
        </Q>
        <Q label={`Dolor de rodilla derecha: ${a.knee ?? 0}/10`}>
          <input
            type="range"
            min={0}
            max={10}
            step={1}
            value={a.knee ?? 0}
            onChange={(e) => set('knee')(Number(e.target.value))}
            className="h-11 w-full accent-[#C4622D]"
            aria-label="Dolor de rodilla derecha de 0 a 10"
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
            className="h-11 w-full accent-[#C4622D]"
            aria-label="Dolor lumbar de 0 a 10"
          />
        </Q>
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
        </Q>
        {result && (
          <div className="card flex items-start gap-3" aria-live="polite">
            <ReadinessBadge score={result.score} color={result.color} />
            <div className="text-sm">
              <p className="font-semibold">{result.message}</p>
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
              <p className="mt-1 text-xs text-muted">
                Sueño {result.parts.sueño.toFixed(0)}/30 · Dolor {result.parts.dolor.toFixed(0)}/20 · Estrés{' '}
                {result.parts.estrés.toFixed(0)}/15 · Ganas {result.parts.ganas.toFixed(0)}/15 ·
                Articulaciones {result.parts.articulaciones.toFixed(0)}/20
                {result.parts.sparring ? ' · Sparring −10' : ''}
              </p>
              <p className="mt-1 text-xs text-muted">{READINESS_DISCLAIMER}</p>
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
