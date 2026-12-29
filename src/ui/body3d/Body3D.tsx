import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { BodyMap, TOKEN, type BodyMapProps } from '../BodyMap';
import { Icon } from '../ui';
import { loadEngine, type Engine, type Look, type Rgb } from './engine';
import { Callouts, type Follow, type Tags } from './Callouts';
import { BACK, HOME, SHOTS, Stage } from './stage';

const ROUND =
  'absolute bottom-0 inline-flex h-11 w-11 items-center justify-center rounded-full bg-raised text-fg transition active:scale-95';

/** Un color del tema, "#rrggbb" o "r g b", de 0 a 1. */
export function toRgb(css: string): Rgb {
  const s = css.trim();
  const n = s.startsWith('#')
    ? [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16))
    : s.split(/[\s,]+/).map(Number);
  return n.slice(0, 3).map((x) => x / 255) as Rgb;
}

function lookOf(e: Engine, p: Pick<BodyMapProps, 'levels' | 'palette' | 'selected'>): Look {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string) => toRgb(css.getPropertyValue(name));
  const scale = TOKEN[p.palette];
  // Entre dos niveles, el color se mezcla: 12 y 18 series no se ven iguales.
  const shade = (level: number): Rgb => {
    const lo = Math.floor(level);
    const a = v(`--${scale}-${lo}`);
    if (level === lo) return a;
    const b = v(`--${scale}-${lo + 1}`);
    return a.map((x, i) => x + (b[i] - x) * (level - lo)) as Rgb;
  };
  return {
    colors: e.groups.map((g) =>
      g === 'hueso'
        ? v('--body-bone')
        : g
          ? // El elegido se tiene que distinguir aunque no lleve series.
            shade(Math.max(p.levels[g] ?? 0, scale === 'heat' && g === p.selected ? 2 : 0))
          : v('--body-neutral'),
    ),
    focus: e.groups.map((g) => (!p.selected ? 1 : g === p.selected ? 2 : 0)),
    skin: v('--body-skin'),
    rim: v('--body-rim'),
    glow: v('--c-data'),
    dark: document.documentElement.classList.contains('dark') ? 1 : 0,
  };
}

/** Cambia cuando cambia el tema, para volver a leer los colores. */
function useTheme() {
  const [n, set] = useState(0);
  useEffect(() => {
    const o = new MutationObserver(() => set((x) => x + 1));
    o.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => o.disconnect();
  }, []);
  return n;
}

/** El motor: undefined mientras carga, null si no se puede (entonces, el dibujo plano). */
function useEngine() {
  const [e, set] = useState<Engine | null>();
  useEffect(() => {
    let on = true;
    void loadEngine().then((x) => on && set(x));
    return () => {
      on = false;
    };
  }, []);
  return e;
}

/** Deja el lienzo del tamaño de su caja y avisa para dibujar. */
function useCanvas(engine: Engine | null | undefined, make: (c: HTMLCanvasElement, e: Engine) => Stage) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage>();
  const first = useRef(make);
  useEffect(() => {
    const c = canvas.current;
    if (!engine || !c) return;
    const s = first.current(c, engine);
    stage.current = s;
    const fit = () => {
      const k = Math.min(devicePixelRatio || 1, 2.5);
      const w = Math.round(c.clientWidth * k);
      const h = Math.round(c.clientHeight * k);
      if (!w || !h) return;
      if (c.width !== w || c.height !== h) {
        c.width = w;
        c.height = h;
      }
      s.wake();
    };
    const ro = new ResizeObserver(fit);
    ro.observe(c);
    fit();
    window.addEventListener('body3d', s.wake);
    return () => {
      ro.disconnect();
      window.removeEventListener('body3d', s.wake);
      s.stop();
      stage.current = undefined;
    };
  }, [engine]);
  return { canvas, stage };
}

function Figure({
  engine,
  view,
  only,
  close,
  levels,
  palette,
}: Pick<BodyMapProps, 'levels' | 'palette' | 'only'> & {
  close: boolean;
  engine: Engine | undefined;
  view: typeof HOME;
}) {
  const selected = only;
  const theme = useTheme();
  // De cerca, la cámara llega volando desde el cuerpo entero: se entiende dónde está el músculo.
  const { canvas, stage } = useCanvas(
    engine,
    (c, e) =>
      new Stage(
        c,
        e,
        lookOf(e, { levels, palette, selected }),
        close ? { ...view, at: [0, view.at[1] / 2, 0], span: 1.78, yaw: view.yaw - 0.9 } : view,
      ),
  );
  const key = JSON.stringify(levels);
  useEffect(() => {
    if (!engine) return;
    stage.current?.look(lookOf(engine, { levels: JSON.parse(key), palette, selected }));
    stage.current?.go(view);
  }, [engine, stage, key, palette, selected, view, theme]);
  return <canvas ref={canvas} className={`h-full min-w-0 flex-1 ${close ? 'fade-edges' : ''}`} aria-hidden />;
}

/** El cuerpo en 3D, quieto: de frente y de espalda, o de cerca en un músculo (`only`, `zoom`). */
export function Body3D(p: BodyMapProps) {
  const engine = useEngine();
  if (engine === null) return <BodyMap {...p} only={p.only ?? p.zoom} />;
  const near = p.only ?? p.zoom;
  const views = near ? [SHOTS[near] ?? HOME] : [HOME, BACK];
  return (
    <div
      {...(p.label ? { role: 'img', 'aria-label': p.label } : { 'aria-hidden': true })}
      className={`flex justify-center ${p.className ?? ''}`}
    >
      {views.map((v, i) => (
        <Figure
          key={i}
          engine={engine}
          view={v}
          close={!!near}
          only={p.only}
          levels={p.levels}
          palette={p.palette}
        />
      ))}
    </div>
  );
}

/**
 * El cuerpo en 3D para explorar: se gira con el dedo y, al tocar un músculo, la cámara se acerca y lo
 * enciende. `onSelect(null)` vuelve al cuerpo entero.
 */
export function BodyStage({
  selected,
  onSelect,
  onHover,
  sweepKey,
  tags,
  ...p
}: Omit<BodyMapProps, 'only' | 'onSelect'> & {
  onSelect: (muscle: string | null) => void;
  /** El músculo bajo el dedo, antes de soltar. */
  onHover?: (muscle: string | null) => void;
  /** Al cambiar, la luz recorre el cuerpo otra vez. */
  sweepKey?: string;
  /** Lo que se escribe al lado de cada músculo. Con uno elegido no se muestran. */
  tags?: Tags;
}) {
  const engine = useEngine();
  const theme = useTheme();
  const [hover, setHoverState] = useState<string | null>(null);
  const setHover = (m: string | null) => {
    if (m === hover) return;
    setHoverState(m);
    onHover?.(m);
  };
  const [back, setBack] = useState(false);
  const drag = useRef<{ x: number; y: number; moved: boolean; hit: string | null }>();
  const { levels, palette } = p;
  const shown = hover ?? selected ?? null;
  const callouts = useRef<Follow>();
  const { canvas, stage } = useCanvas(engine, (c, e) => {
    const s = new Stage(c, e, lookOf(e, { levels, palette, selected }), { ...HOME, yaw: HOME.yaw - 1.1 });
    s.onFrame = (at) => callouts.current?.(at);
    s.sweep();
    return s;
  });
  // Al cambiar lo que mide el mapa, la luz vuelve a pasar: se nota que son otros datos.
  const measure = useRef(sweepKey);
  useEffect(() => {
    if (measure.current === sweepKey) return;
    measure.current = sweepKey;
    stage.current?.sweep();
  }, [stage, sweepKey]);

  const key = JSON.stringify(levels);
  useEffect(() => {
    if (engine) stage.current?.look(lookOf(engine, { levels: JSON.parse(key), palette, selected: shown }));
  }, [engine, stage, key, palette, shown, theme]);
  // Etiquetas nuevas: se dibuja otra vez para que cada línea sepa a dónde ir.
  useEffect(() => stage.current?.wake(), [engine, stage, tags]);
  useEffect(() => {
    const s = stage.current;
    if (!s) return;
    const shot = selected ? SHOTS[selected] : undefined;
    s.go(shot ?? (s.back ? BACK : HOME));
    setBack(s.back);
  }, [engine, stage, selected]);

  if (engine === null)
    return (
      <BodyMap
        {...p}
        selected={selected}
        onSelect={(m) => onSelect(m === selected ? null : m)}
        className={p.className}
      />
    );

  const hit = (e: PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    return stage.current?.pick((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height) ?? null;
  };
  const end = () => {
    if (drag.current?.moved) {
      stage.current?.release();
      setBack(stage.current?.back ?? false);
    }
    drag.current = undefined;
    setHover(null);
  };

  return (
    <div className={`relative ${p.className ?? ''}`}>
      <canvas
        ref={canvas}
        role="img"
        aria-label={p.label}
        className="fade-edges h-full w-full cursor-grab touch-pan-y select-none active:cursor-grabbing"
        onPointerDown={(e) => {
          const m = hit(e);
          drag.current = { x: e.clientX, y: e.clientY, moved: false, hit: m };
          setHover(m);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) {
            if (e.pointerType === 'mouse') setHover(hit(e));
            return;
          }
          const dx = e.clientX - d.x;
          if (!d.moved) {
            if (Math.hypot(dx, e.clientY - d.y) < 7) return;
            d.moved = true;
            setHover(null);
            e.currentTarget.setPointerCapture(e.pointerId);
          }
          d.x = e.clientX;
          stage.current?.turn(dx * 0.011);
        }}
        onPointerUp={() => {
          const d = drag.current;
          end();
          if (d && !d.moved) onSelect(d.hit === selected ? null : d.hit);
        }}
        onPointerCancel={end}
        onPointerLeave={() => !drag.current && setHover(null)}
      />
      {tags && engine && (
        <Callouts tags={tags} names={p.names} hidden={!!selected} follow={callouts} onSelect={onSelect} />
      )}
      <button
        className={`${ROUND} right-0`}
        aria-label={back ? 'Ver de frente' : 'Ver de espalda'}
        onClick={() => {
          const s = stage.current;
          if (!s) return;
          const next = s.back ? HOME : BACK;
          if (selected) onSelect(null);
          s.go(next);
          setBack(s.back);
        }}
      >
        <Icon name="turn" size={20} />
      </button>
      {selected && (
        <button
          className={`${ROUND} left-0`}
          aria-label="Ver el cuerpo entero"
          onClick={() => onSelect(null)}
        >
          <Icon name="x" size={18} />
        </button>
      )}
    </div>
  );
}
