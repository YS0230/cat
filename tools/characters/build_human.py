"""Builds the cat-chaser: colander helmet, apron, rubber gloves, pyjamas, fish slippers and a net."""
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy
import glb
from mesh_ops import BODY, EYE_L, EYE_R, NET, Buf, Piece, add_surface, bake, build_surface, eye_patch, save_image
from sdf import F, S, Shape, cone, ell, fbm, mix, noise, rgb, rot, smin, torus

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..'))
OUT = os.path.join(ROOT, 'client/public/models/characters')
TEX = 1024
LOD_TRIS = (9000, 2900, 900)
SIDES = (('L', 1), ('R', -1))
A = lambda *v: np.array(v, F)

HEAD = A(0, 1.225, .005)
HAT = A(0, 1.375, -.012)
HAT_R = rot(-.10, 0, .09)
SHOULDER, ELBOW, WRIST, PALM = A(.150, .885, -.005), A(.285, .730, -.005), A(.385, .585, .020), A(.425, .525, .032)
HIP, KNEE, ANKLE = A(.080, .54, 0), A(.095, .325, .006), A(.105, .105, -.005)
GRIP = PALM * A(-1, 1, 1) + A(-.004, -.012, .012)
HOOP = GRIP + A(0, .02, .70)
HOOP_R = .165


def side(v, x):
    return v * A(x, 1, 1)


BONES = [('root', None, A(0, 0, 0)), ('hips', 'root', A(0, .58, 0)), ('spine', 'hips', A(0, .70, 0)), ('chest', 'spine', A(0, .82, 0)),
         ('head', 'chest', A(0, 1.02, -.01)), ('jaw', 'head', A(0, 1.12, .02)), ('hat', 'head', HAT)]
for n, x in SIDES:
    BONES += [('brow' + n, 'head', A(x * .085, 1.335, .19)),
              (f'a{n}U', 'chest', side(SHOULDER, x)), (f'a{n}L', f'a{n}U', side(ELBOW, x)), (f'a{n}H', f'a{n}L', side(WRIST, x)),
              (f'f{n}U', 'hips', side(HIP, x)), (f'f{n}L', f'f{n}U', side(KNEE, x)), (f'f{n}P', f'f{n}L', side(ANKLE, x))]
BONES += [('net', 'aRH', GRIP), ('bag', 'net', HOOP)]
BI = {b[0]: i for i, b in enumerate(BONES)}


def flat(c):
    return lambda p: np.tile(rgb(c), (len(p), 1))


def head_shape():
    P = [ell(HEAD, (.212, .215, .198), 'head', 'skin', .05),
         ell((0, 1.120, .048), (.165, .098, .150), 'head', 'skin', .07),
         ell((0, 1.062, .070), (.100, .058, .100), 'jaw', 'skin', .05),
         cone((0, .93, -.015), (0, 1.06, -.01), .062, .066, 'chest', 'skin', .035)]
    for _, x in SIDES:
        P.append(ell((x * .112, 1.135, .118), (.068, .058, .066), 'head', 'skin', .05))
        P.append(ell((x * .214, 1.205, -.006), (.026, .046, .034), 'head', 'ear', .018))
        P.append(ell((x * .030, 1.166, .205), (.024, .020, .026), 'head', 'nose', .020))
    P.append(ell((0, 1.178, .218), (.040, .036, .046), 'head', 'nose', .022))
    return Shape(P)


HEAD_SHAPE = head_shape()


def eyes():
    out = {}
    for n, x in SIDES:
        X, Y = x * .082, 1.240
        z = np.linspace(.4, .0, 1200, dtype=F)
        d = HEAD_SHAPE(np.stack([np.full(1200, X, F), np.full(1200, Y, F), z], 1))
        p = A(X, Y, z[np.argmax(d < 0)])
        f = HEAD_SHAPE.normal(p[None], .02)[0] * .6 + A(0, 0, .4)
        f /= np.linalg.norm(f)
        r = A(1, 0, 0) - f * f[0]
        r /= np.linalg.norm(r)
        out[n] = (p - f * .024, np.stack([r, np.cross(f, r), f], 1).astype(F), (.074, .084, .040))
    return out


EYES = eyes()


def paint_skin(p, n, _):
    x, y, z = p.T
    o = np.tile(rgb('#f6c09a'), (len(p), 1))
    o = mix(o, '#f0a884', S(1.00, .95, y))
    o = mix(o, '#ff7f73', np.exp(-(((np.abs(x) - .118) / .040) ** 2 + ((y - 1.145) / .030) ** 2)) * S(.05, .12, z) * .55)
    o = mix(o, '#f78e78', np.exp(-np.sum(((p - A(0, 1.178, .262)) / A(.040, .034, .04)) ** 2, 1)) * .75)
    o = mix(o, '#ee8f74', np.exp(-np.sum(((p - A(0, 1.205, 0)) * A(0, 1, 1) / .026) ** 2, 1)) * S(.216, .228, np.abs(x)) * .8)
    fk = noise(p, 95, 6) * S(1.10, 1.14, y) * S(1.205, 1.18, y) * S(.17, .13, np.abs(x)) * S(.03, .06, np.abs(x)) * S(.08, .12, z)
    o = mix(o, '#cf7f5a', S(.80, .88, fk) * .6)
    gap = np.min([ell(c, r, '', '', R=R).fn(p) for c, R, r in EYES.values()], 0)
    o = mix(o, '#9a5840', S(.006, .003, gap) * .75)
    # A sticking plaster: this is not the first cat today.
    u, v = (x + .128) * .80 + (y - 1.098) * .60, -(x + .128) * .60 + (y - 1.098) * .80
    pl = S(.002, 0, np.abs(u) - .034) * S(.002, 0, np.abs(v) - .0125) * S(.05, .08, z)
    o = mix(o, '#ffe3c2', pl)
    o = mix(o, '#f4c9a0', pl * S(.002, 0, np.abs(u) - .012))
    dots = S(.0022, .0012, np.sqrt((np.mod(u, .008) - .004) ** 2 + (np.mod(v, .008) - .004) ** 2))
    return mix(o, '#c98d68', pl * dots * S(.002, 0, np.abs(u) - .012) * .7)


def hair_piece():
    P = [ell((0, 1.292, -.030), (.226, .180, .206), 'head', 'hair', .03), ell((0, 1.18, -.095), (.200, .150, .130), 'head', 'hair', .04)]
    rng = np.random.default_rng(4)
    for i in range(15):
        a = np.radians(198 + i * 144 / 14)
        r = rng.uniform(.9, 1.1)
        b = A(np.cos(a) * .190, 1.19 + .02 * (i % 2), np.sin(a) * .175 - .015)
        t = A(np.cos(a) * .262 * r, 1.075 - .035 * (i % 3), np.sin(a) * .240 * r - .02)
        P.append(cone(b, t, .046, .010, 'head', 'hair', .022))
    for i, (x, dx, l) in enumerate(((-.150, -.040, .085), (-.095, -.045, .060), (-.040, .030, .050), (.020, .045, .062), (.080, .040, .052), (.145, .045, .090))):
        z = np.sqrt(max(.198 ** 2 * (1 - (x / .215) ** 2), 0)) + .006
        l *= .45 if abs(x) < .12 else .8
        P.append(cone((x, 1.400, z - .022), (x + dx, 1.400 - l, z + .006 - abs(x) * .16), .028, .007, 'head', 'hair', .012))
    P.append(cone((.03, 1.56, -.10), (.075, 1.665, -.16), .022, .006, 'hat', 'hair', .01))

    def paint(p, n, _):
        a = np.arctan2(p[:, 0], p[:, 2])
        st = noise(np.stack([a * 9, p[:, 1] * .5, p[:, 1] * 0], 1), 3, 2) * .6 + noise(np.stack([a * 22, p[:, 1], a], 1), 3, 5) * .4
        o = mix(np.tile(rgb('#7a4526'), (len(p), 1)), '#a8622f', S(.35, .8, st))
        return mix(o, '#4f2b18', S(.45, .2, st) * .7)
    # Keep the cap thin above the brow so the colander covers it.
    return Piece('hair', Shape(P, lambda p, d: np.maximum(d, np.minimum(-(d + .05), 1))), A(-.32, .96, -.34), A(.32, 1.70, .28), .0085, 1250, paint, rough=.55, fuzz=.35)


def hat_piece():
    q = lambda p: (p - HAT) @ HAT_R
    bowl = ell(HAT, (.246, .215, .240), 'hat', 'metal', .01, R=HAT_R)
    rim = torus(HAT + HAT_R @ A(0, .004, 0), HAT_R, .246, .0135, 'hat', 'rim', .012)
    foot = torus(HAT + HAT_R @ A(0, .205, 0), HAT_R, .080, .0125, 'hat', 'rim', .012)
    P = [bowl, rim, foot]
    for _, x in SIDES:
        P.append(torus(HAT + HAT_R @ A(x * .262, .004, 0), HAT_R, .040, .0105, 'hat', 'handle', .008))

    def post(p, d):
        # Open below: cut the dome at the rim and hollow it out.
        l = q(p)
        inner = np.sqrt(np.sum((l / A(.228, .197, .222)) ** 2, -1)) - 1
        rest = np.min([k.fn(p) for k in P[1:]], 0)
        return np.minimum(np.maximum.reduce([bowl.fn(p), -l[..., 1], -inner * .2]), rest)

    def paint(p, n, _):
        l = q(p)
        o = mix(np.tile(rgb('#8f9caf'), (len(p), 1)), '#c6d0dd', S(-.1, .9, n[:, 1]))
        o = mix(o, '#8e9aac', S(.12, .0, l[:, 1]) * .35)
        el = np.arctan2(l[:, 1] / .215, np.sqrt((l[:, 0] / .246) ** 2 + (l[:, 2] / .24) ** 2))
        az = np.arctan2(l[:, 0], l[:, 2])
        row = np.round(el / .23)
        cnt = np.maximum(np.round(24 * np.cos(row * .23)), 1)
        k = az / (2 * np.pi) * cnt + row * .5
        dx = (k - np.round(k)) / cnt * 2 * np.pi * np.cos(el) * .24
        dy = (el - row * .23) * .225
        hole = S(.0125, .0100, np.sqrt(dx * dx + dy * dy)) * (row >= 1) * (row <= 5) * (l[:, 1] > .025)
        outside = np.sum((l / A(.237, .206, .231)) ** 2, 1) > 1
        o = mix(o, '#3b3440', hole * outside)
        dent = np.exp(-np.sum(((p - (HAT + HAT_R @ A(-.15, .13, .15))) / .035) ** 2, 1))
        return mix(o, '#7d8798', dent * .35)
    return Piece('hat', Shape(P, post), A(-.36, 1.31, -.30), A(.36, 1.68, .29), .0068, 1250, paint, rough=.26, fuzz=.10, ao=.6)


TORSO = [cone((0, .585, .006), (0, .70, .006), .168, .160, 'hips', 'knit', .04), cone((0, .70, .004), (0, .80, 0), .160, .146, 'spine', 'knit', .04),
         cone((0, .80, 0), (0, .905, -.008), .146, .108, 'chest', 'knit', .04), ell((0, .64, .060), (.140, .115, .125), 'spine', 'knit', .05)]


def torso_piece():
    P = list(TORSO)
    R = rot(-.12, 0, 0)
    P.append(torus((0, .985, -.008), R, .070, .024, 'chest', 'collar', .012))
    for n, x in SIDES:
        s, e, w = (side(v, x) for v in (SHOULDER, ELBOW, WRIST))
        P.append(cone(s, e, .064, .056, f'a{n}U', 'sleeve', .035))
        P.append(cone(e, w, .056, .060, f'a{n}L', 'sleeve', .012))
        d = (w - e) / np.linalg.norm(w - e)
        P.append(cone(w - d * .030, w + d * .004, .064, .062, f'a{n}L', 'cuff', .006))

    def paint(p, n, pc):
        d = pc.shape.by(p, 'tag')
        near = np.argmin(np.stack(list(d.values())), 0)
        tags = list(d)
        x, y, z = p.T
        o = np.tile(rgb('#25908c'), (len(p), 1))
        ax = np.abs(x)
        u = np.where(np.isin(near, [tags.index('sleeve'), tags.index('cuff')]), (ax * .65 - y * .76) * 1.0, y)
        rib = .5 + .5 * np.sin(u * 420)
        knit = .5 + .5 * np.sin(np.arctan2(x, z) * 42 + np.sin(u * 420) * .8)
        o = o * (1 - .10 * rib[:, None] - .06 * knit[:, None])
        hem = S(.500, .492, y) + (near == tags.index('cuff')) + (near == tags.index('collar'))
        o = mix(o, '#f3c24b', np.clip(hem, 0, 1))
        for _, sx in SIDES:
            e = side(ELBOW, sx) + A(sx * .02, .02, -.055)
            o = mix(o, '#c4693c', S(1.08, .95, np.linalg.norm((p - e) / A(.05, .05, .04), axis=1)))
        return o
    return Piece('torso', Shape(P, lambda p, d: -smin(-d, p[..., 1] - .475, .02)), A(-.50, .44, -.24), A(.50, 1.06, .26), .0085, 1900, paint, rough=.95, fuzz=.8, soft=.022)


def apron_piece():
    P = list(TORSO) + [cone((0, .47, .010), (0, .585, .010), .176, .172, 'hips', 'knit', .04)]

    def post(p, d):
        x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]
        w = .076 + .108 * S(.80, .72, y)
        reg = np.maximum.reduce([x - w, y - .905, .435 - y, .010 - z])
        r = np.where((x > w - .03) & (y < .47), np.sqrt(np.maximum(x - w + .03, 0) ** 2 + np.maximum(.465 - y, 0) ** 2) - .03, -1)
        return -smin(-(d - .013), -np.maximum(reg, r), .006)

    def paint(p, n, _):
        x, y, z = p.T
        o = np.tile(rgb('#fff3df'), (len(p), 1))
        w = .076 + .108 * S(.80, .72, y)
        trim = np.maximum.reduce([S(-.013, -.010, np.abs(x) - w), S(.894, .897, y), S(.449, .446, y)])
        trim = trim * S(.25, .45, n[:, 2])
        o = mix(o, '#f0705f', trim)
        ck = S(-.25, .25, np.sin(x * 190)) * .5 + S(-.25, .25, np.sin(y * 190)) * .5
        o = mix(o, '#ffd9c4', ck * .35 * (1 - trim))
        # Pocket with a paw print, already clawed through.
        px, py = x, y - .575
        pk = np.maximum(np.abs(px) - .078, np.abs(py) - .052)
        o = mix(o, '#f0705f', S(.001, -.001, pk) * S(-.007, -.005, pk))
        o = mix(o, '#ffe4b0', S(-.005, -.007, pk))
        paw = np.sqrt((px / 1.15) ** 2 + (py + .012) ** 2) - .017
        for dx, dy in ((-.024, .010), (-.009, .024), (.009, .024), (.024, .010)):
            paw = np.minimum(paw, np.sqrt((px - dx) ** 2 + ((py - dy) / 1.25) ** 2) - .0075)
        o = mix(o, '#e0523f', S(.001, -.001, paw))
        for k in range(3):
            q = (x - .034 - k * .016) + (y - .74) * .25 + noise(p, 60, k) * .003
            cut = S(.0030, .0012, np.abs(q)) * S(.045, .035, np.abs(y - .735 + k * .006))
            o = mix(o, '#25706c', cut)
        return o
    pc = Piece('apron', Shape(P, post), A(-.24, .41, -.02), A(.24, .95, .26), .0068, 900, paint, rough=.9, fuzz=.4, soft=.03, ao=.5)
    return pc


def legs_piece():
    P = [ell((0, .535, 0), (.155, .085, .140), 'hips', 'leg', .04)]
    for n, x in SIDES:
        h, k, a = (side(v, x) for v in (HIP, KNEE, ANKLE))
        P += [cone(h, k, .098, .082, f'f{n}U', 'leg', .03), cone(k, a + A(0, .03, 0), .082, .080, f'f{n}L', 'leg', .02), cone(a + A(0, .035, 0), a + A(0, .012, 0), .086, .086, f'f{n}L', 'cuff', .006)]

    def paint(p, n, pc):
        d = pc.shape.by(p, 'tag')
        x, y, z = p.T
        s = np.sign(x)
        a = np.arctan2(np.abs(x) - .095, z)
        o = np.tile(rgb('#eaf3ff'), (len(p), 1))
        o = mix(o, '#6fa3e0', S(-.2, .2, np.sin(a * 9)))
        o = mix(o, '#4a7fc4', S(.004, -.002, d['cuff'] - d['leg']))
        return o
    return Piece('legs', Shape(P, lambda p, d: -smin(-d, p[..., 1] - .095, .012)), A(-.26, .07, -.20), A(.26, .64, .20), .0088, 1050, paint, rough=.95, fuzz=.6, soft=.022)


def slippers_piece():
    P = []
    for n, x in SIDES:
        c = A(x * .108, .058, .045)
        P += [ell(c, (.078, .064, .140), f'f{n}P', 'fish', .02), ell(c + A(0, .012, -.075), (.070, .058, .062), f'f{n}P', 'fish', .03),
              cone(c + A(0, .020, -.120), c + A(0, .085, -.185), .018, .026, f'f{n}P', 'fin', .02, ),
              cone(c + A(0, .055, .000), c + A(0, .100, -.045), .020, .010, f'f{n}P', 'fin', .018)]
        for q in (1, -1):
            P.append(ell(c + A(q * .036, .044, .078), (.022, .022, .022), f'f{n}P', 'eye', .004))

    def paint(p, n, pc):
        d = pc.shape.by(p, 'tag')
        x, y, z = p.T
        lx = np.abs(x) - .108
        o = mix(np.tile(rgb('#ff8d5c'), (len(p), 1)), '#ffd08a', S(.05, .02, y))
        sc = np.sin((z + .02 * np.cos(lx * 80)) * 130)
        o = mix(o, '#f06a3c', S(.5, .8, sc) * S(.09, .05, z) * S(.03, .05, y) * .6)
        o = mix(o, '#f25c46', S(.004, -.002, d['fin'] - d['fish']))
        e = d['eye'] < np.minimum(d['fish'], d['fin'])
        o = np.where(e[:, None], rgb('#ffffff'), o)
        for q in (1, -1):
            r = np.linalg.norm(p - np.stack([np.sign(x) * .108 + q * .040, np.full(len(p), .110, F), np.full(len(p), .134, F)], 1), axis=1)
            o = mix(o, '#221a26', S(.0135, .0115, r) * e)
        m = S(.004, .002, np.abs(y - .048 - lx ** 2 * 6)) * S(.150, .158, z)
        return mix(o, '#a83a24', m)
    return Piece('slippers', Shape(P, lambda p, d: -smin(-d, p[..., 1] - .002, .012)), A(-.22, -.02, -.20), A(.22, .20, .22), .0072, 1000, paint, rough=.85, fuzz=.6)


def gloves_piece():
    P = []
    for n, x in SIDES:
        w, h = side(WRIST, x), side(PALM, x)
        d = (h - w) / np.linalg.norm(h - w)
        b = f'a{n}H'
        P.append(cone(w + d * .000, w + d * .040, .070, .050, b, 'cuffg', .010))
        P.append(ell(h, (.048, .054, .054), b, 'glove', .02))
        if n == 'L':
            sd = A(0, 0, 1)
            for i, o in enumerate((-.034, 0, .034)):
                s = h + d * .028 + sd * o
                P.append(cone(s, s + d * .052 + sd * o * .35 + A(-.010, -.010, 0), .0195, .0185, b, 'glove', .010))
            P.append(cone(h + A(-.018, -.002, .036), h + A(-.052, -.026, .062), .020, .018, b, 'glove', .012))
        else:
            # Fist wrapped round the pole.
            for i in range(3):
                z = GRIP[2] - .026 + i * .030
                P.append(cone((GRIP[0] - .030, GRIP[1] + .010, z), (GRIP[0] + .022, GRIP[1] - .026, z), .0205, .0195, b, 'glove', .008))
            P.append(cone((GRIP[0] + .030, GRIP[1] + .020, GRIP[2] + .020), (GRIP[0] + .012, GRIP[1] + .034, GRIP[2] + .058), .020, .018, b, 'glove', .010))

    def paint(p, n, pc):
        d = pc.shape.by(p, 'tag')
        o = mix(np.tile(rgb('#ffd23c'), (len(p), 1)), '#ffe778', S(0, 1, n[:, 1]) * .6)
        q = np.concatenate([np.abs(p[:, :1]), p[:, 1:]], 1)
        a = (WRIST - ELBOW) / np.linalg.norm(WRIST - ELBOW)
        t = (q - WRIST) @ a
        return mix(o, '#ef9f1e', S(-.052, -.058, t) + S(.004, .002, np.abs(t - .018)) * .6)
    return Piece('gloves', Shape(P), A(-.52, .40, -.10), A(.52, .70, .16), .0062, 1500, paint, rough=.38, fuzz=.15)


def brow_piece():
    P = []
    for n, x in SIDES:
        P.append(cone((x * .036, 1.342, .212), (x * .085, 1.356, .204), .0150, .0190, 'brow' + n, 'hair', .006))
        P.append(cone((x * .085, 1.356, .204), (x * .134, 1.338, .172), .0190, .0090, 'brow' + n, 'hair', .006))
    paint = lambda p, n, _: mix(np.tile(rgb('#5a2f18'), (len(p), 1)), '#8d5029', noise(p * A(1, .3, 1), 160, 3))
    return Piece('brows', Shape(P), A(-.17, 1.30, .11), A(.17, 1.39, .24), .0045, 220, paint, rough=.7, fuzz=.2, ao=0)


def pole_piece():
    R = rot(0, 0, 0)
    P = [cone(GRIP + A(0, -.004, -.20), GRIP + A(0, .017, .535), .0145, .0125, 'net', 'wood', .004), ell(GRIP + A(0, -.005, -.215), (.022, .022, .022), 'net', 'cap', .006),
         cone(GRIP + A(0, .016, .50), GRIP + A(0, .018, .550), .019, .019, 'net', 'cap', .004), torus(HOOP, R, HOOP_R, .0105, 'net', 'hoop', .008)]

    def paint(p, n, pc):
        d = pc.shape.by(p, 'tag')
        o = mix(np.tile(rgb('#c98a4b'), (len(p), 1)), '#a4642f', S(.4, .7, noise(p * A(1, 1, .12), 140, 4)))
        o = mix(o, '#e0523f', S(.002, -.002, d['cap'] - d['wood']))
        return mix(o, '#dfe5ec', S(.004, -.002, d['hoop'] - np.minimum(d['cap'], d['wood'])))
    return Piece('pole', Shape(P), A(-.62, .45, -.22), A(-.22, .60, .95), .0068, 700, paint, rough=.45, fuzz=.1, ao=0)


def net_bag(buf, lod):
    seg, rows = ((20, 6), (12, 4), (8, 2))[lod]
    p, n, w, aux, tri = [], [], [], [], []
    for r in range(rows + 1):
        t = r / rows
        rad = HOOP_R * np.sqrt(max(1 - t ** 2.3, 0)) * (1 - .12 * t) + .012 * t
        for s in range(seg + 1):
            a = s / seg * 2 * np.pi
            p.append(HOOP + A(np.cos(a) * rad, -.34 * t, np.sin(a) * rad - .03 * t))
            n.append(A(np.cos(a), -.5 * t, np.sin(a)))
            W = np.zeros(len(BONES), F)
            W[BI['net']], W[BI['bag']] = 1 - S(0, .6, np.float32(t)), S(0, .6, np.float32(t))
            w.append(W)
            aux.append([NET, 255 * s / seg, 255 * t, 0])
    for r in range(rows):
        for s in range(seg):
            i = r * (seg + 1) + s
            tri += [[i, i + 1, i + seg + 2], [i, i + seg + 2, i + seg + 1]]
    n = np.array(n)
    n /= np.linalg.norm(n, axis=1, keepdims=True)
    # Constant uv on a pale texel: the colour is multiplied in the shader.
    buf.add(np.array(p), n, np.zeros((len(p), 2)), np.array(w), aux, tri)


def build():
    t0 = time.time()

    def imp(p):
        return S(.24, .08, np.linalg.norm(p - A(0, 1.17, .19), axis=1)) * .45
    skin = Piece('skin', HEAD_SHAPE, A(-.27, .86, -.24), A(.27, 1.47, .30), .0080, 2600, paint_skin, rough=.62, fuzz=.35, importance=imp, soft=.03, ao=.6, ne=.012)
    pieces = [skin, hair_piece(), hat_piece(), torso_piece(), apron_piece(), legs_piece(), slippers_piece(), gloves_piece(), brow_piece(), pole_piece()]
    k = LOD_TRIS[0] / sum(q.tris for q in pieces)
    for q in pieces:
        q.tris = int(q.tris * k)
    lods = build_surface(pieces, BI, LOD_TRIS)
    save_image(os.path.join(OUT, 'human.webp'), bake(TEX, *lods[0], pieces), 88)
    head = np.eye(len(BONES), dtype=F)[BI['head']]
    out = []
    for i, (V, T, uv, M) in enumerate(lods):
        buf = Buf()
        add_surface(buf, V, T, uv, M, pieces, BI)
        for part, s in ((EYE_L, 'L'), (EYE_R, 'R')):
            c, R, r = EYES[s]
            eye_patch(buf, part, c, R, r, head, (24, 14, 10)[i], (6, 3, 2)[i])
        net_bag(buf, i)
        out.append(buf.done())
    tris = [len(o['idx']) for o in out]
    r3 = lambda v: [round(float(x), 5) for x in np.asarray(v).reshape(-1)]
    z = np.linspace(.4, 0, 1200, dtype=F)
    mz = z[np.argmax(HEAD_SHAPE(np.stack([z * 0, z * 0 + 1.098, z], 1)) < 0)]
    meta = {'skin': 'human', 'mouth': r3([0, 1.103, mz]), 'mouthR': .064, 'bodyR': .16, 'tris': tris,
            'eyes': [{'c': r3(EYES[s][0]), 'x': r3(EYES[s][1][:, 0]), 'y': r3(EYES[s][1][:, 1]), 'z': r3(EYES[s][1][:, 2]), 'r': r3(EYES[s][2]), 'lid': '#eda983'} for s in 'LR']}
    path = os.path.join(OUT, 'human.glb')
    glb.write(path, BONES, out, meta, quant=False)
    print(f'BUILT human tris={tris} verts={[len(o["p"]) for o in out]} glb={os.path.getsize(path) // 1024}K {time.time() - t0:.1f}s', flush=True)


if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    build()
