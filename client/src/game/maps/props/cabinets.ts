import { DIM, parseSize } from '@shared/maps/recipes.ts';
import { card, ceramic, fabric, glow, marble, matte, metal, paint, pattern, print, satin, shade, wood, type Mat } from '../kit/mats.ts';
import type { Mesher } from '../kit/mesher.ts';
import type { PropBuild, PropBuilder } from '../kit/propBuild.ts';
import { bar, book, bookStack, crumbs, foliage, GREENS, knob, mug, panelDoor, plate, puddle, tin, yarnBall } from './common.ts';

const tvCabinet: PropBuilder = (b) => {
  const s = DIM.tv_cabinet, m = b.body, t = b.theme;
  for (const x of [-1, 1]) for (const z of [-1, 1]) m.cyl(0.02, 0.1, x * (s.w / 2 - 0.12), 0, z * (s.d / 2 - 0.08), wood(t.woodDark), 8, 0.03);
  m.box(s.w, 0.035, s.d, 0, s.h - 0.0175, 0, wood(t.wood), 0.012); m.box(s.w, 0.035, s.d, 0, 0.115, 0, wood(t.wood), 0.012);
  for (const x of [-1, 1]) m.box(0.035, s.h - 0.1, s.d, x * (s.w / 2 - 0.0175), 0.1 + (s.h - 0.1) / 2, 0, wood(t.wood), 0.012);
  m.box(s.w - 0.04, s.h - 0.14, 0.02, 0, 0.3, -s.d / 2 + 0.02, wood(t.woodDark), 0.003);
  for (const x of [-0.38, 0.38]) m.box(0.025, s.h - 0.14, s.d - 0.03, x, 0.3, 0, wood(t.wood), 0.004);
  for (const x of [-1, 1]) { m.box(0.72, s.h - 0.16, 0.02, x * 0.76, 0.3, s.d / 2 - 0.012, pattern(t.woodLight, 'fluted', 2, 0.6), 0.005); knob(m, x * 0.46, 0.32, s.d / 2 + 0.01, t.metal); }
  m.box(0.34, 0.07, 0.24, -0.12, 0.17, 0.04, satin(0xf4f1ea), 0.015); m.box(0.12, 0.006, 0.01, -0.14, 0.175, 0.162, glow(0x7be0ff, 0.6), 0.002);
  bookStack(m, b, 0.2, 0.133, 0.04, 3, 4);
  m.at(0.98, s.h, 0, () => { m.cyl(0.055, 0.1, 0, 0, 0, ceramic(t.accent3), 14, 0.075); m.at(0, 0.09, 0, () => foliage(m, b, 12, 0.24, 0.07, GREENS)); });
};

const tv: PropBuilder = (b) => {
  const s = DIM.tv, m = b.body;
  m.box(0.5, 0.02, 0.24, 0, 0.012, 0.02, satin(0x2b2e36), 0.008); m.box(0.09, 0.1, 0.05, 0, 0.06, 0, satin(0x2b2e36), 0.01);
  m.box(s.w, s.h - 0.09, 0.055, 0, 0.09 + (s.h - 0.09) / 2, 0, satin(0x2b2e36), 0.02);
  m.box(s.w - 0.06, s.h - 0.15, 0.006, 0, 0.535, 0.028, { c: 0x141a26, r: 0.08, me: 0, e: 0, d: 1 }, 0.002);
  m.ball(0.007, 0.007, 0.004, 0.7, 0.112, 0.029, glow(0xff5a4a, 0.8), 6, 4);
  b.debris([0, 0.535, 0.036], (d) => { d.label(s.w - 0.07, s.h - 0.16, 0, 0, 0, print(0.98), b.art('tv')); }, { delay: 0, time: 0.25 });
};

const bookshelf: PropBuilder = (b) => {
  const s = DIM.bookshelf, m = b.body, t = b.theme, w = wood(t.woodDark), seed = b.def.id.endsWith('2') ? 5 : 0;
  for (const x of [-1, 1]) m.box(0.045, s.h, s.d, x * (s.w / 2 - 0.0225), s.h / 2, 0, w, 0.01);
  m.box(s.w - 0.05, s.h - 0.06, 0.02, 0, s.h / 2, -s.d / 2 + 0.02, paint(shade(t.accent2, 0.95)), 0.003);
  m.box(s.w + 0.05, 0.05, s.d + 0.03, 0, s.h - 0.025, 0, w, 0.016); m.box(s.w, 0.09, s.d - 0.02, 0, 0.045, 0, w, 0.01);
  const levels = 5, gap = (s.h - 0.16) / levels;
  for (let l = 0; l < levels; l++) {
    const y = 0.1 + l * gap;
    m.box(s.w - 0.08, 0.032, s.d - 0.03, 0, y, 0.005, wood(t.wood), 0.006);
    let x = -s.w / 2 + 0.07;
    const top = y + 0.016, special = (l * 2 + seed) % 5;
    while (x < s.w / 2 - 0.1) {
      if (special < 4 && Math.abs(x - (special * 0.28 - 0.42)) < 0.035) {
        // A decorative break in the row of books.
        const c = x + 0.12;
        if (special === 0) m.at(c, top, 0.04, () => { m.cyl(0.05, 0.08, 0, 0, 0, ceramic(t.accent), 12, 0.062); m.at(0, 0.07, 0, () => foliage(m, b, 10, 0.2, 0.06, GREENS, [0.1, 1], 1.4)); });
        else if (special === 1) { m.ball(0.055, 0.055, 0.05, c, top + 0.05, 0.05, ceramic(t.accent3), 12, 8); m.ball(0.042, 0.04, 0.04, c, top + 0.125, 0.05, ceramic(t.accent3), 12, 8); for (const e of [-1, 1]) m.lathe([[0.016, 0], [0, 0.03]], c + e * 0.024, top + 0.15, 0.05, ceramic(t.accent3), 6); }
        else if (special === 2) { m.box(0.18, 0.2, 0.02, c, top + 0.1, 0.04, wood(t.woodLight), 0.006); m.label(0.145, 0.165, c, top + 0.1, 0.0515, print(), b.art(`art:${l}`)); }
        else bookStack(m, b, c, top, 0.02, 4, l);
        x += 0.27; continue;
      }
      const bw = 0.028 + b.rng() * 0.026, bh = gap * (0.62 + b.rng() * 0.24), tilt = b.rng() > 0.92 ? -0.13 : 0;
      book(b.detail, b, x + bw / 2, top, 0.03, bw, bh, 0.2 + b.rng() * 0.05, Math.floor(b.rng() * 10), tilt);
      x += bw + 0.002 + (tilt ? 0.03 : 0);
    }
  }
  m.at(-0.3, s.h, 0, () => { m.box(0.42, 0.2, 0.28, 0, 0.1, 0, { ...matte(t.woodLight), p: 'wicker', d: 5 }, 0.03); m.box(0.44, 0.03, 0.3, 0, 0.2, 0, fabric(t.cream), 0.012); });
};

const cubeShelf: PropBuilder = (b) => {
  const s = DIM.cube_shelf, m = b.body, g = b.detail, t = b.theme, w = paint(t.trim), inner = [t.accent, t.accent2, t.accent3];
  s.h.forEach((h, i) => {
    const x = (i - 1) * s.col, n = i + 1, ch = h / n;
    for (let k = 0; k < n; k++) {
      const y = k * ch, e = 0.026;
      m.box(s.col - 0.004, e, s.d, x, y + ch - e / 2, 0, wood(t.woodLight), 0.006); if (k === 0) m.box(s.col - 0.004, e, s.d, x, e / 2, 0, w, 0.006);
      for (const q of [-1, 1]) m.box(e, ch - e, s.d, x + q * (s.col / 2 - e / 2 - 0.002), y + (ch - e) / 2, 0, w, 0.006);
      m.box(s.col - 0.05, ch - 0.04, 0.02, x, y + ch / 2, -s.d / 2 + 0.03, paint(inner[(i + k) % 3]!), 0.003);
      const c = (i * 2 + k) % 4, fy = y + e;
      if (c === 0) { g.box(0.34, 0.25, 0.32, x, fy + 0.125, 0.02, { ...matte(t.woodLight), p: 'wicker', d: 5 }, 0.03); g.box(0.12, 0.03, 0.01, x, fy + 0.18, 0.186, fabric(t.woodDark), 0.004); }
      else if (c === 1) for (let j = 0; j < 7; j++) book(g, b, x - 0.15 + j * 0.044, fy, 0.05, 0.04, 0.24 + b.rng() * 0.07, 0.2, j + i);
      else if (c === 2) { yarnBall(g, x - 0.08, fy, 0.05, 0.075, t.accent); yarnBall(g, x + 0.09, fy, 0.08, 0.06, t.accent3); yarnBall(g, x + 0.03, fy + 0.1, 0.0, 0.055, t.accent2); }
      else { g.ball(0.09, 0.08, 0.08, x, fy + 0.08, 0.05, fabric(t.plushAlt), 12, 8); g.ball(0.065, 0.06, 0.06, x, fy + 0.19, 0.06, fabric(t.plushAlt), 12, 8); for (const q of [-1, 1]) g.ball(0.022, 0.022, 0.014, x + q * 0.05, fy + 0.24, 0.05, fabric(t.cream), 8, 5); }
    }
    m.pillow(s.col - 0.05, 0.05, s.d - 0.05, x, h - 0.018, 0, fabric(inner[i]!), 0.1, 3);
  });
};

const fireplace: PropBuilder = (b) => {
  const s = DIM.fireplace, m = b.body, t = b.theme, brick = pattern(0xf3e7d6, 'tiles', 1.4, 0.8);
  m.box(s.w + 0.1, 0.06, s.d + 0.02, 0, 0.03, 0, marble(0xe9dccb), 0.015);
  for (const x of [-1, 1]) m.box(0.42, s.h - 0.16, s.d - 0.1, x * (s.w / 2 - 0.24), 0.06 + (s.h - 0.16) / 2, -0.04, brick, 0.015);
  m.box(0.94, 0.24, s.d - 0.1, 0, s.h - 0.22, -0.04, brick, 0.01); m.box(1.0, s.h - 0.3, 0.05, 0, 0.45, -s.d / 2 + 0.04, matte(0x3a2622), 0.004);
  m.box(0.94, 0.03, s.d - 0.1, 0, 0.07, -0.04, matte(0x4a3029), 0.004);
  m.box(s.w + 0.06, 0.075, s.d, 0, s.h - 0.0375, 0, wood(t.woodDark), 0.018); m.box(s.w - 0.06, 0.06, s.d - 0.06, 0, s.h - 0.1, 0, wood(t.wood), 0.012);
  for (const [x, z, r, a] of [[-0.1, 0, 0.055, 0.2], [0.12, 0.03, 0.05, -0.25], [0, 0.0, 0.05, 0.9]] as const) m.at(x, a === 0.9 ? 0.215 : 0.14, z - 0.03, () => { m.at(0, -0.22, 0, () => m.cyl(r, 0.44, 0, 0, 0, wood(0x7a4a30), 10)); }, 0, a, Math.PI / 2);
  // Flames as layered emissive tongues.
  for (const [x, h, w, c, e, z] of [[-0.16, 0.24, 0.1, 0xff6a2a, 0.55, -0.05], [0.02, 0.36, 0.13, 0xff7b2e, 0.6, -0.06], [0.19, 0.22, 0.1, 0xff6a2a, 0.55, -0.04], [-0.07, 0.24, 0.07, 0xffc04a, 0.8, -0.01], [0.1, 0.2, 0.07, 0xffc04a, 0.8, 0.0], [0.02, 0.15, 0.05, 0xfff0a8, 0.95, 0.03]] as const)
    m.lathe([[0, 0], [w * 0.75, h * 0.14], [w, h * 0.3], [w * 0.62, h * 0.62], [w * 0.2, h * 0.88], [0, h]], x, 0.18, z, glow(c, e), 9, { soft: true, sz: 0.5 });
  const g = metal(0x4b4642);
  m.box(0.96, 0.03, 0.02, 0, 0.34, s.d / 2 - 0.06, g, 0.005); m.box(0.96, 0.03, 0.02, 0, 0.09, s.d / 2 - 0.06, g, 0.005);
  for (let i = 0; i < 9; i++) m.box(0.012, 0.26, 0.012, -0.44 + i * 0.11, 0.21, s.d / 2 - 0.06, g, 0.003);
  m.at(0.0, s.h, -0.02, () => { for (let i = 0; i < 3; i++) { m.cyl(0.028, 0.1 + i * 0.045, i * 0.08 - 0.1, 0, 0, matte(0xfff4dc), 10); m.ball(0.01, 0.02, 0.01, i * 0.08 - 0.1, 0.12 + i * 0.045, 0, glow(0xffc04a, 0.9), 6, 5); } });
};

/** Pair of doors where the first swings open when disturbed. */
function doors(b: PropBuild, n: number, w: number, h: number, y: number, z: number, mat: Mat, inset: Mat, open: number, handle = true): void {
  const cw = w / n;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + cw * (i + 0.5), left = i % 2 === 0;
    const draw = (m: Mesher, cx: number) => { panelDoor(m, cw - 0.012, h, cx, 0, 0, mat, inset); if (handle) bar(m, cx + (left ? 1 : -1) * (cw / 2 - 0.045), 0.06, 0.012, 0.11, b.theme.metal, true); };
    if (i === open || i === open + 1) {
      const px = left ? x - cw / 2 : x + cw / 2;
      b.part([px, y, z], { to: { r: [0, left ? -1.9 : 1.5, 0] }, time: 0.5 }, (p) => draw(p, left ? cw / 2 : -cw / 2));
    } else b.body.at(0, y, z, () => draw(b.body, x));
  }
  if (b.interactive) b.body.box(cw * 2 - 0.02, h - 0.02, 0.01, -w / 2 + cw * (open + 1), y, z - 0.03, matte(0x3b2a24), 0.002);
}

const shoeCabinet: PropBuilder = (b) => {
  const s = DIM.shoe_cabinet, m = b.body, t = b.theme, locker = b.variant === 'locker';
  const c = locker ? satin(0x5f87a0) : paint(t.trim);
  m.box(s.w - 0.05, 0.07, s.d - 0.06, 0, 0.035, 0, locker ? satin(0x39505f) : wood(t.woodDark), 0.008); m.box(s.w - 0.01, s.h - 0.1, s.d - 0.05, 0, 0.07 + (s.h - 0.1) / 2, -0.02, c, 0.012);
  m.box(s.w + 0.02, 0.035, s.d, 0, s.h - 0.0175, 0, locker ? satin(0x39505f) : wood(t.wood), 0.01);
  doors(b, 2, s.w - 0.06, s.h - 0.17, 0.46, s.d / 2 - 0.028, c, locker ? satin(0x7ba3ba) : { ...paint(t.accent2), p: 'panel', d: 2 }, 0);
  if (locker) { m.box(0.34, 0.17, 0.2, -0.35, s.h + 0.085, 0, satin(0xe4483b), 0.02); m.tube([[-0.45, s.h + 0.17, 0], [-0.45, s.h + 0.23, 0], [-0.25, s.h + 0.23, 0], [-0.25, s.h + 0.17, 0]], 0.01, satin(0x2b2e36)); }
  else { m.lathe([[0, 0], [0.08, 0], [0.11, 0.03], [0.1, 0.03], [0.07, 0.008], [0, 0.008]], -0.38, s.h, 0.02, ceramic(t.accent3), 16); m.torus(0.025, 0.004, -0.38, s.h + 0.014, 0.02, metal(t.metal), 12, 5); m.at(0.36, s.h, -0.02, () => { m.cyl(0.05, 0.09, 0, 0, 0, ceramic(t.accent), 12, 0.065); m.at(0, 0.08, 0, () => foliage(m, b, 11, 0.22, 0.06, GREENS)); }); }
  b.debris([0, 0, s.d / 2 + 0.3], (d) => {
    if (locker) { [0xe4483b, 0xffcf4a, 0x49b3a5].forEach((k, i) => d.at(i * 0.24 - 0.2, 0.02, (i % 2) * 0.12, () => { d.tube([[-0.1, 0, 0], [0.03, 0, 0]], 0.017, satin(k)); d.tube([[0.03, 0, 0], [0.14, 0, 0]], 0.008, metal(0xd5dadd)); }, 0, i * 1.2)); d.torus(0.09, 0.013, 0.42, 0.013, 0.06, satin(0xffcf4a), 18, 6); return; }
    // Tumbled shoes.
    [t.accent, t.accent, t.accent3, t.accent2].forEach((k, i) => d.at(i * 0.25 - 0.38, i === 1 ? 0.06 : 0, ((i * 5) % 3) * 0.1, () => {
      d.pillow(0.1, 0.075, 0.25, 0, 0.05, 0, fabric(k), 0.2, 4); d.box(0.1, 0.022, 0.26, 0, 0.011, 0, matte(0xfffaf0), 0.01); d.ball(0.043, 0.036, 0.05, 0, 0.082, -0.07, fabric(shade(k, 0.8)), 8, 6); for (const q of [0, 0.03]) d.box(0.05, 0.006, 0.009, 0, 0.092, 0.03 + q, matte(0xfffaf0), 0.002);
    }, 0, i * 1.4 + 0.3, i === 1 ? 1.5 : 0));
  });
};

const kitchenCounter: PropBuilder = (b) => {
  const s = DIM.kitchen_counter, m = b.body, t = b.theme;
  m.box(s.w, 0.09, s.d - 0.1, 0, 0.045, -0.03, satin(0x4a3b36), 0.005); m.box(s.w, s.h - 0.14, s.d - 0.05, 0, 0.09 + (s.h - 0.14) / 2, -0.02, paint(t.accent2), 0.008);
  m.box(s.w + 0.02, 0.045, s.d + 0.01, 0, s.h - 0.0225, 0, wood(t.woodLight), 0.014);
  for (let i = 0; i < 4; i++) { const x = -0.9 + i * 0.6; m.box(0.58, 0.14, 0.02, x, s.h - 0.135, s.d / 2 - 0.036, paint(t.accent2), 0.006); bar(m, x, s.h - 0.135, s.d / 2 - 0.026, 0.14, t.metal); }
  doors(b, 4, s.w - 0.02, 0.56, 0.39, s.d / 2 - 0.036, paint(t.accent2), paint(shade(t.accent2, 1.12)), 1);
  // Hob with a pot, and a sink.
  m.box(0.5, 0.01, 0.42, 0.72, s.h + 0.003, 0, { c: 0x23262c, r: 0.12, me: 0.1, e: 0, d: 1 }, 0.003);
  for (const [x, z] of [[0.6, 0.09], [0.86, -0.08]] as const) m.torus(0.075, 0.004, x, s.h + 0.01, z, glow(0xff7b4a, 0.25), 18, 5);
  m.at(0.86, s.h + 0.012, -0.08, () => { m.lathe([[0, 0], [0.09, 0], [0.1, 0.02], [0.1, 0.11], [0.104, 0.115], [0.02, 0.145], [0, 0.146]], 0, 0, 0, ceramic(t.accent), 18); m.ball(0.016, 0.014, 0.016, 0, 0.155, 0, wood(t.woodDark), 8, 5); for (const q of [-1, 1]) m.torus(0.026, 0.007, q * 0.1, 0.08, 0, ceramic(t.accent), 8, 5, Math.PI, 0, q > 0 ? 0 : Math.PI); });
  m.box(0.5, 0.012, 0.36, 0.0, s.h + 0.001, 0.02, metal(0xdfe4e6), 0.005); m.box(0.42, 0.006, 0.28, 0.0, s.h + 0.006, 0.02, matte(0x8d979c), 0.002); m.tube([[0, s.h, -0.2], [0, s.h + 0.26, -0.2], [0, s.h + 0.28, -0.12], [0, s.h + 0.22, -0.05]], 0.013, metal(t.metal), 0.012, 8);
  for (let i = 0; i < 3; i++) { m.cyl(0.055, 0.12 + i * 0.03, -0.55 - i * 0.13, s.h, -0.18, ceramic([t.cream, t.accent3, t.accent][i]!), 14); m.cyl(0.05, 0.022, -0.55 - i * 0.13, s.h + 0.12 + i * 0.03, -0.18, wood(t.wood), 14); }
  b.debris([-0.3, 0, s.d / 2 + 0.34], (d) => {
    d.at(-0.2, 0.09, 0, () => { d.lathe([[0, 0], [0.12, 0], [0.13, 0.02], [0.13, 0.1], [0.124, 0.1], [0.12, 0.02], [0, 0.015]], 0, -0.05, 0, ceramic(t.accent3), 18); d.tube([[0.13, 0.04, 0], [0.34, 0.05, 0]], 0.013, wood(t.woodDark)); }, 1.3, 0.4);
    d.lathe([[0, 0], [0.11, 0.0], [0.12, 0.016], [0.03, 0.04], [0, 0.042]], 0.2, 0.004, 0.12, metal(0xd9dee0), 18); d.at(0.42, 0.02, -0.02, () => { d.tube([[-0.14, 0, 0], [0.06, 0, 0]], 0.009, wood(t.wood)); d.ball(0.032, 0.012, 0.045, 0.09, 0, 0, wood(t.wood), 8, 5); }, 0, 0.7);
  });
};

const fridge: PropBuilder = (b) => {
  const s = DIM.fridge, m = b.body, t = b.theme;
  if (b.variant === 'cooler') {
    m.box(s.w, 0.14, s.d, 0, 0.07, 0, satin(t.accent2), 0.015); m.box(s.w, 0.26, s.d, 0, s.h - 0.13, 0, satin(t.accent2), 0.02); m.label(0.66, 0.15, 0, s.h - 0.13, s.d / 2 + 0.002, print(0.45), b.art('sign:鮮食|2d9cc4|ffffff'));
    for (const x of [-1, 1]) m.box(0.05, s.h - 0.38, s.d, x * (s.w / 2 - 0.025), s.h / 2 - 0.05, 0, satin(0xf5fafc), 0.008); m.box(s.w - 0.08, s.h - 0.38, 0.03, 0, s.h / 2 - 0.05, -s.d / 2 + 0.03, glow(0xe4f8ff, 0.3), 0.004);
    for (let l = 0; l < 4; l++) { const y = 0.16 + l * 0.35; m.box(s.w - 0.1, 0.016, s.d - 0.12, 0, y, -0.01, metal(0xdfe6ea), 0.003); for (let i = 0; i < 5; i++) for (const z of [0.16, 0.02]) if (l % 2) tin(m, b, -0.28 + i * 0.14, y + 0.008, z, i + l, 0.055, 0.16); else { m.at(-0.27 + i * 0.135, y + 0.008, z, () => { m.box(0.11, 0.19, 0.08, 0, 0.095, 0, satin([t.accent, t.accent3, 0x79b04a][(i + l) % 3]!), 0.012); m.label(0.08, 0.112, 0, 0.09, 0.0415, print(), b.art(`snack:${(i + l) % 6}`)); }); } }
    b.part([-s.w / 2 + 0.03, 0.86, s.d / 2 - 0.005], { to: { r: [0, -1.5, 0] }, time: 0.5 }, (p) => { const w = s.w - 0.06, h = 1.42; for (const x of [0.02, w - 0.02]) p.box(0.04, h, 0.03, x, 0, 0, satin(t.accent2), 0.006); for (const y of [-1, 1]) p.box(w, 0.04, 0.03, w / 2, y * (h / 2 - 0.02), 0, satin(t.accent2), 0.006); bar(p, w - 0.02, 0, 0.015, 0.4, 0xffffff, true); });
    b.debris([0.1, 0, s.d / 2 + 0.3], (d) => { for (let i = 0; i < 5; i++) d.at(i * 0.17 - 0.3, 0.056, ((i * 7) % 3) * 0.11, () => tin(d, b, 0, -0.08, 0, i, 0.055, 0.16), 1.57, i * 1.3); puddle(d, 0, 0.004, 0.1, 0.17, 0xffe8c4); }); return;
  }
  const retro = b.variant === 'retro', c = satin(retro ? 0x9fd4c2 : 0xfff3dd);
  for (const x of [-1, 1]) m.cyl(0.03, 0.05, x * 0.3, 0, 0.25, metal(0x7b6a5a), 8);
  m.box(s.w, s.h - 0.04, s.d - 0.09, 0, 0.04 + (s.h - 0.04) / 2, -0.045, c, 0.05);
  m.box(s.w, 1.16, 0.085, 0, 0.64, s.d / 2 - 0.05, c, 0.035); m.box(s.w, 0.58, 0.085, 0, 1.535, s.d / 2 - 0.05, c, 0.035);
  m.box(s.w - 0.02, 0.012, 0.05, 0, 1.232, s.d / 2 - 0.04, metal(t.metal), 0.003);
  bar(m, -0.32, 1.0, s.d / 2 - 0.008, 0.3, t.metal, true); bar(m, -0.32, 1.42, s.d / 2 - 0.008, 0.2, t.metal, true);
  for (const [x, y, k, r] of [[0.1, 1.5, 'art:0', 0.08], [0.24, 1.02, 'art:3', -0.06], [0.02, 0.92, 'art:1', 0.05]] as const) m.label(0.14, 0.18, x, y, s.d / 2 - 0.006, print(), b.art(k), 0, 0, r);
  for (const [x, y, k] of [[0.1, 1.585, t.accent], [0.24, 1.1, t.accent2], [0.02, 1.0, t.accent3], [0.3, 1.66, t.accent3]] as const) m.ball(0.016, 0.016, 0.01, x, y, s.d / 2 - 0.004, satin(k), 8, 5);
  m.box(0.4, 0.16, 0.3, 0.05, s.h + 0.08, -0.05, { ...matte(t.woodLight), p: 'wicker', d: 5 }, 0.03);
};

const counter: PropBuilder = (b) => {
  const [w] = parseSize(b.variant, [2.4]) as [number], s = DIM.counter, m = b.body, t = b.theme;
  m.box(w, 0.1, s.d - 0.08, 0, 0.05, 0, metal(t.metal), 0.008); m.box(w, s.h - 0.15, s.d - 0.04, 0, 0.1 + (s.h - 0.15) / 2, 0, paint(t.accent2), 0.008);
  m.box(w + 0.01, 0.055, s.d + 0.03, 0, s.h - 0.0275, 0, marble(0xfbf5ee), 0.016); m.box(w, 0.02, s.d - 0.02, 0, s.h - 0.065, 0, metal(t.metal), 0.004);
  // Fluted front toward the guests, drawers toward the staff.
  m.box(w - 0.04, 0.68, 0.03, 0, 0.52, s.d / 2 - 0.015, pattern(t.accent2, 'fluted', 1.1, 0.45), 0.006);
  for (const y of [0.17, 0.87]) m.box(w - 0.02, 0.022, 0.045, 0, y, s.d / 2 - 0.012, metal(t.metal), 0.006);
  const n = Math.round(w / 0.8), cw = w / n;
  for (let i = 0; i < n; i++) for (const [y, h] of [[0.78, 0.2], [0.4, 0.5]] as const) m.at(-w / 2 + cw * (i + 0.5), y, -s.d / 2 + 0.012, () => { m.box(cw - 0.03, h, 0.02, 0, 0, 0, wood(t.wood), 0.006); bar(m, 0, h / 2 - 0.05, 0.01, 0.16, t.metal); }, 0, Math.PI);
  if (!b.interactive) return;
  // Two drawers pop open: one on each side, so both sides can see it.
  for (const z of [1, -1]) b.part([0.5 * z, 0.74, z * (s.d / 2 - 0.14)], { to: { p: [0, 0, z * 0.26] }, time: 0.35 }, (p) => p.at(0, 0, 0, () => {
    p.box(0.62, 0.18, 0.022, 0, 0, 0.158, wood(t.woodLight), 0.007); bar(p, 0, 0, 0.17, 0.18, t.metal); p.box(0.56, 0.02, 0.28, 0, -0.07, 0, wood(t.wood), 0.003); for (const q of [-1, 1]) p.box(0.016, 0.13, 0.28, q * 0.28, -0.01, 0, wood(t.wood), 0.003);
    for (let i = 0; i < 4; i++) p.box(0.03, 0.012, 0.2, -0.18 + i * 0.12, -0.045, 0, metal(0xe3e6e8), 0.004);
  }, 0, z > 0 ? 0 : Math.PI));
  for (const z of [1, -1]) b.debris([0.5 * z, 0, z * (s.d / 2 + 0.3)], (d) => { for (let i = 0; i < 6; i++) d.at(i * 0.13 - 0.35, 0.006, ((i * 5) % 3) * 0.09 - 0.05, () => { d.box(0.014, 0.005, 0.13, 0, 0, 0, metal(0xe8ecee), 0.002); d.ball(0.018, 0.005, 0.026, 0, 0.002, 0.08, metal(0xe8ecee), 8, 4); }, 0, i * 1.1); d.box(0.24, 0.01, 0.2, 0.2, 0.006, -0.1, fabric(t.accent), 0.003); });
};

const backBar: PropBuilder = (b) => {
  const s = DIM.back_bar, m = b.body, t = b.theme;
  m.box(s.w - 0.04, 0.08, s.d - 0.06, 0, 0.04, 0, satin(0x3d2a22), 0.005); m.box(s.w, s.h - 0.12, s.d - 0.05, 0, 0.08 + (s.h - 0.12) / 2, -0.02, wood(t.woodDark), 0.01); m.box(s.w + 0.02, 0.045, s.d, 0, s.h - 0.0225, 0, marble(0xfbf5ee), 0.012);
  doors(b, 4, s.w - 0.05, s.h - 0.2, 0.49, s.d / 2 - 0.032, wood(t.wood), wood(t.woodLight), 1);
  const beans = (x: number) => { const m = b.detail; m.lathe([[0, 0], [0.07, 0], [0.075, 0.01], [0.075, 0.17], [0.05, 0.2]], x, s.h, -0.08, satin(0x7d4a2c), 14); m.cyl(0.055, 0.03, x, s.h + 0.2, -0.08, wood(t.woodLight), 12); m.wrap(0.0765, 0.09, x, s.h + 0.05, -0.08, print(), b.art('latte'), 1.5, -0.75, 6); };
  if (b.def.id.endsWith('1')) { for (let i = 0; i < 5; i++) beans(-1.0 + i * 0.18); for (let i = 0; i < 9; i++) mug(b.detail, 0.1 + (i % 5) * 0.12, s.h + (i > 4 ? 0.088 : 0), i > 4 ? -0.1 : -0.06, [t.cream, t.accent, t.accent3][i % 3]!, undefined, 1); m.at(0.92, s.h, -0.05, () => { m.box(0.22, 0.03, 0.26, 0, 0.015, 0, satin(0x2f333a), 0.008); m.box(0.18, 0.3, 0.16, 0, 0.18, -0.03, satin(t.accent), 0.03); m.lathe([[0.03, 0], [0.09, 0.12], [0.09, 0.15], [0, 0.15]], 0, 0.33, -0.03, satin(0xead8c0), 14); }); }
  else { m.at(-0.85, s.h, -0.05, () => { for (let i = 0; i < 7; i++) plate(m, 0, i * 0.014, 0, 0.12, 0xfffaf2); }); beans(-0.5); beans(-0.32); m.at(0.85, s.h, -0.06, () => { m.cyl(0.06, 0.1, 0, 0, 0, ceramic(t.accent), 12, 0.08); m.at(0, 0.09, 0, () => foliage(m, b, 14, 0.26, 0.07, GREENS)); }); }
  b.debris([-0.1, 0, s.d / 2 + 0.3], (d) => {
    const bean = satin(0x5a3018); for (let i = 0; i < 46; i++) { const a = b.rng() * 6.28, r = 0.42 * Math.sqrt(b.rng()); d.ball(0.017, 0.012, 0.024, Math.cos(a) * r, 0.012, Math.sin(a) * r * 0.55, bean, 6, 4); }
    d.at(-0.34, 0.07, 0.02, () => { d.pillow(0.17, 0.26, 0.11, 0, 0, 0, card(0xc89a63), 0.3, 4); d.label(0.1, 0.1, 0, 0, 0.075, print(), b.art('latte')); }, -1.4, 0.8);
  });
};

const dessertCase: PropBuilder = (b) => {
  const s = DIM.dessert_case, m = b.body, t = b.theme, y0 = 0.5, gh = s.h - y0 - 0.06;
  m.box(s.w, 0.08, s.d - 0.06, 0, 0.04, 0, metal(t.metal), 0.008); m.box(s.w, y0 - 0.08, s.d, 0, 0.08 + (y0 - 0.08) / 2, 0, paint(t.accent), 0.02); m.box(s.w - 0.1, 0.27, 0.02, 0, 0.29, s.d / 2 + 0.002, pattern(t.accent, 'fluted', 1.1, 0.45), 0.004);
  m.box(s.w, 0.03, s.d + 0.01, 0, y0, 0, metal(t.metal), 0.006); m.box(s.w, 0.05, s.d, 0, s.h - 0.025, 0, marble(0xfbf5ee), 0.012); m.box(s.w - 0.1, 0.012, 0.03, 0, s.h - 0.058, s.d / 2 - 0.1, glow(0xfff1cf, 0.8), 0.003);
  for (const x of [-1, 1]) for (const z of [-1, 1]) m.box(0.025, gh + 0.02, 0.025, x * (s.w / 2 - 0.013), y0 + gh / 2, z * (s.d / 2 - 0.013), metal(t.metal), 0.005);
  m.box(s.w - 0.06, 0.012, s.d - 0.16, 0, y0 + gh * 0.52, -0.03, metal(0xf1e4c8), 0.003);
  b.glass.box(s.w - 0.04, gh, 0.008, 0, y0 + gh / 2 + 0.01, s.d / 2 - 0.012, { c: 0xffffff, r: 0.05, me: 0, e: 0, d: 1 }, 0.002);
  for (const x of [-1, 1]) b.glass.box(0.008, gh, s.d - 0.04, x * (s.w / 2 - 0.012), y0 + gh / 2 + 0.01, 0, { c: 0xffffff, r: 0.05, me: 0, e: 0, d: 1 }, 0.002);
  const cake = (g: Mesher, x: number, y: number, z: number, k: number) => g.at(x, y, z, () => {
    if (k === 0) { plate(g, 0, 0, 0, 0.08); g.cyl(0.055, 0.05, 0, 0.01, 0, matte(0xffe9c9), 14); g.cyl(0.057, 0.022, 0, 0.052, 0, satin(0xff9fb0), 14); g.ball(0.018, 0.02, 0.018, 0, 0.088, 0, satin(0xe2342f), 8, 6); }
    else if (k === 1) { plate(g, 0, 0, 0, 0.08); g.lathe([[0, 0], [0.03, 0], [0.042, 0.05], [0.05, 0.055], [0.044, 0.085], [0.02, 0.112], [0, 0.118]], 0, 0.01, 0, matte(0x8f5a3a), 12); g.ball(0.036, 0.03, 0.036, 0, 0.09, 0, satin(0xfff5e6), 10, 6); g.ball(0.012, 0.012, 0.012, 0, 0.122, 0, satin(0xe2342f), 6, 5); }
    else { plate(g, 0, 0, 0, 0.08); [0xf49ab0, 0xb9dd9b, 0xffd97a].forEach((c, i) => { g.cyl(0.03, 0.014, i * 0.042 - 0.042, 0.012, (i % 2) * 0.02, satin(c), 12, 0.03, 0.005); g.cyl(0.027, 0.01, i * 0.042 - 0.042, 0.025, (i % 2) * 0.02, matte(0xfffaf0), 10); g.cyl(0.03, 0.014, i * 0.042 - 0.042, 0.034, (i % 2) * 0.02, satin(c), 12, 0.03, 0.005); }); }
  });
  for (let i = 0; i < 3; i++) { cake(b.detail, 0.18 + i * 0.2, y0 + 0.02, 0.06, (i + 1) % 3); cake(b.detail, 0.18 + i * 0.2, y0 + gh * 0.52 + 0.006, 0.02, i); }
  b.part([-0.4, y0, 0], { to: { s: 0.001 }, time: 0.3 }, (p) => { for (let i = 0; i < 3; i++) { cake(p, -0.22 + i * 0.2, 0.02, 0.06, i % 3); cake(p, -0.22 + i * 0.2, gh * 0.52 + 0.006, 0.02, (i + 2) % 3); } });
  b.debris([-0.4, y0 + 0.02, 0.05], (d) => { plate(d, -0.18, 0, 0.02, 0.08); d.at(0.05, 0.05, 0.05, () => plate(d, 0, 0, 0, 0.08), 1.1, 0.4); crumbs(d, b, 24, 0.25, 0, matte(0xd99a54)); d.disc(0.06, 0.12, 0.002, -0.02, satin(0xffa9b8), undefined, 14, 1, 0.2); });
  b.debris([-0.3, 0, s.d / 2 + 0.28], (d) => { cake(d, 0.1, 0, 0.05, 1); crumbs(d, b, 30, 0.3, 0, matte(0xd99a54), 0.018); d.disc(0.09, -0.16, 0.003, 0.02, satin(0xffa9b8), undefined, 16, 0.8, 0.2); d.ball(0.02, 0.022, 0.02, -0.12, 0.02, 0.06, satin(0xe2342f), 8, 6); });
};

const planter: PropBuilder = (b) => {
  const s = DIM.planter, m = b.body, t = b.theme;
  m.box(s.w, s.h - 0.06, s.d, 0, 0.06 + (s.h - 0.06) / 2, 0, { ...wood(t.woodDark), p: 'panel', d: 1.4 }, 0.014); m.box(s.w + 0.02, 0.03, s.d + 0.02, 0, s.h - 0.015, 0, metal(t.metal), 0.006); m.box(s.w - 0.1, 0.06, s.d - 0.08, 0, 0.03, 0, metal(t.metal), 0.004); m.box(s.w - 0.05, 0.01, s.d - 0.05, 0, s.h, 0, matte(0x5b3d2c), 0.002);
  for (let i = 0; i < 7; i++) m.at(-s.w / 2 + 0.14 + i * (s.w - 0.28) / 6, s.h, ((i * 5) % 3 - 1) * 0.05, () => foliage(m, b, 10, 0.3 + (i % 3) * 0.06, 0.09, [GREENS[i % 4]!, GREENS[(i + 1) % 4]!], [0.5, 1.4], 0.8));
};

export const CABINETS: Record<string, PropBuilder> = {
  tv_cabinet: tvCabinet, tv, bookshelf, cube_shelf: cubeShelf, fireplace, shoe_cabinet: shoeCabinet, kitchen_counter: kitchenCounter,
  fridge, counter, back_bar: backBar, dessert_case: dessertCase, planter,
};
