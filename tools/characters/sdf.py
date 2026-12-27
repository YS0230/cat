"""Signed-distance sculpting: smooth-blended primitives, meshing and projection back to the exact surface."""
import numpy as np

F = np.float32


def rot(rx=0.0, ry=0.0, rz=0.0):
    """Local-to-world rotation, applied X then Y then Z (radians)."""
    cx, sx, cy, sy, cz, sz = np.cos(rx), np.sin(rx), np.cos(ry), np.sin(ry), np.cos(rz), np.sin(rz)
    X = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    Y = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    Z = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return (Z @ Y @ X).astype(F)


class Prim:
    """One blended volume. `bone` drives skin weights, `tag` drives colouring."""

    def __init__(self, fn, k, bone, tag, sub=False):
        self.fn, self.k, self.bone, self.tag, self.sub = fn, k, bone, tag, sub


def ell(c, r, bone, tag, k=0.03, R=None, sub=False):
    c, r = np.array(c, F), np.array(r, F)

    def fn(p):
        q = p - c
        if R is not None:
            q = q @ R
        a = np.sqrt(np.sum((q / r) ** 2, -1)) + 1e-6
        b = np.sqrt(np.sum((q / (r * r)) ** 2, -1)) + 1e-6
        return a * (a - 1) / b
    return Prim(fn, k, bone, tag, sub)


def cone(a, b, ra, rb, bone, tag, k=0.03, R=None, c=None, s=None, sub=False):
    """Round cone a->b. With c/R/s the coordinates are local to a rotated, non-uniformly scaled frame."""
    a, b = np.array(a, F), np.array(b, F)
    ba = b - a
    L2 = float(ba @ ba)
    rr = ra - rb
    a2 = L2 - rr * rr
    il2 = 1.0 / L2
    s_ = None if s is None else np.array(s, F)

    def fn(p):
        if c is not None:
            p = p - np.array(c, F)
        if R is not None:
            p = p @ R
        if s_ is not None:
            p = p / s_
        pa = p - a
        y = pa @ ba
        z = y - L2
        v = pa * L2 - ba * y[..., None]
        x2 = np.sum(v * v, -1)
        y2, z2 = y * y * L2, z * z * L2
        kk = np.sign(rr) * rr * rr * x2
        d = (np.sqrt(np.maximum(x2 * a2 * il2, 0)) + y * rr) * il2 - ra
        m1 = np.sign(z) * a2 * z2 > kk
        m2 = np.sign(y) * a2 * y2 < kk
        d = np.where(m2, np.sqrt(x2 + y2) * il2 - ra, d)
        d = np.where(m1, np.sqrt(x2 + z2) * il2 - rb, d)
        return d if s_ is None else d * float(s_.min())
    return Prim(fn, k, bone, tag, sub)


def torus(c, R, major, minor, bone, tag, k=0.01, sy=1.0):
    c = np.array(c, F)

    def fn(p):
        q = (p - c) @ R
        return np.sqrt((np.sqrt(q[..., 0] ** 2 + q[..., 2] ** 2) - major) ** 2 + (q[..., 1] / sy) ** 2) - minor
    return Prim(fn, k, bone, tag)


def smin(a, b, k):
    if k <= 0:
        return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * 0.25


class Shape:
    def __init__(self, prims, post=None):
        self.prims, self.post = prims, post

    def __call__(self, p):
        d = None
        for q in self.prims:
            e = q.fn(p)
            if d is None:
                d = e
            elif q.sub:
                d = -smin(-d, e, q.k)
            else:
                d = smin(d, e, q.k)
        return d if self.post is None else self.post(p, d)

    def grad(self, p, e=0.0015):
        g = np.empty_like(p)
        for i in range(3):
            o = np.zeros(3, F)
            o[i] = e
            g[:, i] = (self(p + o) - self(p - o)) / (2 * e)
        return g

    def project(self, p, it=4, e=0.001):
        for _ in range(it):
            d = self(p)
            g = np.stack([(self(p + np.eye(3, dtype=F)[i] * e) - d) / e for i in range(3)], 1)
            step = d[:, None] * g / np.maximum(np.sum(g * g, -1, keepdims=True), 0.05)
            p = p - np.clip(step, -0.01, 0.01)
        return p

    def normal(self, p, e=0.003):
        g = self.grad(p, e)
        return g / np.maximum(np.linalg.norm(g, axis=-1, keepdims=True), 1e-8)

    def by(self, p, key):
        """Distance to the nearest primitive of each bone/tag."""
        out = {}
        for q in self.prims:
            if q.sub:
                continue
            name = getattr(q, key)
            d = q.fn(p)
            out[name] = np.minimum(out[name], d) if name in out else d
        return out

    def ao(self, p, n, reach=0.09):
        occ = np.zeros(len(p), F)
        for i, w in ((1, .4), (2, .3), (3, .2), (4, .1)):
            h = reach * i / 4
            occ += w * np.clip((h - self(p + n * h)) / h, 0, 1)
        return 1 - occ


def mesh(shape, lo, hi, h):
    """Naive surface nets, quads split to triangles, then projected onto the surface."""
    lo, hi = np.array(lo, F), np.array(hi, F)
    n = np.ceil((hi - lo) / h).astype(int) + 1
    ax = [lo[i] + h * np.arange(n[i], dtype=F) for i in range(3)]
    D = np.empty(n, F)
    yy, zz = np.meshgrid(ax[1], ax[2], indexing='ij')
    for s in range(0, n[0], 24):
        xs = ax[0][s:s + 24]
        P = np.empty((len(xs), n[1], n[2], 3), F)
        P[..., 0] = xs[:, None, None]
        P[..., 1] = yy
        P[..., 2] = zz
        D[s:s + 24] = shape(P)
    I = D < 0
    c = n - 1
    acc = np.zeros((*c, 3), F)
    cnt = np.zeros(c, F)
    offs = [(0, 0), (0, 1), (1, 0), (1, 1)]
    for a in range(3):
        b1, b2 = [q for q in range(3) if q != a]
        sl0 = [slice(None)] * 3
        sl1 = [slice(None)] * 3
        sl0[a] = slice(0, -1)
        sl1[a] = slice(1, None)
        A, B = D[tuple(sl0)], D[tuple(sl1)]
        cr = I[tuple(sl0)] != I[tuple(sl1)]
        t = np.where(cr, A / np.where(cr, A - B, 1), 0)
        for o1, o2 in offs:
            q = [slice(None)] * 3
            q[b1] = slice(o1, o1 + c[b1])
            q[b2] = slice(o2, o2 + c[b2])
            q = tuple(q)
            m = cr[q]
            cnt += m
            acc[..., a] += t[q]
            acc[..., b1] += m * o1
            acc[..., b2] += m * o2
    act = cnt > 0
    idx = -np.ones(c, int)
    idx[act] = np.arange(act.sum())
    V = (np.argwhere(act).astype(F) + acc[act] / cnt[act][:, None]) * h + lo
    faces = []
    for a in range(3):
        b1, b2 = (a + 1) % 3, (a + 2) % 3
        sl0 = [slice(None)] * 3
        sl1 = [slice(None)] * 3
        sl0[a] = slice(0, -1)
        sl1[a] = slice(1, None)
        i0, i1 = I[tuple(sl0)], I[tuple(sl1)]
        cr = np.argwhere(i0 != i1)
        cr = cr[(cr[:, b1] > 0) & (cr[:, b2] > 0) & (cr[:, b1] < c[b1]) & (cr[:, b2] < c[b2])]
        flip = i0[tuple(cr.T)]
        e1 = np.eye(3, dtype=int)[b1]
        e2 = np.eye(3, dtype=int)[b2]
        q = np.stack([idx[tuple((cr - o).T)] for o in (e1 + e2, e2, 0 * e1, e1)], 1)
        q[~flip] = q[~flip][:, ::-1]
        faces.append(q)
    Q = np.concatenate(faces)
    T = np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]])
    return shape.project(V, 3), T


# ---- noise and mixing helpers shared by the coat painters ----

_LAT = np.random.default_rng(20).random(64 ** 3, F)


def noise(p, f, seed=0):
    """Trilinear value noise on a tiling 64-cell lattice."""
    q = p * f
    i = np.floor(q).astype(np.int32)
    t = (q - i).astype(F)
    t = t * t * (3 - 2 * t)
    x = [((i[..., 0] + seed * 17 + d) & 63) << 12 for d in (0, 1)]
    y = [((i[..., 1] + seed * 29 + d) & 63) << 6 for d in (0, 1)]
    z = [(i[..., 2] + seed * 43 + d) & 63 for d in (0, 1)]
    tx, ty, tz = t[..., 0], t[..., 1], t[..., 2]
    lz = lambda a: _LAT[a + z[0]] * (1 - tz) + _LAT[a + z[1]] * tz
    ly = lambda a: lz(a + y[0]) * (1 - ty) + lz(a + y[1]) * ty
    return ly(x[0]) * (1 - tx) + ly(x[1]) * tx


def fbm(p, f, seed=0):
    return (noise(p, f, seed) * .55 + noise(p, f * 2.1, seed + 1) * .3 + noise(p, f * 4.3, seed + 2) * .15) * 2 - 1


def S(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def rgb(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], F)


def mix(c, col, m):
    col = rgb(col) if isinstance(col, str) else col
    return c + (col - c) * np.clip(m, 0, 1)[..., None]
