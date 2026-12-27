"""Builds cat GLBs and coats. Usage: Blender -b -P build_cats.py -- [skin ...]"""
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy
import glb
from cat_coat import Ctx, painter, streaks
from cat_shape import CatShape
from cat_spec import SKINS
from mesh_ops import (EYE_L, EYE_R, WHISKER, Buf, Piece, add_surface, add_tufts, bake, build_surface, eye_patch, save_image, strip)
from sdf import F, S, Shape, ell

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..'))
OUT = os.path.join(ROOT, 'client/public/models/characters')
TEX = 1024
BODY_TRIS = (5400, 1700, 600)


def nose_piece(cat):
    c, k = cat.nose, cat.s['nose']
    P = [ell(c + np.array([x * .0085 * k, .003, .000]), (.0125 * k, .0085 * k, .010), 'head', 'nose', .008) for x in (-1, 1)]
    P.append(ell(c + np.array([0, -.005 * k, .0005]), (.0085 * k, .0085 * k, .0095), 'head', 'nose', .010))
    return Piece('nose', Shape(P), c - .035, c + .035, .0022, 110, None, rough=.28, fuzz=0, ao=0)


def tuft_spec(cat):
    f = cat.s['fur']

    def spec(p, n):
        c = Ctx(cat, p, n)
        hx, hy, hz = c.h.T
        R = c.R
        cheek = R['head'] * S(.45, .85, np.abs(hx)) * S(.45, .0, hy)
        crown = R['head'] * S(.45, .8, hy) * S(.35, .1, np.abs(hx))
        rear = R['head'] * S(.25, -.1, hz)
        chest = R['neck'] + R['body'] * S(cat.zc - .01, cat.zc + .05, c.z)
        belly = R['body'] * S(.05, -.5, n[:, 1])
        L = np.maximum.reduce([cheek * f['cheek'], crown * f['crown'], rear * f['back'], np.clip(chest, 0, 1) * f['chest'], belly * f['belly'],
                               R['body'] * f['back'], R['tail'] * f['tail'] * S(-.05, .25, c.t), R['leg'] * f['leg'] * S(.05, .07, c.y)])
        for e in cat.ears.values():
            up = ((p - e[0]) @ e[1]) / cat.s['ear']['len']
            tip = S(.86, .96, up) * R['ear']
            L = np.maximum(L, tip * f['ear'])
        front = R['head'] * S(.55, .75, hz) * S(.72, .60, np.abs(hx))
        L = L * (1 - front) * (c.eye > 1.5) * (c.muz > .062) * (c.inner < .1) * (R['paw'] < .3)
        L = np.where((R['ear'] > .5) & (L < f['ear'] * .5), 0, L)
        _, flow = streaks(cat, c, p, n)
        flow = flow + np.array([0, -.25, 0]) * (R['head'] + R['neck'])[:, None]
        lift = .28 + 9 * np.minimum(L, .045) * .9
        return L, .75 + L * 10, flow, lift, np.where(R['ear'] > .5, .5, 1)
    return spec


def build(skin):
    t0 = time.time()
    cat = CatShape(SKINS[skin])
    bones, bi = cat.bones, cat.bone_index
    paint = painter(cat, skin)
    fur = cat.s['fur']

    def importance(p):
        d = np.linalg.norm(p - (cat.H + np.array([0, -.02, .09])), axis=1)
        ear = np.max([S(.45, .9, ((p - b) @ u) / cat.s['ear']['len']) * (np.linalg.norm(p - b, axis=1) < cat.s['ear']['len'] * 1.15) for b, u in cat.ears.values()], 0) * (.6 if cat.s['ear']['fold'] else 1)
        along = (p - cat.tbase) @ cat.tdir / cat.tlen
        off = np.linalg.norm(p - cat.tbase - along[:, None] * cat.tlen * cat.tdir, axis=1)
        tail = (along > .08) * (off < .06) * S(.045, .022, max(cat.s['tail']['r'])) * .75
        return np.maximum.reduce([S(.20, .05, d) * .8, S(.075, .03, p[:, 1]) * .7, ear, tail])

    def reweight(p, w):
        # The belly bone only moves the underside so breathing never pinches the back.
        if 'belly' in w:
            b = w['belly'] * S(.02, -.05, p[:, 1] - cat.s['body_y'])
            w['hips'] = w['hips'] + (w['belly'] - b) * .6
            w['chest'] = w['chest'] + (w['belly'] - b) * .4
            w['belly'] = b
        return w

    def fur_len(p):
        c = Ctx(cat, p, cat.shape.normal(p))
        return (.006 + fur['back'] * .7) * (c.eye > 1.25) * (c.muz > .05) * (1 - c.R['paw']) * (1 - c.R['ear'])

    lo, hi = np.array([-.27, -.02, -.62]), np.array([.27, .66, .34])
    body = Piece('body', cat.shape, lo, hi, .0062, BODY_TRIS[0], paint, rough=.92, fuzz=1, importance=importance, reweight=reweight, fur=fur_len, ao=.5)
    pieces = [body, nose_piece(cat)]
    pieces[1].paint = paint
    lods = build_surface(pieces, bi, BODY_TRIS)
    img = bake(TEX, *lods[0], pieces)
    save_image(os.path.join(OUT, f'cat_{skin}.webp'), img)
    head = np.eye(len(bones), dtype=F)[bi['head']]
    out, tris = [], []
    for i, (V, T, uv, M) in enumerate(lods):
        buf = Buf()
        n, W = add_surface(buf, V, T, uv, M, pieces, bi)
        if i < 2:
            sp = cat.s['spacing'] * (1 if i == 0 else 1.75)
            m = M == 0
            add_tufts(buf, V, T[m], uv[m], n, W, np.random.default_rng(7), sp, tuft_spec(cat), cat.s['cards'] if i == 0 else cat.s['cards'] // 4)
        for part, side in ((EYE_L, 'L'), (EYE_R, 'R')):
            c, R, r = cat.eyes[side]
            eye_patch(buf, part, c, R, r, head, (22, 12, 10)[i], (5, 3, 2)[i])
        if i == 0:
            for sd, x in (('L', 1), ('R', -1)):
                W1 = np.eye(len(bones), dtype=F)[bi['cheek' + sd]]
                for k in range(3):
                    a = (k - 1) * .20
                    o = np.array([x * .040 * cat.s['muzzle'], cat.mz[1] + .002 - (k - 1) * -.009, cat.mz[2] + .012])
                    d = np.array([x * np.cos(a), np.sin(a), -.10 - .12 * k])
                    q = [o + d * .115 * t + np.array([0, -.030 * t * t, -.03 * t * t]) for t in np.linspace(0, 1, 5)]
                    strip(buf, q, .0013, np.array([0, .9, .43]), W1, WHISKER, [0, 0])
        o = buf.done()
        out.append(o)
        tris.append(len(o['idx']))
    def lid(k):
        c, R, r = cat.eyes[k]
        a = np.linspace(.5, np.pi - .5, 24)
        q = c + (np.stack([np.cos(a) * r[0] * 1.42, np.sin(a) * r[1] * 1.42, np.zeros(24)], 1) @ R.T)
        q = cat.shape.project(q.astype(F), 6)
        v = np.clip(paint(q, cat.shape.normal(q), body).mean(0), 0, 1)
        return '#' + ''.join(f'{int(round(float(x) * 255)):02x}' for x in v)

    r3 = lambda v: [round(float(x), 5) for x in np.asarray(v).reshape(-1)]
    meta = {'skin': skin, 'nose': r3(cat.nose), 'mouth': r3(cat.mouth), 'mouthR': .034 * cat.s['muzzle'], 'headCenter': r3(cat.H), 'bodyR': cat.s['body_r'],
            'eyes': [{'c': r3(cat.eyes[k][0]), 'x': r3(cat.eyes[k][1][:, 0]), 'y': r3(cat.eyes[k][1][:, 1]), 'z': r3(cat.eyes[k][1][:, 2]), 'r': r3(cat.eyes[k][2]), 'lid': lid(k)} for k in 'LR'],
            'tris': tris}
    path = os.path.join(OUT, f'cat_{skin}.glb')
    glb.write(path, bones, out, meta)
    print(f'BUILT {skin} tris={tris} verts={[len(o["p"]) for o in out]} glb={os.path.getsize(path) // 1024}K tex={os.path.getsize(path[:-3] + "webp") // 1024}K {time.time() - t0:.1f}s', flush=True)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    names = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    for k in names or SKINS:
        build(k)
