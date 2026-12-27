import { DIM } from '@shared/maps/recipes.ts';
import { card, ceramic, fabric, matte, metal, plush, print, rope, satin, shade, wood } from '../kit/mats.ts';
import type { Mesher } from '../kit/mesher.ts';
import type { PropBuilder } from '../kit/propBuild.ts';
import { crumbs, foliage, GREENS, lampShade } from './common.ts';

/** Plush platform whose top is exactly the walkable height. */
function perch(m: Mesher, x: number, y: number, z: number, w: number, c: number, rim: number): void {
  m.box(w, 0.045, w, x, y - 0.0225, z, plush(c), 0.02); m.box(w - 0.04, 0.02, w - 0.04, x, y - 0.052, z, wood(0xc98b4f), 0.005);
  const r = w / 2 - 0.02, k = plush(rim), h = 0.018;
  m.tube([[x - r, y + h * 0.3, z + r], [x - r, y + h, z - r], [x + r, y + h, z - r], [x + r, y + h * 0.3, z + r]], 0.026, k, 0.026, 7);
}
function pompom(m: Mesher, x: number, y: number, z: number, len: number, c: number): void { m.tube([[x, y, z], [x + 0.01, y - len, z]], 0.003, fabric(0xffffff), 0.003, 4); m.ball(0.032, 0.032, 0.032, x + 0.01, y - len - 0.02, z, plush(c), 9, 7); }

const catTree: PropBuilder = (b) => {
  const s = DIM.cat_tree, t = b.theme, m = b.body;
  const [c, r] = b.variant === 'pink' ? [0xffc9d4, 0xf27f98] : b.variant === 'blue' ? [0xbfe6f2, 0x2d9cc4] : [t.plush, t.plushAlt];
  m.box(s.base, 0.08, s.base, 0, 0.04, 0, plush(c), 0.03); m.box(s.base + 0.01, 0.025, s.base + 0.01, 0, 0.022, 0, wood(t.wood), 0.008);
  const top = s.levels[2][1]; m.cyl(0.075, top - 0.13, 0, 0.08, 0, rope(0xdcb27c), 16, 0.075, 0.004); for (const y of [0.09, 0.62, 1.16]) m.torus(0.078, 0.014, 0, y, 0, plush(r), 16, 6);
  s.levels.forEach(([x, y, z], i) => {
    perch(m, x, y, z, s.plat, i === 1 ? shade(c, 0.93) : c, r);
    // Brace from the trunk, so the platform does not float.
    m.tube([[x * 0.12, y - 0.24, z * 0.12], [x * 0.75, y - 0.06, z * 0.75]], 0.024, wood(t.wood), 0.024, 7); m.box(Math.abs(x) + 0.1, 0.03, 0.09, x / 2, y - 0.072, z / 2, wood(t.wood), 0.006);
  });
  pompom(m, -0.52, 0.89, 0.02, 0.2, r); pompom(m, 0.55, 1.35, -0.02, 0.24, t.accent3);
  // Low cubby, open to +Z, tucked under the middle platform.
  m.at(-0.27, 0.08, -0.26, () => { m.box(0.38, 0.025, 0.36, 0, 0.36, 0, plush(c), 0.01); for (const q of [-1, 1]) m.box(0.025, 0.36, 0.36, q * 0.18, 0.18, 0, plush(c), 0.01); m.box(0.36, 0.35, 0.025, 0, 0.18, -0.17, plush(shade(r, 0.8)), 0.008); m.torus(0.13, 0.02, 0, 0.19, 0.18, plush(r), 18, 6, Math.PI * 2, Math.PI / 2); m.pillow(0.3, 0.06, 0.3, 0, 0.03, 0, plush(r), 0.2, 3); });
};

const catTower: PropBuilder = (b) => {
  const s = DIM.cat_tower, t = b.theme, m = b.body, c = t.plush, r = t.plushAlt, topY = s.levels[3][1], leafy = t.floor === 'checker';
  m.lathe([[0, 0], [s.base * 0.62, 0], [s.base * 0.64, 0.02], [s.base * 0.64, 0.06], [s.base * 0.61, 0.08], [0, 0.08]], 0, 0, 0, plush(leafy ? 0x86b77a : c), 32);
  m.torus(s.base * 0.64, 0.02, 0, 0.03, 0, wood(t.wood), 32, 6);
  m.cyl(0.115, topY - 0.14, 0, 0.08, 0, leafy ? wood(t.woodDark) : rope(0xdcb27c), 18, 0.095, 0.004); m.cyl(0.12, 0.42, 0, 0.5, 0, rope(0xdcb27c), 18, 0.116, 0.01); m.cyl(0.115, 0.36, 0, 1.15, 0, rope(0xdcb27c), 18, 0.108, 0.01);
  if (leafy) for (let i = 0; i < 5; i++) { const a = i * 1.257 + 0.3; m.tube([[Math.cos(a) * 0.08, 0.3, Math.sin(a) * 0.08], [Math.cos(a) * 0.2, 0.1, Math.sin(a) * 0.2], [Math.cos(a) * 0.36, 0.07, Math.sin(a) * 0.36]], 0.05, wood(t.woodDark), 0.018, 7); }
  s.levels.forEach(([x, y, z], i) => { perch(m, x, y, z, s.plat, i % 2 ? shade(c, 0.94) : c, i % 2 ? t.accent : r); m.tube([[x * 0.1, y - 0.3, z * 0.1], [x * 0.55, y - 0.12, z * 0.55], [x * 0.8, y - 0.06, z * 0.8]], 0.035, wood(leafy ? t.woodDark : t.wood), 0.026, 7); m.box(0.12, 0.035, 0.12, x, y - 0.078, z, wood(t.wood), 0.008); });
  if (leafy) {
    // Crown of leaves above the last perch: this tower is the café's indoor tree.
    for (let i = 0; i < 9; i++) { const a = i * 2.4, q = 0.16 + (i % 3) * 0.13; m.tube([[0, topY - 0.1, 0], [Math.cos(a) * q * 0.6, topY + 0.62, Math.sin(a) * q * 0.6], [Math.cos(a) * q * 2, topY + 0.86 + (i % 2) * 0.1, Math.sin(a) * q * 2]], 0.024, wood(t.woodDark), 0.008, 5); m.at(Math.cos(a) * q * 2, topY + 0.88 + (i % 2) * 0.1, Math.sin(a) * q * 2, () => foliage(m, b, 9, 0.24, 0.1, GREENS, [-0.3, 1.2], 0.7)); }
    m.at(0, topY + 0.8, 0, () => foliage(m, b, 14, 0.3, 0.11, GREENS, [0, 1.4], 0.7));
  } else { m.lathe([[0.02, 0], [0.12, 0.05], [0.1, 0.12], [0, 0.15]], 0, topY - 0.05, 0, plush(t.accent3), 14, { soft: true }); }
  pompom(m, -0.7, 0.86, 0.56, 0.22, t.accent); pompom(m, 0.68, 1.78, -0.16, 0.3, t.accent3); pompom(m, -0.66, 1.32, -0.6, 0.26, t.accent2);
};

const scratchPost: PropBuilder = (b) => {
  const s = DIM.scratch_post, t = b.theme, m = b.body;
  m.box(s.base, 0.06, s.base, 0, 0.03, 0, plush(t.plushAlt), 0.022); m.cyl(s.r - 0.012, s.h - 0.12, 0, 0.06, 0, rope(0xe0b77f), 18, s.r - 0.012, 0.004);
  m.lathe([[s.r - 0.02, 0], [s.r + 0.02, 0.01], [s.r + 0.02, 0.045], [s.r - 0.01, 0.062], [0, 0.066]], 0, s.h - 0.066, 0, plush(t.plushAlt), 18, { soft: true });
  m.tube([[0.09, s.h - 0.03, 0], [0.2, s.h + 0.02, 0.02], [0.24, s.h - 0.16, 0.03]], 0.004, metal(t.metal), 0.003, 4); m.ball(0.035, 0.035, 0.035, 0.24, s.h - 0.2, 0.03, plush(t.accent3), 9, 7);
};

const boxProp: PropBuilder = (b) => {
  const s = DIM.box, t = b.theme, m = b.body, v = b.variant, w = s.w, h = s.h, d = s.d, th = 0.014;
  if (v === 'basket') {
    const k = { ...matte(0xd9a566), p: 'wicker' as const, d: 4 };
    m.lathe([[0, 0], [0.32, 0], [0.38, 0.06], [0.4, 0.28], [0.38, 0.33], [0.35, 0.28], [0.32, 0.05], [0, 0.04]], 0, 0, 0, k, 26, { sz: 0.8 });
    // Hood over the back half.
    m.lathe([[0.4, 0.28], [0.39, 0.4], [0.3, h + 0.02], [0.12, h + 0.09], [0, h + 0.1]], 0, 0, 0, k, 18, { sz: 0.8, arc: Math.PI * 1.15, start: Math.PI * 0.42, soft: true }); m.lathe([[0, h + 0.085], [0.12, h + 0.075], [0.29, h + 0.005], [0.375, 0.4], [0.385, 0.28]], 0, 0, 0, k, 18, { sz: 0.8, arc: Math.PI * 1.15, start: Math.PI * 0.42, soft: true });
    m.pillow(0.62, 0.12, 0.46, 0, 0.1, 0, plush(t.plushAlt), 0.3, 5);
    b.part([0, 0.16, 0.2], { to: { p: [0.1, -0.15, 0.34], r: [0.1, 0.6, 0] }, arc: 0.15 }, (p) => p.pillow(0.44, 0.05, 0.3, 0, 0, 0, plush(t.accent3), 0.3, 4)); return;
  }
  if (v === 'crate') {
    const k = wood(t.woodLight);
    for (const x of [-1, 1]) for (const z of [-1, 1]) m.box(0.04, h, 0.04, x * (w / 2 - 0.03), h / 2, z * (d / 2 - 0.03), wood(t.wood), 0.006);
    for (let i = 0; i < 4; i++) { const y = 0.07 + i * 0.12; for (const z of [-1, 1]) m.box(w, 0.09, 0.016, 0, y, z * (d / 2 - 0.004), k, 0.005); for (const x of [-1, 1]) m.box(0.016, 0.09, d - 0.02, x * (w / 2 - 0.004), y, 0, k, 0.005); }
    m.box(w - 0.04, 0.02, d - 0.04, 0, 0.02, 0, k, 0.004); m.pillow(w - 0.1, 0.1, d - 0.1, 0, 0.09, 0, fabric(t.accent), 0.2, 4);
    m.label(0.26, 0.26, 0, 0.25, d / 2 + 0.006, print(), b.art('latte'));
    b.part([0, h, 0], { to: { p: [0.16, -0.17, d / 2 + 0.09], r: [1.25, 0.1, 0] }, arc: 0.12 }, (p) => { for (let i = 0; i < 4; i++) p.box(w, 0.016, 0.13, 0, 0.008, -d / 2 + 0.085 + i * 0.15, k, 0.005); for (const x of [-1, 1]) p.box(0.05, 0.016, d - 0.04, x * 0.26, -0.006, 0, wood(t.wood), 0.004); });
    b.debris([0, 0, d / 2 + 0.24], (dd) => crumbs(dd, b, 26, 0.3, 0, matte(0xe8c98a), 0.026)); return;
  }
  if (v === 'carrier') {
    const c = satin(t.accent2), l = satin(t.trim);
    m.box(w, 0.24, d, 0, 0.14, 0, c, 0.05); m.box(w - 0.02, 0.24, d - 0.02, 0, 0.37, 0, l, 0.07); m.box(w + 0.01, 0.025, d + 0.01, 0, 0.255, 0, c, 0.008); m.tube([[-0.12, h - 0.01, 0], [-0.1, h + 0.05, 0], [0.1, h + 0.05, 0], [0.12, h - 0.01, 0]], 0.014, c, 0.014, 8);
    m.box(0.012, 0.32, 0.4, w / 2 - 0.004, 0.25, 0, matte(0x33404a), 0.004); for (const x of [-0.2, 0, 0.2]) for (const z of [-1, 1]) for (const y of [0.34, 0.39]) m.box(0.12, 0.02, 0.01, x, y, z * (d / 2 - 0.006), matte(0x52636f), 0.004);
    b.part([w / 2 + 0.01, 0.25, -0.2], { to: { r: [0, 1.7, 0] }, time: 0.5 }, (p) => { for (let i = 0; i < 6; i++) p.box(0.012, 0.32, 0.012, 0, 0, i * 0.08, metal(0xe9edef), 0.003); for (const y of [-0.155, 0, 0.155]) p.box(0.012, 0.014, 0.41, 0, y, 0.2, metal(0xe9edef), 0.003); });
    b.debris([w / 2 + 0.24, 0, 0], (dd) => { dd.pillow(0.3, 0.04, 0.26, 0, 0.022, 0.02, plush(t.accent3), 0.2, 4); }); return;
  }
  // Cardboard box with open flaps and a dark, deep-looking inside.
  const k = card(v === 'label' ? 0xd3a26c : 0xdba970);
  for (const z of [-1, 1]) m.box(w, h, th, 0, h / 2, z * (d / 2 - th / 2), k, 0.004);
  for (const x of [-1, 1]) m.box(th, h, d - th, x * (w / 2 - th / 2), h / 2, 0, k, 0.004);
  m.box(w - 0.02, th, d - 0.02, 0, 0.02, 0, card(0x8f6238), 0.003);
  m.label(0.3, 0.233, -0.12, h * 0.5, d / 2 + 0.0015, print(), b.art(`boxprint:${v === 'label' ? 'label' : 'cat'}`)); m.at(0, 0, 0, () => m.label(0.3, 0.233, 0.1, h * 0.5, d / 2 + 0.0015, print(), b.art('boxprint:cat')), 0, Math.PI);
  m.box(0.075, h, 0.002, 0.26, h / 2, d / 2 + 0.001, satin(0xf0d7a4), 0.0008);
  m.pillow(w - 0.12, 0.09, d - 0.12, 0, 0.07, 0, plush(t.accent2), 0.2, 4);
  const flap = (side: number, open: number, to: number) => b.part([0, h, side * (d / 2 - 0.004)], { to: { r: [side * to, 0, 0] } }, (p) => p.at(0, 0, 0, () => p.box(w - 0.01, 0.012, 0.24, 0, 0.006, side * 0.12, k, 0.004), side * open));
  flap(1, 0.75, 1.0); flap(-1, 0.35, -1.0);
  for (const x of [-1, 1]) m.at(x * (w / 2 - 0.004), h, 0, () => m.box(0.24, 0.012, d - 0.03, x * 0.115, 0.006, 0, k, 0.004), 0, 0, -x * 0.65);
  b.debris([0.1, 0, d / 2 + 0.26], (dd) => { for (let i = 0; i < 9; i++) dd.at(Math.cos(i * 2.4) * (0.06 + i * 0.03), 0.012, Math.sin(i * 2.4) * (0.05 + i * 0.018), () => dd.box(0.05, 0.018, 0.028, 0, 0, 0, matte(i % 2 ? 0xfffaf0 : 0xffe3ad), 0.008), 0, i); for (let i = 0; i < 4; i++) dd.at(i * 0.14 - 0.2, 0.004, 0.08, () => dd.prism([[0, 0], [0.09, 0.02], [0.06, 0.07], [0.01, 0.05]], 0.006, 0, 0, 0, k), -Math.PI / 2, 0, i * 1.8); });
};

const tunnel: PropBuilder = (b) => {
  const s = DIM.tunnel, t = b.theme, m = b.body, rx = s.w / 2, n = 5, cs = [t.accent, t.cream, t.accent2, t.cream, t.accent3];
  // Lying elliptic tube: outer and inner skins, with hoops.
  m.at(0, s.h / 2 + 0.005, 0, () => {
    for (let i = 0; i < n; i++) { const y0 = -s.d / 2 + (i * s.d) / n, y1 = y0 + s.d / n, k = fabric(cs[i]!); const bulge = 0.985; m.lathe([[rx, y0], [rx * bulge, (y0 + y1) / 2], [rx, y1]], 0, 0, 0, k, 22, { sz: s.h / 2 / rx, soft: true }); m.lathe([[rx - 0.012, y1], [rx * bulge - 0.012, (y0 + y1) / 2], [rx - 0.012, y0]], 0, 0, 0, fabric(shade(cs[i]!, 0.72)), 22, { sz: s.h / 2 / rx, soft: true }); }
    for (let i = 0; i <= n; i++) m.at(0, -s.d / 2 + (i * s.d) / n, 0, () => { const pts = Array.from({ length: 23 }, (_, j) => { const a = (j / 22) * 6.2832; return [Math.sin(a) * (rx + 0.002), 0, Math.cos(a) * (s.h / 2 + 0.002)] as const; }); m.tube(pts, i === 0 || i === n ? 0.02 : 0.011, fabric(i % n ? shade(t.accent2, 0.8) : t.accent), undefined, 6); });
  }, Math.PI / 2);
  m.tube([[0.1, s.h - 0.02, s.d / 2 - 0.02], [0.12, s.h - 0.18, s.d / 2 + 0.01]], 0.003, fabric(0xffffff), 0.003, 4); m.ball(0.034, 0.034, 0.034, 0.12, s.h - 0.2, s.d / 2 + 0.01, plush(t.accent3), 9, 7);
};

const plant: PropBuilder = (b) => {
  const s = DIM.plant, t = b.theme, m = b.body, v = b.variant;
  if (v === 'palm') m.lathe([[0, 0], [s.r * 0.8, 0], [s.r, 0.06], [s.r * 1.02, s.h - 0.05], [s.r * 0.95, s.h], [s.r * 0.86, s.h - 0.03], [0, s.h - 0.04]], 0, 0, 0, { ...matte(t.woodLight), p: 'wicker', d: 5 }, 24);
  else m.lathe([[0, 0], [s.r * 0.7, 0], [s.r * 0.78, 0.03], [s.r * 1.05, s.h - 0.06], [s.r * 1.08, s.h - 0.02], [s.r * 1.02, s.h], [s.r * 0.92, s.h - 0.03], [0, s.h - 0.04]], 0, 0, 0, ceramic(v === 'fig' ? t.accent3 : t.accent), 24);
  m.disc(s.r * 0.9, 0, s.h - 0.03, 0, matte(0x5b3d2c), undefined, 16);
  if (v === 'fig') {
    for (const [a, h] of [[0.3, 1.1], [2.4, 0.95], [4.4, 1.22]] as const) { const dx = Math.cos(a), dz = Math.sin(a); m.tube([[dx * 0.03, s.h - 0.04, dz * 0.03], [dx * 0.09, s.h + h * 0.5, dz * 0.09], [dx * 0.14, s.h + h, dz * 0.14]], 0.016, wood(0x8a5f42), 0.009, 6); for (let i = 0; i < 13; i++) { const f = 0.28 + (i / 13) * 0.74; m.at(dx * 0.13 * f, s.h + h * f, dz * 0.13 * f, () => m.leaf(0.25, 0.17, 0.8, satin(GREENS[i % 4]!), 0.2, 4), -0.45, i * 2.4); } }
  } else if (v === 'palm') { for (let i = 0; i < 11; i++) { const a = i * 2.4, up = 1.35 - (i / 11) * 0.7; m.at(0, s.h - 0.03, 0, () => { const L = 0.85 - (i % 3) * 0.08; m.tube([[0, 0, 0], [0, 0.0 + 0.02, L * 0.5], [0, -0.1, L * 0.9]], 0.01, satin(0x5fa35a), 0.004, 5); for (let k = 0; k < 9; k++) for (const q of [-1, 1]) m.at(0, 0.02 - ((k / 9) ** 2) * 0.11, L * (0.28 + k * 0.075), () => m.leaf(0.2 - Math.abs(k - 3) * 0.012, 0.038, 0.9, satin(GREENS[(i + k) % 4]!), 0.2, 3), 0.1, q * 1.0); }, -up, a); } }
  else for (let i = 0; i < 13; i++) {
    const a = i * 2.4, r = 0.13 + (i % 4) * 0.075, h = 0.95 - r * 1.1 + (i % 3) * 0.13;
    m.tube([[0, s.h - 0.04, 0], [Math.cos(a) * r * 0.5, s.h + h * 0.6, Math.sin(a) * r * 0.5], [Math.cos(a) * r, s.h + h, Math.sin(a) * r]], 0.009, satin(0x5fa35a), 0.006, 5);
    // Monstera leaf: lobes around a heart shape.
    m.at(Math.cos(a) * r, s.h + h, Math.sin(a) * r, () => { const g = satin(GREENS[i % 4]!); m.leaf(0.32, 0.17, 0.9, g, 0.15, 5); for (const q of [-1, 1]) for (let k = 0; k < 3; k++) m.at(0, -0.01 * k, 0.04 + k * 0.06, () => m.leaf(0.19 - k * 0.03, 0.085, 0.8, g, 0.15, 3), 0.05, q * (1.15 - k * 0.2)); }, -0.15 + (i % 3) * 0.2, Math.PI / 2 - a);
  }
};

const floorLamp: PropBuilder = (b) => {
  const s = DIM.floor_lamp, t = b.theme, m = b.body;
  if (b.variant === 'arc') { m.cyl(0.15, 0.04, 0, 0, 0, metal(t.metal), 22); m.tube([[0, 0.03, 0], [0, 1.0, 0], [0.06, 1.5, 0.04], [0.22, 1.76, 0.12], [0.42, 1.78, 0.22]], 0.014, metal(t.metal), 0.012, 8); m.at(0.44, 1.6, 0.23, () => lampShade(m, 0, 0, 0, 0.19, 0.08, 0.17, 0xffd9b8, 0.4)); return; }
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; m.tube([[Math.cos(a) * 0.24, 0, Math.sin(a) * 0.24], [Math.cos(a) * 0.03, s.h - 0.42, Math.sin(a) * 0.03]], 0.014, wood(t.wood), 0.018, 7); }
  m.cyl(0.05, 0.05, 0, s.h - 0.44, 0, metal(t.metal), 12); m.cyl(0.01, 0.16, 0, s.h - 0.42, 0, metal(t.metal), 6); lampShade(m, 0, s.h - 0.33, 0, 0.23, 0.16, 0.31, 0xffe0a6, 0.4);
};

const coatRack: PropBuilder = (b) => {
  const s = DIM.coat_rack, t = b.theme, m = b.body;
  for (let i = 0; i < 4; i++) { const a = i * 1.571; m.tube([[Math.cos(a) * 0.23, 0.01, Math.sin(a) * 0.23], [Math.cos(a) * 0.12, 0.07, Math.sin(a) * 0.12], [0, 0.2, 0]], 0.017, wood(t.woodDark), 0.02, 7); m.tube([[0, s.h - 0.16, 0], [Math.cos(a) * 0.11, s.h - 0.13, Math.sin(a) * 0.11], [Math.cos(a) * 0.15, s.h - 0.04, Math.sin(a) * 0.15]], 0.013, wood(t.woodDark), 0.011, 6); m.ball(0.02, 0.02, 0.02, Math.cos(a) * 0.15, s.h - 0.03, Math.sin(a) * 0.15, wood(t.wood), 8, 6); }
  m.cyl(0.024, s.h - 0.02, 0, 0.02, 0, wood(t.woodDark), 10); m.ball(0.036, 0.036, 0.036, 0, s.h, 0, wood(t.wood), 10, 8);
  for (const [a, c, h] of [[0.2, t.accent2, 0.72], [3.3, t.accent3, 0.6]] as const) m.at(Math.cos(a) * 0.15, s.h - 0.1 - h / 2, Math.sin(a) * 0.15, () => { m.pillow(0.3, h, 0.13, 0, 0, 0, fabric(c), 0.1, 5); for (const q of [-1, 1]) m.at(q * 0.16, 0.02, 0, () => m.pillow(0.09, h * 0.75, 0.1, 0, 0, 0, fabric(shade(c, 0.92)), 0.1, 4), 0, 0, q * 0.1); m.box(0.01, h * 0.8, 0.01, 0, 0, 0.074, fabric(shade(c, 0.7)), 0.003); for (let i = 0; i < 3; i++) m.ball(0.013, 0.013, 0.008, 0.03, 0.15 - i * 0.12, 0.076, satin(t.cream), 7, 5); }, 0, Math.PI / 2 - a);
  m.at(0, s.h - 0.02, -0.15, () => { m.lathe([[0.15, 0], [0.155, 0.008], [0.09, 0.02], [0.08, 0.08], [0.05, 0.1], [0, 0.1]], 0, 0, 0, fabric(t.accent), 18, { soft: true }); }, 0.3);
};

export const CAT_FURNITURE: Record<string, PropBuilder> = { cat_tree: catTree, cat_tower: catTower, scratch_post: scratchPost, box: boxProp, tunnel, plant, floor_lamp: floorLamp, coat_rack: coatRack };
