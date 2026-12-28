import { useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon, Sheet } from '../../ui/ui';
import { fmtClock, type useRestTimer } from './timer';

type RestTimer = ReturnType<typeof useRestTimer>;

/** Anillo de progreso (1 = lleno). El tiempo va dentro como texto. */
export function ClockRing({
  fraction,
  size,
  stroke,
  color = 'rgb(var(--c-accent-text))',
  children,
}: {
  fraction: number;
  size: number;
  stroke: number;
  color?: string;
  children?: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const f = Math.max(0, Math.min(1, fraction));
  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--raised)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - f)}
          style={{ transition: 'stroke-dashoffset 0.25s linear' }}
        />
      </svg>
      {children && <span className="absolute inset-0 flex items-center justify-center">{children}</span>}
    </span>
  );
}

/** Barra flotante del descanso: anillo, tiempo, qué sigue y ajustes. Tocar el tiempo lo agranda. */
export function RestBar({ timer, onExpand }: { timer: RestTimer; onExpand: () => void }) {
  if (!timer.timer) return null;
  const done = timer.remaining === 0;
  return (
    <div
      className="pb-float pointer-events-none fixed inset-x-0 bottom-0 z-30 px-3"
      role="timer"
      aria-live="off"
    >
      <div className="glass-strong pop pointer-events-auto mx-auto max-w-xl overflow-hidden radius-device-12">
        <div className="flex items-center gap-2 px-3 py-3">
          <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={onExpand}>
            {/* En las pantallas más angostas manda el tiempo. */}
            <span className="inline-flex max-[359px]:hidden">
              <ClockRing
                fraction={done ? 1 : timer.remaining / (timer.timer.total * 1000)}
                size={52}
                stroke={5}
                color={done ? 'rgb(var(--c-ok))' : undefined}
              >
                <Icon name={done ? 'check' : 'timer'} size={20} className={done ? 'text-ok' : 'text-muted'} />
              </ClockRing>
            </span>
            <span className="min-w-0">
              <span className={`num block text-3xl font-bold leading-tight ${done ? 'text-ok' : ''}`}>
                {done ? '¡Vamos!' : fmtClock(timer.remaining)}
              </span>
              <span className="block truncate text-sm text-muted">{timer.timer.label}</span>
            </span>
            <span className="sr-only">Ampliar el reloj de descanso</span>
          </button>
          <button
            className="btn-ghost btn-sm num"
            onClick={() => timer.add(-15)}
            aria-label="Restar 15 segundos"
          >
            −15
          </button>
          <button
            className="btn-ghost btn-sm num"
            onClick={() => timer.add(15)}
            aria-label="Sumar 15 segundos"
          >
            +15
          </button>
          <button className="btn-ghost btn-sm" onClick={timer.skip}>
            Saltar
          </button>
        </div>
      </div>
    </div>
  );
}

/** Reloj grande a pantalla completa: se lee desde el banco o el saco. */
export function BigClock({
  fraction,
  time,
  title,
  subtitle,
  color,
  onClose,
  children,
}: {
  fraction: number;
  time: string;
  title: string;
  subtitle?: string;
  color?: string;
  onClose: () => void;
  children?: ReactNode;
}) {
  // En un portal: dentro de una tarjeta de vidrio (backdrop-filter) "fixed" no cubriría la pantalla.
  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex flex-col bg-ink"
      role="dialog"
      aria-modal="true"
      aria-label="Reloj"
    >
      <div className="pt-chrome flex justify-end px-4">
        <button className="btn-icon mt-2" onClick={onClose} aria-label="Cerrar el reloj">
          <Icon name="x" size={20} />
        </button>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-6 px-6 pb-[calc(var(--sab)+24px)]">
        <p className="text-center text-xl font-bold" style={color ? { color } : undefined}>
          {title}
        </p>
        <ClockRing fraction={fraction} size={280} stroke={14} color={color}>
          <span className="num text-7xl font-bold tabular-nums">{time}</span>
        </ClockRing>
        {subtitle && <p className="max-w-sm text-center text-lg text-muted">{subtitle}</p>}
        {children}
      </div>
    </div>,
    document.body,
  );
}

/** Reloj grande para el descanso entre series. */
export function BigRestClock({ timer, onClose }: { timer: RestTimer; onClose: () => void }) {
  if (!timer.timer) return null;
  const done = timer.remaining === 0;
  return (
    <BigClock
      fraction={done ? 1 : timer.remaining / (timer.timer.total * 1000)}
      time={done ? '0:00' : fmtClock(timer.remaining)}
      title={done ? '¡Vamos!' : 'Descanso'}
      subtitle={timer.timer.label}
      color={done ? 'rgb(var(--c-ok))' : undefined}
      onClose={onClose}
    >
      <div className="flex gap-3">
        <button className="btn-ghost num" onClick={() => timer.add(-15)} aria-label="Restar 15 segundos">
          −15 s
        </button>
        <button className="btn-ghost num" onClick={() => timer.add(15)} aria-label="Sumar 15 segundos">
          +15 s
        </button>
        <button
          className="btn-primary"
          onClick={() => {
            timer.skip();
            onClose();
          }}
        >
          {done ? 'Listo' : 'Saltar'}
        </button>
      </div>
    </BigClock>
  );
}

export const REST_PRESETS = [60, 90, 120, 150, 180, 240];

/** Descanso libre: arranca el reloj sin registrar una serie. */
export function RestPresetsSheet({
  open,
  onClose,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (seconds: number) => void;
}) {
  const [custom, setCustom] = useState('');
  const sec = Number(custom);
  return (
    <Sheet open={open} onClose={onClose} title="Descanso">
      <div className="space-y-3">
        <p className="text-sm text-muted">
          Al registrar una serie el reloj arranca solo con el descanso del programa. Aquí lo pones a mano.
        </p>
        <div className="grid grid-cols-3 gap-2">
          {REST_PRESETS.map((s) => (
            <button key={s} className="btn-ghost num text-lg" onClick={() => onPick(s)}>
              {fmtClock(s * 1000)}
            </button>
          ))}
        </div>
        <div className="flex items-end gap-2">
          <label className="flex-1">
            <span className="label">Otro (segundos)</span>
            <input
              inputMode="numeric"
              className="field num"
              value={custom}
              onChange={(e) => setCustom(e.target.value.replace(/\D/g, '').slice(0, 4))}
            />
          </label>
          <button className="btn-primary" disabled={!(sec >= 5 && sec <= 1800)} onClick={() => onPick(sec)}>
            Empezar
          </button>
        </div>
      </div>
    </Sheet>
  );
}
