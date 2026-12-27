import { DIM } from '@shared/maps/recipes.ts';
import { fabric, matte, metal, plush, satin, shade, wood } from '../kit/mats.ts';
import type { PropBuilder } from '../kit/propBuild.ts';
import { bookStack, foliage, GREENS } from './common.ts';
import { ceramic } from '../kit/mats.ts';

const piano: PropBuilder = (b) => {
  const s = DIM.piano, t = b.theme, m = b.body, w = wood(t.woodDark);
  m.box(s.w, s.h - 0.06, 0.32, 0, (s.h - 0.06) / 2, -s.d / 2 + 0.16, w, 0.02); m.box(s.w + 0.04, 0.05, 0.38, 0, s.h - 0.03, -s.d / 2 + 0.18, w, 0.014);
  m.box(s.w, 0.1, s.d - 0.02, 0, 0.62, 0.0, w, 0.016); for (const x of [-1, 1]) { m.box(0.07, 0.6, 0.08, x * (s.w / 2 - 0.05), 0.3, s.d / 2 - 0.07, w, 0.016); m.box(0.05, 0.14, 0.27, x * (s.w / 2 - 0.025), 0.72, s.d / 2 - 0.15, w, 0.014); }
  m.box(s.w - 0.12, 0.03, 0.2, 0, 0.685, s.d / 2 - 0.12, satin(0xfffaf0), 0.004);
  for (let i = 0; i < 27; i++) { m.box(0.0025, 0.004, 0.19, -s.w / 2 + 0.085 + i * 0.0512, 0.7005, s.d / 2 - 0.12, matte(0x8a7c70), 0.0008); if (![2, 6].includes(i % 7)) m.box(0.026, 0.024, 0.115, -s.w / 2 + 0.085 + i * 0.0512, 0.708, s.d / 2 - 0.16, satin(0x2a2622), 0.005); }
  m.box(s.w - 0.2, 0.012, 0.012, 0, 0.8, -s.d / 2 + 0.325, metal(t.metal), 0.003); m.box(0.5, 0.24, 0.012, 0, 0.93, -s.d / 2 + 0.36, wood(t.wood), 0.005);
  for (const [x, r] of [[-0.12, 0.04], [0.12, -0.03]] as const) m.at(x, 0.92, -s.d / 2 + 0.372, () => { m.box(0.2, 0.26, 0.004, 0, 0, 0, matte(0xfffdf4), 0.001); for (let i = 0; i < 5; i++) { m.box(0.16, 0.003, 0.002, 0, 0.09 - i * 0.045, 0.003, matte(0x7a6a60), 0.0005); m.ball(0.009, 0.007, 0.002, -0.06 + i * 0.03, 0.085 - i * 0.042, 0.004, matte(0x2a2622), 6, 4); } }, 0, 0, r);
  m.at(-0.5, s.h - 0.005, -0.1, () => { m.lathe([[0, 0], [0.05, 0], [0.07, 0.07], [0.03, 0.15], [0.045, 0.18]], 0, 0, 0, ceramic(t.accent2), 14, { soft: true }); m.at(0, 0.17, 0, () => foliage(m, b, 11, 0.24, 0.06, GREENS, [0.3, 1.3], 0.9)); }); bookStack(m, b, 0.45, s.h - 0.005, -0.1, 3, 2);
  for (const x of [-0.06, 0.06]) m.box(0.03, 0.015, 0.09, x, 0.06, -0.02, metal(t.metal), 0.005);
};

const teepee: PropBuilder = (b) => {
  const s = DIM.teepee, t = b.theme, m = b.body, r = s.w / 2, H = 1.85, cloth = fabric(t.cream), trim = fabric(b.variant === 'store' ? t.accent2 : t.accent), top = 0.07;
  const P = [[-r, -r], [r, -r], [r, r], [-r, r]] as const;
  for (const [x, z] of P) m.tube([[x, 0, z], [x * 0.05, H - 0.12, z * 0.05], [-x * 0.16, H + 0.26, -z * 0.16]], 0.019, wood(t.wood), 0.015, 7);
  // Each side is a leaning cloth triangle, drawn double sided in strips so stripes can follow it.
  const side = (x0: number, z0: number, x1: number, z1: number, open: boolean) => {
    const n = 7;
    for (let i = 0; i < n; i++) {
      const f = (k: number) => 1 - (1 - top) * k, k0 = i / n, k1 = (i + 1) / n, y0 = 0.02 + k0 * (H - 0.18), y1 = 0.02 + k1 * (H - 0.18), mat = i === 0 || i === n - 1 ? trim : i === 3 ? fabric(t.accent3) : cloth;
      const quad = (a: number, c: number, a1: number, c1: number) => m.sheet([[x0 + (x1 - x0) * a, y0, z0 + (z1 - z0) * a], [x0 + (x1 - x0) * c, y0, z0 + (z1 - z0) * c], [x0 + (x1 - x0) * c1, y1, z0 + (z1 - z0) * c1], [x0 + (x1 - x0) * a1, y1, z0 + (z1 - z0) * a1]].map(([x, y, z], j) => { const q = f(j < 2 ? k0 : k1); return [x! * q, y!, z! * q] as const; }) as never, mat);
      if (!open) quad(0, 1, 0, 1);
      else { const g0 = Math.max(0, 0.36 * (1 - k0 * 1.5)), g1 = Math.max(0, 0.36 * (1 - k1 * 1.5)); quad(0, 0.5 - g0, 0, 0.5 - g1); quad(0.5 + g0, 1, 0.5 + g1, 1); }
    }
  };
  side(r, -r, -r, -r, false); side(-r, -r, -r, r, false); side(r, r, r, -r, false); side(-r, r, r, r, true);
  m.pillow(s.w - 0.2, 0.09, s.w - 0.2, 0, 0.05, 0, plush(b.variant === 'store' ? t.accent3 : t.accent2), 0.15, 4);
  m.at(-0.3, 0.21, -0.32, () => m.pillow(0.34, 0.34, 0.13, 0, 0, 0, fabric(t.accent3), 0.5, 4), -0.4, 0.3); m.at(0.25, 0.2, -0.35, () => m.pillow(0.3, 0.3, 0.12, 0, 0, 0, fabric(t.accent), 0.5, 4), -0.4, -0.3);
  m.torus(0.07, 0.016, 0, H - 0.13, 0, trim, 12, 5);
  for (let i = 0; i < 7; i++) { const k = (i + 0.5) / 7; m.ball(0.02, 0.024, 0.02, (k - 0.5) * 1.1, 0.72 - Math.sin(k * Math.PI) * 0.12, r * 0.64 + 0.03, { c: 0xffd58a, r: 0.6, me: 0, e: 0.7, d: 1 }, 7, 5); }
};

const beanBag: PropBuilder = (b) => {
  const s = DIM.bean_bag, t = b.theme, c = b.variant === 'pink' ? t.accent : t.accent2, m = b.body;
  // One closed teardrop, seams running up to a gathered knot.
  const squash = (s.h + 0.05) / 0.655; // keep a cat standing on the collider out of the cushion
  const prof = [[0, 0], [0.8, 0], [0.96, 0.05], [1.04, 0.14], [1.02, 0.24], [0.88, 0.36], [0.64, 0.47], [0.4, 0.55], [0.2, 0.61], [0.1, 0.65], [0, 0.655]] as const;
  m.lathe(prof.map(([r, y]) => [r * s.r, y * squash] as const), 0, 0, 0, fabric(c), 24, { soft: true });
  m.torus(0.05, 0.014, 0, 0.632 * squash, 0, fabric(shade(c, 0.8)), 12, 5);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283 + 0.5; m.tube(prof.slice(2, 9).map(([r, y]) => [Math.cos(a) * r * s.r, y * squash, Math.sin(a) * r * s.r] as const), 0.006, fabric(shade(c, 1.25)), 0.006, 4); }
};

const catBed: PropBuilder = (b) => {
  const t = b.theme, m = b.body, c = b.variant === 'teal' ? t.accent2 : b.variant === 'pink' ? 0xf49ab0 : t.plushAlt;
  m.torus(0.31, 0.085, 0, 0.075, 0, plush(c), 26, 9); m.cyl(0.29, 0.045, 0, 0.002, 0, plush(shade(c, 1.45)), 22, 0.29, 0.015);
  for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; m.torus(0.088, 0.005, Math.sin(a) * 0.31, 0.075, Math.cos(a) * 0.31, plush(shade(c, 0.85)), 10, 4, Math.PI, 0, a + Math.PI / 2, Math.PI / 2); }
};

export const EXTRAS: Record<string, PropBuilder> = { piano, teepee, bean_bag: beanBag, cat_bed: catBed };
