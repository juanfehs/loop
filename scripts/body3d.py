"""
Builds public/body3d.bin, the 3D body of the app, from the BodyParts3D meshes.

  git clone --filter=blob:none https://github.com/Kevin-Mattheus-Moerman/BodyParts3D src
  pip install numpy scipy scikit-image meshoptimizer
  python scripts/body3d.py src/assets/BodyParts3D_data

BodyParts3D, (c) The Database Center for Life Science, licensed under CC Attribution 4.0 International.
Changes: every part joined in one closed surface, smoothed, grooves carved between muscles, plain head,
simplified, shading added, left side mirrored when it is shown.

The parts are not drawn one by one: they are merged in a volume and a single skin is taken from it, so
there are no gaps nor ragged edges. Each point then takes the muscle it lies on, and the triangles are
cut exactly where one group ends and the next begins.

Only the right half is stored. File, compressed with deflate:
  u32 length of the JSON header, JSON header, columns of u16, each as differences (see `pack`):
  x, y, z, group, light (0 = crease, 255 = open), normal x, y, z, groove (0 = on the line between two
  muscles, 255 = far from it), and the indices
"""
import ctypes
import json
import struct
import sys
import zlib
from pathlib import Path

import meshoptimizer as mo
import numpy as np
from scipy import ndimage as nd
from scipy import sparse
from scipy.spatial import cKDTree
from meshoptimizer.simplifier import lib
from skimage.measure import marching_cubes

# The Python package leaves the types of this call undeclared.
_u, _f, _n = ctypes.POINTER(ctypes.c_uint), ctypes.POINTER(ctypes.c_float), ctypes.c_size_t
lib.meshopt_simplifyWithAttributes.argtypes = [
    _u, _u, _n, _f, _n, _n, _f, _n, _f, _n, ctypes.POINTER(ctypes.c_ubyte), _n, ctypes.c_float, ctypes.c_uint, _f,
]
lib.meshopt_simplifyWithAttributes.restype = _n

base = Path(sys.argv[1])
out = Path(sys.argv[2] if len(sys.argv) > 2 else 'public/body3d.bin')

# Muscle groups of the app -> FMA ids of the right side. '' = shown, but not a group of its own.
PARTS = {
    'pecho': 'FMA34690 FMA45874 FMA79979',
    'hombros': 'FMA34680 FMA34682 FMA34684',
    'espalda': 'FMA33581 FMA33584 FMA33586 FMA13358 FMA13381 FMA32547 FMA32551 FMA32553 FMA22740 FMA22742 FMA22751',
    'biceps': 'FMA37684 FMA37686 FMA37668',
    'triceps': 'FMA37695 FMA37697 FMA37699',
    'core': 'FMA13377 FMA13336 FMA13398 FMA13892',
    'gluteos': 'FMA22328 FMA22330',
    'cuadriceps': 'FMA38928 FMA38930 FMA38932 FMA38934',
    'isquios': 'FMA45888 FMA45891 FMA22358 FMA22448',
    'aductores': 'FMA22456 FMA22459 FMA22452 FMA43883 FMA22450',
    'pantorrillas': 'FMA45957 FMA45960 FMA22558',
    '': 'FMA13408 FMA38486 BP45 BP47 FMA38495 FMA38498 FMA22548 FMA38501 FMA38504 FMA38460 FMA38617 FMA38619 '
    'FMA38463 FMA38638 FMA38560 FMA22544 FMA22552 FMA22554 FMA22354 FMA22425 FMA258847 FMA58776 FMA22728 '
    'FMA22876 FMA37665',
}
# Bones that shape the surface at the joints: plain, like the parts without a group.
JOINTS = 'FMA23130 FMA23464 FMA23467 FMA24474 FMA24477 FMA24480 FMA24486'
# Bones of the trunk: they only fill the volume; the muscles next to them cover them.
TRUNK = (
    'FMA7486 FMA7487 FMA7488 FMA11336 FMA13322 FMA13395 FMA16586 FMA16202 FMA7875 FMA7886 FMA7913 FMA7976 '
    'FMA8070 FMA8194 FMA8248 FMA7882 FMA7909 FMA7957 FMA8066 FMA8175 FMA8229 FMA8283 FMA8364 FMA8445 FMA12525 '
    'FMA9165 FMA9187 FMA9209 FMA9248 FMA9922 FMA9945 FMA9968 FMA9991 FMA10014 FMA10037 FMA10059 FMA10081 '
    'FMA13072 FMA13073 FMA13074 FMA13075 FMA13076'
)
SKIN = 'FMA7163'

H = 0.0016  # size of a cell, in metres
PAD = 24  # cells kept past the midline, so that both halves meet without a seam
NX = 256
LO = np.array([-(NX - 1) * H, -0.03, -0.11])
SHAPE = (NX + PAD, int(1.80 / H), int(0.42 / H))
MID = NX - 1  # the plane x = 0


# Parts of one muscle: no line between them.
WHOLE = ['FMA33581 FMA33584 FMA33586', 'FMA45874 FMA13336 FMA13892', 'FMA22740 FMA22742 FMA22751',
         'FMA22328 FMA22330', 'BP45 BP47', 'FMA38617 FMA38619', 'FMA37684 FMA37686', 'FMA24477 FMA24480 FMA22554']


def load(i):
    """Triangles in metres: x to its left, y up, z to the front."""
    b = (base / 'stl' / f'{i}.stl').read_bytes()
    n = struct.unpack_from('<I', b, 80)[0]
    t = np.frombuffer(b, np.dtype([('n', '<3f4'), ('v', '<9f4'), ('a', '<u2')]), n, 84)['v'].reshape(-1, 3, 3)
    return np.stack([t[..., 0], t[..., 2], -t[..., 1]], -1) / 1000


def solid(tri, mirror=False):
    """Cells inside a closed mesh, and the corner of the box they are in."""
    if mirror:
        tri = np.concatenate([tri, tri * [-1, 1, 1]])
    lo = np.maximum(np.floor((tri.min((0, 1)) - LO) / H).astype(int) - 3, 0)
    hi = np.minimum(np.ceil((tri.max((0, 1)) - LO) / H).astype(int) + 4, SHAPE)
    if (hi <= lo).any():
        return None
    g = np.zeros(hi - lo, bool)
    side = np.linalg.norm(tri - np.roll(tri, 1, 1), axis=2).max(1)
    steps = np.ceil(side / (H * 0.6)).astype(int) + 1
    for n in np.unique(steps):
        t = tri[steps == n]
        u, v = np.meshgrid(np.arange(n + 1), np.arange(n + 1))
        k = u + v <= n
        w = np.stack([u[k], v[k], n - u[k] - v[k]], 1) / n
        p = np.floor((np.einsum('kc,tcd->tkd', w, t).reshape(-1, 3) - LO) / H + 0.5).astype(int) - lo
        p = p[((p >= 0) & (p < g.shape)).all(1)]
        g[p[:, 0], p[:, 1], p[:, 2]] = True
    return nd.binary_fill_holes(g), lo


def distance(g):
    """Signed distance in metres: negative inside."""
    return ((nd.distance_transform_edt(~g) - nd.distance_transform_edt(g)) * H).astype(np.float32)


def step(a, b, x):
    """0 at a, 1 at b."""
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


X, Y, Z = (LO[k] + np.arange(SHAPE[k]) * H for k in range(3))
FAR = 0.05

# How much each group is filled out: someone who trains, and no cracks between muscles.
PUFF = dict(pecho=5.5, hombros=8, espalda=6, biceps=6.5, triceps=6.5, core=3.5, gluteos=6, cuadriceps=6.5,
            isquios=6, aductores=5, pantorrillas=6)
PUFF[''] = 5

# The tail of the chest over the ribs: under the abdomen's sheath, not part of the chest one sees.
TAIL = 'FMA45874'

print('volume', flush=True)
body = np.full(SHAPE, FAR, np.float32)
fields = []  # one per muscle: group, id, distance in its box, corner
M = 16
for g, ids in list(PARTS.items()) + [('joint', JOINTS), ('trunk', TRUNK)]:
    for i in ids.split():
        s = solid(load(i), mirror=g == 'trunk')
        if s is None:
            continue
        a, lo = s
        lo2 = np.maximum(lo - M, 0)
        hi2 = np.minimum(lo + a.shape + M, SHAPE)
        box = np.zeros(hi2 - lo2, bool)
        o = lo - lo2
        box[o[0]:o[0] + a.shape[0], o[1]:o[1] + a.shape[1], o[2]:o[2] + a.shape[2]] = a
        d = distance(box)
        puff = {'joint': 3, 'trunk': 2}.get(g, 0 if i == TAIL else PUFF.get(g, 0)) / 1000
        cut = tuple(slice(p, q) for p, q in zip(lo2, hi2))
        body[cut] = np.minimum(body[cut], d - puff)
        if g != 'trunk':
            fields.append(('' if g == 'joint' else 'core' if i == TAIL else g, i, d, lo2))


def mirrored(f):
    """The far side of the midline is a copy of the near one."""
    f[MID + 1:] = f[MID - 1:MID - 1 - PAD:-1]
    return f


mirrored(body)


print('head, hands and feet', flush=True)
sk, lo = solid(load(SKIN), mirror=True)
# The scan's skin is a hollow shell with openings: each slice is closed and filled on its own.
disc = np.hypot(*np.mgrid[-3:4, -3:4]) <= 3.2
m = MID - lo[0]
for k in range(sk.shape[1]):
    a = sk[: m + 1, k]
    a = np.pad(np.concatenate([a, a[-2::-1]]), 4)
    a = nd.binary_fill_holes(nd.binary_closing(a, disc))[4:-4, 4:-4]
    sk[:, k] = a[: sk.shape[0]]
skin = np.zeros(SHAPE, bool)
skin[tuple(slice(p, p + n) for p, n in zip(lo, sk.shape))] = sk
skin = distance(skin)
mirrored(skin)
y = Y[None, :, None]
x = np.abs(X)[:, None, None]
z = Z[None, None, :]
# Under the skin nothing is left hollow: the throat and the folds of the hip.
front = step(0.03, 0.06, z)
neck = step(1.33, 1.38, y) * front
hip = step(0.045, 0.07, x) * step(0.125, 0.10, x) * step(0.76, 0.80, y) * step(0.93, 0.88, y) * front
body = np.minimum(body, skin + 0.026 - 0.014 * np.maximum(neck, hip) + FAR * step(0.9, 0.8, y) * step(0.07, 0.05, x))
mirrored(body)
# Closing: what is narrower than twice this radius is filled.
R = 0.007
grown = distance(body < R)
body = -distance(~(grown < -R + H / 2))
mirrored(body)

soft = lambda f, mm: nd.gaussian_filter(f, mm / 1000 / H, truncate=3)
# The head is a plain mannequin: the shape of a face without its features.
top = slice(int((1.38 - LO[1]) / H), None)
head = skin[:, top].copy()
head = np.minimum(head, FAR)
# Opened with a ball of this radius, the nose, the lips and the ears go away and the skull and jaw stay.
B = 0.027
core = nd.distance_transform_edt(np.pad(head < -B, ((0, 0), (0, 0), (20, 20)), constant_values=False) == 0) * H - B
head = np.minimum(core[:, :, 20:-20].astype(np.float32), FAR)
# And closed with a bigger one above the mouth, so that no eye sockets are left.
B = 0.055
g = np.pad(head < 0, ((0, 0), (0, 40), (40, 40)))
g = np.concatenate([g[: MID + 1], g[MID - 1 :: -1]])
grow = nd.distance_transform_edt(~g) * H
near = nd.distance_transform_edt(grow < B) * H
shut = (B - near)[: SHAPE[0], :-40, 40:-40].astype(np.float32)
k = step(1.455, 1.50, y[:, top])
head = head * (1 - k) + np.minimum(head, shut) * k
del g, grow, near, shut, core
head = nd.gaussian_filter(head, 0.009 / H, truncate=2.5) - 0.0015
yy = y[:, top]
f = soft(body, 3.0)
# The scan leaves dents on the glutes: rounder there.
w = step(0.79, 0.83, y) * step(1.10, 1.03, y) * step(0.0, -0.03, z) * step(0.03, 0.06, x)
f = f * (1 - w) + soft(body, 9.0) * w
w = step(1.455, 1.52, yy + 0.25 * np.clip(z, -0.1, 0.1))
f[:, top] = f[:, top] * (1 - w) + head * w
smooth = soft(skin, 1.5)
hand = step(0.2, 0.25, x) * (1 - step(0.80, 0.89, y))
foot = 1 - step(0.075, 0.2, y)
w = np.maximum(hand, foot)
f = f * (1 - w) + smooth * w
del skin, smooth, body, grown
mirrored(f)

print('surface', flush=True)
half = f[:NX]
v, t, _, _ = marching_cubes(half, 0)
t = t.astype(np.int64)


def matrix(t, n):
    e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]])
    a = sparse.coo_matrix((np.ones(len(e), np.float32), (e[:, 0], e[:, 1])), (n, n)).tocsr()
    return ((a + a.T) > 0).astype(np.float32)


def largest(v, t):
    _, lab = sparse.csgraph.connected_components(matrix(t, len(v)))
    keep = lab == np.bincount(lab).argmax()
    new = np.cumsum(keep) - 1
    return v[keep], new[t[keep[t].all(1)]]


v, t = largest(v, t)
c = v.copy()  # position in cells
pos = LO + v * H
grad = lambda p: np.stack([nd.map_coordinates(g, p.T, order=1) for g in grads], 1)
grads = [np.gradient(f, axis=k).astype(np.float32) for k in range(3)]


def unit(n):
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)


nor = unit(grad(c))
fn = np.cross(pos[t[:, 1]] - pos[t[:, 0]], pos[t[:, 2]] - pos[t[:, 0]])
if (fn * nor[t[:, 0]]).sum() < 0:
    t = t[:, ::-1]
print(len(v), 'points', flush=True)

print('muscles', flush=True)
names = list(PARTS)
dist = np.full((len(v), len(fields)), 1.0, np.float32)
for k, (g, _, d, lo) in enumerate(fields):
    p = c - lo
    ok = ((p >= 0) & (p <= np.array(d.shape) - 1)).all(1)
    dist[ok, k] = nd.map_coordinates(d, p[ok].T, order=1) - PUFF[g] / 1000 * 0.5
part = dist.argmin(1)
kind = np.array([names.index(g) for g, *_ in fields])
plain = names.index('')
h_, x_ = pos[:, 1], np.abs(pos[:, 0])
bare = (h_ + 0.25 * np.clip(pos[:, 2], -0.1, 0.1) > 1.485) | (h_ < 0.12) | ((x_ > 0.22) & (h_ < 0.845))
part[bare] = len(fields)
kind = np.append(kind, plain)
of = {i: w.split()[0] for w in WHOLE for i in w.split()}
first = {i: k for k, (_, i, *_) in enumerate(fields)}
same = np.array([first[of.get(i, i)] for _, i, *_ in fields] + [len(fields)])
part = same[part]
# Below the kneecap it is tendon.
knee = (part == first['FMA38928']) | (kind[part] == names.index('cuadriceps'))
part[knee & (h_ < 0.432)] = first['FMA24486']

A = matrix(t, len(v))
P = sparse.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
P = (P + sparse.identity(len(v))) / 2


def vote(label, n, rounds):
    """Each point takes the label most common around it: thin tails go away and borders get smooth."""
    s = np.zeros((len(label), n), np.float32)
    s[np.arange(len(label)), label] = 1
    for _ in range(rounds):
        s = P @ s
    return s


ps = vote(part, len(fields) + 1, 110)
gs = np.stack([ps[:, kind == k].sum(1) for k in range(len(names))], 1)
for _ in range(60):
    gs = P @ gs


def split(v, t, s):
    """Cuts the triangles where the winner changes. Returns points, triangles, label per triangle."""
    lab = s.argmax(1)
    a = lab[t]
    same = (a == a[:, :1]).all(1)
    pts = [v]
    n = len(v)
    tris = [t[same]]
    labs = [a[same, 0]]
    m = t[~same]
    e = np.sort(np.concatenate([m[:, [0, 1]], m[:, [1, 2]], m[:, [2, 0]]]), 1)
    e = np.unique(e, axis=0)
    e = e[lab[e[:, 0]] != lab[e[:, 1]]]
    la, lb = lab[e[:, 0]], lab[e[:, 1]]
    r = np.arange(len(e))
    d0 = s[e[:, 0], la] - s[e[:, 0], lb]
    d1 = s[e[:, 1], lb] - s[e[:, 1], la]
    u = np.clip(d0 / np.maximum(d0 + d1, 1e-9), 0.02, 0.98)[:, None]
    pts.append(v[e[:, 0]] * (1 - u) + v[e[:, 1]] * u)
    at = {(int(i), int(j)): n + int(k) for (i, j), k in zip(e, r)}
    n += len(e)
    on = list(range(n - len(e), n))
    mid, nt, nl = [], [], []
    key = lambda i, j: at[(i, j) if i < j else (j, i)]
    for tri in m.tolist():
        l = [int(lab[i]) for i in tri]
        if len(set(l)) == 2:
            k = next(k for k in range(3) if l[k] != l[(k + 1) % 3] and l[k] != l[(k + 2) % 3])
            i, j, q = tri[k], tri[(k + 1) % 3], tri[(k + 2) % 3]
            ij, iq = key(i, j), key(i, q)
            nt += [(i, ij, iq), (ij, j, q), (ij, q, iq)]
            nl += [l[k], l[(k + 1) % 3], l[(k + 1) % 3]]
        else:
            o = n + len(mid)
            mid.append(v[tri].mean(0))
            for k in range(3):
                i, j, q = tri[k], tri[(k + 1) % 3], tri[(k + 2) % 3]
                nt += [(i, key(i, j), o), (i, o, key(i, q))]
                nl += [l[k], l[k]]
    if mid:
        on += range(n, n + len(mid))
        pts.append(np.array(mid))
    tris.append(np.array(nt).reshape(-1, 3))
    labs.append(np.array(nl))
    side = np.stack([la, lb], 1)
    return np.concatenate(pts), np.concatenate(tris), np.concatenate(labs), np.array(on), side


# Lines between muscles of the same group: found first, only as a distance.
q, _, _, on, side = split(c, t, ps)
ip = LO + q[on[: len(side)][(side < len(fields)).all(1)]] * H
c, t, lab, border, _ = split(c, t, gs)
pos = LO + c * H
bp = pos[border]
trunk = (np.abs(pos[:, 0]) < 1e-6) & (pos[:, 1] > 0.86) & (pos[:, 1] < 1.45)
db = cKDTree(bp).query(pos)[0]
di = cKDTree(np.concatenate([ip, pos[trunk]])).query(pos)[0]

# The grooves are carved in the surface: soft valleys, deeper between groups.
nor = unit(grad(c))
h_, x_ = pos[:, 1], np.abs(pos[:, 0])
# Lines fade out before the plain parts: neck, wrists and ankles.
calm = (1 - step(1.42, 1.48, h_)) * step(0.13, 0.21, h_) * (1 - (x_ > 0.2) * (1 - step(0.85, 0.92, h_)))
depth = (0.0021 * np.exp(-(db / 0.0048) ** 2) + 0.0015 * np.exp(-(di / 0.0042) ** 2)) * calm
pos = pos - nor * np.minimum(depth, 0.0026)[:, None]
pos[np.abs(c[:, 0] - MID) < 1e-6, 0] = 0
A = matrix(t, len(pos))


def normals(pos, t):
    fn = np.cross(pos[t[:, 1]] - pos[t[:, 0]], pos[t[:, 2]] - pos[t[:, 0]])
    n = np.zeros_like(pos)
    for k in range(3):
        np.add.at(n, t[:, k], fn)
    n[np.abs(pos[:, 0]) < 1e-9, 0] = 0
    return unit(n)


P = sparse.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
nor = normals(pos, t)
# On the middle line the other half is missing: there the surface looks straight ahead or back.
mid = np.ones((len(pos), 3))
mid[np.abs(pos[:, 0]) < H * 0.6, 0] = 0
for _ in range(14):
    nor = unit((P @ nor + nor) / 2 * mid)
# The head and the glutes have no lines to keep: there the light runs softer still.
h_ = pos[:, 1]
calmer = np.maximum(step(1.46, 1.50, h_), step(0.78, 0.83, h_) * step(1.02, 0.97, h_) * step(-0.02, -0.05, pos[:, 2]))[:, None]
far = nor
for _ in range(120):
    far = unit((P @ far + far) / 2 * mid)
nor = unit(nor * (1 - calmer) + far * calmer)

print('light', flush=True)
full = (f < 0).astype(np.float32)
light = np.ones(len(pos))
q = (pos - LO) / H
for mm, k in ((5, 1.0), (14, 0.9), (34, 0.7)):
    b = nd.gaussian_filter(full, mm / 1000 / H, truncate=2.5)
    b = mirrored(b)
    o = nd.map_coordinates(b, (q + nor * (mm / 1000 / H)).T, order=1)
    light *= 1 - k * np.clip((o - 0.16) / 0.6, 0, 1)
for _ in range(12):
    light = P @ light
light = 1 - (1 - light) * (1 - 0.6 * step(1.46, 1.52, h_))
groove = np.clip(np.minimum(db, di * 1.5 + 0.0016) / 0.010, 0, 1)
groove = 1 - (1 - groove) * calm

# An athlete's back: a little wider at the shoulders than the person of the scan.
wide = 1 + 0.06 * step(0.55, 1.22, pos[:, 1]) * (1 - step(1.32, 1.46, pos[:, 1]))
pos[:, 0] *= wide

print('simplify', flush=True)
# A point on a border is stored once per group, in the same place: the border survives.
ids = t * len(names) + lab[:, None]
u, idx = np.unique(ids, return_inverse=True)
src, grp = u // len(names), u % len(names)
idx = idx.reshape(-1).astype(np.uint32)
vp = pos[src].astype(np.float32)
at = np.concatenate([nor[src] * 1.0, light[src, None], groove[src, None]], 1).astype(np.float32)
dst = np.zeros_like(idx)
TRIS = int(next((a[7:] for a in sys.argv if a.startswith('--tris=')), 46000))
n = mo.simplify_with_attributes(
    dst, idx, vp, at, np.array([0.004, 0.004, 0.004, 0.002, 0.004], np.float32),
    target_index_count=TRIS * 3, target_error=0.01, options=mo.SIMPLIFY_ERROR_ABSOLUTE,
)
idx = dst[:n]
used, idx = np.unique(idx, return_inverse=True)
idx = idx.astype(np.uint32).reshape(-1)
o = np.zeros_like(idx)
mo.optimize_vertex_cache(o, idx, len(idx), len(used))
order, first = np.unique(o, return_index=True)
rank = np.empty(len(used), np.int64)
seq = order[np.argsort(first)]
rank[seq] = np.arange(len(used))
idx = rank[o]
used = used[seq]
if len(used) > 65535:
    raise SystemExit(f'Too many points: {len(used)}')

SCALE = 1 / 18000
p = vp[used] - [0, 0.8, 0]
cols = [np.round(p[:, k] / SCALE) for k in range(3)]
cols += [grp[used], np.round(at[used, 3] * 255)]
cols += [np.round(at[used, k] * 127) for k in range(3)]
cols += [np.round(at[used, 4] * 255)]


def pack(xs):
    """Differences between neighbours, low bytes first and high bytes after: this compresses well."""
    xs = np.asarray(xs).astype(np.int64)
    d = np.diff(xs, prepend=0) & 0xFFFF
    z = ((d << 1) ^ np.where(d & 0x8000, 0xFFFF, 0)) & 0xFFFF
    return (z & 255).astype(np.uint8).tobytes() + (z >> 8).astype(np.uint8).tobytes()


head = json.dumps(dict(groups=names, scale=SCALE, vertices=len(used), indices=len(idx)), separators=(',', ':')).encode()
raw = struct.pack('<I', len(head)) + head + b''.join(map(pack, cols)) + pack(idx)
z = zlib.compress(raw, 9)
out.write_bytes(z)
print(head.decode(), f'{len(z) / 1024:.0f} KB')
