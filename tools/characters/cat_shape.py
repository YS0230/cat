"""Builds the cat's volumes, skeleton and landmarks from a skin spec."""
import numpy as np
from sdf import F, Shape, cone, ell, rot, smin

SIDES = (('L', 1), ('R', -1))


class CatShape:
    def __init__(self, s):
        self.s = s
        hw, hh, hd = s['head']
        hy, hz = s['head_y'], s['head_z']
        self.H = H = np.array([0, hy, hz], F)
        by, ln, lx = s['body_y'], s['length'], s['leg_x']
        br, cr = s['body_r'], s['chest_r']
        zc, zh = .035, .035 - ln
        self.zc, self.zh = zc, zh
        P = []
        # Torso
        mid = (zc + zh) / 2
        P.append(cone((0, by, zh), (0, by + .002, mid), br, (br + cr) / 2, 'hips', 'body', .05))
        P.append(cone((0, by + .002, mid), (0, by + .008, zc), (br + cr) / 2, cr, 'chest', 'body', .05))
        P.append(ell((0, by - .030 * s['belly'], mid + .005), (br * .92 * s['belly'], br * .82, ln * .62), 'belly', 'body', .05))
        P.append(cone((0, by + .03, zc + .01), (0, hy - hh * .5, hz - .02), s['neck'] * 1.12, s['neck'], 'chest', 'neck', .06))
        if s['ruff']:
            r = s['ruff']
            P.append(ell((0, by + .035, zc + .050), (.088 + .022 * r, .066 + .020 * r, .050 + .014 * r), 'chest', 'neck', .05))
        # Head
        P.append(ell(H, (hw, hh, hd), 'head', 'head', .035))
        ck = s['cheek']
        self.mz = np.array([0, hy + hh * s['muzzle_y'], hz + hd * .90 + .011 + s['muzzle_out']], F)
        m = s['muzzle']
        for n, x in SIDES:
            P.append(ell((x * hw * .52, hy - hh * .36, hz + hd * .20), (hw * .50 * ck, hh * .54 * ck, hd * .62), 'head', 'head', .04))
            P.append(ell((x * hw * .38, hy + hh * .22, hz + hd * .40), (hw * .44, hh * .50, hd * .52), 'head', 'head', .05))
        P.append(ell((0, hy + hh * .36, hz - hd * .02), (hw * .74, hh * .76, hd * .80), 'head', 'head', .05))
        if s['forehead']:
            P.append(ell((0, hy + hh * .35, hz + hd * .55), (hw * .55, hh * .5, hd * .5 + s['forehead']), 'head', 'head', .04))
        P.append(ell((0, self.mz[1] + .030, self.mz[2] - .014), (.030 * m, .032, .034), 'head', 'head', .035))
        P.append(ell((0, self.mz[1] - .026 * m, self.mz[2] - .008), (.027 * m, .019 * m, .024 * m), 'jaw', 'muzzle', .016))
        for n, x in SIDES:
            P.append(ell(self.mz + np.array([x * .025 * m, 0, .002]), (.034 * m, .025 * m, .029 * m), 'cheek' + n, 'muzzle', .012))
        # Ears
        e = s['ear']
        self.ears, self.inner = {}, []
        for n, x in SIDES:
            a = e['ang']
            base = H + np.array([x * hw * np.sin(a) * .97, hh * np.cos(a) * .90, -.004], F)
            R = rot(0, x * e['splay'], 0) @ rot(-.10 if not e['fold'] else 1.15, 0, -x * a * .55)
            up = R[:, 1]
            self.ears[n] = (base, up)
            t = (1, 1, e['thick'])
            P.append(cone((0, -.012, 0), (0, e['len'], 0), e['w'], e['tip'], 'ear' + n, 'ear', .020, R=R, c=base, s=t))
            if not e['fold']:
                q = cone((0, .004, 0), (0, e['len'] * .90, 0), e['w'] * .76, e['tip'] * .55, 'ear' + n, 'ear', .012, R=R, c=base + R[:, 2] * e['w'] * e['thick'] * .72, s=(1, 1, e['thick'] * .8), sub=True)
                P.append(q)
                self.inner.append(q)
        # Legs
        lr, pw = s['leg_r'], s['paw']
        self.legs = {}
        for n, x in SIDES:
            for f, z, top, r in (('f', zc + .030, by - .035, lr), ('h', zh - .005, by - .040, lr * 1.08)):
                X = x * lx * (1 if f == 'f' else 1.08)
                hip, knee, ank = np.array([X, top, z]), np.array([X, top * .56, z + (.004 if f == 'h' else -.004)]), np.array([X, .036, z])
                self.legs[f + n] = (hip, knee, ank)
                P.append(cone(hip, knee, r * 1.22, r * 1.02, f + n + 'U', 'leg', .030))
                P.append(cone(knee, ank, r * 1.02, r * .96, f + n + 'L', 'leg', .014))
                P.append(ell((X, .025 * pw, z + .014), (.037 * pw, .028 * pw, .046 * pw), f + n + 'P', 'paw', .018))
                for d in (-1, 0, 1):
                    P.append(ell((X + d * .0205 * pw, .021 * pw, z + (.050 - .005 * abs(d)) * pw), (.0135 * pw, .0175 * pw, .0165 * pw), f + n + 'P', 'paw', .006))
                if f == 'h':
                    hq = s['haunch']
                    P.append(ell((x * (lx + .012), by - .035, z + .012), (.046 * hq, .070 * hq, .066 * hq), f + n + 'U', 'body', .035))
        # Tail: straight at rest, posed by the animation.
        t = s['tail']
        d = np.array([0, np.sin(t['up']), -np.cos(t['up'])], F)
        self.tdir, self.tlen = d, t['len']
        self.tbase = np.array([0, by + br * .45, zh - br * .72], F)
        self.tpts = [self.tbase + d * t['len'] * i / 5 for i in range(6)]
        for i in range(5):
            P.append(cone(self.tpts[i], self.tpts[i + 1], t['r'][i], t['r'][i + 1], f'tail{i + 1}', 'tail', .025 if i == 0 else .012))
        self.shape = Shape(P, lambda p, d: -smin(-d, p[..., 1] - .001, .012))
        self._bones(by, zc, zh, hy, hh, hz)
        self._eyes()

    def _bones(self, by, zc, zh, hy, hh, hz):
        b = [('root', None, (0, 0, 0)), ('hips', 'root', (0, by, zh + .02)), ('belly', 'hips', (0, by - .02, (zc + zh) / 2)),
             ('chest', 'hips', (0, by, (zc + zh) / 2 + .01)), ('head', 'chest', (0, hy - hh * .72, hz - .045)),
             ('jaw', 'head', (0, self.mz[1] - .010, self.mz[2] - .060))]
        for n, x in SIDES:
            b.append(('cheek' + n, 'head', self.mz + np.array([x * .02, 0, -.02])))
            b.append(('ear' + n, 'head', self.ears[n][0] - self.ears[n][1] * .012))
        for k, (h, kn, a) in self.legs.items():
            b += [(k + 'U', 'chest' if k[0] == 'f' else 'hips', h), (k + 'L', k + 'U', kn), (k + 'P', k + 'L', a)]
        for i in range(5):
            b.append((f'tail{i + 1}', 'hips' if i == 0 else f'tail{i}', self.tpts[i]))
        self.bones = b
        self.bone_index = {n[0]: i for i, n in enumerate(b)}

    def surface_z(self, x, y, z0=.45):
        z = np.linspace(z0, self.H[2], 900, dtype=F)
        d = self.shape(np.stack([np.full(900, x, F), np.full(900, y, F), z], 1))
        return z[np.argmax(d < 0)]

    def _eyes(self):
        e = self.s['eye']
        self.eyes = {}
        for n, x in SIDES:
            X, Y = x * e['x'], self.H[1] + e['y']
            p = np.array([X, Y, self.surface_z(X, Y)], F)
            nrm = self.shape.normal(p[None], .012)[0]
            f = nrm * .72 + np.array([0, 0, .28])
            f /= np.linalg.norm(f)
            r = np.array([1, 0, 0]) - f * f[0]
            r /= np.linalg.norm(r)
            R = np.stack([r, np.cross(f, r), f], 1).astype(F)
            rz = .030
            self.eyes[n] = (p - f * (rz - .0125), R, (e['rx'], e['ry'], rz))
        z = self.surface_z(0, self.mz[1] + .021 * self.s['muzzle'])
        self.nose = np.array([0, self.mz[1] + .021 * self.s['muzzle'], z], F)
        self.mouth = np.array([0, self.mz[1] - .012 * self.s['muzzle'], self.surface_z(0, self.mz[1] - .012)], F)

    def eye_gap(self, p):
        """Distance from the surface point to the nearest eyeball."""
        return np.min([ell(c, r, '', '', R=R).fn(p) for c, R, r in self.eyes.values()], 0)

    def eye_e(self, p):
        """Normalised elliptical distance to the nearest eye (1 = eyeball rim)."""
        out = np.full(len(p), 9, F)
        for c, R, r in self.eyes.values():
            q = (p - c) @ R
            e = np.sqrt((q[:, 0] / r[0]) ** 2 + (q[:, 1] / r[1]) ** 2)
            out = np.where((q[:, 2] > -.03) & (e < out), e, out)
        return out
