/**
 * El cuerpo en 3D. Un solo contexto WebGL para toda la app: dibuja fuera de la pantalla y copia el
 * resultado al lienzo de cada figura. Así caben varias figuras sin gastar memoria en cada una.
 * La malla sale de scripts/body3d.mjs y solo trae los músculos del lado derecho.
 */

export type Rgb = [number, number, number];

export interface Look {
  /** Color de cada grupo, en el orden de `groups` (el último es lo que no es un grupo). */
  colors: Rgb[];
  /** 0 = apagado, 1 = normal, 2 = elegido. */
  focus: number[];
  skin: Rgb;
  rim: Rgb;
  /** Color de la línea de luz del barrido. */
  glow: Rgb;
  /** 1 en oscuro, 0 en claro. */
  dark: number;
  /** Hasta qué altura (0 = pies, 1 = cabeza) ya se encendieron los colores; sin él, todos. */
  scan?: number;
}

export interface Camera {
  /** Giro en radianes: 0 = de frente, π = de espalda. */
  yaw: number;
  /** Altura del centro, en metros desde la mitad del cuerpo. */
  y: number;
  x: number;
  /** Metros que caben de alto. */
  span: number;
}

export interface Engine {
  groups: string[];
  draw(target: HTMLCanvasElement, cam: Camera, look: Look): void;
  /** Qué grupo hay en un punto del lienzo (0-1 desde arriba a la izquierda). */
  pick(aspect: number, cam: Camera, u: number, v: number): string | null;
}

const VERT = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in uvec2 aInfo;
layout(location=2) in vec3 aNor;
uniform vec4 uCam; // seno y coseno del giro, centro x, centro y
uniform vec2 uView; // 1 / mitad del ancho y del alto visibles
uniform float uScale, uSide, uDist, uMode;
uniform float uPuff[13]; // cuánto crece cada grupo, en metros
uniform vec3 uColors[13];
uniform float uFocus[13];
out vec3 vN; out vec3 vP; out vec3 vColor; out float vLight; out float vFocus; out float vY;
flat out uint vPart;
vec3 turn(vec3 p){ return vec3(p.x*uCam.y + p.z*uCam.x, p.y, -p.x*uCam.x + p.z*uCam.y); }
void main(){
  vec3 p = aPos*uScale; p.x *= uSide;
  vec3 n = aNor; n.x *= uSide;
  float info = float(aInfo.y)/255.0;
  bool skin = uMode > 0.5 && uMode < 1.5;
  // Un cuerpo de alguien que entrena: músculos más llenos, que además cierran las grietas entre ellos,
  // y espalda algo más ancha. Cabeza, manos y pies quedan como son.
  float hand = smoothstep(0.2, 0.25, abs(p.x))*(1.0 - smoothstep(-0.02, 0.1, p.y));
  float foot = 1.0 - smoothstep(-0.72, -0.56, p.y);
  float fill = skin ? 0.007*(1.0 - smoothstep(0.2, 0.8, info)) : uPuff[min(aInfo.x, 12u)];
  p += normalize(n)*fill*(1.0 - 0.9*max(hand, foot));
  p.x *= 1.0 + 0.075*smoothstep(-0.25, 0.42, p.y)*(1.0 - smoothstep(0.52, 0.66, p.y));
  p = turn(p); n = turn(n);
  vY = p.y;
  p.xy -= uCam.zw;
  vPart = aInfo.x;
  uint g = min(aInfo.x, 12u);
  vColor = uColors[g]; vFocus = uFocus[g];
  vLight = info;
  vN = n; vP = p;
  float w = 1.0 - p.z/uDist;
  gl_Position = vec4(p.xy*uView, -p.z*0.8*w, w);
}`;

const FRAG = `#version 300 es
precision highp float;
in vec3 vN; in vec3 vP; in vec3 vColor; in float vLight; in float vFocus; in float vY;
flat in uint vPart;
uniform vec3 uSkin, uRim, uScanColor;
uniform float uDark, uMode, uDist, uGlass, uScan;
out vec4 o;
void main(){
  if (uMode > 1.5 && uMode < 2.5) { o = vec4(float(vPart)/255.0, 1.0, 0.0, 1.0); return; }
  vec3 n = normalize(vN);
  vec3 v = normalize(vec3(-vP.xy, uDist - vP.z));
  float nv = clamp(dot(n, v), 0.0, 1.0);
  // Tres luces de estudio: la principal arriba a la izquierda, un relleno suave y una de contorno detrás.
  vec3 l = normalize(vec3(-0.5, 0.8, 0.62));
  float key = clamp((dot(n, l) + 0.3)/1.3, 0.0, 1.0);
  float sky = n.y*0.5 + 0.5;
  float edge = pow(1.0 - nv, 3.2);
  float back = edge*clamp(dot(n, normalize(vec3(0.75, 0.35, -0.55)))*0.9 + 0.45, 0.0, 1.0);
  // Cuánto color tiene: los grupos sin trabajo son grises y no brillan.
  float hot = smoothstep(0.12, 0.4, max(vColor.r, max(vColor.g, vColor.b)) - min(vColor.r, min(vColor.g, vColor.b)));
  float on = clamp(vFocus - 1.0, 0.0, 1.0);
  float off = clamp(1.0 - vFocus, 0.0, 1.0);
  // El barrido: una línea de luz que sube y deja los colores encendidos por donde ya pasó.
  float past = smoothstep(uScan, uScan - 0.07, vY);
  float beam = exp(-pow((vY - uScan)*30.0, 2.0));
  if (uMode > 2.5) {
    // Solo la luz que sueltan los músculos trabajados, para el resplandor de alrededor.
    float a = hot*past*(1.0 - off)*max(vColor.b, 0.35);
    o = vec4(vColor*a, a);
    return;
  }
  if (uMode > 0.5) {
    // La piel: cristal donde hay músculo debajo; sólida en cabeza, manos y pies.
    float bare = smoothstep(0.55, 0.95, vLight);
    vec3 c = uSkin*(mix(0.5, 0.78, 1.0 - uDark) + key*mix(0.75, 0.3, 1.0 - uDark) + sky*0.08);
    c = mix(mix(c, uRim, edge*0.5), c + uRim*(edge*0.16 + back*0.7), uDark);
    float a = mix(uGlass + pow(1.0 - nv, 2.6)*0.42, 1.0, bare);
    c += uScanColor*beam*bare*0.5;
    o = vec4(c*a, a);
    return;
  }
  float crease = smoothstep(0.0, 0.8, vLight);
  vec3 base = mix(uSkin, mix(vColor, uSkin*1.15, off*0.86), past);
  // La sombra se vuelve más honda y saturada en vez de gris: así el volumen se lee suave.
  vec3 deep = base*mix(vec3(0.62, 0.72, 0.78), mix(base, vec3(1.0), 0.18)*vec3(0.5, 0.62, 0.72), uDark);
  float lit = key*mix(0.55, 1.0, crease);
  vec3 c = mix(deep, base*1.06, smoothstep(0.12, 1.0, lit));
  c *= mix(0.5, 1.0, crease)*(0.9 + sky*0.14)*mix(0.7, 1.0, smoothstep(0.1, 0.85, nv));
  vec3 h = normalize(l + v);
  float nh = max(dot(n, h), 0.0);
  c += (base*0.5 + 0.12)*(pow(nh, 12.0)*0.16 + pow(nh, 46.0)*0.2)*crease*(1.0 - off*0.6);
  c += uRim*uDark*(edge*0.12 + back*0.75)*(1.0 - off*0.75)*mix(0.7, 1.0, hot);
  c += base*hot*uDark*past*(1.0 - off)*(0.04 + edge*0.3);
  c += base*on*(0.06 + edge*0.45);
  c += uScanColor*beam*(0.35 + edge)*mix(0.7, 1.0, uDark);
  // Lo más claro se dobla antes de quemarse: el color elegido no se vuelve blanco.
  float m = max(c.r, max(c.g, c.b));
  if (m > 0.7) c *= (0.7 + 0.3*(1.0 - exp((0.7 - m)/0.3)))/m;
  o = vec4(c, 1.0);
}`;

/** A qué distancia está la cámara, en metros. */
export const DIST = 4.2;

function compile(gl: WebGL2RenderingContext) {
  const prog = gl.createProgram()!;
  for (const [type, src] of [
    [gl.VERTEX_SHADER, VERT],
    [gl.FRAGMENT_SHADER, FRAG],
  ] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
    gl.attachShader(prog, s);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? 'link');
  return prog;
}

interface Head {
  groups: string[];
  scale: number;
  vertices: number;
  muscles: number;
  skin: number;
}

/** Deshace `pack` de scripts/body3d.mjs: diferencias entre vecinos, primero los bytes bajos. */
export function unpack(b: Uint8Array, from: number, n: number): Uint16Array {
  const out = new Uint16Array(n);
  let prev = 0;
  for (let i = 0; i < n; i++) {
    const z = b[from + i] | (b[from + n + i] << 8);
    prev += (z >> 1) ^ -(z & 1);
    out[i] = prev;
  }
  return out;
}

/** El archivo, ya descomprimido, como los dos bloques que pide la tarjeta gráfica. */
export function decode(b: Uint8Array) {
  const len = new DataView(b.buffer, b.byteOffset).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + len))) as Head;
  const n = head.vertices;
  let at = 4 + len;
  const verts = new DataView(new ArrayBuffer(n * 12));
  for (let c = 0; c < 8; c++) {
    const col = unpack(b, at, n);
    at += n * 2;
    for (let i = 0; i < n; i++)
      if (c < 3) verts.setUint16(i * 12 + c * 2, col[i], true);
      else verts.setUint8(i * 12 + c + 3, col[i] & 255);
  }
  return { head, verts: verts.buffer, index: unpack(b, at, head.muscles + head.skin) };
}

/** Cuánto se llena cada grupo, en metros. Los huesos y lo que no es un grupo (tendones, antebrazos), menos. */
const PUFF: Record<string, number> = {
  hueso: 0,
  '': 0.0075,
  core: 0.003,
  hombros: 0.011,
  pecho: 0.007,
  espalda: 0.008,
  gluteos: 0.006,
  cuadriceps: 0.006,
};

/** Mitad del alto del cuerpo en metros, con algo de aire para que la línea entre y salga. */
const REACH = 0.98;

function build(b: Uint8Array): Engine {
  const { head, verts, index } = decode(b);
  let canvas: HTMLCanvasElement;
  let gl: WebGL2RenderingContext;

  let u: Record<string, WebGLUniformLocation | null> = {};
  let lost = false;
  const setup = () => {
    const prog = compile(gl);
    gl.useProgram(prog);
    u = Object.fromEntries(
      'uCam uView uScale uSide uDist uColors uFocus uSkin uRim uDark uMode uGlass uScan uScanColor uPuff'
        .split(' ')
        .map((n) => [n, gl.getUniformLocation(prog, n)]),
    );
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
    gl.vertexAttribPointer(0, 3, gl.SHORT, false, 12, 0);
    gl.vertexAttribIPointer(1, 2, gl.UNSIGNED_BYTE, 12, 6);
    gl.vertexAttribPointer(2, 3, gl.BYTE, true, 12, 8);
    [0, 1, 2].forEach((i) => gl.enableVertexAttribArray(i));
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.uniform1f(u.uScale, head.scale);
    gl.uniform1f(u.uDist, DIST);
    gl.uniform1fv(
      u.uPuff,
      Array.from({ length: 13 }, (_, i) => PUFF[head.groups[i] ?? ''] ?? 0.007),
    );
  };
  const start = () => {
    const c = document.createElement('canvas');
    const g = c.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true });
    if (!g) throw new Error('Sin WebGL');
    canvas = c;
    gl = g;
    setup();
    lost = false;
    // El teléfono puede quitar el contexto con la app en segundo plano: se arma otra vez al volver.
    c.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      if (c === canvas) lost = true;
    });
    c.addEventListener('webglcontextrestored', () => {
      if (c !== canvas) return;
      setup();
      lost = false;
      window.dispatchEvent(new Event('body3d'));
    });
  };
  start();
  /**
   * Si el aviso de que volvió no llega, las figuras quedarían en blanco hasta reabrir la app: al dibujar
   * sin contexto se pide uno nuevo, como mucho una vez por segundo.
   */
  let tried = 0;
  const alive = () => {
    if (!lost) return true;
    if (document.hidden || performance.now() - tried < 1000) return false;
    tried = performance.now();
    try {
      start();
      window.dispatchEvent(new Event('body3d'));
    } catch {
      setTimeout(() => window.dispatchEvent(new Event('body3d')), 1500);
    }
    return !lost;
  };

  const camera = (cam: Camera, aspect: number) => {
    gl.uniform4f(u.uCam, Math.sin(cam.yaw), Math.cos(cam.yaw), cam.x, cam.y);
    gl.uniform2f(u.uView, 2 / (cam.span * aspect), 2 / cam.span);
  };
  const muscles = () => {
    for (const side of [1, -1]) {
      gl.uniform1f(u.uSide, side);
      gl.frontFace(side > 0 ? gl.CCW : gl.CW);
      gl.drawElements(gl.TRIANGLES, head.muscles, gl.UNSIGNED_SHORT, 0);
    }
    gl.uniform1f(u.uSide, 1);
    gl.frontFace(gl.CCW);
  };
  const skin = () => gl.drawElements(gl.TRIANGLES, head.skin, gl.UNSIGNED_SHORT, head.muscles * 2);
  const size = (w: number, h: number) => {
    // Crecer sin encoger: cambiar de tamaño en cada figura sería lento.
    if (canvas.width < w) canvas.width = w;
    if (canvas.height < h) canvas.height = h;
    gl.viewport(0, canvas.height - h, w, h);
  };

  /** El resplandor detrás del cuerpo: los músculos en pequeño, encogidos y estirados hasta que se difuminan. */
  const small = document.createElement('canvas');
  const tiny = document.createElement('canvas');
  const halo = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    const sw = Math.max(1, Math.round(w / 8));
    const sh = Math.max(1, Math.round(h / 8));
    const tw = Math.max(1, Math.round(sw / 4));
    const th = Math.max(1, Math.round(sh / 4));
    gl.viewport(0, canvas.height - sh, sw, sh);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.BLEND);
    gl.uniform1f(u.uMode, 3);
    muscles();
    const a = small.getContext('2d')!;
    const b = tiny.getContext('2d')!;
    if (small.width !== sw || small.height !== sh) {
      small.width = sw;
      small.height = sh;
      tiny.width = tw;
      tiny.height = th;
    }
    b.globalCompositeOperation = 'copy';
    b.drawImage(canvas, 0, 0, sw, sh, 0, 0, tw, th);
    a.globalCompositeOperation = 'copy';
    a.imageSmoothingQuality = 'high';
    a.drawImage(tiny, 0, 0, sw, sh);
    ctx.globalCompositeOperation = 'destination-over';
    ctx.imageSmoothingQuality = 'high';
    ctx.globalAlpha = 0.42;
    ctx.drawImage(small, 0, 0, w, h);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  };

  return {
    groups: head.groups,
    draw(target, cam, look) {
      const w = target.width;
      const h = target.height;
      if (!w || !h || !alive()) return;
      size(w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      camera(cam, w / h);
      gl.uniform3fv(u.uColors, look.colors.flat());
      gl.uniform1fv(u.uFocus, look.focus);
      gl.uniform3fv(u.uSkin, look.skin);
      gl.uniform3fv(u.uRim, look.rim);
      gl.uniform1f(u.uDark, look.dark);
      gl.uniform1f(u.uGlass, 0.04);
      // Fuera del cuerpo, la línea no se ve y todo queda encendido.
      gl.uniform1f(u.uScan, look.scan === undefined ? 9 : (look.scan * 2 - 1) * REACH);
      gl.uniform3fv(u.uScanColor, look.glow);
      gl.disable(gl.BLEND);
      gl.uniform1f(u.uMode, 0);
      muscles();
      // Primero la profundidad y luego el color: del cristal solo se ve la cara de adelante.
      gl.uniform1f(u.uMode, 1);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.colorMask(false, false, false, false);
      skin();
      gl.colorMask(true, true, true, true);
      gl.depthFunc(gl.LEQUAL);
      skin();
      gl.depthFunc(gl.LESS);
      const ctx = target.getContext('2d')!;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(canvas, 0, 0, w, h, 0, 0, w, h);
      if (look.dark > 0.5) halo(ctx, w, h);
    },
    pick(aspect, cam, uu, vv) {
      if (!alive()) return null;
      const H = 256;
      const W = Math.max(1, Math.round(H * aspect));
      size(W, H);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.BLEND);
      camera(cam, aspect);
      gl.uniform1f(u.uMode, 2);
      muscles();
      // El dedo no es exacto: gana el músculo que más ocupa alrededor del toque.
      const R = 5;
      const px = new Uint8Array((2 * R + 1) ** 2 * 4);
      gl.readPixels(
        Math.round(uu * W) - R,
        canvas.height - Math.round(vv * H) - R - 1,
        2 * R + 1,
        2 * R + 1,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        px,
      );
      const votes = new Map<number, number>();
      for (let i = 0; i < px.length; i += 4) {
        const g = px[i];
        if (px[i + 1] < 250 || !head.groups[g]) continue;
        const k = i / 4;
        const d = Math.hypot((k % (2 * R + 1)) - R, Math.floor(k / (2 * R + 1)) - R);
        votes.set(g, (votes.get(g) ?? 0) + 1 / (1 + d * d));
      }
      const best = [...votes].sort((a, b) => b[1] - a[1])[0];
      return best ? head.groups[best[0]] : null;
    },
  };
}

let ready: Promise<Engine | null> | undefined;
/** El motor, o null si el teléfono no puede con 3D (entonces se usa el dibujo plano). */
export const loadEngine = () =>
  (ready ??= fetch(`${import.meta.env.BASE_URL}body3d.bin`)
    .then((r) => {
      if (!r.ok || !r.body) throw new Error(String(r.status));
      return new Response(r.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
    })
    .then((x) => build(new Uint8Array(x)))
    .catch(() => {
      ready = undefined;
      return null;
    }));
