import { BACK, BACK_OUTLINE, FRONT, FRONT_OUTLINE } from './anatomy';

type View = 'frente' | 'espalda';

const VIEWS: Record<View, { muscles: Record<string, string>; outline: string; box: string }> = {
  frente: { muscles: FRONT, outline: FRONT_OUTLINE, box: '40 85 648 1268' },
  espalda: { muscles: BACK, outline: BACK_OUTLINE, box: '764 85 648 1268' },
};

/** Desde dónde se ve mejor cada músculo. */
const BEST_VIEW: Record<string, View> = {
  espalda: 'espalda',
  triceps: 'espalda',
  gluteos: 'espalda',
  isquios: 'espalda',
  pantorrillas: 'espalda',
};

export type Palette = 'stim' | 'rec' | 'prog';
export const TOKEN: Record<Palette, string> = { stim: 'heat', rec: 'rec', prog: 'prog' };

/** El color de un nivel. Puede caer entre dos (2,5): se mezclan. */
export function levelColor(palette: Palette, level: number): string {
  const at = (n: number) => `var(--${TOKEN[palette]}-${n})`;
  const lo = Math.floor(level);
  const part = level - lo;
  if (part < 0.02) return at(lo);
  if (!globalThis.CSS?.supports?.('color', 'color-mix(in srgb, red, blue)')) return at(Math.round(level));
  return `color-mix(in srgb, ${at(lo + 1)} ${Math.round(part * 100)}%, ${at(lo)})`;
}

export interface BodyMapProps {
  /** Nivel por músculo (0 = nada). Puede llevar decimales: el color cae entre dos niveles. */
  levels: Record<string, number>;
  /** Estímulo (azul a hielo), recuperación (verde, ámbar y rojo) o progreso (violeta y ámbar). */
  palette: Palette;
  selected?: string | null;
  onSelect?: (muscle: string) => void;
  /** Texto para lectores de pantalla; vacío si lo mismo ya está escrito al lado. */
  label: string;
  /** Nombre visible de cada músculo (para el título al tocar). */
  names: Record<string, string>;
  /** Solo el lado donde mejor se ve este músculo. */
  only?: string;
  /** De cerca en este músculo, sin apagar los demás. */
  zoom?: string;
  className?: string;
}

/** El cuerpo, de frente y de espalda, con cada grupo muscular coloreado por nivel. */
export function BodyMap({
  levels,
  palette,
  selected,
  onSelect,
  label,
  names,
  only,
  className = '',
}: BodyMapProps) {
  const views: View[] = only ? [BEST_VIEW[only] ?? 'frente'] : ['frente', 'espalda'];
  return (
    <div
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
      className={`flex justify-center gap-1 ${className}`}
    >
      {views.map((v) => (
        <svg key={v} viewBox={VIEWS[v].box} className="h-full min-w-0 flex-1" aria-hidden>
          <path d={VIEWS[v].outline} fill="var(--body-fill)" stroke="var(--body-line)" strokeWidth={2.5} />
          {Object.entries(VIEWS[v].muscles).map(([m, d]) => (
            <path
              key={m || 'neutro'}
              d={d}
              fill={m ? levelColor(palette, levels[m] ?? 0) : 'var(--body-neutral)'}
              stroke={m && selected === m ? 'rgb(var(--c-fg))' : 'transparent'}
              // El borde invisible agranda la zona que se puede tocar.
              strokeWidth={selected === m ? 5 : 18}
              className={m && onSelect ? 'cursor-pointer' : undefined}
              style={{
                transition: 'fill 0.35s, opacity 0.35s',
                opacity: selected && m && selected !== m ? 0.4 : 1,
              }}
              onClick={m && onSelect ? () => onSelect(m) : undefined}
            >
              {m && <title>{names[m] ?? m}</title>}
            </path>
          ))}
        </svg>
      ))}
    </div>
  );
}

/** La escala del mapa: un tramo por nivel, con su nombre debajo. */
export function MapScale({ palette, labels }: { palette: Palette; labels: readonly string[] }) {
  return (
    <div className="flex gap-0.5 text-center text-xs text-muted" aria-hidden>
      {labels.map((t, i) => (
        <span key={t} className="num min-w-0 flex-1">
          <span
            className={`mb-1 block h-1.5 ${i === 0 ? 'rounded-l-full' : ''} ${i === labels.length - 1 ? 'rounded-r-full' : ''}`}
            style={{ background: `var(--${TOKEN[palette]}-${i})` }}
          />
          {t}
        </span>
      ))}
    </div>
  );
}

/** La escala continua de series: un degradado con sus marcas. El último valor es "o más". */
export function HeatScale({ marks, max }: { marks: number[]; max: number }) {
  return (
    <div aria-hidden>
      <div
        className="h-1.5 rounded-full"
        style={{
          background: 'linear-gradient(to right, var(--heat-1), var(--heat-2), var(--heat-3), var(--heat-4))',
        }}
      />
      <div className="num relative mt-1.5 h-5 text-xs text-muted">
        {marks.map((n) => {
          const end = n >= max;
          return (
            <span
              key={n}
              className="absolute whitespace-nowrap"
              style={
                end
                  ? { right: 0 }
                  : { left: `${(n / max) * 100}%`, transform: n ? 'translateX(-50%)' : undefined }
              }
            >
              {end ? `${n} o más` : n ? n : 'Series por semana: 0'}
            </span>
          );
        })}
      </div>
    </div>
  );
}
