/**
 * Builds public/body3d.bin, the 3D body of the app, from the BodyParts3D meshes.
 *
 *   git clone --filter=blob:none https://github.com/Kevin-Mattheus-Moerman/BodyParts3D src
 *   npm i --no-save meshoptimizer
 *   node scripts/body3d.mjs src/assets/BodyParts3D_data
 *
 * BodyParts3D, © The Database Center for Life Science, licensed under CC Attribution 4.0 International.
 * Changes: smoothed, simplified, hidden surfaces removed, shading added, left side mirrored when it is shown.
 *
 * Only the right half of the muscles is stored. File, compressed with deflate:
 *   u32 length of the JSON header · JSON header · columns of u16, each as differences (see `pack`):
 *   x, y, z, group (255 = skin), light (0 = crease, 255 = open), normal x, y, z, and the indices
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { MeshoptEncoder as E, MeshoptSimplifier as M } from 'meshoptimizer';

const base = process.argv[2];
const out = process.argv[3] ?? 'public/body3d.bin';
if (!base) throw new Error('Usage: node scripts/body3d.mjs <BodyParts3D_data> [out]');
await Promise.all([M.ready, E.ready]);

/** Muscle groups of the app → FMA ids of the right side. '' = shown, but not a group of its own. */
const PARTS = {
  pecho: 'FMA34690 FMA45874 FMA79979',
  hombros: 'FMA34680 FMA34682 FMA34684',
  espalda:
    'FMA33581 FMA33584 FMA33586 FMA13358 FMA13381 FMA32547 FMA32551 FMA32553 FMA22740 FMA22742 FMA22751',
  biceps: 'FMA37684 FMA37686 FMA37668',
  triceps: 'FMA37695 FMA37697 FMA37699',
  core: 'FMA13377 FMA13336 FMA13398 FMA13892',
  gluteos: 'FMA22328 FMA22330',
  cuadriceps: 'FMA38928 FMA38930 FMA38932 FMA38934',
  isquios: 'FMA45888 FMA45891 FMA22358 FMA22448',
  aductores: 'FMA22456 FMA22459 FMA22452 FMA43883 FMA22450',
  pantorrillas: 'FMA45957 FMA45960 FMA22558',
  '':
    'FMA13408 FMA38486 BP45 BP47 FMA38495 FMA38498 FMA22548 FMA38501 FMA38504 FMA38460 FMA38617 FMA38619 ' +
    'FMA38463 FMA38638 FMA38560 FMA22544 FMA22552 FMA22554 FMA22354 FMA22425 FMA258847 FMA58776 FMA22728 ' +
    'FMA22876 FMA37665',
  // Bones and tendons that show between the muscles.
  hueso:
    'FMA7486 FMA7487 FMA7488 FMA11336 FMA13322 FMA13395 FMA16586 FMA16202 FMA24486 FMA24477 FMA24480 FMA24474 ' +
    'FMA23130 FMA23464 FMA23467 FMA7875 FMA7886 FMA7913 FMA7976 FMA8070 FMA8194 FMA8248 FMA7882 FMA7909 ' +
    'FMA7957 FMA8066 FMA8175 FMA8229 FMA8283 FMA8364 FMA8445 FMA12525 FMA9165 FMA9187 FMA9209 FMA9248 ' +
    'FMA9922 FMA9945 FMA9968 FMA9991 FMA10014 FMA10037 FMA10059 FMA10081 FMA13072 FMA13073 FMA13074 ' +
    'FMA13075 FMA13076',
};
const SKIN = 'FMA7163';

/** Welded mesh in metres: x to its left, y up, z to the front. */
function load(id) {
  const b = fs.readFileSync(path.join(base, 'stl', `${id}.stl`));
  const n = b.readUInt32LE(80);
  const map = new Map();
  const pos = [];
  const idx = [];
  for (let i = 0; i < n; i++) {
    const t = [];
    for (let v = 0; v < 3; v++) {
      const o = 84 + i * 50 + 12 + v * 12;
      const x = b.readFloatLE(o);
      const y = b.readFloatLE(o + 4);
      const z = b.readFloatLE(o + 8);
      const k = `${Math.round(x * 50)},${Math.round(y * 50)},${Math.round(z * 50)}`;
      let j = map.get(k);
      if (j === undefined) {
        j = pos.length / 3;
        map.set(k, j);
        pos.push(x / 1000, z / 1000, -y / 1000);
      }
      t.push(j);
    }
    if (t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) idx.push(...t);
  }
  return { pos: new Float32Array(pos), idx: new Uint32Array(idx) };
}

/** Taubin smoothing: takes away the steps of the scan without shrinking the shape. */
function smooth({ pos, idx }, rounds) {
  const n = pos.length / 3;
  let p = pos;
  for (let r = 0; r < rounds * 2; r++) {
    const s = new Float64Array(n * 3);
    const c = new Uint32Array(n);
    for (let i = 0; i < idx.length; i += 3)
      for (let e = 0; e < 3; e++) {
        const a = idx[i + e];
        const b = idx[i + ((e + 1) % 3)];
        for (let k = 0; k < 3; k++) {
          s[a * 3 + k] += p[b * 3 + k];
          s[b * 3 + k] += p[a * 3 + k];
        }
        c[a]++;
        c[b]++;
      }
    const w = r % 2 ? -0.53 : 0.5;
    const q = new Float32Array(p.length);
    for (let v = 0; v < n; v++)
      for (let k = 0; k < 3; k++) {
        const o = p[v * 3 + k];
        q[v * 3 + k] = c[v] ? o + w * (s[v * 3 + k] / c[v] - o) : o;
      }
    p = q;
  }
  return { pos: p, idx };
}

const simplify = ({ pos, idx }, tris, err) => {
  const [r] = M.simplify(idx, pos, 3, Math.min(idx.length, tris * 3), err, ['ErrorAbsolute']);
  return compact({ pos, idx: r });
};

function compact({ pos, idx }) {
  const map = new Map();
  const p = [];
  const i2 = new Uint32Array(idx.length);
  idx.forEach((v, i) => {
    let j = map.get(v);
    if (j === undefined) {
      j = p.length / 3;
      map.set(v, j);
      p.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
    }
    i2[i] = j;
  });
  return { pos: new Float32Array(p), idx: i2 };
}

/* ---------- What blocks the light: a grid of 3 mm cells ---------- */
const CELL = 0.003;
const G = { x: 260, y: 580, z: 120, ox: -0.39, oy: -0.04, oz: -0.08 };
const newGrid = () => new Uint8Array(G.x * G.y * G.z);
const at = (x, y, z) => {
  const i = Math.floor((x - G.ox) / CELL);
  const j = Math.floor((y - G.oy) / CELL);
  const k = Math.floor((z - G.oz) / CELL);
  return i < 0 || j < 0 || k < 0 || i >= G.x || j >= G.y || k >= G.z ? -1 : (i * G.y + j) * G.z + k;
};
function fill(grid, { pos, idx }, mirror) {
  const put = (x, y, z) => {
    const a = at(x, y, z);
    if (a >= 0) grid[a] = 1;
    if (mirror) {
      const b = at(-x, y, z);
      if (b >= 0) grid[b] = 1;
    }
  };
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3];
    const len = Math.max(
      Math.hypot(pos[a] - pos[b], pos[a + 1] - pos[b + 1], pos[a + 2] - pos[b + 2]),
      Math.hypot(pos[a] - pos[c], pos[a + 1] - pos[c + 1], pos[a + 2] - pos[c + 2]),
    );
    const n = Math.ceil(len / (CELL * 0.7));
    for (let u = 0; u <= n; u++)
      for (let v = 0; v <= n - u; v++) {
        const s = n ? u / n : 0;
        const t = n ? v / n : 0;
        const w = 1 - s - t;
        put(
          pos[a] * w + pos[b] * s + pos[c] * t,
          pos[a + 1] * w + pos[b + 1] * s + pos[c + 1] * t,
          pos[a + 2] * w + pos[b + 2] * s + pos[c + 2] * t,
        );
      }
  }
}

const RAYS = Array.from({ length: 96 }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / 96;
  const a = i * Math.PI * (3 - Math.sqrt(5));
  const r = Math.sqrt(1 - y * y);
  return [r * Math.cos(a), y, r * Math.sin(a)];
});
/** Share of the directions around a point that reach `far` without touching anything. */
function open(grid, p, n, far) {
  let sum = 0;
  let free = 0;
  for (const d of RAYS) {
    const c = d[0] * n[0] + d[1] * n[1] + d[2] * n[2];
    if (c < 0.05) continue;
    sum += c;
    let hit = false;
    for (let t = CELL * 2.2; t < far && !hit; t += CELL * 0.9) {
      const g = at(
        p[0] + n[0] * CELL + d[0] * t,
        p[1] + n[1] * CELL + d[1] * t,
        p[2] + n[2] * CELL + d[2] * t,
      );
      if (g < 0) break;
      hit = grid[g] === 1;
    }
    if (!hit) free += c;
  }
  return sum ? free / sum : 0;
}

const triNormal = (p, a, b, c) => {
  const u = [0, 1, 2].map((k) => p[b * 3 + k] - p[a * 3 + k]);
  const v = [0, 1, 2].map((k) => p[c * 3 + k] - p[a * 3 + k]);
  return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
};
const unit = (n) => {
  const l = Math.hypot(...n) || 1;
  return n.map((x) => x / l);
};

/** Takes away what is never seen from outside: triangles with no open corner nor centre. */
function shell(m, grid, min) {
  const ns = normals(m);
  const at3 = (v) => [m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]];
  const seen = ns.map((n, v) => open(grid, at3(v), n, 0.5) > min);
  const keep = [];
  for (let i = 0; i < m.idx.length; i += 3) {
    const t = [m.idx[i], m.idx[i + 1], m.idx[i + 2]];
    if (t.some((v) => seen[v])) keep.push(...t);
  }
  return compact({ pos: m.pos, idx: new Uint32Array(keep) });
}

const area = ({ pos, idx }) => {
  let s = 0;
  for (let i = 0; i < idx.length; i += 3)
    s += Math.hypot(...triNormal(pos, idx[i], idx[i + 1], idx[i + 2])) / 2;
  return s;
};

const normals = ({ pos, idx }) => {
  const n = new Float64Array(pos.length);
  for (let i = 0; i < idx.length; i += 3) {
    const f = triNormal(pos, idx[i], idx[i + 1], idx[i + 2]);
    for (let e = 0; e < 3; e++) for (let k = 0; k < 3; k++) n[idx[i + e] * 3 + k] += f[k];
  }
  return Array.from({ length: pos.length / 3 }, (_, v) => unit([n[v * 3], n[v * 3 + 1], n[v * 3 + 2]]));
};

/* ---------- Build ---------- */
const groups = Object.keys(PARTS);
const parts = [];
const grid = newGrid();
for (const [g, ids] of Object.entries(PARTS))
  for (const id of ids.split(' ')) {
    const m = simplify(smooth(load(id), 6), 14000, 0.0006);
    fill(grid, m, true);
    parts.push({ g, id, m });
  }
/** Keeps the right half of what is on the midline: the left is its mirror. */
const right = (m) => {
  const keep = [];
  for (let i = 0; i < m.idx.length; i += 3) {
    const t = [m.idx[i], m.idx[i + 1], m.idx[i + 2]];
    if (t.some((v) => m.pos[v * 3] < 0.0005)) keep.push(...t);
  }
  return compact({ pos: m.pos, idx: new Uint32Array(keep) });
};

/** Mean size of a triangle, in m². */
const TRI = 0.000024;
for (const p of parts) {
  const tri = p.g && p.g !== 'hueso' ? TRI : TRI * 1.6;
  p.m = right(shell(simplify(p.m, Math.round(area(p.m) / tri), 0.003), grid, 0.05));
}

let skin = simplify(smooth(load(SKIN), 4), 90000, 0.0012);
const skinGrid = newGrid();
fill(skinGrid, skin, false);
skin = simplify(shell(skin, skinGrid, 0.1), 11000, 0.003);
// The app shows muscles: the groin stays plain.
{
  const keep = [];
  for (let i = 0; i < skin.idx.length; i += 3) {
    const t = [skin.idx[i], skin.idx[i + 1], skin.idx[i + 2]];
    const groin = t.some((v) => {
      const [x, y, z] = skin.pos.slice(v * 3, v * 3 + 3);
      return Math.abs(x) < 0.05 && y > 0.66 && y < 0.83 && z > 0.05;
    });
    if (!groin) keep.push(...t);
  }
  skin = compact({ pos: skin.pos, idx: new Uint32Array(keep) });
}
parts.push({ g: null, id: 'skin', m: skin });

const SCALE = 1 / 18000;
const cols = Array.from({ length: 8 }, () => []);
const index = [];
let skinFrom = 0;
let count = 0;
for (const { g, m } of parts) {
  const isSkin = g === null;
  if (isSkin) skinFrom = index.length;
  // Neighbours together: the graphics chip draws it faster and the file is smaller.
  const [order, used] = E.reorderMesh(new Uint32Array(m.idx), true, false);
  const back = new Uint32Array(used);
  order.forEach((to, v) => to < used && (back[to] = v));
  const idx = m.idx.map((v) => order[v]);
  const ns = normals(m);
  for (const v of back) {
    const p = [m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]];
    const n = ns[v];
    // On the skin, `light` says how little there is under it: head, hands and feet.
    const light = isSkin ? open(grid, p, [-n[0], -n[1], -n[2]], 0.09) : open(grid, p, n, 0.045);
    [p[0] / SCALE, (p[1] - 0.8) / SCALE, p[2] / SCALE].forEach((x, k) => cols[k].push(Math.round(x)));
    cols[3].push(isSkin ? 255 : groups.indexOf(g));
    cols[4].push(Math.round(light * 255));
    n.forEach((x, k) => cols[5 + k].push(Math.round(x * 127)));
  }
  for (const i of idx) index.push(i + count);
  count += used;
}
if (count > 65535) throw new Error(`Too many vertices: ${count}`);

/** Differences between neighbours, low bytes first and high bytes after: this compresses well. */
const pack = (xs) => {
  const n = xs.length;
  const b = Buffer.alloc(n * 2);
  let prev = 0;
  xs.forEach((x, i) => {
    const d = (x - prev) & 0xffff;
    const z = ((d << 1) ^ (d & 0x8000 ? 0xffff : 0)) & 0xffff;
    b[i] = z & 255;
    b[n + i] = z >> 8;
    prev = x;
  });
  return b;
};
const head = Buffer.from(
  JSON.stringify({ groups, scale: SCALE, vertices: count, muscles: skinFrom, skin: index.length - skinFrom }),
);
const size = Buffer.alloc(4);
size.writeUInt32LE(head.length);
const raw = Buffer.concat([size, head, ...cols.map(pack), pack(index)]);
const zip = zlib.deflateSync(raw, { level: 9 });
fs.writeFileSync(out, zip);
console.log(head.toString(), `${(zip.length / 1024).toFixed(0)} KB`);
