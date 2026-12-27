import type { Region } from '../kit/mesher.ts';
import type { Mesher } from '../kit/mesher.ts';
import { ceramic, fabric, glow, matte, metal, paint, plush, print, satin, shade, type Mat } from '../kit/mats.ts';
import type { PropBuild } from '../kit/propBuild.ts';

export const BRAND_COLORS = [0xff8a4c, 0x3fa7a0, 0xf2b632, 0xe2607f, 0x5b7bd5, 0x79b04a] as const;

/** Tapered splayed leg from the floor to height h. */
export function leg(m: Mesher, x: number, z: number, h: number, mat: Mat, r = 0.028, splay = 0.03): void {
  const l = Math.hypot(x, z) || 1;
  m.tube([[x + (x / l) * splay, 0, z + (z / l) * splay], [x, h, z]], r * 0.62, mat, r, 7);
}
export function knob(m: Mesher, x: number, y: number, z: number, c: number, r = 0.018): void { m.ball(r, r, r, x, y, z, metal(c), 8, 6); }
export function bar(m: Mesher, x: number, y: number, z: number, len: number, c: number, vertical = false): void {
  const h = len / 2, o = 0.028;
  const p = vertical ? [[x, y - h, z], [x, y - h, z + o], [x, y + h, z + o], [x, y + h, z]] as const : [[x - h, y, z], [x - h, y, z + o], [x + h, y, z + o], [x + h, y, z]] as const;
  m.tube(p, 0.008, metal(c), 0.008, 6);
}

/** Paw prints left on a surface. */
export function pawPrints(m: Mesher, pts: readonly (readonly [number, number, number])[], y: number, c = 0x8a5a3a): void {
  const k = matte(c);
  for (const [x, z, a] of pts) m.at(x, y, z, () => {
    m.disc(0.024, 0, 0, 0.012, k, undefined, 8, 0.8);
    for (const [dx, dz] of [[-0.026, -0.012], [-0.009, -0.027], [0.009, -0.027], [0.026, -0.012]] as const) m.disc(0.009, dx, 0, dz, k, undefined, 6);
  }, 0, a);
}

/** Four torn slits with stuffing, on a surface facing +Z of the current frame. */
export function clawMarks(m: Mesher, x: number, y: number, z: number, h = 0.26, fluff = true): void {
  m.at(x, y, z, () => {
    for (let i = 0; i < 4; i++) {
      const dx = (i - 1.5) * 0.058, l = h * (1 - Math.abs(i - 1.4) * 0.12), w = 0.017;
      m.at(dx, 0, 0, () => {
        m.prism([[0, -l / 2], [w, 0], [w * 0.4, l / 2], [-w * 0.6, l * 0.2], [-w, -l * 0.1]], 0.006, 0, 0, 0.002, matte(0x4a1f1a));
        m.prism([[0, -l / 2.6], [w * 0.4, 0], [0, l / 2.8], [-w * 0.4, 0]], 0.006, 0, 0, 0.004, matte(0xfff6e4));
      }, 0, 0, -0.16);
    }
    if (fluff) for (const [dx, dy, r] of [[-0.07, -h * 0.3, 0.03], [0.03, -h * 0.38, 0.036], [0.08, -h * 0.1, 0.026], [-0.02, h * 0.12, 0.022]] as const) m.ball(r, r * 0.85, r * 0.8, dx, dy, 0.012, plush(0xfffaf0), 8, 6);
  });
}
export function fluffPile(m: Mesher, x: number, y: number, z: number): void {
  for (const [dx, dz, r] of [[0, 0, 0.055], [0.09, 0.04, 0.04], [-0.08, 0.05, 0.036], [0.03, 0.12, 0.03], [0.18, 0.1, 0.02]] as const) m.ball(r, r * 0.7, r, x + dx, y + r * 0.6, z + dz, plush(0xfffaf0), 8, 6);
}
export function puddle(m: Mesher, x: number, y: number, z: number, r: number, c: number): void {
  m.disc(r, x, y, z, { c, r: 0.08, me: 0, e: 0, d: 1 }, undefined, 26, 0.8, 0.16);
  m.disc(r * 0.2, x + r * 1.2, y, z + r * 0.35, { c, r: 0.08, me: 0, e: 0, d: 1 }, undefined, 12);
  m.disc(r * 0.12, x - r * 1.05, y, z - r * 0.6, { c, r: 0.08, me: 0, e: 0, d: 1 }, undefined, 10);
}
export function crumbs(m: Mesher, b: PropBuild, n: number, spread: number, y: number, mat: Mat, size = 0.014, x = 0, z = 0): void {
  for (let i = 0; i < n; i++) {
    const a = b.rng() * 6.28, d = spread * Math.sqrt(b.rng()), s = size * (0.6 + b.rng() * 0.8);
    m.box(s, s * 0.7, s, x + Math.cos(a) * d, y + s * 0.35, z + Math.sin(a) * d, mat, s * 0.25);
  }
}
export function fishbone(m: Mesher, x: number, y: number, z: number, s = 1): void {
  const k = satin(0xfff6e6);
  m.at(x, y, z, () => {
    m.tube([[-0.13, 0.012, 0], [0.1, 0.012, 0]], 0.007, k);
    for (let i = 0; i < 5; i++) { const l = 0.05 - Math.abs(i - 1.5) * 0.008; m.tube([[-0.07 + i * 0.035, 0.012, -l], [-0.055 + i * 0.035, 0.014, 0], [-0.07 + i * 0.035, 0.012, l]], 0.0045, k, 0.0045, 5); }
    m.ball(0.04, 0.02, 0.034, 0.125, 0.018, 0, k, 10, 6); m.ball(0.008, 0.006, 0.008, 0.135, 0.036, 0.012, matte(0x2a2220), 6, 4);
    m.prism([[0, 0], [-0.05, 0.045], [-0.035, 0], [-0.05, -0.045]], 0.006, -0.125, 0.012, 0, k);
  }, 0, 0.5, 0, s);
}

export function mug(m: Mesher, x: number, y: number, z: number, c: number, drink?: number, s = 1): void {
  m.at(x, y, z, () => {
    const k = ceramic(c);
    m.lathe([[0, 0], [0.034, 0], [0.042, 0.01], [0.045, 0.085], [0.041, 0.088], [0.038, 0.075], [0.036, 0.07]], 0, 0, 0, k, 14, { soft: false });
    m.disc(0.04, 0, 0.072, 0, satin(drink ?? shade(c, 0.6)), undefined, 14);
    m.torus(0.026, 0.008, 0.052, 0.046, 0, k, 10, 6, Math.PI, Math.PI / 2, 0, -Math.PI / 2);
  }, 0, 0.6, 0, s);
}
export function plate(m: Mesher, x: number, y: number, z: number, r: number, c = 0xfffaf2, rim?: number): void {
  m.lathe([[0, 0.002], [r * 0.6, 0.002], [r, 0.018], [r * 0.985, 0.024], [r * 0.62, 0.01], [0, 0.009]], x, y, z, ceramic(c), 20);
  if (rim) m.torus(r * 0.965, 0.004, x, y + 0.0225, z, metal(rim), 20, 5);
}

/** Book standing on y with its spine toward +Z. */
export function book(m: Mesher, b: PropBuild, x: number, y: number, z: number, w: number, h: number, d: number, i: number, tilt = 0): void {
  const c = [0xc8553d, 0x2a6f77, 0xe0a43a, 0x475a8c, 0x7a9e59, 0x8c4a6b, 0xe8dcc3, 0x3e3a4f, 0xd97b93, 0x5aa7b0][i % 10]!;
  m.at(x, y, z, () => {
    m.box(w, h, d, 0, h / 2, 0, paint(c), 0.006);
    m.box(w * 0.7, 0.004, d * 0.9, 0, h - 0.0005, -0.004, matte(0xfff6e0), 0.001);
    m.label(w * 0.84, h * 0.96, 0, h / 2, d / 2 + 0.001, print(), b.art(`spine:${i % 10}`));
  }, 0, 0, tilt);
}
export function bookStack(m: Mesher, b: PropBuild, x: number, y: number, z: number, n: number, first = 0): number {
  let t = y;
  for (let i = 0; i < n; i++) {
    const h = 0.032 + ((first + i) % 3) * 0.008, c = [0xc8553d, 0x2a6f77, 0xe0a43a, 0x475a8c, 0xe8dcc3, 0xd97b93][(first + i) % 6]!;
    m.at(x, t, z, () => {
      m.box(0.24, h, 0.17, 0, h / 2, 0, paint(c), 0.005);
      m.box(0.232, h * 0.72, 0.165, 0.006, h / 2, -0.005, matte(0xfff6e0), 0.002);
    }, 0, (b.rng() - 0.5) * 0.6);
    t += h;
  }
  return t;
}

/** Row of products with a front label. */
export function productBox(m: Mesher, x: number, y: number, z: number, w: number, h: number, d: number, c: number, art: Region, ry = 0): void {
  m.at(x, y, z, () => { m.box(w, h, d, 0, h / 2, 0, paint(c), 0.006); m.label(w * 0.94, h * 0.94, 0, h / 2, d / 2 + 0.0012, print(), art); }, 0, ry);
}
export function tin(m: Mesher, b: PropBuild, x: number, y: number, z: number, i: number, r = 0.05, h = 0.075): void {
  m.cyl(r, h, x, y, z, metal(0xe5e8ea), 12, r, 0.005);
  m.wrap(r + 0.001, h - 0.014, x, y + 0.007, z, print(0, 0.35), b.art(`can:${i % 6}`), Math.PI * 2, -Math.PI, 12);
}
/** Plump food sack standing on y, front +Z. */
export function sack(m: Mesher, b: PropBuild, x: number, y: number, z: number, w: number, h: number, d: number, i: number, ry = 0, rx = 0, n = 4): void {
  const c = BRAND_COLORS[i % 6]!;
  m.at(x, y, z, () => {
    m.pillow(w, h * 0.93, d, 0, h * 0.465, 0, satin(c), 0.22, n);
    m.box(w * 0.94, h * 0.07, 0.014, 0, h * 0.955, 0, satin(shade(c, 0.85)), 0.005);
    m.label(w * 0.78, h * 0.72, 0, h * 0.47, d / 2 + 0.017 * (d / 0.3) + 0.006, print(0, 0.4), b.art(`bag:${i % 6}`));
  }, rx, ry);
}

/** Leafy clump from the current frame's origin. */
export function foliage(m: Mesher, b: PropBuild, n: number, len: number, width: number, colors: readonly number[], tilt: readonly [number, number] = [0.2, 1.1], bend = 0.9): void {
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + b.rng() * 0.5, up = tilt[0] + (tilt[1] - tilt[0]) * (1 - i / n), l = len * (0.75 + b.rng() * 0.4);
    m.at(0, 0, 0, () => m.leaf(l, width * (0.8 + b.rng() * 0.4), bend, satin(colors[i % colors.length]!), 0.25, 4), -up, a);
  }
}
export const GREENS = [0x4f9a5a, 0x6db36a, 0x3f8450, 0x85c274] as const;

export function flower(m: Mesher, x: number, y: number, z: number, c: number, r = 0.045, centre = 0xffd25e): void {
  for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; m.ball(r * 0.52, r * 0.3, r * 0.52, x + Math.cos(a) * r * 0.62, y, z + Math.sin(a) * r * 0.62, satin(c), 7, 5); }
  m.ball(r * 0.38, r * 0.34, r * 0.38, x, y + r * 0.12, z, matte(centre), 7, 5);
}
export function yarnBall(m: Mesher, x: number, y: number, z: number, r: number, c: number): void {
  m.ball(r, r, r, x, y + r, z, { ...plush(c), p: 'rope', d: 14 }, 12, 8);
  for (let i = 0; i < (r > 0.09 ? 4 : 2); i++) m.torus(r * 0.985, r * 0.055, x, y + r, z, fabric(shade(c, 1.15)), 14, 4, Math.PI * 2, i * 0.8, i * 1.3, 0.4);
}
export function lampShade(m: Mesher, x: number, y: number, z: number, r0: number, r1: number, h: number, c: number, e = 0.32): void {
  m.lathe([[r0, 0], [r1, h]], x, y, z, glow(c, e), 20);
  m.lathe([[r1 - 0.006, h], [r0 - 0.006, 0]], x, y, z, glow(0xffedc2, e * 1.5), 20);
  m.torus(r0, 0.007, x, y, z, fabric(shade(c, 0.8)), 20, 5); m.torus(r1, 0.006, x, y + h, z, fabric(shade(c, 0.8)), 20, 5);
  m.ball(0.045, 0.055, 0.045, x, y + h * 0.45, z, glow(0xfff2cf, 0.8), 8, 6);
}
export function panelDoor(m: Mesher, w: number, h: number, x: number, y: number, z: number, mat: Mat, inset: Mat): void {
  m.box(w, h, 0.022, x, y, z, mat, 0.006);
  m.box(w - 0.11, h - 0.11, 0.01, x, y, z + 0.009, inset, 0.004);
  const f = 0.012;
  m.box(w - 0.09, f, 0.012, x, y + h / 2 - 0.05, z + 0.011, mat, 0.003); m.box(w - 0.09, f, 0.012, x, y - h / 2 + 0.05, z + 0.011, mat, 0.003);
  m.box(f, h - 0.09, 0.012, x - w / 2 + 0.05, y, z + 0.011, mat, 0.003); m.box(f, h - 0.09, 0.012, x + w / 2 - 0.05, y, z + 0.011, mat, 0.003);
}
