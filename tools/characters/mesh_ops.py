"""Blender-side mesh work: decimation, UVs, texture baking, fur cards and LOD assembly."""
import bpy
import numpy as np
from sdf import F, S, mesh

BODY, EYE_L, EYE_R, TUFT, WHISKER, NET = range(6)


class Piece:
    """A closed sculpted surface. paint(p, n, piece) -> rgb; importance(p) -> 0..1 keeps more triangles."""

    def __init__(self, name, shape, lo, hi, voxel, tris, paint, rough=0.9, fuzz=1.0, importance=None, soft=0.016, reweight=None, fur=None, ao=1.0, ne=0.003):
        self.name, self.shape, self.lo, self.hi, self.voxel, self.tris = name, shape, lo, hi, voxel, tris
        self.paint, self.rough, self.fuzz, self.importance = paint, rough, fuzz, importance
        self.soft, self.reweight, self.fur, self.ao, self.ne = soft, reweight, fur, ao, ne

    def weights(self, p, bones):
        d = self.shape.by(p, 'bone')
        names = list(d)
        D = np.stack([d[k] for k in names], 1)
        W = np.exp(-(D - D.min(1, keepdims=True)) / self.soft)
        w = {k: W[:, i] for i, k in enumerate(names)}
        if self.reweight:
            w = self.reweight(p, w)
        M = np.zeros((len(p), len(bones)), F)
        for k, v in w.items():
            M[:, bones[k]] += v
        return M / M.sum(1, keepdims=True)


def _obj(V, T, uv=None, mat=None):
    me = bpy.data.meshes.new('m')
    me.from_pydata(V.tolist(), [], T.tolist())
    if uv is not None:
        l = me.uv_layers.new(name='uv')
        l.data.foreach_set('uv', uv.reshape(-1).astype(F))
    if mat is not None:
        for _ in range(int(mat.max()) + 1):
            me.materials.append(None)
        me.polygons.foreach_set('material_index', mat.astype(np.int32))
    ob = bpy.data.objects.new('m', me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def _read(me):
    V = np.empty(len(me.vertices) * 3, F)
    me.vertices.foreach_get('co', V)
    me.calc_loop_triangles()
    n = len(me.loop_triangles)
    T, L, M = np.empty(n * 3, np.int32), np.empty(n * 3, np.int32), np.empty(n, np.int32)
    me.loop_triangles.foreach_get('vertices', T)
    me.loop_triangles.foreach_get('loops', L)
    me.loop_triangles.foreach_get('material_index', M)
    uv = None
    if me.uv_layers:
        uv = np.empty(len(me.loops) * 2, F)
        me.uv_layers[0].data.foreach_get('uv', uv)
        uv = uv.reshape(-1, 2)[L].reshape(-1, 3, 2)
    return V.reshape(-1, 3), T.reshape(-1, 3), uv, M


def decimate(V, T, target, keep=None, uv=None, mat=None):
    ob = _obj(V, T, uv, mat)
    m = ob.modifiers.new('d', 'DECIMATE')
    m.ratio = min(1.0, target / len(T))
    if keep is not None:
        g = ob.vertex_groups.new(name='g')
        q = np.round((1 - np.clip(keep, 0, 1)) * 10) / 10
        for v in np.unique(q):
            g.add(np.nonzero(q == v)[0].tolist(), float(v), 'REPLACE')
        m.vertex_group, m.vertex_group_factor = 'g', 1.0
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    r = _read(ev.to_mesh())
    ev.to_mesh_clear()
    bpy.data.objects.remove(ob)
    return r


def unwrap(V, T, angle=1.15):
    ob = _obj(V, T)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=angle, island_margin=0.004, area_weight=0.3)
    bpy.ops.object.mode_set(mode='OBJECT')
    _, _, uv, _ = _read(ob.data)
    bpy.data.objects.remove(ob)
    return uv


def bake(size, V, T, uv, mat, pieces):
    """Evaluates each piece's painter at every texel in rest space, so UV seams cannot show."""
    pos = np.zeros((size, size, 3), F)
    own = -np.ones((size, size), np.int32)
    P = uv * size - 0.5
    for t in range(len(T)):
        a, b, c = P[t]
        den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(den) < 1e-9:
            continue
        x0, y0 = np.maximum(np.floor(P[t].min(0)).astype(int) - 1, 0)
        x1, y1 = np.minimum(np.ceil(P[t].max(0)).astype(int) + 2, size)
        gy, gx = np.mgrid[y0:y1, x0:x1]
        w0 = ((b[1] - c[1]) * (gx - c[0]) + (c[0] - b[0]) * (gy - c[1])) / den
        w1 = ((c[1] - a[1]) * (gx - c[0]) + (a[0] - c[0]) * (gy - c[1])) / den
        w2 = 1 - w0 - w1
        inside = np.minimum(np.minimum(w0, w1), w2)
        m = inside > -1e-4
        # Texels just outside are filled too, unless another triangle owns them.
        e = (inside > -0.35) & (own[y0:y1, x0:x1] < 0)
        m = m | e
        pos[y0:y1, x0:x1][m] = (w0[..., None] * V[T[t, 0]] + w1[..., None] * V[T[t, 1]] + w2[..., None] * V[T[t, 2]])[m]
        own[y0:y1, x0:x1][m] = mat[t]
    img = np.zeros((size, size, 3), F)
    for i, pc in enumerate(pieces):
        m = own == i
        if not m.any():
            continue
        p = pc.shape.project(pos[m], 1)
        n = pc.shape.normal(p)
        col = pc.paint(p, n, pc)
        if pc.ao:
            ao = pc.shape.ao(p, n)
            # Warm, coloured occlusion instead of grey keeps the coat clean.
            k = pc.ao * (1 - ao)[:, None]
            col = col * (1 - k * np.array([.34, .44, .44], F))
        img[m] = np.clip(col, 0, 1)
    done = own >= 0
    for _ in range(10):
        acc, cnt = np.zeros_like(img), np.zeros((size, size), F)
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            r = np.roll(done, (dy, dx), (0, 1))
            acc += np.roll(img, (dy, dx), (0, 1)) * r[..., None]
            cnt += r
        g = ~done & (cnt > 0)
        img[g] = acc[g] / cnt[g][:, None]
        done |= g
    if (~done).any():
        img[~done] = img[own >= 0].mean(0)
    return img


def save_image(path, img, quality=82):
    h, w, _ = img.shape
    im = bpy.data.images.new('b', w, h)
    im.colorspace_settings.name = 'sRGB'
    a = np.ones((h, w, 4), F)
    a[..., :3] = img
    im.pixels.foreach_set(a.reshape(-1))
    im.filepath_raw = path
    im.file_format = 'WEBP'
    im.save(quality=quality)
    bpy.data.images.remove(im)


class Buf:
    """Accumulates vertices for one LOD."""

    def __init__(self):
        self.a = {k: [] for k in ('p', 'n', 'uv', 'W', 'aux')}
        self.idx, self.count = [], 0

    def add(self, p, n, uv, W, aux, tri):
        for k, v in zip(('p', 'n', 'uv', 'W', 'aux'), (p, n, uv, W, aux)):
            self.a[k].append(np.asarray(v, F))
        self.idx.append(np.asarray(tri) + self.count)
        self.count += len(p)

    def done(self):
        o = {k: np.concatenate(v) for k, v in self.a.items()}
        W = o.pop('W')
        j = np.argsort(-W, 1)[:, :4]
        w = np.take_along_axis(W, j, 1)
        w = w / w.sum(1, keepdims=True)
        q = np.floor(w * 255 + .5)
        q[:, 0] += 255 - q.sum(1)
        j = np.where(q > 0, j, 0)
        o.update(j=j, w=q, idx=np.concatenate(self.idx))
        o['aux'] = np.clip(np.round(o['aux']), 0, 255)
        return o


def smooth_weights(W, T, it=2):
    E = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]])
    E = np.concatenate([E, E[:, ::-1]])
    c = np.bincount(E[:, 0], minlength=len(W)).astype(F)[:, None] + 1
    for _ in range(it):
        A = W.copy()
        np.add.at(A, E[:, 0], W[E[:, 1]])
        W = A / c
    return W


def add_surface(buf, V, T, uv, mat, pieces, bones):
    """Splits vertices at UV seams and adds the sculpted pieces. Returns per-vertex data of the unsplit mesh."""
    n, W, aux = np.zeros_like(V), np.zeros((len(V), len(bones)), F), np.zeros((len(V), 4), F)
    owner = np.zeros(len(V), np.int32)
    owner[T.reshape(-1)] = np.repeat(mat, 3)
    for i, pc in enumerate(pieces):
        m = owner == i
        if not m.any():
            continue
        V[m] = pc.shape.project(V[m], 4)
        n[m] = pc.shape.normal(V[m], pc.ne)
        W[m] = pc.weights(V[m], bones)
        aux[m] = np.stack([np.full(m.sum(), BODY), np.full(m.sum(), pc.rough * 255), np.full(m.sum(), pc.fuzz * 255),
                           pc.fur(V[m]) * 1000 if pc.fur else np.zeros(m.sum())], 1)
    W = smooth_weights(W, T)
    q = np.round(uv.reshape(-1, 2) * 65535).astype(np.int64)
    key = T.reshape(-1).astype(np.int64) * (1 << 32) + q[:, 0] * 65536 + q[:, 1]
    _, first, inv = np.unique(key, return_index=True, return_inverse=True)
    src = T.reshape(-1)[first]
    buf.add(V[src], n[src], uv.reshape(-1, 2)[first], W[src], aux[src], inv.reshape(-1, 3))
    return n, W


def eye_patch(buf, part, c, R, r, W, seg, rings):
    a = np.arange(seg) / seg * 2 * np.pi
    pts, nn = [[0, 0, 1.0]], []
    for i in range(1, rings + 1):
        s = np.sin(i / rings * np.pi / 2)
        z = np.cos(i / rings * np.pi / 2)
        pts += [[np.cos(t) * s, np.sin(t) * s, z] for t in a]
    pts = np.array(pts, F)
    nn = pts / np.array(r, F)
    nn /= np.linalg.norm(nn, axis=1, keepdims=True)
    tri = [[0, 1 + i, 1 + (i + 1) % seg] for i in range(seg)]
    for k in range(rings - 1):
        o, q = 1 + k * seg, 1 + (k + 1) * seg
        for i in range(seg):
            j = (i + 1) % seg
            tri += [[o + i, q + i, q + j], [o + i, q + j, o + j]]
    N = len(pts)
    buf.add(pts * np.array(r, F) @ R.T + np.array(c, F), nn @ R.T, np.zeros((N, 2)), np.tile(W, (N, 1)),
            np.tile([part, 60, 0, 0], (N, 1)), tri)


def strip(buf, pts, width, side, W, part, uv, rough=120):
    """Thin tapered ribbon (whiskers)."""
    pts = np.array(pts, F)
    k = len(pts)
    w = width * np.linspace(1, .15, k)[:, None]
    p = np.concatenate([pts - side * w, pts + side * w])
    t = pts[-1] - pts[0]
    n = np.cross(t, side)
    n = np.tile(n / np.linalg.norm(n), (2 * k, 1))
    tri = []
    for i in range(k - 1):
        tri += [[i, i + k, i + k + 1], [i, i + k + 1, i + 1]]
    buf.add(p, n, np.tile(uv, (2 * k, 1)), np.tile(W, (2 * k, 1)), np.tile([part, rough, 0, 0], (2 * k, 1)), tri)


def add_tufts(buf, V, T, uv, n, W, rng, spacing, spec, limit):
    """Scatters fur cards. spec(p, n) -> (length, spacing_mul, dir, lift, width_mul); length 0 = none."""
    a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
    ar = np.linalg.norm(np.cross(b - a, c - a), axis=1)
    m = int(limit * 14)
    t = rng.choice(len(T), m, p=ar / ar.sum())
    r1, r2 = np.sqrt(rng.random(m)), rng.random(m)
    bc = np.stack([1 - r1, r1 * (1 - r2), r1 * r2], 1).astype(F)
    mixv = lambda A: np.einsum('ij,ijk->ik', bc, A[T[t]])
    p, nn, ww = mixv(V), mixv(n), mixv(W)
    nn /= np.linalg.norm(nn, axis=1, keepdims=True)
    tuv = np.einsum('ij,ijk->ik', bc, uv[t])
    L, sm, d, lift, wm = spec(p, nn)
    keep, kp, kr = [], np.zeros((0, 3), F), np.zeros(0, F)
    for i in np.nonzero(L > 0.002)[0]:
        r = spacing * sm[i]
        if len(kp) and (np.sum((kp - p[i]) ** 2, 1) < np.maximum(kr, r) ** 2).any():
            continue
        keep.append(i)
        kp, kr = np.vstack([kp, p[i:i + 1]]), np.append(kr, r)
        if len(keep) >= limit:
            break
    tris = 0
    for i in keep:
        N, l = nn[i], L[i] * rng.uniform(.8, 1.2)
        f = d[i] - N * (d[i] @ N)
        f = f / max(np.linalg.norm(f), 1e-5) + rng.normal(0, .16, 3)
        f -= N * (f @ N)
        f /= max(np.linalg.norm(f), 1e-5)
        side = np.cross(N, f)
        side /= np.linalg.norm(side)
        wd = min(max(l * .75, .016), .034) * wm[i]
        segs = 2 if l > .024 else 1
        q, nr, al = [], [], []
        x = p[i] - N * .002 - f * l * .1
        ang = lift[i]
        q.append(x)
        for s in range(segs):
            x = x + (f * np.cos(ang) + N * np.sin(ang)) * l / segs
            ang -= .45
            q.append(x)
        for s, x in enumerate(q):
            v = s / segs
            for sg in (-1, 1):
                nr.append(N * (1 - .12 * v) + f * .12 * v)
                al.append([TUFT, 255 * (sg + 1) / 2, 255 * v, l * 1000])
        P = np.concatenate([[x - side * wd / 2, x + side * wd / 2] for x in q])
        nr = np.array(nr)
        nr /= np.linalg.norm(nr, axis=1, keepdims=True)
        k = len(P)
        tri = [t for s in range(segs) for t in ([2 * s, 2 * s + 1, 2 * s + 3], [2 * s, 2 * s + 3, 2 * s + 2])]
        tris += len(tri)
        buf.add(P, nr, np.tile(tuv[i], (k, 1)), np.tile(ww[i], (k, 1)), al, tri)
    return tris


def build_surface(pieces, bones, targets):
    """Meshes and merges all pieces; returns per-LOD (V, T, uv, mat) with shared UVs."""
    Vs, Ts, Ms, off = [], [], [], 0
    for i, pc in enumerate(pieces):
        V, T = mesh(pc.shape, pc.lo, pc.hi, pc.voxel)
        V, T, _, _ = decimate(V, T, pc.tris, pc.importance(V) if pc.importance else None)
        Vs.append(V)
        Ts.append(T + off)
        Ms.append(np.full(len(T), i))
        off += len(V)
    V, T, M = np.concatenate(Vs), np.concatenate(Ts), np.concatenate(Ms)
    uv = unwrap(V, T)
    out = [(V, T, uv, M)]
    for t in targets[1:]:
        out.append(decimate(V, T, t, uv=uv, mat=M))
    return out
