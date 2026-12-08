/**
 * Reloj de rounds (p. ej. kickboxing: 3 min de trabajo, 1 min de descanso).
 * Todo se calcula desde marcas de tiempo: la fase actual sale de (ahora − inicio − pausas),
 * nunca de un contador con setInterval. Si el celular se bloquea, al volver está bien.
 */
export interface IntervalConfig {
  rounds: number;
  workS: number;
  restS: number;
  /** Cuenta regresiva antes del primer round. */
  prepS: number;
}

export interface IntervalRun {
  cfg: IntervalConfig;
  startAt: number;
  /** Si está en pausa, desde cuándo. */
  pausedAt?: number;
  /** Total de tiempo en pausa ya cerrado. */
  pausedMs: number;
}

export type Phase = 'prep' | 'work' | 'rest' | 'done';

export interface PhaseInfo {
  phase: Phase;
  /** Round actual (1…rounds); 0 en la preparación. */
  round: number;
  remainingMs: number;
  totalMs: number;
  /** Número de fase (cambia en cada transición; sirve para sonar una vez). */
  index: number;
}

export const KICKBOXING_DEFAULT: IntervalConfig = { rounds: 3, workS: 180, restS: 60, prepS: 10 };

function segments(cfg: IntervalConfig): { phase: Phase; round: number; ms: number }[] {
  const out: { phase: Phase; round: number; ms: number }[] = [];
  if (cfg.prepS > 0) out.push({ phase: 'prep', round: 0, ms: cfg.prepS * 1000 });
  for (let r = 1; r <= cfg.rounds; r++) {
    out.push({ phase: 'work', round: r, ms: cfg.workS * 1000 });
    if (r < cfg.rounds && cfg.restS > 0) out.push({ phase: 'rest', round: r, ms: cfg.restS * 1000 });
  }
  return out;
}

export function runTotalMs(cfg: IntervalConfig) {
  return segments(cfg).reduce((a, s) => a + s.ms, 0);
}

export function elapsedMs(run: IntervalRun, now: number) {
  return Math.max(0, (run.pausedAt ?? now) - run.startAt - run.pausedMs);
}

export function phaseAt(run: IntervalRun, now: number): PhaseInfo {
  let t = elapsedMs(run, now);
  const segs = segments(run.cfg);
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    if (t < s.ms) return { phase: s.phase, round: s.round, remainingMs: s.ms - t, totalMs: s.ms, index: i };
    t -= s.ms;
  }
  return { phase: 'done', round: run.cfg.rounds, remainingMs: 0, totalMs: 1, index: segs.length };
}

export function pauseRun(run: IntervalRun, now: number): IntervalRun {
  return run.pausedAt ? run : { ...run, pausedAt: now };
}

export function resumeRun(run: IntervalRun, now: number): IntervalRun {
  if (!run.pausedAt) return run;
  return { ...run, pausedMs: run.pausedMs + (now - run.pausedAt), pausedAt: undefined };
}

/** "3:00" → 180; "90" → 90; "1:30" → 90. NaN si no se entiende. */
export function parseClock(s: string): number {
  const t = s.trim();
  const m = t.match(/^(\d{1,2}):([0-5]\d)$/);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  if (/^\d{1,4}$/.test(t)) return Number(t);
  return NaN;
}

export function fmtSeconds(s: number) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
