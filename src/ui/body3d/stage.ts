import { still } from '../motion';
import { DIST, type Camera, type Engine, type Look, type Rgb } from './engine';

/** Desde dónde se ve mejor cada músculo: giro, punto que se mira (en metros) y alto del encuadre. */
interface Shot {
  yaw: number;
  at: Rgb;
  span: number;
}
const B = Math.PI;
export const SHOTS: Record<string, Shot> = {
  pecho: { yaw: 0.3, at: [0, 0.44, 0.1], span: 0.78 },
  hombros: { yaw: 0.75, at: [-0.05, 0.48, 0], span: 0.8 },
  espalda: { yaw: B - 0.3, at: [0, 0.35, 0], span: 1 },
  biceps: { yaw: 0.35, at: [-0.14, 0.36, 0.05], span: 0.7 },
  triceps: { yaw: B - 0.6, at: [-0.14, 0.38, 0], span: 0.7 },
  core: { yaw: 0.35, at: [0, 0.2, 0.1], span: 0.8 },
  gluteos: { yaw: B - 0.35, at: [0, 0.02, 0], span: 0.75 },
  cuadriceps: { yaw: 0.3, at: [0, -0.19, 0.1], span: 0.9 },
  isquios: { yaw: B - 0.25, at: [0, -0.22, 0], span: 0.85 },
  aductores: { yaw: 0.05, at: [0, -0.17, 0.1], span: 0.8 },
  /** Sin un músculo que mande: el torso, de medio lado. */
  todo: { yaw: 0.45, at: [0, 0.3, 0], span: 1.15 },
  pantorrillas: { yaw: B - 0.35, at: [0, -0.5, 0], span: 0.75 },
};
/** Un poco de lado: así se nota el volumen. */
export const HOME: Shot = { yaw: 0.35, at: [0, 0, 0], span: 1.86 };
export const BACK: Shot = { ...HOME, yaw: B - 0.35 };

/** El mismo ángulo, dando la vuelta más corta desde donde está. */
export const nearest = (yaw: number, from: number) =>
  yaw + Math.round((from - yaw) / (2 * Math.PI)) * 2 * Math.PI;

/** Un punto del cuerpo en el lienzo, de 0 a 1, y hacia dónde mira la figura (1 = de frente, -1 = espalda). */
export interface Project {
  facing: number;
  at(p: Rgb): [number, number];
}

/** Lo que tarda la línea de luz en subir, en segundos. */
const SWEEP = 1.1;

/** Una figura en su lienzo: lleva la cámara, los colores y el brillo hacia su meta y se detiene. */
export class Stage {
  private now: Shot & { colors: Rgb[]; focus: number[] };
  private goal: Shot & { colors: Rgb[]; focus: number[] };
  private skin: Pick<Look, 'skin' | 'rim' | 'glow' | 'dark'>;
  private frame = 0;
  private last = 0;
  private spin = 0;
  private held = false;
  /** Cuánto lleva subiendo la línea de luz, en segundos; null = no hay barrido. */
  private scan: number | null = null;
  /** Cada vez que se dibuja: dónde cae en el lienzo (0-1) un punto del cuerpo. */
  onFrame?: (project: Project) => void;

  constructor(
    private canvas: HTMLCanvasElement,
    private engine: Engine,
    look: Look,
    from: Shot,
  ) {
    this.now = { ...from, colors: look.colors, focus: look.focus };
    this.goal = { ...this.now };
    this.skin = look;
  }

  look(look: Look) {
    // Al cambiar de tema no hay fundido: el resto de la pantalla tampoco lo tiene.
    if (look.dark !== this.skin.dark) this.now.colors = look.colors;
    this.skin = look;
    this.goal.colors = look.colors;
    this.goal.focus = look.focus;
    this.wake();
  }

  /** Una línea de luz sube por el cuerpo y enciende los colores a su paso. */
  sweep() {
    if (still()) return;
    this.scan = 0;
    this.wake();
  }

  go(shot: Shot) {
    this.spin = 0;
    this.goal = { ...this.goal, ...shot, yaw: nearest(shot.yaw, this.now.yaw) };
    this.wake();
  }

  /** Con el dedo: la figura lo sigue; al soltar, conserva algo de impulso. */
  turn(dx: number) {
    this.held = true;
    this.now.yaw += dx;
    this.goal.yaw = this.now.yaw;
    this.spin = this.spin * 0.6 + dx * 0.4;
    this.wake();
  }
  release() {
    this.held = false;
    // Con tope: un gesto rápido no debe dar la vuelta entera.
    if (!still()) this.goal.yaw = this.now.yaw + Math.max(-0.7, Math.min(0.7, this.spin * 5));
    this.spin = 0;
    this.wake();
  }

  /** ¿Se ve más la espalda que el frente? */
  get back() {
    return Math.cos(this.goal.yaw) < 0;
  }

  private camera(): Camera {
    const { yaw, at, span } = this.now;
    const aspect = this.canvas.width / this.canvas.height;
    return {
      yaw,
      x: at[0] * Math.cos(yaw) + at[2] * Math.sin(yaw),
      y: at[1],
      // En un lienzo angosto manda el ancho: que quepan los brazos.
      span: Math.max(span, (span * 0.42) / aspect),
    };
  }

  /** La misma cuenta que hace la tarjeta gráfica (ver VERT en engine.ts). */
  private project(): Project {
    const cam = this.camera();
    const aspect = this.canvas.width / this.canvas.height;
    const sin = Math.sin(cam.yaw);
    const cos = Math.cos(cam.yaw);
    return {
      facing: cos,
      at: ([x, y, z]) => {
        const w = 1 - (z * cos - x * sin) / DIST;
        return [
          0.5 + (x * cos + z * sin - cam.x) / (cam.span * aspect * w),
          0.5 - (y - cam.y) / (cam.span * w),
        ];
      },
    };
  }

  pick(u: number, v: number) {
    return this.engine.pick(this.canvas.width / this.canvas.height, this.camera(), u, v);
  }

  wake = () => {
    if (!this.frame) {
      this.last = 0;
      this.frame = requestAnimationFrame(this.tick);
    }
  };
  stop() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  private tick = (t: number) => {
    const dt = this.last ? Math.min(0.05, (t - this.last) / 1000) : 1 / 60;
    this.last = t;
    const quiet = still();
    const slow = quiet ? 1 : 1 - Math.exp(-dt * 4.5);
    const fast = quiet ? 1 : 1 - Math.exp(-dt * 11);
    let far = 0;
    const to = (a: number, b: number, k: number) => {
      const v = Math.abs(b - a) < 0.0008 ? b : a + (b - a) * k;
      far = Math.max(far, Math.abs(b - v));
      return v;
    };
    const { now, goal } = this;
    if (this.scan !== null) {
      this.scan += dt;
      if (quiet || this.scan >= SWEEP) this.scan = null;
      else far = 1;
    }
    const s = this.scan === null ? null : this.scan / SWEEP;
    this.now = {
      yaw: to(now.yaw, goal.yaw, slow),
      at: now.at.map((x, i) => to(x, goal.at[i], slow)) as Rgb,
      span: to(now.span, goal.span, slow),
      colors: now.colors.map((c, g) => c.map((x, i) => to(x, goal.colors[g][i], fast)) as Rgb),
      focus: now.focus.map((x, g) => to(x, goal.focus[g], fast)),
    };
    this.engine.draw(this.canvas, this.camera(), {
      ...this.skin,
      colors: this.now.colors,
      focus: this.now.focus,
      // Arranca y frena suave.
      scan: s === null ? undefined : s * s * (3 - 2 * s),
    });
    this.onFrame?.(this.project());
    this.frame = far > 0 && !this.held ? requestAnimationFrame(this.tick) : 0;
  };
}
