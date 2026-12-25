import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSettings } from '../../app/context';
import { Page, Stepper } from '../../ui/ui';
import { fmtClock, tones, unlockAudio, useRestTimer, useWakeLock } from '../entreno/timer';
import { BigClock, BigRestClock, ClockRing, REST_PRESETS } from '../entreno/RestClock';
import {
  fmtSeconds,
  KICKBOXING_DEFAULT,
  parseClock,
  pauseRun,
  phaseAt,
  resumeRun,
  type IntervalConfig,
  type IntervalRun,
  type Phase,
} from '../entreno/intervals';

const CFG_KEY = 'loop-rounds-cfg';
const RUN_KEY = 'loop-rounds-run';

const load = <T,>(k: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(k);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

/** Los rounds en marcha. Los que terminaron hace más de 10 minutos ya no se muestran. */
function loadRun(): IntervalRun | null {
  const run = load<IntervalRun | null>(RUN_KEY, null);
  if (run && !run.pausedAt && phaseAt(run, Date.now() - 600_000).phase === 'done') {
    localStorage.removeItem(RUN_KEY);
    return null;
  }
  return run;
}

/** Reloj suelto: descanso entre series o rounds de kickboxing. Funciona sin una sesión abierta. */
export default function Reloj() {
  const nav = useNavigate();
  const settings = useSettings();
  const sound = settings?.sound ?? true;
  const [mode, setMode] = useState<'descanso' | 'rounds'>(() => (loadRun() ? 'rounds' : 'descanso'));
  return (
    <Page title="Reloj" back={() => nav(-1)}>
      <div className="space-y-4" onPointerDown={unlockAudio}>
        <div className="segmented" role="radiogroup" aria-label="Tipo de reloj">
          <button role="radio" aria-checked={mode === 'descanso'} onClick={() => setMode('descanso')}>
            Descanso
          </button>
          <button role="radio" aria-checked={mode === 'rounds'} onClick={() => setMode('rounds')}>
            Rounds
          </button>
        </div>
        {mode === 'descanso' ? <RestMode sound={sound} /> : <RoundsMode sound={sound} />}
        <p className="text-xs text-muted">
          La pantalla se mantiene encendida mientras el reloj corre. Con el iPhone bloqueado o en silencio no
          suena: Safari no deja a una web sonar en segundo plano.
        </p>
      </div>
    </Page>
  );
}

function RestMode({ sound }: { sound: boolean }) {
  const timer = useRestTimer(sound);
  const [big, setBig] = useState(false);
  useWakeLock(!!timer.timer);
  const running = !!timer.timer;
  const done = running && timer.remaining === 0;
  return (
    <section className="card space-y-4" aria-label="Descanso">
      {running ? (
        <>
          <button
            className="mx-auto flex flex-col items-center"
            onClick={() => setBig(true)}
            aria-label="Ver el reloj en pantalla completa"
          >
            <ClockRing
              fraction={done ? 1 : timer.remaining / (timer.timer!.total * 1000)}
              size={220}
              stroke={12}
              color={done ? 'rgb(var(--c-ok))' : undefined}
            >
              <span className={`num text-6xl font-bold ${done ? 'text-ok' : ''}`}>
                {done ? '0:00' : fmtClock(timer.remaining)}
              </span>
            </ClockRing>
          </button>
          <p className="text-center text-sm text-muted">{done ? '¡Vamos!' : timer.timer!.label}</p>
          <div className="grid grid-cols-3 gap-2">
            <button className="btn-ghost num" onClick={() => timer.add(-15)} aria-label="Restar 15 segundos">
              −15 s
            </button>
            <button className="btn-ghost num" onClick={() => timer.add(15)} aria-label="Sumar 15 segundos">
              +15 s
            </button>
            <button className="btn-primary" onClick={timer.skip}>
              {done ? 'Listo' : 'Parar'}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="text-sm text-muted">Toca cuánto quieres descansar.</p>
          <div className="grid grid-cols-3 gap-2">
            {REST_PRESETS.map((s) => (
              <button
                key={s}
                className="btn-ghost num min-h-[64px] text-2xl"
                onClick={() => {
                  unlockAudio();
                  timer.start(s, 'Descanso');
                }}
              >
                {fmtClock(s * 1000)}
              </button>
            ))}
          </div>
        </>
      )}
      {big && <BigRestClock timer={timer} onClose={() => setBig(false)} />}
    </section>
  );
}

const PHASE: Record<Phase, { label: (r: number, n: number) => string; color: string }> = {
  prep: { label: () => 'Prepárate', color: 'rgb(var(--c-muted))' },
  work: { label: (r, n) => `Round ${r} de ${n}`, color: 'rgb(var(--c-accent-text))' },
  rest: { label: (r, n) => `Descanso · sigue el round ${r + 1} de ${n}`, color: '#0A84FF' },
  done: { label: (_r, n) => `Terminaste ${n} rounds`, color: 'rgb(var(--c-ok))' },
};

const PRESETS: { name: string; cfg: IntervalConfig }[] = [
  { name: 'Kickboxing', cfg: KICKBOXING_DEFAULT },
  { name: 'Sparring corto', cfg: { rounds: 5, workS: 120, restS: 60, prepS: 10 } },
  { name: 'Saco', cfg: { rounds: 6, workS: 180, restS: 30, prepS: 10 } },
];

function TimeField({
  label,
  seconds,
  onChange,
}: {
  label: string;
  seconds: number;
  onChange: (s: number) => void;
}) {
  const [text, setText] = useState(fmtSeconds(seconds));
  useEffect(() => setText(fmtSeconds(seconds)), [seconds]);
  const v = parseClock(text);
  return (
    <label className="block">
      <span className="label">{label}</span>
      <input
        className={`field num ${Number.isNaN(v) ? 'ring-1 ring-bad' : ''}`}
        inputMode="numeric"
        value={text}
        onChange={(e) => setText(e.target.value.replace(/[^\d:]/g, '').slice(0, 5))}
        onBlur={() => {
          if (!Number.isNaN(v) && v <= 3600) onChange(v);
          else setText(fmtSeconds(seconds));
        }}
      />
    </label>
  );
}

function RoundsMode({ sound }: { sound: boolean }) {
  const [cfg, setCfg] = useState<IntervalConfig>(() => load(CFG_KEY, KICKBOXING_DEFAULT));
  const [run, setRunState] = useState<IntervalRun | null>(loadRun);
  const [now, setNow] = useState(Date.now());
  const [big, setBig] = useState(false);
  const [flash, setFlash] = useState(false);
  const last = useRef<{ index: number; sec: number } | null>(null);

  const setRun = (r: IntervalRun | null) => {
    setRunState(r);
    if (r) localStorage.setItem(RUN_KEY, JSON.stringify(r));
    else localStorage.removeItem(RUN_KEY);
  };
  const saveCfg = (c: IntervalConfig) => {
    setCfg(c);
    localStorage.setItem(CFG_KEY, JSON.stringify(c));
  };

  const info = run ? phaseAt(run, now) : null;
  const ticking = !!run && !run.pausedAt && info?.phase !== 'done';
  useWakeLock(ticking);

  // Refresco con requestAnimationFrame; la hora real siempre sale de Date.now().
  useEffect(() => {
    if (!ticking) return;
    let raf = 0;
    let prev = 0;
    const tick = (ts: number) => {
      if (ts - prev > 150) {
        prev = ts;
        setNow(Date.now());
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const onVis = () => setNow(Date.now());
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [ticking]);

  // Sonidos: 3-2-1 al final de cada fase y un tono distinto al empezar trabajo, descanso o al terminar.
  useEffect(() => {
    if (!info || !run || run.pausedAt) return;
    const sec = Math.ceil(info.remainingMs / 1000);
    const prev = last.current;
    last.current = { index: info.index, sec };
    if (!prev) return;
    if (prev.index !== info.index) {
      if (sound) {
        if (info.phase === 'work') tones([1320, 1320, 1760], 0.22);
        else if (info.phase === 'rest') tones([880, 660]);
        else if (info.phase === 'done') tones([880, 1175, 1568], 0.25);
      }
      setFlash(true);
      setTimeout(() => setFlash(false), 1800);
    } else if (sound && sec !== prev.sec && sec <= 3 && sec >= 1 && info.phase !== 'done') {
      tones([1000], 0.1);
    }
  }, [info, run, sound]);

  if (!run || !info) {
    return (
      <section className="card space-y-4" aria-label="Rounds">
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.name}
              className={`btn-ghost btn-sm ${JSON.stringify(p.cfg) === JSON.stringify(cfg) ? 'ring-2 ring-accent-text' : ''}`}
              aria-pressed={JSON.stringify(p.cfg) === JSON.stringify(cfg)}
              onClick={() => saveCfg(p.cfg)}
            >
              {p.name} · {p.cfg.rounds}×{fmtSeconds(p.cfg.workS)}
            </button>
          ))}
        </div>
        <div>
          <span className="label">Rounds</span>
          <Stepper
            value={cfg.rounds}
            step={1}
            min={1}
            label="Rounds"
            onChange={(v) => saveCfg({ ...cfg, rounds: Math.min(30, Math.max(1, v)) })}
          />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <TimeField
            label="Trabajo"
            seconds={cfg.workS}
            onChange={(s) => saveCfg({ ...cfg, workS: Math.max(5, s) })}
          />
          <TimeField label="Descanso" seconds={cfg.restS} onChange={(s) => saveCfg({ ...cfg, restS: s })} />
          <TimeField
            label="Preparación"
            seconds={cfg.prepS}
            onChange={(s) => saveCfg({ ...cfg, prepS: s })}
          />
        </div>
        <button
          className="btn-primary w-full text-lg"
          onClick={() => {
            unlockAudio();
            last.current = null;
            const t = Date.now();
            setNow(t);
            setRun({ cfg, startAt: t, pausedMs: 0 });
          }}
        >
          Empezar {cfg.rounds} rounds
        </button>
      </section>
    );
  }

  const ph = PHASE[info.phase];
  const title = ph.label(info.round, run.cfg.rounds);
  const time = fmtClock(info.remainingMs);
  const fraction = info.phase === 'done' ? 1 : info.remainingMs / info.totalMs;
  return (
    <section className={`card space-y-4 ${flash ? 'flash' : ''}`} aria-label="Rounds">
      <p className="text-center text-lg font-bold" style={{ color: ph.color }} aria-live="polite">
        {title}
        {run.pausedAt ? ' · en pausa' : ''}
      </p>
      <button
        className="mx-auto flex"
        onClick={() => setBig(true)}
        aria-label="Ver el reloj en pantalla completa"
      >
        <ClockRing fraction={fraction} size={220} stroke={12} color={ph.color}>
          <span className="num text-6xl font-bold">{info.phase === 'done' ? '0:00' : time}</span>
        </ClockRing>
      </button>
      <div className="grid grid-cols-2 gap-2">
        {info.phase !== 'done' && (
          <button
            className="btn-ghost"
            onClick={() => {
              const t = Date.now();
              setNow(t);
              setRun(run.pausedAt ? resumeRun(run, t) : pauseRun(run, t));
            }}
          >
            {run.pausedAt ? 'Reanudar' : 'Pausar'}
          </button>
        )}
        <button
          className={info.phase === 'done' ? 'btn-primary col-span-2' : 'btn-ghost'}
          onClick={() => {
            setRun(null);
            setBig(false);
          }}
        >
          {info.phase === 'done' ? 'Listo' : 'Terminar'}
        </button>
      </div>
      {big && (
        <BigClock
          fraction={fraction}
          time={info.phase === 'done' ? '0:00' : time}
          title={title}
          color={ph.color}
          onClose={() => setBig(false)}
        >
          {info.phase !== 'done' && (
            <button
              className="btn-ghost"
              onClick={() => {
                const t = Date.now();
                setNow(t);
                setRun(run.pausedAt ? resumeRun(run, t) : pauseRun(run, t));
              }}
            >
              {run.pausedAt ? 'Reanudar' : 'Pausar'}
            </button>
          )}
        </BigClock>
      )}
    </section>
  );
}
