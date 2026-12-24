import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Temporizador de descanso basado en marcas de tiempo (no en setInterval):
 * guarda `endAt` y calcula lo que falta con Date.now(). Si el celular se bloquea y vuelves,
 * el tiempo restante es correcto. El estado vive en localStorage para sobrevivir a recargas.
 */
export interface TimerState {
  endAt: number;
  total: number;
  label: string;
  alerted?: boolean;
}

const KEY = 'loop-rest-timer';

export function remainingMs(t: TimerState | null, now = Date.now()) {
  return t ? Math.max(0, t.endAt - now) : 0;
}

let audioCtx: AudioContext | null = null;

/** Desbloquea Web Audio con el primer toque de la sesión (requisito de iOS). */
export function unlockAudio() {
  try {
    if (!audioCtx) {
      const Ctx =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioCtx = new Ctx();
    }
    // En iPhone, tras una llamada o bloquear la pantalla queda 'interrupted', no 'suspended'.
    if (audioCtx.state !== 'running') void audioCtx.resume();
  } catch {
    /* sin audio */
  }
}

export function beep() {
  tones([880, 1175]);
}

/** Secuencia de tonos cortos (Hz). Silencioso si el audio no está desbloqueado. */
export function tones(freqs: number[], gap = 0.2) {
  if (!audioCtx) return;
  const t0 = audioCtx.currentTime;
  for (const [i, f] of freqs.entries()) {
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.frequency.value = f;
    o.type = 'sine';
    g.gain.setValueAtTime(0.0001, t0 + i * gap);
    g.gain.exponentialRampToValueAtTime(0.4, t0 + i * gap + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * gap + 0.18);
    o.connect(g).connect(audioCtx.destination);
    o.start(t0 + i * gap);
    o.stop(t0 + i * gap + 0.2);
  }
}

export function useRestTimer(sound: boolean) {
  const [timer, setTimer] = useState<TimerState | null>(() => {
    try {
      const raw = localStorage.getItem(KEY);
      const t = raw ? (JSON.parse(raw) as TimerState) : null;
      return t && t.endAt > Date.now() - 60000 ? t : null;
    } catch {
      return null;
    }
  });
  const [now, setNow] = useState(Date.now());
  const [flash, setFlash] = useState(false);
  const raf = useRef<number>();

  const persist = (t: TimerState | null) => {
    setTimer(t);
    if (t) localStorage.setItem(KEY, JSON.stringify(t));
    else localStorage.removeItem(KEY);
  };

  // Refresco de pantalla: recalcula desde la marca de tiempo (requestAnimationFrame + reloj real).
  useEffect(() => {
    if (!timer) return;
    let last = 0;
    const tick = (ts: number) => {
      if (ts - last > 200) {
        last = ts;
        setNow(Date.now());
      }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    const onVis = () => setNow(Date.now());
    document.addEventListener('visibilitychange', onVis);
    // En segundo plano rAF se detiene: un setTimeout único avisa al terminar si la página sigue viva.
    const ms = timer.endAt - Date.now();
    const to = ms > 0 ? setTimeout(() => setNow(Date.now()), ms + 50) : undefined;
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
      document.removeEventListener('visibilitychange', onVis);
      if (to) clearTimeout(to);
    };
  }, [timer]);

  const rem = remainingMs(timer, now);
  useEffect(() => {
    if (timer && rem === 0 && !timer.alerted) {
      persist({ ...timer, alerted: true });
      if (sound) beep();
      try {
        navigator.vibrate?.([200, 100, 200]);
      } catch {
        /* iPhone no tiene vibración */
      }
      setFlash(true);
      setTimeout(() => setFlash(false), 1800);
    }
  }, [rem, timer, sound]);

  const start = useCallback(
    (seconds: number, label: string) =>
      persist({ endAt: Date.now() + seconds * 1000, total: seconds, label }),
    [],
  );
  const add = useCallback(
    (s: number) => {
      if (!timer) return;
      persist({
        ...timer,
        endAt: Math.max(Date.now(), timer.endAt + s * 1000),
        total: Math.max(1, timer.total + s),
        alerted: false,
      });
    },
    [timer],
  );
  const skip = useCallback(() => persist(null), []);
  return { timer, remaining: rem, start, add, skip, flash };
}

export function fmtClock(ms: number) {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Mantiene la pantalla encendida durante la sesión, con reintento al volver a la app. */
export function useWakeLock(enabled: boolean) {
  const [active, setActive] = useState(false);
  useEffect(() => {
    if (!enabled || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const req = async () => {
      try {
        lock = await navigator.wakeLock.request('screen');
        if (cancelled) {
          void lock.release();
          return;
        }
        setActive(true);
        lock.addEventListener('release', () => setActive(false));
      } catch {
        setActive(false);
      }
    };
    void req();
    const onVis = () => {
      if (document.visibilityState === 'visible') void req();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      void lock?.release();
    };
  }, [enabled]);
  return active;
}
