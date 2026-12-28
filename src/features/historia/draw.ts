import { BACK as BACK_PATHS, BACK_OUTLINE, FRONT, FRONT_OUTLINE } from '../../ui/anatomy';
import { toRgb } from '../../ui/body3d/Body3D';
import { loadEngine } from '../../ui/body3d/engine';
import { BACK, HOME } from '../../ui/body3d/stage';
import type { StoryModel } from './story';

/** La imagen de una historia, 9:16. Siempre oscura: así se lee encima de cualquier foto. */
export const W = 1080;
export const H = 1920;
/** Arriba y abajo quedan libres: Instagram y WhatsApp ponen ahí sus botones. */
const TOP = 270;
const BOTTOM = 1640;
const X = 80;
const WIDE = W - 2 * X;

export const LAYOUTS = ['cuerpo', 'foto', 'marco', 'sticker'] as const;
export type Layout = (typeof LAYOUTS)[number];

export interface Framed {
  img: HTMLCanvasElement;
  /** Qué parte de lo que sobra queda a la izquierda y arriba, de 0 a 1. */
  fx: number;
  fy: number;
  zoom: number;
}
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const INK = '#080a0b';
const FG = '#f1f6f6';
const MUTED = '#b4bdc0';
const ACCENT = '#ff6a3d';
const DATA = '116,214,232';
const HEAT = ['#343c40', '#22586b', '#2b87a2', '#45bfdc', '#a6ecff'];

type G = CanvasRenderingContext2D;
const font = (weight: number, size: number) => `${weight} ${size}px "Inter Variable", system-ui, sans-serif`;

/** El tamaño que cabe en el ancho. */
function fit(g: G, text: string, weight: number, size: number, max: number) {
  g.font = font(weight, size);
  const w = g.measureText(text).width;
  if (w > max) size = Math.floor((size * max) / w);
  g.font = font(weight, size);
  return size;
}

export function wrapLines(measure: (t: string) => number, text: string, max: number, lines: number) {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && measure(next) > max) {
      out.push(line);
      line = word;
    } else line = next;
  }
  if (line) out.push(line);
  if (out.length > lines) {
    out.length = lines;
    out[lines - 1] += '…';
  }
  // Una palabra más larga que el renglón se corta en vez de salirse.
  return out.map((l) => {
    if (measure(l) <= max) return l;
    let t = l.replace(/…$/, '');
    while (t && measure(`${t}…`) > max) t = t.slice(0, -1);
    return `${t}…`;
  });
}

interface Piece {
  h: number;
  draw: (y: number) => void;
}

/** El texto, por piezas: así se sabe cuánto ocupa y lo demás se acomoda a lo que queda. */
function pieces(g: G, m: StoryModel, muscles: string[]): Piece[] {
  const out: Piece[] = [];
  const text = (t: string, weight: number, size: number, color: string, h: number) =>
    out.push({
      h,
      draw: (y) => {
        g.font = font(weight, size);
        g.fillStyle = color;
        g.fillText(t, X, y + size * 0.8);
      },
    });
  const gap = (h: number) => out.push({ h, draw: () => {} });

  const nameSize = m.hero ? 64 : 104;
  g.font = font(700, nameSize);
  for (const l of wrapLines((t) => g.measureText(t).width, m.name, WIDE, 2))
    text(l, 700, nameSize, FG, nameSize * 1.12);
  if (muscles.length) {
    const t = muscles.join(' · ');
    gap(10);
    text(t, 500, fit(g, t, 500, 40, WIDE), MUTED, 50);
  }
  if (m.phrase) {
    g.font = font(500, 44);
    gap(10);
    for (const l of wrapLines((t) => g.measureText(t).width, m.phrase, WIDE, 2)) text(l, 500, 44, FG, 58);
  }
  if (m.hero) {
    gap(38);
    text(m.hero.eyebrow, 600, 38, ACCENT, 52);
    const size = fit(g, m.hero.big, 300, 176, WIDE);
    text(m.hero.big, 300, size, FG, size * 1.1);
    text(m.hero.small, 500, fit(g, m.hero.small, 500, 44, WIDE), FG, 54);
  }
  if (m.stats.length) {
    gap(36);
    out.push({
      h: 160,
      draw: (y) => {
        g.fillStyle = 'rgba(241,246,246,0.22)';
        g.fillRect(X, y, WIDE, 2);
        // Cada dato ocupa lo que necesita: "12.480 kg" es más largo que "18".
        const cols = m.stats.length;
        const space = 56;
        let size = 68;
        const widths = () =>
          m.stats.map((s) => {
            g.font = font(500, size);
            const v = g.measureText(s.value).width;
            g.font = font(500, 32);
            return Math.max(v, g.measureText(s.label).width);
          });
        while (size > 40 && widths().reduce((a, b) => a + b, 0) + space * (cols - 1) > WIDE) size -= 2;
        const ws = widths();
        const free = Math.min(150, (WIDE - ws.reduce((a, b) => a + b, 0)) / Math.max(1, cols - 1));
        let x = X;
        m.stats.forEach((s, i) => {
          g.fillStyle = FG;
          g.font = font(500, size);
          g.fillText(s.value, x, y + 98);
          g.fillStyle = MUTED;
          g.font = font(500, 32);
          g.fillText(s.label, x, y + 148);
          x += ws[i] + free;
        });
      },
    });
  }
  return out;
}

function ring(g: G, x: number, y: number) {
  g.strokeStyle = ACCENT;
  g.lineWidth = 9;
  g.lineCap = 'round';
  g.beginPath();
  g.arc(x, y, 20, -0.5, 5);
  g.stroke();
}

function mark(g: G, m: StoryModel) {
  ring(g, X + 22, TOP - 14);
  g.fillStyle = FG;
  g.font = font(700, 42);
  g.fillText('Loop', X + 62, TOP);
  if (!m.date) return;
  g.font = font(500, 36);
  g.textAlign = 'right';
  g.fillText(m.date, W - X, TOP);
  g.textAlign = 'left';
}

/** La foto llena la caja sin deformarse. */
export function placed(p: Pick<Framed, 'fx' | 'fy' | 'zoom'>, iw: number, ih: number, b: Box) {
  const s = Math.max(b.w / iw, b.h / ih) * p.zoom;
  const w = iw * s;
  const h = ih * s;
  return { x: b.x - (w - b.w) * p.fx, y: b.y - (h - b.h) * p.fy, w, h };
}

function photo(g: G, p: Framed, b: Box, r = 0) {
  const d = placed(p, p.img.width, p.img.height, b);
  g.save();
  g.beginPath();
  if (r && g.roundRect) g.roundRect(b.x, b.y, b.w, b.h, r);
  else g.rect(b.x, b.y, b.w, b.h);
  g.clip();
  g.drawImage(p.img, d.x, d.y, d.w, d.h);
  g.restore();
}

function shade(g: G, y0: number, y1: number, stops: [number, number][]) {
  const s = g.createLinearGradient(0, y0, 0, y1);
  for (const [at, a] of stops) s.addColorStop(at, `rgba(8,10,11,${a})`);
  g.fillStyle = s;
  g.fillRect(0, Math.min(y0, y1), W, Math.abs(y1 - y0));
}

function glow(g: G, x: number, y: number, r: number, rgb: string, a: number) {
  const s = g.createRadialGradient(x, y, 0, x, y, r);
  s.addColorStop(0, `rgba(${rgb},${a})`);
  s.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = s;
  g.fillRect(0, 0, W, H);
}

export interface Art {
  layout: Layout;
  photo?: Framed;
  body?: HTMLCanvasElement[];
  muscles: string[];
}

/** Dibuja la historia y devuelve dónde quedó la foto, para poder moverla con el dedo. */
export function drawStory(g: G, m: StoryModel, art: Art): Box {
  if (art.layout === 'sticker') return drawSticker(g, m, art.body);
  if (g.canvas.height !== H) g.canvas.height = H;
  const full = { x: 0, y: 0, w: W, h: H };
  const layout = art.photo ? art.layout : 'cuerpo';
  g.textAlign = 'left';
  g.fillStyle = INK;
  g.fillRect(0, 0, W, H);
  const list = pieces(g, m, layout === 'cuerpo' ? art.muscles : []);
  const start = BOTTOM - list.reduce((t, p) => t + p.h, 0);
  const free = { x: X, y: TOP + 60, w: WIDE, h: start - 60 - (TOP + 60) };
  // El cuerpo es angosto: puede crecer hasta casi tocar los textos.
  const tall = { y: TOP + 24, h: start - 24 - (TOP + 24) };
  let box = full;

  if (layout === 'foto') {
    photo(g, art.photo!, full);
    shade(g, 0, 480, [
      [0, 0.62],
      [1, 0],
    ]);
    shade(g, start - 280, H, [
      [0, 0],
      [0.3, 0.6],
      [1, 0.94],
    ]);
  } else if (layout === 'marco') {
    glow(g, W * 0.85, 260, 900, '255,106,61', 0.16);
    glow(g, 0, 1500, 900, DATA, 0.1);
    box = free;
    photo(g, art.photo!, box, 56);
  } else {
    if (art.photo) {
      photo(g, art.photo, full);
      shade(g, 0, H, [
        [0, 0.8],
        [0.45, 0.7],
        [1, 0.95],
      ]);
    }
    glow(g, W / 2, free.y + free.h / 2, 760, DATA, art.photo ? 0.12 : 0.2);
    art.body?.forEach((c, i) => {
      const s = Math.min(tall.h / c.height, free.w / 2 / c.width);
      const w = c.width * s;
      const h = c.height * s;
      g.drawImage(c, W / 2 + (i ? 0 : -w), tall.y + (tall.h - h) / 2, w, h);
    });
  }
  mark(g, m);
  let y = start;
  for (const p of list) {
    p.draw(y);
    y += p.h;
  }
  return box;
}

/**
 * Sin fondo, para pegarlo encima de una foto o un video propio. Mide lo que ocupa el contenido: así, al
 * pegarlo, se mueve y se agranda sin márgenes invisibles.
 */
function drawSticker(g: G, m: StoryModel, body?: HTMLCanvasElement[]): Box {
  const list: Piece[] = [];
  const gap = (h: number) => list.push({ h, draw: () => {} });
  const text = (t: string, weight: number, size: number, color: string, h: number) =>
    list.push({
      h,
      draw: (y) => {
        g.font = font(weight, size);
        g.fillStyle = color;
        g.fillText(t, W / 2, y + size * 0.8);
      },
    });
  if (m.body && body?.length) {
    const h = 900;
    list.push({
      h: h + 30,
      draw: (y) =>
        body.forEach((c, i) => {
          const w = (c.width * h) / c.height;
          g.drawImage(c, W / 2 + (i ? -10 : 10 - w), y, w, h);
        }),
    });
  }
  g.font = font(700, 76);
  for (const l of wrapLines((t) => g.measureText(t).width, m.name, WIDE, 2)) text(l, 700, 76, '#ffffff', 86);
  if (m.phrase) {
    g.font = font(500, 46);
    gap(8);
    for (const l of wrapLines((t) => g.measureText(t).width, m.phrase, WIDE, 2))
      text(l, 500, 46, '#ffffff', 60);
  }
  if (m.hero) {
    gap(40);
    text(m.hero.eyebrow, 700, 42, '#ffffff', 56);
    const size = fit(g, m.hero.big, 400, 176, WIDE);
    text(m.hero.big, 400, size, '#ffffff', size * 1.08);
    text(m.hero.small, 600, fit(g, m.hero.small, 600, 46, WIDE), '#ffffff', 58);
  }
  if (m.stats.length) {
    gap(44);
    list.push({
      h: 128,
      draw: (y) => {
        const col = WIDE / m.stats.length;
        m.stats.forEach((s, i) => {
          const x = X + col * (i + 0.5);
          g.fillStyle = '#ffffff';
          g.font = font(600, 36);
          g.fillText(s.label, x, y + 30);
          g.font = font(600, fit(g, s.value, 600, 72, col - 24));
          g.fillText(s.value, x, y + 104);
        });
      },
    });
  }
  gap(40);
  list.push({
    h: 60,
    draw: (y) => {
      g.font = font(700, 46);
      const w = g.measureText('Loop').width + 62;
      ring(g, W / 2 - w / 2 + 22, y + 28);
      g.fillStyle = '#ffffff';
      g.fillText('Loop', W / 2 + 31, y + 44);
    },
  });

  // Cambiar el alto también borra lo anterior y deja el fondo transparente.
  const pad = 40;
  const h = Math.ceil(list.reduce((t, p) => t + p.h, 0) + 2 * pad);
  g.canvas.height = h;
  g.textAlign = 'center';
  // Una sombra suave: el texto blanco se lee también sobre un cielo claro.
  g.shadowColor = 'rgba(0,0,0,0.45)';
  g.shadowBlur = 18;
  let y = pad;
  for (const p of list) {
    p.draw(y);
    y += p.h;
  }
  g.shadowColor = 'transparent';
  g.shadowBlur = 0;
  g.textAlign = 'left';
  return { x: 0, y: 0, w: W, h };
}

/** El cuerpo de frente y de espalda: en 3D, o el dibujo plano si el teléfono no puede. */
export async function bodyArt(levels: Record<string, number>): Promise<HTMLCanvasElement[]> {
  const make = () => Object.assign(document.createElement('canvas'), { width: 480, height: 1040 });
  const engine = await loadEngine();
  if (engine)
    return [HOME, BACK].map((v) => {
      const c = make();
      engine.draw(
        c,
        { yaw: v.yaw, x: 0, y: 0, span: 1.76 },
        {
          colors: engine.groups.map((x) =>
            toRgb(x === 'hueso' ? '#1f2629' : x ? HEAT[levels[x] ?? 0] : '#2a3135'),
          ),
          focus: engine.groups.map(() => 1),
          skin: toRgb('#262d31'),
          rim: toRgb('#74d6e8'),
          glow: toRgb('#74d6e8'),
          dark: 1,
        },
      );
      return c;
    });
  return (
    [
      [FRONT, FRONT_OUTLINE, 40],
      [BACK_PATHS, BACK_OUTLINE, 764],
    ] as const
  ).map(([paths, outline, x]) => {
    const c = make();
    const g = c.getContext('2d')!;
    g.scale(c.height / 1300, c.height / 1300);
    g.translate(-x, -85);
    g.fillStyle = '#191e21';
    g.fill(new Path2D(outline));
    for (const [k, d] of Object.entries(paths)) {
      g.fillStyle = k ? HEAT[levels[k] ?? 0] : '#22292c';
      g.fill(new Path2D(d));
    }
    return c;
  });
}

/** La foto, derecha y de un tamaño que el teléfono mueve sin trabarse. Sale sin ubicación ni otros datos. */
export async function readPhoto(file: File): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k);
    c.height = Math.round(img.naturalHeight * k);
    if (!c.width || !c.height) throw new Error('vacía');
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally {
    URL.revokeObjectURL(url);
  }
}
