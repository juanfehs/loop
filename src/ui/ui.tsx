import {
  useEffect,
  useId,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { still } from './motion';

/* ---------- Íconos (SVG inline, sin emojis) ---------- */

const paths: Record<string, string> = {
  home: 'M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z',
  plan: 'M4 5h16v16H4zM4 9h16M8 3v4M16 3v4',
  plus: 'M12 5v14M5 12h14',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  book: 'M4 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4zM20 4h-7a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h8z',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  check: 'M5 12l5 5L20 7',
  x: 'M6 6l12 12M18 6L6 18',
  info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 16v-4M12 8h.01',
  drop: 'M12 3s7 7.5 7 12a7 7 0 1 1-14 0c0-4.5 7-12 7-12z',
  moon: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z',
  scale: 'M4 7h16l-2 13H6zM9 7a3 3 0 0 1 6 0',
  food: 'M7 2v9a3 3 0 0 0 6 0V2M10 2v20M17 2c-2 3-2 7 0 9v11',
  timer: 'M12 22a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 10v4l2 2M9 2h6',
  play: 'M7 4l13 8-13 8z',
  pause: 'M7 4h4v16H7zM14 4h4v16h-4z',
  back: 'M15 18l-6-6 6-6',
  next: 'M9 18l6-6-6-6',
  video: 'M3 6h12v12H3zM15 10l6-3v10l-6-3',
  turn: 'M4 12a8 8 0 1 0 2.6-5.9L4 8.5M4 4v4.5h4.5',
  swap: 'M7 7h13l-3-3M17 17H4l3 3',
  camera: 'M4 7h3l2-3h6l2 3h3v13H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  glove:
    'M8 16.5c-1.4-.8-2-1.7-2.3-3.2M8 16.5h8c2-1.4 3-3.3 3-6V8a5 5 0 0 0-5-5h-2.5A4.5 4.5 0 0 0 7 7.5M8 16.5V21h8v-4.5M7 7.5a2.9 2.9 0 0 0 0 5.8h3.2a2.4 2.4 0 0 0 0-4.8',
  racket:
    'M20.2 3.8c2 2 1.5 5.8-1.1 8.4s-6.4 3.1-8.4 1.1-1.5-5.8 1.1-8.4 6.4-3.1 8.4-1.1zM10.7 13.3L3.5 20.5M13 6.5l5 5M10.3 9.4l4.3 4.3M16 4.2l3.8 3.8M18.6 5.4l-7.2 7.2',
  pulse: 'M3 12h4l3-8 4 16 3-8h4',
  ball: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 8l3.8 2.8-1.5 4.4H9.7l-1.5-4.4zM12 8V3.2M15.8 10.8l4.6-1.4M14.3 15.2l2.8 4M9.7 15.2l-2.8 4M8.2 10.8L3.6 9.4',
  run: 'M15 5.5a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6zM7 10.5l3.5-2.7 3.7 1.4-2.7 5 3.5 2.6-1 4.7M14.2 9.2l1.8 2.6 3.2.4M10.6 15.6L9 18.5H5',
  bike: 'M5.5 20a3.7 3.7 0 1 0 0-7.4 3.7 3.7 0 0 0 0 7.4zM18.5 20a3.7 3.7 0 1 0 0-7.4 3.7 3.7 0 0 0 0 7.4zM5.5 16.3L9 9.5h6.5l3 6.8M9 9.5l3.5 6.8L15.5 9.5M7.5 9.5h3M15.5 9.5l-1-3h2.7',
  waves:
    'M2.5 9c1.6 0 1.6 1.3 3.2 1.3S7.3 9 8.9 9s1.6 1.3 3.2 1.3S13.7 9 15.3 9s1.6 1.3 3.2 1.3S20 9 21.5 9M2.5 15c1.6 0 1.6 1.3 3.2 1.3S7.3 15 8.9 15s1.6 1.3 3.2 1.3S13.7 15 15.3 15s1.6 1.3 3.2 1.3S20 15 21.5 15',
  pill: 'M10.5 20.5a5 5 0 0 1-7-7l10-10a5 5 0 0 1 7 7zM8.5 8.5l7 7',
  heart:
    'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21.2l8.8-8.8a5.5 5.5 0 0 0 0-7.8z',
  ruler: 'M3 17L17 3l4 4L7 21zM7 13l2 2M10 10l2 2M13 7l2 2',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  share: 'M4 12v8h16v-8M12 3v13M7 8l5-5 5 5',
  undo: 'M3 7v6h6M3 13a9 9 0 1 0 3-7',
  trash: 'M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15',
  star: 'M12 3l2.8 5.8 6.2.9-4.5 4.4 1.1 6.2L12 17.4 6.4 20.3l1.1-6.2L3 9.7l6.2-.9z',
  barcode: 'M3 5v14M6 5v14M10 5v14M13 5v14M17 5v14M21 5v14',
  bolt: 'M13 2L4 14h7l-1 8 9-12h-7z',
  calendar: 'M4 5h16v16H4zM4 9h16M8 3v4M16 3v4M8 13h3v3H8z',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
  edit: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
  download: 'M12 3v13M7 11l5 5 5-5M4 21h16',
  upload: 'M12 21V8M7 13l5-5 5 5M4 3h16',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
  photo: 'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M15 9h.01',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  trend: 'M3 17l6-6 4 4 8-9M15 6h6v6',
  body: 'M12 6a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6 9h12M12 9v6M12 15l-3 7M12 15l3 7',
  weights: 'M2 12h20M5 8v8M8 6v12M16 6v12M19 8v8',
};

export function Icon({
  name,
  size = 22,
  className = '',
  label,
}: {
  name: keyof typeof paths | string;
  size?: number;
  className?: string;
  label?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <path d={paths[name] ?? paths.info} />
    </svg>
  );
}

/* ---------- Hoja inferior ---------- */

/** Arrastrar hacia abajo desde la cabecera: la hoja sigue al dedo y, pasado un punto, se cierra. */
function useDragDown(ref: RefObject<HTMLElement>, onDone: () => void) {
  const at = useRef<{ y: number; t: number } | null>(null);
  const move = (y: number, ms = 0) => {
    const el = ref.current;
    if (!el) return;
    el.style.transition = ms ? `transform ${ms}ms cubic-bezier(0.2, 0, 0, 1)` : 'none';
    el.style.transform = y ? `translateY(${y}px)` : '';
  };
  const end = (e: ReactPointerEvent, cancel = false) => {
    const from = at.current;
    at.current = null;
    if (!from) return;
    const dy = Math.max(0, e.clientY - from.y);
    const fast = dy / Math.max(1, e.timeStamp - from.t) > 0.6;
    if (!cancel && (dy > 110 || (fast && dy > 24))) onDone();
    else move(0, 200);
  };
  return {
    onPointerDown: (e: ReactPointerEvent) => {
      if ((e.target as HTMLElement).closest('button') || e.button > 0) return;
      at.current = { y: e.clientY, t: e.timeStamp };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: ReactPointerEvent) => {
      if (at.current) move(Math.max(0, e.clientY - at.current.y));
    },
    onPointerUp: (e: ReactPointerEvent) => end(e),
    onPointerCancel: (e: ReactPointerEvent) => end(e, true),
  };
}

export function Sheet({
  open,
  onClose,
  title,
  actions,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Botones junto al de cerrar. */
  actions?: ReactNode;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  // Al cerrar sigue un momento en pantalla, con lo que tenía, mientras baja.
  const [leaving, setLeaving] = useState(false);
  const shown = useRef({ title, actions, children });
  if (open) shown.current = { title, actions, children };
  const [was, setWas] = useState(open);
  // En el mismo render en que se cierra: si no, desaparecería un instante antes de bajar.
  if (was !== open) {
    setWas(open);
    setLeaving(!open && !still());
  }
  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(() => setLeaving(false), 200);
    return () => clearTimeout(t);
  }, [leaving]);
  const drag = useDragDown(ref, () => close.current());
  // Con una ref, un onClose nuevo en cada render no vuelve a robar el foco del campo en que escribes.
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    (ref.current?.querySelector<HTMLElement>('[data-autofocus]') ?? ref.current)?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close.current();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, [open]);
  if (!open && !leaving) return null;
  return createPortal(
    <div
      className={`fixed inset-0 z-50 flex items-end justify-center ${open ? '' : 'pointer-events-none'}`}
      aria-hidden={!open || undefined}
    >
      <button
        aria-label="Cerrar"
        tabIndex={open ? undefined : -1}
        className={`absolute inset-0 bg-black/60 ${open ? 'fade-in' : 'fade-out'}`}
        onClick={onClose}
      />
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`glass-strong radius-device-8 max-h-sheet pb-safe-6 relative mx-2 mb-2 w-full max-w-xl overflow-x-hidden overflow-y-auto overscroll-contain px-5 outline-none ${
          open ? 'sheet-in' : 'sheet-out'
        }`}
        style={{ paddingTop: '0.5rem' }}
      >
        {/* De aquí se agarra la hoja: hacia abajo, se cierra. */}
        <div className="-mx-5 -mt-2 touch-none px-5 pt-2" {...drag}>
          <div aria-hidden className="mx-auto mb-2 h-1.5 w-10 rounded-full bg-fg/20" />
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 id={titleId} className="min-w-0 text-xl font-semibold tracking-tight max-[359px]:text-base">
              {shown.current.title}
            </h2>
            <span className="flex shrink-0 gap-2">
              {shown.current.actions}
              <button className="btn-icon" onClick={onClose} aria-label="Cerrar">
                <Icon name="x" size={18} />
              </button>
            </span>
          </div>
        </div>
        {shown.current.children}
      </div>
    </div>,
    document.body,
  );
}

/* ---------- Info (cómo se calcula) ---------- */

export function Info({ children, label = 'Cómo se calcula' }: { children: ReactNode; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        className="inline-flex h-11 w-11 items-center justify-center rounded-full text-muted transition hover:text-fg"
        aria-label={label}
        onClick={() => setOpen(true)}
      >
        <Icon name="info" size={18} />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={label}>
        <div className="space-y-2 text-sm leading-relaxed">{children}</div>
      </Sheet>
    </>
  );
}

/* ---------- Anillo ---------- */

export function Ring({
  value,
  max,
  label,
  sub,
  color = 'rgb(var(--c-accent))',
  size = 76,
}: {
  value: number;
  max: number;
  label: string;
  sub: string;
  color?: string;
  size?: number;
}) {
  const r = size / 2 - 7;
  const c = 2 * Math.PI * r;
  const p = max > 0 ? Math.min(1, value / max) : 0;
  return (
    <div className="flex flex-col items-center gap-1" role="img" aria-label={`${label}: ${sub}`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeOpacity={0.18}
          strokeWidth={9}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={9}
          strokeLinecap="round"
          style={{
            transition: 'stroke-dasharray 0.8s cubic-bezier(0.2, 0.9, 0.3, 1)',
          }}
          strokeDasharray={`${c * p} ${c}`}
          strokeOpacity={p > 0 ? 1 : 0}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
        <text x="50%" y="54%" textAnchor="middle" className="num fill-fg text-[14px] font-semibold">
          {Math.round(p * 100)}%
        </text>
      </svg>
      <span className="text-xs font-semibold">{label}</span>
      <span className="num text-xs text-muted">{sub}</span>
    </div>
  );
}

/** Anillo fino de progreso con algo en el centro. Decorativo: el dato va siempre escrito al lado. */
export function MiniRing({
  pct,
  size,
  stroke = 5,
  color = 'rgb(var(--c-data))',
  children,
}: {
  pct: number;
  size: number;
  stroke?: number;
  color?: string;
  children?: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, pct));
  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--raised)" strokeWidth={stroke} />
        {p > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${c * p} ${c}`}
            className="ring-in"
            style={{ transition: 'stroke-dasharray 0.8s cubic-bezier(0.2, 0.9, 0.3, 1)' }}
          />
        )}
      </svg>
      <span className="relative flex flex-col items-center">{children}</span>
    </span>
  );
}

/* ---------- Escala de chips ---------- */

export function ChipScale({
  value,
  onChange,
  options,
  label,
  row,
  cols,
}: {
  value: number | undefined | null;
  onChange: (v: number) => void;
  /** `sub`: palabra que ancla el valor (se muestra debajo del número). */
  options: { v: number; t: string; sub?: string }[];
  label: string;
  /** Todas las opciones en una fila de igual ancho. */
  row?: boolean;
  /** Con `row`: en cuántas columnas se reparten, si no caben en una fila. */
  cols?: number;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={row ? 'grid gap-2' : 'flex flex-wrap gap-2'}
      style={row ? { gridTemplateColumns: `repeat(${cols ?? options.length}, minmax(0, 1fr))` } : undefined}
    >
      {options.map((o) => (
        <button
          key={o.v}
          type="button"
          className={o.sub ? 'chip num min-h-[52px] flex-col !rounded-2xl !px-1 py-1.5' : 'chip num'}
          aria-pressed={value === o.v}
          onClick={() => onChange(o.v)}
        >
          {o.sub ? (
            <>
              <span className="text-base leading-tight">{o.t}</span>{' '}
              <span className="text-[13px] font-medium leading-tight tracking-tight">{o.sub}</span>
            </>
          ) : (
            o.t
          )}
        </button>
      ))}
    </div>
  );
}

export const range = (a: number, b: number) =>
  Array.from({ length: b - a + 1 }, (_, i) => ({ v: a + i, t: String(a + i) }));

/* ---------- Stepper numérico ---------- */

export function Stepper({
  value,
  onChange,
  step,
  min = 0,
  label,
  suffix,
}: {
  value: number;
  onChange: (v: number) => void;
  step: number;
  min?: number;
  label: string;
  suffix?: string;
}) {
  return (
    <div className="flex items-center gap-2" role="group" aria-label={label}>
      <button
        type="button"
        className="btn-ghost w-14 text-xl"
        aria-label={`${label} menos ${step}`}
        onClick={() => onChange(Math.max(min, Math.round((value - step) * 100) / 100))}
      >
        −
      </button>
      <div className="num min-w-[84px] text-center text-2xl font-bold" aria-live="polite">
        {value}
        {suffix && <span className="ml-1 text-base text-muted">{suffix}</span>}
      </div>
      <button
        type="button"
        className="btn-ghost w-14 text-xl"
        aria-label={`${label} más ${step}`}
        onClick={() => onChange(Math.round((value + step) * 100) / 100)}
      >
        +
      </button>
    </div>
  );
}

/* ---------- Toast ---------- */

type ToastMsg = { id: number; text: string; action?: { label: string; run: () => void } };
const listeners = new Set<(t: ToastMsg) => void>();
let tid = 0;
export function toast(text: string, action?: ToastMsg['action']) {
  const t = { id: ++tid, text, action };
  listeners.forEach((l) => l(t));
}

/** Runs an action and, if it fails, says why instead of failing in silence. */
export async function attempt(action: () => Promise<unknown>) {
  try {
    await action();
  } catch (e) {
    toast((e as Error).message);
  }
}

export function Toaster() {
  const [items, setItems] = useState<ToastMsg[]>([]);
  useEffect(() => {
    const l = (t: ToastMsg) => {
      // Uno a la vez: el nuevo reemplaza al anterior, salvo que ese traiga un «Deshacer».
      setItems((x) => [...x.filter((y) => y.action).slice(-1), t]);
      setTimeout(() => setItems((x) => x.filter((y) => y.id !== t.id)), t.action ? 7000 : 3500);
    };
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
  return (
    <div
      className="pointer-events-none fixed inset-x-0 z-[60] flex flex-col items-center gap-2 px-4"
      style={{ bottom: 'calc(var(--sab) + 88px)' }}
      aria-live="polite"
    >
      {items.map((t) => (
        <div
          key={t.id}
          // El aviso deja pasar el toque: debajo suele estar el botón principal.
          className="glass-strong pop flex items-center gap-3 rounded-full px-5 py-3 text-sm font-medium"
        >
          <span>{t.text}</span>
          {t.action && (
            <button
              className="pointer-events-auto -my-3 min-h-[44px] font-semibold text-accent-text"
              onClick={() => {
                t.action!.run();
                setItems((x) => x.filter((y) => y.id !== t.id));
              }}
            >
              {t.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

/* ---------- Plegable ---------- */

/** Lo que se consulta poco: una fila que se abre en su sitio. */
export function Fold({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section>
      <h2>
        <button
          className="flex min-h-[56px] w-full items-center gap-3 px-4 text-left text-[17px]"
          aria-expanded={open}
          onClick={() => setOpen((x) => !x)}
        >
          <span className="flex-1">{title}</span>
          {note && <span className="num text-sm text-muted">{note}</span>}
          <Icon
            name="next"
            size={18}
            className={`text-muted transition-transform ${open ? 'rotate-90' : ''}`}
          />
        </button>
      </h2>
      {open && <div className="px-4 pb-5">{children}</div>}
    </section>
  );
}

/* ---------- Varios ---------- */

/** Sección agrupada estilo iOS: encabezado pequeño y contenido en una tarjeta de vidrio. */
export function Section({
  title,
  children,
  right,
  plain,
}: {
  title: string;
  children: ReactNode;
  right?: ReactNode;
  /** Sin tarjeta (cuando el contenido ya trae la suya). */
  plain?: boolean;
}) {
  return (
    <section className="space-y-2">
      <div className="flex min-h-[28px] items-center justify-between">
        <h2 className="metric-label px-1">{title}</h2>
        {right}
      </div>
      {plain ? children : <div className="card space-y-3">{children}</div>}
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-1 text-sm leading-relaxed text-muted">{children}</p>;
}

/** true cuando el título grande ya pasó por debajo de la barra compacta. */
function useCompactTitle(barHeight: number) {
  const ref = useRef<HTMLHeadingElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    let raf = 0;
    const check = () => {
      raf = 0;
      const el = ref.current;
      if (!el) return;
      const chrome =
        parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--chrome-h')) || 0;
      setOn(el.getBoundingClientRect().bottom < chrome + barHeight);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(check);
    };
    check();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(raf);
    };
  }, [barHeight]);
  return { ref, on };
}

export function Page({
  title,
  children,
  back,
  right,
}: {
  title: string;
  children: ReactNode;
  back?: () => void;
  right?: ReactNode;
}) {
  const hasButtons = !!back || !!right;
  const compact = useCompactTitle(hasButtons ? 60 : 44);
  return (
    <div className="pt-chrome pb-nav mx-auto max-w-xl px-4">
      {/* Barra compacta (título pequeño centrado) que aparece al hacer scroll, como en iOS. */}
      <header
        className={`top-chrome sticky z-20 -mx-4 flex items-center gap-2 px-4 transition-colors duration-200 ${
          hasButtons ? 'h-[60px]' : '-mb-6 h-11'
        } ${compact.on ? 'glass-bar border-b border-line' : ''}`}
      >
        {back ? (
          <button className="btn-icon shrink-0" onClick={back} aria-label="Volver">
            <Icon name="back" size={20} />
          </button>
        ) : (
          hasButtons && <span className="w-11 shrink-0" />
        )}
        <p
          aria-hidden
          className={`min-w-0 flex-1 truncate text-center text-[17px] font-semibold transition-opacity duration-200 ${
            compact.on ? 'opacity-100' : 'opacity-0'
          }`}
        >
          {title}
        </p>
        {right ? (
          <div className="flex shrink-0 items-center gap-2">{right}</div>
        ) : (
          hasButtons && <span className="w-11 shrink-0" />
        )}
      </header>
      <h1 ref={compact.ref} className="h1 mb-4">
        {title}
      </h1>
      {children}
    </div>
  );
}

export function NumberInput({
  value,
  onChange,
  label,
  suffix,
  placeholder,
  id,
  hideLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  suffix?: string;
  placeholder?: string;
  id?: string;
  /** La etiqueta solo para lectores de pantalla (cuando la fila ya dice qué es). */
  hideLabel?: boolean;
}) {
  const gen = useId();
  const iid = id ?? gen;
  return (
    <div>
      <label htmlFor={iid} className={hideLabel ? 'sr-only' : 'label'}>
        {label}
      </label>
      <div className="relative">
        <input
          id={iid}
          inputMode="decimal"
          className="field num pr-12"
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, ''))}
        />
        {suffix && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted">{suffix}</span>}
      </div>
    </div>
  );
}
