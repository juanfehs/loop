/**
 * Mapa del cuerpo (frente y espalda) con cada grupo muscular coloreado por nivel.
 * Dibujo propio y simple: mitades izquierdas que se reflejan para la derecha.
 */
type Piece = { d: string; m?: string };

const MIRROR = 'matrix(-1 0 0 1 100 0)';

const HEAD =
  'M50 4 C55 4 58.5 8 58.5 13.5 C58.5 19.5 55 24 50 24 C45 24 41.5 19.5 41.5 13.5 C41.5 8 45 4 50 4 Z';
const NECK = 'M45 22 L55 22 L56.5 31 L43.5 31 Z';
const FOREARM = 'M20.5 75 C19 82 18 90 18 98 L23 99 C24.5 91 26.5 83 27.5 75 C25.5 73.5 22.5 73.5 20.5 75 Z';
const HAND = 'M17.6 101 C16.6 105 17 109 19 111 C21.5 111.6 23.5 109 23.5 105 L23 101 Z';
const DELT =
  'M36 32 C28 31 21 34 19.5 41 C18.8 45 19 49 20 52 C22.5 47 25.5 43.5 29.5 41 C32 39.5 34.5 37 36 35 Z';
const UPPER_ARM =
  'M20.5 54 C19 59.5 19.3 65.5 21 71 C22.8 73.2 25.8 73 27.2 70.5 C28.4 64.5 28.6 58.5 27.8 53.5 C26.6 50.4 22.6 50.6 20.5 54 Z';
const KNEE =
  'M35.2 139.5 C35.2 137.4 37.2 136 39.6 136 C42 136 44 137.4 44 139.5 C44 141.6 42 143 39.6 143 C37.2 143 35.2 141.6 35.2 139.5 Z';
const ADDUCTOR =
  'M47.2 101 C47.5 109 46.8 117 45.5 123.5 C48 120 49.6 111 49.6 101.5 C48.8 101 48 101 47.2 101 Z';

/** Líneas decorativas del abdomen (no son datos). */
const ABS_LINES = 'M50 57 L50 83 M43.4 63.5 L56.6 63.5 M43.2 71 L56.8 71 M43.4 78 L56.6 78';

const FRONT_LEFT: Piece[] = [
  { d: DELT, m: 'hombros' },
  {
    d: 'M49 34 L49 52 C45 54.5 39 54.5 34.5 52 C32 49 31.5 44 33 40 C35 36.5 39 34.5 43 34 C45.5 33.8 47.5 33.8 49 34 Z',
    m: 'pecho',
  },
  { d: UPPER_ARM, m: 'biceps' },
  { d: FOREARM },
  { d: HAND },
  {
    d: 'M34.5 55.5 C36.5 56 39.5 56.5 41.5 57 C41 66 41.3 75 42.3 83 C40 84 37.5 84.5 35.5 84 C34.5 76 33.8 66 34.5 55.5 Z',
    m: 'core',
  },
  {
    d: 'M33.5 96 C31.5 106 31.5 118 33.5 130 C35 136 40.5 137 43.5 133 C45.5 124 46.5 111 46.5 101 C42.5 99 37.5 97.5 33.5 96 Z',
    m: 'cuadriceps',
  },
  { d: ADDUCTOR, m: 'aductores' },
  { d: KNEE },
  {
    d: 'M35 145 C33.5 153 34 163 36 172 L39.5 172 C41.5 163 43 153 42.5 145 C40 143.5 37.5 143.5 35 145 Z',
    m: 'pantorrillas',
  },
  {
    d: 'M35.5 175 L40.5 175 C41.5 180 42 184 41 187 C38.5 188 35 188 33 186.5 C33.5 183 34.5 179 35.5 175 Z',
  },
];

const FRONT_CENTER: Piece[] = [
  { d: HEAD },
  { d: NECK },
  {
    d: 'M43 56 L57 56 C57.5 64 57.5 73 56.5 82 C54 85.5 46 85.5 43.5 82 C42.5 73 42.5 64 43 56 Z',
    m: 'core',
  },
  {
    d: 'M35.5 86 C40 87.5 45 88.5 50 88.5 C55 88.5 60 87.5 64.5 86 L66 94 C61 98 55 100 50 100 C45 100 39 98 34 94 Z',
  },
];

const BACK_LEFT: Piece[] = [
  { d: DELT, m: 'hombros' },
  {
    d: 'M34 38 C38 40.5 42 44 45 48 L49 53 L49 66 C46 70 41 72 37.5 70 C34.5 63 33 55 32.5 47 C32.5 43 33 40 34 38 Z',
    m: 'espalda',
  },
  { d: UPPER_ARM, m: 'triceps' },
  { d: FOREARM },
  { d: HAND },
  {
    d: 'M35 87 C33 91 33 97 36 101 C40 104.5 46 104 49.5 100.5 L49.5 88 C45 86 39.5 85.8 35 87 Z',
    m: 'gluteos',
  },
  {
    d: 'M34 105 C32.5 115 33 125 35.5 133 C38 136.5 42.5 136 44.5 132.5 C46.5 124 47.3 114 47 106 C42.5 107 38 106.5 34 105 Z',
    m: 'isquios',
  },
  { d: 'M47.8 107 C48 114 47.5 120 46.6 125 C48.4 122 49.6 115 49.6 107.5 Z', m: 'aductores' },
  { d: KNEE },
  {
    d: 'M34.5 144 C32.5 150 32.8 157 35 163 C36.8 166.5 41 166.5 42.6 163 C44.2 157 44 150 42.2 144 C40 142 36.5 142 34.5 144 Z',
    m: 'pantorrillas',
  },
  { d: 'M35.6 166.5 C35.6 169.5 36 172.5 36.5 175 L40 175 C40.5 172.5 41.2 169.5 41.5 166.5 Z' },
  {
    d: 'M35.5 176 L40.5 176 C41.5 180 41 184 39.5 186 C37.5 186.5 35.5 186 34.8 184 C34.6 181 35 178 35.5 176 Z',
  },
];

const BACK_CENTER: Piece[] = [
  { d: HEAD },
  { d: NECK },
  {
    d: 'M42 27 C46 29 54 29 58 27 C62 30 66 32 69 33 C62 35 57 40 55 47 L50 52 L45 47 C43 40 38 35 31 33 C34 32 38 30 42 27 Z',
    m: 'espalda',
  },
  { d: 'M42 70 C45 71.5 55 71.5 58 70 L58.5 84 C55 85.5 45 85.5 41.5 84 Z' },
];

export interface BodyMapProps {
  /** Nivel por músculo (0 = nada). */
  levels: Record<string, number>;
  /** Paleta: estímulo (naranja) o recuperación (rojo). */
  palette: 'stim' | 'rec';
  selected?: string | null;
  onSelect?: (muscle: string) => void;
  /** Texto para lectores de pantalla. */
  label: string;
  /** Nombre visible de cada músculo (para el título al tocar). */
  names: Record<string, string>;
}

function Figure({
  left,
  center,
  caption,
  deco,
  ...p
}: BodyMapProps & { left: Piece[]; center: Piece[]; caption: string; deco?: string }) {
  const fill = (m?: string) =>
    m ? `var(--${p.palette === 'stim' ? 'heat' : 'rec'}-${p.levels[m] ?? 0})` : 'var(--body-neutral)';
  const piece = (x: Piece, i: number, side: string) => {
    const sel = x.m && p.selected === x.m;
    return (
      <path
        key={`${side}${i}`}
        d={x.d}
        fill={fill(x.m)}
        stroke={sel ? 'rgb(var(--c-fg))' : 'var(--body-gap)'}
        strokeWidth={sel ? 1.4 : 0.9}
        strokeLinejoin="round"
        className={x.m && p.onSelect ? 'cursor-pointer' : undefined}
        onClick={x.m && p.onSelect ? () => p.onSelect!(x.m!) : undefined}
      >
        {x.m && <title>{p.names[x.m] ?? x.m}</title>}
      </path>
    );
  };
  return (
    <figure className="flex flex-1 flex-col items-center">
      <svg viewBox="0 0 100 192" className="h-auto w-full max-w-[150px]" aria-hidden>
        {center.map((x, i) => piece(x, i, 'c'))}
        {left.map((x, i) => piece(x, i, 'l'))}
        <g transform={MIRROR}>{left.map((x, i) => piece(x, i, 'r'))}</g>
        {deco && (
          <path d={deco} fill="none" stroke="var(--body-gap)" strokeWidth={0.8} strokeLinecap="round" />
        )}
      </svg>
      <figcaption className="text-xs text-muted">{caption}</figcaption>
    </figure>
  );
}

export function BodyMap(p: BodyMapProps) {
  return (
    <div role="img" aria-label={p.label} className="flex gap-2">
      <Figure {...p} left={FRONT_LEFT} center={FRONT_CENTER} caption="Frente" deco={ABS_LINES} />
      <Figure {...p} left={BACK_LEFT} center={BACK_CENTER} caption="Espalda" />
    </div>
  );
}
