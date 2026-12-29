import { useLayoutEffect, useRef, type MutableRefObject } from 'react';
import type { Rgb } from './engine';
import type { Project } from './stage';

/** Lo que dice cada músculo: su valor y el color que tiene en el cuerpo. */
export type Tags = Record<string, { value: string; color: string }>;
export type Follow = (p: Project) => void;

interface Spot {
  m: string;
  side: 'left' | 'right';
  /** Altura de la etiqueta, de 0 a 1. */
  y: number;
  /** Dónde toca el cuerpo, en metros, del lado positivo. */
  at: Rgb;
}

const FRONT: Spot[] = [
  { m: 'hombros', side: 'left', y: 0.12, at: [0.18, 0.5, 0.03] },
  { m: 'core', side: 'left', y: 0.4, at: [0.045, 0.2, 0.11] },
  { m: 'aductores', side: 'left', y: 0.68, at: [0.05, -0.13, 0.06] },
  { m: 'pecho', side: 'right', y: 0.12, at: [0.09, 0.43, 0.11] },
  { m: 'biceps', side: 'right', y: 0.4, at: [0.21, 0.33, 0.04] },
  { m: 'cuadriceps', side: 'right', y: 0.68, at: [0.1, -0.2, 0.09] },
];
const BACK: Spot[] = [
  { m: 'triceps', side: 'left', y: 0.12, at: [0.21, 0.36, -0.05] },
  { m: 'gluteos', side: 'left', y: 0.44, at: [0.09, 0, -0.11] },
  { m: 'pantorrillas', side: 'left', y: 0.76, at: [0.09, -0.52, -0.07] },
  { m: 'espalda', side: 'right', y: 0.12, at: [0.09, 0.36, -0.1] },
  { m: 'isquios', side: 'right', y: 0.6, at: [0.09, -0.24, -0.08] },
];
const SPOTS = [...FRONT.map((s) => ({ ...s, dir: 1 })), ...BACK.map((s) => ({ ...s, dir: -1 }))];

/** Lo ancho de cada columna y dónde queda la línea bajo el nombre, en píxeles. */
const COL = 92;
const RULE = 20;

/**
 * El valor de cada músculo escrito al lado, con una línea que lo sigue al girar. Se ven los de la cara que
 * mira hacia ti. Para el lector de pantalla está la lista de abajo: esto es solo el dibujo.
 */
export function Callouts({
  tags,
  names,
  hidden,
  follow,
  onSelect,
}: {
  tags: Tags;
  names: Record<string, string>;
  hidden: boolean;
  follow: MutableRefObject<Follow | undefined>;
  onSelect: (m: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    // Se mueve en cada cuadro: se escribe directo, sin pasar por React.
    follow.current = (p) => {
      const el = box.current;
      if (!el) return;
      const { clientWidth: w, clientHeight: h } = el;
      const lines = el.querySelectorAll<SVGGElement>('g[data-i]');
      const labels = el.querySelectorAll<HTMLElement>('button[data-i]');
      SPOTS.forEach((s, i) => {
        // De perfil no se ve ninguna; se encienden al quedar de frente o de espalda.
        const show = hidden ? 0 : Math.max(0, Math.min(1, (p.facing * s.dir - 0.35) / 0.35));
        const label = labels[i];
        const line = lines[i];
        label.style.opacity = line.style.opacity = String(show);
        label.style.pointerEvents = show > 0.5 ? 'auto' : 'none';
        if (!show) return;
        const left = s.side === 'left';
        const x = s.at[0] * (left ? -1 : 1) * s.dir;
        const [u, v] = p.at([x, s.at[1], s.at[2]]);
        const from = left ? COL : w - COL;
        const y = s.y * h + RULE;
        const bend = from + (left ? 10 : -10);
        line.children[0].setAttribute(
          'd',
          `M${left ? 0 : w} ${y}H${bend}L${(u * w).toFixed(1)} ${(v * h).toFixed(1)}`,
        );
        for (const dot of [line.children[1], line.children[2]]) {
          dot.setAttribute('cx', (u * w).toFixed(1));
          dot.setAttribute('cy', (v * h).toFixed(1));
        }
      });
    };
    return () => {
      follow.current = undefined;
    };
  }, [follow, hidden]);
  return (
    <div ref={box} className="pointer-events-none absolute inset-0" aria-hidden>
      <svg className="absolute inset-0 h-full w-full">
        {SPOTS.map((s, i) => (
          <g key={s.m} data-i={i} style={{ opacity: 0 }}>
            <path fill="none" stroke="rgb(var(--c-muted) / 0.55)" strokeWidth={1} />
            <circle r={5} fill="none" stroke="rgb(var(--c-fg) / 0.7)" strokeWidth={1} />
            <circle r={2} fill="rgb(var(--c-fg))" />
          </g>
        ))}
      </svg>
      {SPOTS.map((s, i) => (
        <button
          key={s.m}
          data-i={i}
          tabIndex={-1}
          className={`absolute flex flex-col ${s.side === 'left' ? 'left-0 items-start' : 'right-0 items-end'}`}
          style={{ top: `${s.y * 100}%`, width: COL, opacity: 0 }}
          onClick={() => onSelect(s.m)}
        >
          <span className="h-5 max-w-full truncate text-xs leading-5 text-muted">{names[s.m]}</span>
          <span
            className={`num mt-1 flex max-w-full items-center gap-1.5 font-medium leading-6 ${(tags[s.m]?.value.length ?? 0) > 6 ? 'text-xs' : 'text-[17px]'}`}
          >
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: tags[s.m]?.color }} />
            <span className="truncate">{tags[s.m]?.value}</span>
          </span>
        </button>
      ))}
    </div>
  );
}
