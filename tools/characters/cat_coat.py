"""Paints the 12 coats in rest space. Every pattern is original and procedural."""
import numpy as np
from sdf import F, S, fbm, mix, noise, rgb


class Ctx:
    """Shared masks for one batch of surface points."""

    def __init__(self, cat, p, n):
        self.cat, self.p, self.n = cat, p, n
        d = cat.shape.by(p, 'tag')
        self.R = {}
        for k in d:
            o = np.min([d[q] for q in d if q != k], 0)
            self.R[k] = S(.007, -.007, d[k] - o)
        self.R['head'] = np.clip(self.R['head'] + self.R['muzzle'], 0, 1)
        self.t = np.clip((p - cat.tbase) @ cat.tdir / cat.tlen, 0, 1)
        self.x, self.y, self.z = p.T
        self.ax = np.abs(self.x)
        self.h = (p - cat.H) / np.array(cat.s['head'], F)
        self.eye = cat.eye_e(p)
        self.w = fbm(p, 14, 3)
        self.inner = np.zeros(len(p), F)
        for q in cat.inner:
            self.inner = np.maximum(self.inner, S(.005, -.002, q.fn(p)))
        self.muz = np.sqrt(((self.x) / 1.25) ** 2 + ((self.y - cat.mz[1]) / 1.0) ** 2 + ((self.z - cat.mz[2]) / 1.2) ** 2)

    def blob(self, c, r, wob=.35, soft=.10, seed=0):
        d = np.sqrt(np.sum(((self.p - np.array(c, F)) / np.array(r, F)) ** 2, 1)) + fbm(self.p, 16, 20 + seed) * wob
        return S(1 + soft, 1 - soft, d)

    def body_light(self):
        """Soft countershading on the underside."""
        return np.clip(S(.15, -.75, self.n[:, 1]) * (self.R['body'] + self.R['neck']), 0, 1)

    def bib(self, w, top, bot):
        z = self.cat.zc
        front = S(z - .02, z + .05, self.z) * (self.R['body'] + self.R['neck'])
        return front * S(w, w * .72, self.ax + self.w * .010) * S(top, top - .02, self.y) * S(bot, bot + .02, self.y)

    def socks(self, y, soft=.008):
        return (self.R['leg'] + self.R['paw']) * S(y + soft, y - soft, self.y + self.w * .012)

    def stripes(self, body_f=30.0, body_a=1.0, head_a=1.0, tail_n=5.0, leg_a=1.0, thin=.15):
        p, w = self.p, self.w
        band = lambda v, t: S(t - .32, t + .32, np.sin(v))
        dy = (self.y - self.cat.s['body_y'])
        s = band((self.z * body_f * 6.283) / 2 + w * 1.5 - dy * 9 + np.where(self.x > 0, .5, 0), thin) * (self.R['body'] + self.R['neck'] * .6)
        s *= S(-.09, -.015, dy + w * .02) * body_a
        spine = S(.017, .009, self.ax + w * .004) * S(.03, .06, dy) * self.R['body'] * body_a
        tail = band(self.t * tail_n * 6.283 + w * .8, thin) * self.R['tail'] * S(.10, .2, self.t)
        tail = np.maximum(tail, S(.86, .92, self.t) * self.R['tail'])
        leg = band(self.y * 210 + w * 1.5, thin + .15) * self.R['leg'] * leg_a * S(.035, .05, self.y)
        # Forehead M: bars that fan out from the brow.
        hx, hy, hz = self.h.T
        fan = np.abs(hx) / (.40 + .55 * np.clip(hy, 0, 1.2))
        m = np.maximum.reduce([S(.10, .05, np.abs(fan - .0)), S(.10, .05, np.abs(fan - .36)), S(.09, .04, np.abs(fan - .74))])
        m *= S(.40, .52, hy) * S(1.20, .95, hy)
        # Cheek bars sweeping back from the eyes.
        ch = np.maximum(S(.09, .045, np.abs(hy + .10 + (np.abs(hx) - .7) * .25 + w * .05)), S(.08, .04, np.abs(hy + .42 + (np.abs(hx) - .7) * .35 + w * .05)))
        ch *= S(.66, .78, np.abs(hx)) * S(.75, .4, hz)
        back = band(hy * 0 + hz * 9 + w, .2) * S(-.15, -.4, hz) * S(-.2, .3, hy)
        head = np.maximum.reduce([m, ch, back * .8]) * self.R['head'] * head_a
        return np.clip(np.maximum.reduce([s, spine, tail, leg, head]), 0, 1)


def streaks(cat, c, p, n):
    """Line-integral noise along the fur flow: soft painted hair strokes."""
    R = c.R
    f = np.zeros_like(p)
    away = p - cat.nose
    away /= np.maximum(np.linalg.norm(away, axis=1, keepdims=True), 1e-4)
    for k, v in (('body', (0, -.45, -1)), ('neck', (0, -1, -.25)), ('leg', (0, -1, 0)), ('paw', (0, -.4, 1)), ('tail', cat.tdir), ('ear', (0, 1, 0))):
        f += R[k][:, None] * np.array(v, F)
    f += R['head'][:, None] * away
    f -= n * np.sum(f * n, 1, keepdims=True)
    f /= np.maximum(np.linalg.norm(f, axis=1, keepdims=True), 1e-4)
    a = b = 0
    for i in range(-4, 5):
        a = a + noise(p + f * i * .0032, 300, 5)
        b = b + noise(p + f * i * .006, 110, 9)
    return (a / 9 - .5) * 1.0 + (b / 9 - .5) * 1.0, f


# ---- coats: each returns the base colours before shared details ----

def orange(c):
    o = mix(np.tile(rgb('#f2a04a'), (len(c.p), 1)), '#f8b965', S(-.2, .9, c.n[:, 1]) * .6)
    o = mix(o, '#cf6a1e', c.stripes(26, thin=.18) * .92)
    o = mix(o, '#ffecd0', c.body_light() * .9)
    o = mix(o, '#ffefd9', S(.074, .050, c.muz + c.w * .006))
    o = mix(o, '#ffecd0', c.bib(.055, .30, .10))
    return mix(o, '#ffefd9', c.socks(.034))


def white(c):
    o = np.tile(rgb('#fbf7f2'), (len(c.p), 1))
    o = mix(o, '#efe2e6', c.body_light() * .7)
    return mix(o, '#f6e6e0', S(.55, 1, c.t) * c.R['tail'] * .5)


def black(c):
    o = np.tile(rgb('#35313f'), (len(c.p), 1))
    o = mix(o, '#4a4560', S(.2, 1, c.n[:, 1]) * .7)
    o = mix(o, '#25222e', c.body_light() * .8)
    o = mix(o, '#5b5470', S(.062, .035, c.muz) * .55)
    return mix(o, '#f3eee6', c.blob((0, c.cat.s['body_y'] + .035, c.cat.zc + .085), (.020, .017, .05), .2))


def calico(c):
    s = c.cat.s
    hy, hz, zh = s['head_y'], s['head_z'], c.cat.zh
    o = np.tile(rgb('#fdf6ea'), (len(c.p), 1))
    og, bk = '#ee8f3c', '#3d3540'
    m = c.blob((.11, hy + .085, hz + .02), (.105, .115, .16), .25, seed=1)
    m = np.maximum(m, c.blob((-.075, s['body_y'] + .05, .0), (.075, .085, .070), .3, seed=2))
    m = np.maximum(m, c.blob((.09, .13, zh - .02), (.07, .085, .075), .3, seed=3))
    m = np.maximum(m, c.blob((-.06, .06, c.cat.zc + .03), (.045, .035, .05), .2, seed=8))
    o = mix(o, og, m)
    o = mix(o, '#d8701f', m * c.stripes(26, thin=.4) * .6)
    k = c.blob((-.115, hy + .10, hz + .01), (.095, .105, .16), .25, seed=4)
    k = np.maximum(k, c.blob((.055, s['body_y'] + .08, -.045), (.075, .070, .050), .3, seed=5))
    k = np.maximum(k, c.blob((-.08, .15, zh - .015), (.065, .070, .060), .3, seed=6))
    o = mix(o, bk, k)
    o = mix(o, bk, S(.45, .55, c.t + c.w * .1) * c.R['tail'])
    return mix(o, og, S(.50, .40, c.t + c.w * .1) * c.R['tail'] * S(.02, .1, c.t))


def tabby(c):
    o = mix(np.tile(rgb('#b8987a'), (len(c.p), 1)), '#a08468', S(0, 1, c.n[:, 1]) * .7)
    o = mix(o, '#4c3a30', c.stripes(34, thin=.02))
    o = mix(o, '#e8d5bb', c.body_light() * .85)
    o = mix(o, '#f3e6d2', S(.070, .046, c.muz + c.w * .006))
    liner = S(1.45, 1.10, c.eye) * c.R['head']
    return mix(o, '#ecdcc4', liner * .75)


def ragdoll(c):
    hx, hy, hz = c.h.T
    o = mix(np.tile(rgb('#f7ead9'), (len(c.p), 1)), '#e8d3bb', S(.1, 1, c.n[:, 1]) * c.R['body'])
    pt = '#7a5a4c'
    mask = c.R['head'] * S(.98, .62, np.sqrt((hx * .92) ** 2 + ((hy - .16) * .95) ** 2) + c.w * .06) * S(.05, .45, hz)
    o = mix(o, pt, mask * .92)
    o = mix(o, pt, c.R['ear'])
    o = mix(o, '#fffaf2', S(.05, -.03, np.abs(hx) - .10 - np.clip(.30 - hy, 0, 1.2) * .52 + c.w * .03) * S(.68, .52, hy) * S(.3, .5, hz) * c.R['head'])
    o = mix(o, pt, c.R['tail'] * S(.04, .30, c.t))
    o = mix(o, pt, c.R['leg'] * .55 * S(.125, .085, c.y))
    o = mix(o, '#fffaf2', c.socks(.050))
    return mix(o, '#fffaf2', c.bib(.10, .34, .08))


def british(c):
    o = mix(np.tile(rgb('#8d9cb4'), (len(c.p), 1)), '#a3b1c6', S(-.1, 1, c.n[:, 1]) * .8)
    o = mix(o, '#7b89a2', c.body_light() * .5)
    return mix(o, '#aab7ca', S(.075, .040, c.muz) * .7)


def tuxedo(c):
    hx, hy, hz = c.h.T
    o = mix(np.tile(rgb('#2f2d38'), (len(c.p), 1)), '#45434f', S(.2, 1, c.n[:, 1]) * .6)
    w = '#fdfaf4'
    # The white blaze narrows to a point between the brows.
    bl = S(.04, -.04, np.abs(hx) - np.clip(.46 - hy, 0, .75) * .62 + c.w * .015) * S(.25, .45, hz) * c.R['head']
    o = mix(o, w, bl)
    o = mix(o, w, c.bib(.066, .36, .06))
    o = mix(o, w, c.body_light() * S(.06, .035, c.ax) * .95)
    o = mix(o, w, c.socks(.062))
    return mix(o, w, S(.90, .95, c.t + c.w * .02) * c.R['tail'])


def siamese(c):
    hx, hy, hz = c.h.T
    o = mix(np.tile(rgb('#f3e2c8'), (len(c.p), 1)), '#e2c8a6', S(0, 1, c.n[:, 1]) * c.R['body'])
    pt = '#4a342f'
    mask = c.R['head'] * S(.92, .45, np.sqrt((hx * .95) ** 2 + ((hy + .12) * .92) ** 2)) * S(.1, .7, hz)
    o = mix(o, pt, mask * .95)
    o = mix(o, pt, c.R['ear'])
    o = mix(o, pt, c.R['tail'] * S(.0, .28, c.t))
    lim = c.R['leg'] + c.R['paw']
    return mix(o, pt, lim * S(.105, .045, c.y))


def persian(c):
    o = mix(np.tile(rgb('#f7bf80'), (len(c.p), 1)), '#e99f58', S(-.1, 1, c.n[:, 1]) * .75)
    o = mix(o, '#fff0da', c.body_light() * .8)
    o = mix(o, '#fff0da', c.R['neck'] * .75)
    o = mix(o, '#fff3e2', S(.080, .045, c.muz) * .9)
    o = mix(o, '#fff0da', S(.55, .95, c.t) * c.R['tail'])
    return mix(o, '#d99a5e', c.R['ear'] * .6)


def cow(c):
    s = c.cat.s
    hy, hz, zh, by = s['head_y'], s['head_z'], c.cat.zh, s['body_y']
    o = np.tile(rgb('#fdfaf3'), (len(c.p), 1))
    k = np.zeros(len(c.p), F)
    for i, (q, r) in enumerate((((.095, hy + .035, hz + .06), (.080, .105, .13)), ((-.14, hy + .11, hz - .02), (.07, .08, .09)),
                                ((.07, by + .05, -.02), (.085, .080, .062)), ((-.085, by + .01, zh + .035), (.065, .075, .060)),
                                ((-.05, by + .06, c.cat.zc + .015), (.045, .045, .032)), ((.09, by - .06, zh - .02), (.05, .06, .05)),
                                ((-.065, .075, c.cat.zc + .03), (.05, .024, .05)))):
        k = np.maximum(k, c.blob(q, r, .22, .07, seed=i))
    # A crooked little moustache spot beside the nose.
    k = np.maximum(k, c.blob((-.030, c.cat.mz[1] + .003, c.cat.mz[2] + .03), (.022, .014, .03), .12, .08, seed=11))
    k = np.maximum(k, S(.62, .68, c.t + c.w * .05) * c.R['tail'])
    return mix(o, '#33303a', k)


def gray(c):
    o = mix(np.tile(rgb('#75737a'), (len(c.p), 1)), '#626068', S(0, 1, c.n[:, 1]) * .8)
    o = mix(o, '#55535b', c.stripes(24, thin=.35) * .45)
    o = mix(o, '#b5b1b3', c.body_light() * .85)
    o = mix(o, '#c9c5c4', S(.072, .042, c.muz) * .85)
    o = mix(o, '#c2bebd', c.bib(.055, .31, .10) * .8)
    return mix(o, '#d5d1cf', c.socks(.030))


COATS = dict(orange=orange, white=white, black=black, calico=calico, tabby=tabby, ragdoll=ragdoll, british=british,
             tuxedo=tuxedo, siamese=siamese, persian=persian, cow=cow, gray=gray)

# nose, inner ear, paw pads, eye rim, stroke contrast
TRIM = dict(
    orange=('#e98a7d', '#f7b9a0', '#ee9c90', '#7a3a18', .24), white=('#f59aa6', '#fbc4c6', '#f7a8b2', '#b98d92', .11),
    black=('#2a2530', '#6d5a72', '#4c3f50', '#15131a', .34), calico=('#f08f95', '#fac0b8', '#f2a0a4', '#4a3038', .16),
    tabby=('#c96f62', '#e0a792', '#5a4038', '#33241d', .30), ragdoll=('#e39a94', '#d9a598', '#eab0a8', '#4d342c', .20),
    british=('#5c6680', '#b9a9b8', '#6f7892', '#39425a', .20), tuxedo=('#f0929c', '#d9a0a4', '#ef9ba4', '#17151c', .24),
    siamese=('#33221f', '#8d6660', '#5a3f3a', '#22140f', .16), persian=('#e8857c', '#f6c0ae', '#ee9f94', '#7d4a2c', .22),
    cow=('#f3949c', '#fbc0c0', '#f5a3aa', '#2a252d', .16), gray=('#4a464e', '#a89aa0', '#5d575f', '#2c2a31', .24),
)


def painter(cat, skin):
    coat, (nose, inner, pad, rim, amp) = COATS[skin], TRIM[skin]

    def paint(p, n, piece):
        if piece.name == 'nose':
            return mix(np.tile(rgb(nose), (len(p), 1)), '#ffffff', S(.3, 1, n[:, 1]) * .16)
        c = Ctx(cat, p, n)
        o = coat(c)
        st, _ = streaks(cat, c, p, n)
        o = o * (1 + st[:, None] * amp * 2.0)
        o = mix(o, inner, c.inner * .92)
        # Blush where the cheek meets the muzzle.
        hx, hy, hz = c.h.T
        o = mix(o, '#ff8f86', np.exp(-(((np.abs(hx) - .60) / .17) ** 2 + ((hy + .38) / .15) ** 2)) * S(.2, .5, hz) * .22 * c.R['head'])
        # Coat colour, a touch lighter, runs right up to a hairline of eyeliner.
        gap = cat.eye_gap(p)
        if skin not in ('siamese', 'ragdoll', 'black'):
            o = mix(o, o + (1 - o) * .30, S(.020, .004, gap) * c.R['head'])
        # Not under the ball itself, or coarse LOD eyes would show it as a patch.
        o = mix(o, rim, S(.0026, .0010, gap) * S(-.0035, -.0015, gap) * .85)
        # Philtrum and toe lines.
        ph = S(.0022, .0008, c.ax) * S(-.012, -.008, c.y - cat.mz[1]) * S(.004, 0, c.y - cat.nose[1]) * S(-.02, 0, c.z - cat.mz[2])
        o = mix(o, rim, ph * .8)
        for f, (hip, kn, ank) in cat.legs.items():
            pw = cat.s['paw']
            q = (p - np.array([ank[0], 0, ank[2]], F)) / pw
            near = c.R['paw'] * (np.abs(q[:, 0]) < .05) * (np.abs(q[:, 2]) < .09)
            toe = S(.0022, .0008, np.abs(np.abs(q[:, 0]) - .0102)) * S(.045, .052, q[:, 2]) * S(.036, .030, q[:, 1])
            o = mix(o, rim, near * toe * .7)
            under = S(-.55, -.8, n[:, 1]) * near
            main = S(1.1, .9, np.sqrt((q[:, 0] / .019) ** 2 + ((q[:, 2] - .010) / .015) ** 2))
            for d in (-1, 0, 1):
                main = np.maximum(main, S(1.1, .9, np.sqrt(((q[:, 0] - d * .0205) / .0085) ** 2 + ((q[:, 2] - .046 + .005 * abs(d)) / .010) ** 2)))
            o = mix(o, pad, under * main)
        return o
    return paint
