import { DIM, parseSize } from '@shared/maps/recipes.ts';
import { card, fabric, glow, matte, metal, paint, pattern, plush, print, satin, shade, wood } from '../kit/mats.ts';
import type { Mesher } from '../kit/mesher.ts';
import type { PropBuild, PropBuilder } from '../kit/propBuild.ts';
import { BRAND_COLORS, crumbs, productBox, sack, tin, yarnBall } from './common.ts';
import { mouse } from './small.ts';

/** Can seen only from the front and above. */
function shelfTin(m: Mesher, b: PropBuild, x: number, y: number, i: number): void {
  m.wrap(0.053, 0.078, x, y, 0, print(0, 0.35), b.art(`can:${i % 6}`), 3.4, -1.7, 7); m.disc(0.052, x, y + 0.078, 0, metal(0xe5e8ea), undefined, 8);
}
/** Flat pouch: a folded front and back. */
function pouch(m: Mesher, b: PropBuild, i: number): void {
  m.prism([[-0.065, 0], [0.065, 0], [0.06, 0.1], [0.065, 0.19], [-0.065, 0.19], [-0.06, 0.1]], 0.036, 0, 0, 0, satin(BRAND_COLORS[i % 6]!)); m.label(0.115, 0.165, 0, 0.095, 0.0195, print(0, 0.35), b.art(`snack:${i % 6}`));
}

/** Fills one shelf row, products facing +Z of the current frame. */
function stock(m: Mesher, b: PropBuild, kind: string, x0: number, x1: number, y: number, h: number, seed: number): void {
  const w = x1 - x0;
  const row = (n: number, f: (x: number, i: number) => void) => { for (let i = 0; i < n; i++) f(x0 + (w / n) * (i + 0.5), i + seed); };
  if (kind === 'litter') row(Math.floor(w / 0.27), (x, i) => { const c = [0x4aa3c7, 0x6fb98f, 0xb18ad0][i % 3]!; productBox(m, x, y, 0, 0.24, Math.min(h * 0.82, 0.26), 0.2, c, b.art(`litter:${i % 3}`)); });
  else if (kind === 'cans') { const n = Math.floor(w / 0.118); for (let l = 0; l < Math.max(1, Math.min(3, Math.floor(h / 0.09))); l++) row(n, (x, i) => { if (l < 2 || (i * 7) % 5 > 1) shelfTin(m, b, x, y + l * 0.08, Math.floor(i / 3) + seed + l); }); }
  else if (kind === 'food') row(Math.floor(w / 0.24), (x, i) => sack(m, b, x, y, 0, 0.2, Math.min(h * 0.86, 0.3), 0.13, i, 0, 0, 3));
  else if (kind === 'treats') row(Math.floor(w / 0.2), (x, i) => { if ((i + seed) % 4 === 3) { m.cyl(0.075, 0.2, x, y, 0, satin(BRAND_COLORS[i % 6]!), 10); m.wrap(0.076, 0.13, x, y + 0.03, 0, print(), b.art(`can:${i % 6}`), Math.PI * 2, -Math.PI, 12); m.cyl(0.078, 0.025, x, y + 0.195, 0, matte(0xfffaf0), 10); } else m.at(x, y, 0, () => { pouch(m, b, i); }, -0.08, 0, 0, 1.4); });
  else row(Math.floor(w / 0.21), (x, i) => { const k = i % 5; if (k === 4) m.ball(0.09, 0.09, 0.09, x, y + 0.09, 0, { ...plush(BRAND_COLORS[i % 6]!), p: 'rope', d: 14 }, 10, 7); else if (k === 2) { m.ball(0.085, 0.085, 0.085, x, y + 0.085, 0, satin(BRAND_COLORS[(i * 3) % 6]!), 10, 7); } else productBox(m, x, y, 0, 0.18, Math.min(0.27, h * 0.8), 0.12, [0xf25f5c, 0xffb703, 0x219ebc, 0x8ac926, 0xb56edb][i % 5]!, b.art(`toybox:${i % 5}`)); });
}
function priceStrip(m: Mesher, b: PropBuild, w: number, y: number, z: number, c: number, seed: number): void {
  m.box(w, 0.045, 0.012, 0, y, z, satin(c), 0.003);
  for (let i = 0; i < Math.floor(w / 0.48); i++) m.label(0.085, 0.045, -w / 2 + 0.24 + i * 0.48, y, z + 0.0072, print(), b.art(`price:${(i + seed) % 4}`));
}
/** Goods that ended up on the floor. */
function spilled(m: Mesher, b: PropBuild, kind: string, n: number, w: number): void {
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1) - 0.5) * w, z = ((i * 7) % 4) * 0.1;
    if (kind === 'treats') m.at(x, 0.028, z, () => { m.pillow(0.13, 0.19, 0.05, 0, 0, 0, satin(BRAND_COLORS[i % 6]!), 0.3, 3); m.label(0.115, 0.165, 0, 0, 0.034, print(0, 0.35), b.art(`snack:${i % 6}`)); }, -1.5, i * 1.3);
    else if (kind === 'cans') m.at(x, 0.054, z, () => tin(m, b, 0, -0.04, 0, i, 0.053, 0.078), 1.57, i * 1.7);
    else if (i % 3 === 0) yarnBall(m, x, 0, z, 0.075, BRAND_COLORS[i % 6]!);
    else if (i % 3 === 1) m.at(x, 0.05, z, () => productBox(m, 0, -0.1, 0, 0.15, 0.21, 0.1, [0xf25f5c, 0xffb703, 0x219ebc][i % 3]!, b.art(`toybox:${i % 5}`)), -1.57, i);
    else m.at(x, 0.036, z, () => mouse(m, 0xb9bcc4), Math.PI / 2, i * 1.4, Math.PI);
  }
}

const gondola: PropBuilder = (b) => {
  const s = DIM.gondola, t = b.theme, m = b.body, g = b.detail, v = b.variant || 'food', c = { litter: 0x2d9cc4, cans: 0x49b3a5, food: 0xff8a3d, treats: 0xe2607f, toys: 0x8d6bd0 }[v] ?? t.accent, white = satin(0xfbfdfd);
  m.box(s.w, 0.12, s.d, 0, 0.06, 0, satin(shade(c, 0.8)), 0.014); m.box(s.w - 0.08, s.h - 0.24, 0.05, 0, 0.12 + (s.h - 0.24) / 2, 0, { ...satin(0xeef4f6), p: 'speckle' }, 0.004);
  for (const x of [-1, 1]) m.box(0.045, s.h - 0.1, s.d - 0.02, x * (s.w / 2 - 0.0225), (s.h - 0.1) / 2, 0, satin(c), 0.016);
  m.box(s.w, 0.13, 0.22, 0, s.h - 0.065, 0, satin(c), 0.022);
  const names: Record<string, string> = { litter: '貓砂', cans: '罐頭', food: '乾糧', treats: '零食', toys: '玩具' };
  for (const q of [1, -1]) m.at(0, 0, 0, () => g.at(0, 0, 0, () => {
    m.label(0.9, 0.105 * 1.9 * 0.55, 0, s.h - 0.065, 0.112, print(0.12), b.art(`sign:${names[v]}|${c.toString(16).padStart(6, '0')}|ffffff`));
    for (let l = 0; l < 3; l++) {
      const y = 0.12 + l * 0.365, dp = l === 0 ? s.d / 2 - 0.05 : s.d / 2 - 0.08;
      if (l) m.box(s.w - 0.08, 0.018, dp, 0, y, dp / 2 + 0.02, white, 0.004);
      priceStrip(m, b, s.w - 0.1, y - (l ? 0.012 : 0.035), dp + 0.026, shade(c, 1.1), l + (q > 0 ? 0 : 2));
      const gap = b.interactive && l === 1;
      g.at(0, 0, 0.23, () => { if (gap) { stock(g, b, v, -s.w / 2 + 0.07, -0.42, y + 0.01, 0.33, l + 1); stock(g, b, v, 0.42, s.w / 2 - 0.07, y + 0.01, 0.33, l + 2); } else stock(g, b, v, -s.w / 2 + 0.07, s.w / 2 - 0.07, y + 0.01, 0.33, l * 2 + (q > 0 ? 0 : 3)); });
    }
  }, 0, q > 0 ? 0 : Math.PI), 0, q > 0 ? 0 : Math.PI);
  // End caps: a poster and a hook of toys.
  for (const x of [-1, 1]) m.at(x * s.w / 2, 0, 0, () => { m.label(0.5, 0.7, 0, 0.72, 0.004, print(), b.art(`poster:${x > 0 ? 0 : 1}`)); }, 0, (x * Math.PI) / 2);
  for (const q of [1, -1]) {
    const y = 0.495;
    b.part([0, y, q * 0.23], { to: { s: 0.001 }, time: 0.25 }, (p) => p.at(0, 0, 0, () => stock(p, b, v, -0.42, 0.42, 0, 0.33, 4), 0, q > 0 ? 0 : Math.PI));
    b.debris([0, 0, q * (s.d / 2 + 0.2)], (d) => d.at(0, 0, 0, () => spilled(d, b, v, 9, 1.5), 0, q > 0 ? 0 : Math.PI));
    b.debris([0.1, y, q * 0.25], (d) => d.at(0, 0, 0, () => { d.at(-0.2, 0.03, 0.08, () => stock(d, b, v, -0.09, 0.09, -0.02, 0.3, 1), 0, 0, 1.45); d.at(0.12, 0.0, 0.1, () => stock(d, b, v, -0.09, 0.09, 0, 0.3, 2), 0.5); }, 0, q > 0 ? 0 : Math.PI));
  }
};

const wallRack: PropBuilder = (b) => {
  const s = DIM.wall_rack, t = b.theme, m = b.body, g = b.detail, v = b.variant || 'food', c = v === 'litter' ? 0x2d9cc4 : v === 'cans' ? 0x49b3a5 : t.accent;
  m.box(s.w, 0.12, s.d, 0, 0.06, 0, satin(shade(c, 0.8)), 0.012); m.box(s.w, s.h - 0.1, 0.04, 0, s.h / 2, -s.d / 2 + 0.025, { ...satin(0xeef4f6), p: 'speckle' }, 0.004); for (const x of [-1, 1]) m.box(0.045, s.h, s.d - 0.04, x * (s.w / 2 - 0.0225), s.h / 2, -0.01, satin(c), 0.014); m.box(s.w, 0.2, 0.3, 0, s.h - 0.1, -0.05, satin(c), 0.03);
  m.box(s.w - 0.2, 0.012, 0.03, 0, s.h - 0.205, 0.04, glow(0xfff6dc, 0.7), 0.003);
  for (let l = 0; l < 4; l++) {
    const y = 0.12 + l * 0.44, dp = s.d - 0.06; if (l) m.box(s.w - 0.08, 0.02, dp, 0, y, 0.0, satin(0xfbfdfd), 0.004); priceStrip(m, b, s.w - 0.1, y - (l ? 0.014 : 0.035), dp / 2 + 0.004, shade(c, 1.12), l);
    const gap = b.interactive && l === 1;
    for (const z of v === 'cans' ? [0.13, -0.02] : [0.1]) g.at(0, 0, z, () => { if (gap) { stock(g, b, v, -s.w / 2 + 0.06, -0.4, y + 0.01, 0.4, l); stock(g, b, v, 0.4, s.w / 2 - 0.06, y + 0.01, 0.4, l + 3); } else stock(g, b, v, -s.w / 2 + 0.06, s.w / 2 - 0.06, y + 0.01, 0.4, l * 2); });
  }
  b.part([0, 0.57, 0.1], { to: { s: 0.001 }, time: 0.25 }, (p) => stock(p, b, v, -0.38, 0.38, 0, 0.4, 2));
  b.debris([0, 0, s.d / 2 + 0.24], (d) => spilled(d, b, v, 12, 1.7)); b.debris([0, 0.57, 0.12], (d) => d.at(0.1, 0.05, 0.05, () => tin(d, b, 0, -0.04, 0, 3), 1.57, 0.6));
};

const litterStack: PropBuilder = (b) => {
  const s = DIM.litter_stack, m = b.body, t = b.theme, [n] = parseSize(b.variant, [2]) as [number], top = s.layer * n;
  for (const z of [-0.32, 0, 0.32]) m.box(s.w, 0.03, 0.09, 0, 0.015, z, wood(t.woodDark), 0.004); for (const x of [-0.45, 0, 0.45]) m.box(0.09, 0.05, s.d - 0.04, x, 0.055, 0, wood(t.wood), 0.004); for (let i = 0; i < 5; i++) m.box(s.w, 0.02, 0.11, 0, 0.09, -0.33 + i * 0.165, wood(t.woodLight), 0.004);
  for (let l = 0; l < n; l++) {
    const y0 = l === 0 ? 0.1 : l * s.layer, h = (l + 1) * s.layer - y0;
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      const c = [0x4aa3c7, 0x6fb98f, 0xb18ad0][(l + (x > 0 ? 1 : 0)) % 3]!;
      m.pillow(s.w / 2 - 0.012, h + 0.006, s.d / 2 - 0.012, (x * s.w) / 4, y0 + h / 2, (z * s.d) / 4, satin(shade(c, 1.35)), 0.03, 3);
      m.at((x * s.w) / 4, y0 + h / 2, (z * s.d) / 4, () => m.label(h * 0.85, h * 0.85, 0, 0, s.d / 4 + 0.003, print(), b.art(`litter:${(l + (x > 0 ? 1 : 0)) % 3}`)), 0, z > 0 ? 0 : Math.PI);
    }
  }
  if (top > 0) for (const x of [-1, 1]) for (const z of [-1, 1]) m.at((x * s.w) / 4, top + 0.004, (z * s.d) / 4, () => m.label(0.3, 0.3, 0, 0, 0, print(), b.art(`litter:${(n - 1 + (x > 0 ? 1 : 0)) % 3}`), -Math.PI / 2));
};

const feedPile: PropBuilder = (b) => {
  const s = DIM.feed_pile, m = b.body;
  for (let l = 0; l < 2; l++) for (const x of [-1, 1]) { const i = l * 2 + (x > 0 ? 1 : 0) + (b.variant === 'high' ? 2 : 0), c = BRAND_COLORS[i % 6]!; m.at((x * s.w) / 4, (l + 0.5) * (s.h / 2), 0, () => { m.pillow(s.w / 2 - 0.01, s.h / 2 + 0.02, s.d, 0, 0, 0, satin(c), 0.1, 4); m.label(0.33, 0.46, 0, s.h / 4 + 0.026, 0, print(0, 0.4), b.art(`bag:${i % 6}`), -Math.PI / 2, 0, 0); for (const z of [-1, 1]) m.box(s.w / 2 - 0.05, 0.05, 0.016, 0, 0, z * (s.d / 2 + 0.002), satin(shade(c, 0.85)), 0.005); }); }
};

const feedSack: PropBuilder = (b) => {
  const s = DIM.feed_sack, i = { orange: 0, blue: 4, green: 5 }[b.variant] ?? 2, a = Math.atan2(b.drop[0], b.drop[2]);
  b.part([0, 0, 0], { to: { p: [Math.sin(a) * 0.05, s.d / 2, Math.cos(a) * 0.05], r: [1.45, a, 0], s: 0.96 }, time: 0.5, arc: 0.05 }, (p) => sack(p, b, 0, 0, 0, s.w, s.h, s.d, i));
  b.debris([Math.sin(a) * 0.86, 0, Math.cos(a) * 0.86], (d) => {
    const k = matte(0xb5713a);
    d.lathe([[0.27, 0], [0.18, 0.045], [0.08, 0.085], [0, 0.095]], 0, 0, 0, k, 16, { soft: true });
    for (let n = 0; n < 60; n++) { const t = n * 2.4, r = 0.34 * Math.sqrt((n + 0.5) / 60); d.ball(0.02, 0.014, 0.02, Math.cos(t) * r, Math.max(0.012, 0.1 - r * 0.33), Math.sin(t) * r, matte(n % 3 ? 0xc98445 : 0x8f5228), 5, 4); }
    crumbs(d, b, 26, 0.5, 0, matte(0xc98445), 0.026);
  }, { delay: 0.4 });
};

const toyBin: PropBuilder = (b) => {
  const s = DIM.toy_bin, m = b.body, t = b.theme, mice = b.variant === 'mice', c = mice ? t.accent2 : 0xf25f5c;
  const toys = (p: Mesher, n: number, f: (i: number) => readonly [number, number, number]) => { for (let i = 0; i < n; i++) { const [x, y, z] = f(i), k = BRAND_COLORS[i % 6]!; if (mice && i % 2) p.at(x, y, z, () => mouse(p, i % 4 === 1 ? 0xb9bcc4 : k), Math.PI / 2, i * 1.4, Math.PI, 1.3); else if (i % 3 === 0) yarnBall(p, x, y - 0.06, z, 0.075, k); else p.ball(0.068, 0.068, 0.068, x, y, z, plush(k), 10, 8); } };
  for (const x of [-1, 1]) for (const z of [-1, 1]) m.box(0.045, s.h, 0.045, x * (s.w / 2 - 0.0225), s.h / 2, z * (s.d / 2 - 0.0225), satin(shade(c, 0.85)), 0.01);
  for (let i = 0; i < 4; i++) { const r = i * 1.5708; m.at(0, 0, 0, () => { m.box(s.w - 0.08, s.h - 0.1, 0.02, 0, 0.06 + (s.h - 0.1) / 2, s.d / 2 - 0.02, satin(c), 0.006); m.label(0.56, 0.127, 0, s.h * 0.55, s.d / 2 - 0.008, print(), b.art(mice ? 'sign:玩具老鼠|2d9cc4|ffffff' : 'sign:毛球特賣|f25f5c|ffffff')); m.box(s.w, 0.035, 0.035, 0, s.h - 0.018, s.d / 2 - 0.018, satin(0xfffaf0), 0.01); }, 0, r); }
  m.box(s.w - 0.05, 0.02, s.d - 0.05, 0, 0.08, 0, satin(shade(c, 0.7)), 0.004); m.box(s.w - 0.06, 0.01, s.d - 0.06, 0, s.h - 0.17, 0, satin(shade(c, 0.6)), 0.002);
  const pile = (i: number): readonly [number, number, number] => { const r = 0.31 * Math.sqrt((i + 0.4) / 26), a = i * 2.4; return [Math.cos(a) * r, s.h - 0.02 + (0.31 - r) * 0.32, Math.sin(a) * r]; };
  b.part([0, 0, 0], { to: { p: [0, -0.13, 0], s: 0.9 }, time: 0.3 }, (p) => toys(p, 24, pile));
  for (let k = 0; k < 4; k++) b.debris([Math.sin(k * 1.571) * 0.62, 0, Math.cos(k * 1.571) * 0.62], (d) => toys(d, 6, (i) => [Math.cos(i * 2.4 + k) * (0.05 + i * 0.045), 0.068, Math.sin(i * 2.4 + k) * (0.05 + i * 0.04)]), { arc: 0.3, delay: 0.1 + k * 0.05 });
};

const storageRack: PropBuilder = (b) => {
  const s = DIM.storage_rack, m = b.body, up = satin(0x3f78b5), beam = satin(0xff8a3d);
  for (const x of [-1, 1]) { for (const z of [-1, 1]) m.box(0.05, s.h, 0.04, x * (s.w / 2 - 0.025), s.h / 2, z * (s.d / 2 - 0.02), up, 0.006); for (let i = 0; i < 4; i++) m.at(x * (s.w / 2 - 0.025), 0.3 + i * 0.48, 0, () => m.box(0.02, 0.02, s.d * 1.15, 0, 0, 0, up, 0.003), (i % 2 ? 1 : -1) * 0.6); }
  const carton = (p: Mesher, x: number, y: number, w: number, h: number, k: number) => { p.box(w, h, 0.42, x, y + h / 2, 0, card(k % 2 ? 0xd8a76e : 0xc99557), 0.008); p.box(0.05, h + 0.002, 0.422, x, y + h / 2, 0, satin(0xf0d7a4), 0.002); if (k % 2) p.label(0.2, 0.155, x + w * 0.22, y + h * 0.5, 0.212, print(), b.art('boxprint:cat')); };
  for (let l = 0; l < 4; l++) {
    const y = 0.1 + l * 0.52; for (const z of [-1, 1]) m.box(s.w - 0.08, 0.07, 0.03, 0, y - 0.02, z * (s.d / 2 - 0.02), beam, 0.006); m.box(s.w - 0.1, 0.018, s.d - 0.06, 0, y + 0.018, 0, wood(0xd9b07a), 0.003);
    if (l === 3) { m.box(0.5, 0.12, 0.36, -0.5, y + 0.09, 0, card(0xd8a76e), 0.008); continue; }
    const ws = [[0.5, 0.36], [0.42, 0.28], [0.56, 0.38]] as const; let x = -s.w / 2 + 0.09;
    ws.forEach(([w, h], i) => { if (!(b.interactive && l === 1 && i === 1)) carton(m, x + w / 2, y + 0.027, w, h, l + i); x += w + 0.06; });
  }
  b.part([-0.04, 0.647, 0], { to: { p: [0.1, -0.52, 0.72], r: [1.2, 0.5, 0.2] }, time: 0.6, arc: 0.12 }, (p) => carton(p, 0, 0, 0.42, 0.28, 1));
  b.debris([0.1, 0, 0.98], (d) => { for (let i = 0; i < 9; i++) d.at(Math.cos(i * 2.4) * (0.1 + i * 0.04), 0.054, Math.sin(i * 2.4) * (0.08 + i * 0.028), () => tin(d, b, 0, -0.04, 0, i, 0.053, 0.078), i % 3 ? 1.57 : 0, i * 1.3); }, { delay: 0.5 });
};

const cartonStack: PropBuilder = (b) => {
  const s = DIM.carton_stack, m = b.body; let i = 0;
  const one = (x: number, y: number, w: number, h: number) => { const k = i++; m.box(w - 0.008, h - 0.004, s.d - 0.01 - (k % 2) * 0.03, x, y + h / 2, 0, card(k % 2 ? 0xd8a76e : 0xc99557), 0.01); m.box(0.06, h - 0.002, s.d - 0.006 - (k % 2) * 0.03, x, y + h / 2, 0, satin(0xf0d7a4), 0.003); m.label(0.24, 0.187, x + 0.14, y + h * 0.5, s.d / 2 - 0.003 - (k % 2) * 0.015, print(), b.art('boxprint:cat')); };
  one(-s.w / 4, 0, s.w / 2, s.h1); one(s.w / 4, 0, s.w / 2, s.h1); one(s.w / 4, s.h1, s.w / 2, s.h2 - s.h1);
};

const aquarium: PropBuilder = (b) => {
  const s = DIM.aquarium, m = b.body, t = b.theme, y0 = 0.62, gh = s.h - y0 - 0.07;
  m.box(s.w, y0 - 0.03, s.d, 0, (y0 - 0.03) / 2, 0, paint(t.accent2), 0.018); for (const x of [-1, 1]) m.box(s.w / 2 - 0.06, y0 - 0.16, 0.014, x * (s.w / 4 - 0.008), y0 / 2, s.d / 2 + 0.002, paint(shade(t.accent2, 1.15)), 0.006); m.box(s.w + 0.02, 0.05, s.d + 0.02, 0, y0 - 0.02, 0, satin(0x2f3a42), 0.01); m.box(s.w + 0.02, 0.07, s.d + 0.02, 0, s.h - 0.035, 0, satin(0x2f3a42), 0.014);
  m.at(0, y0 + gh / 2, -s.d / 2 + 0.03, () => m.label(s.w - 0.04, gh, 0, 0, 0, print(0.42), b.art('tank'))); m.box(s.w - 0.03, 0.05, s.d - 0.04, 0, y0 + 0.03, 0, { ...matte(0xf5dfae), p: 'speckle' }, 0.008);
  for (const [x, z, c, r, q] of [[-0.35, 0.05, 0xff8a3d, 0.06, 1], [0.15, 0.1, 0xffd84a, 0.05, -1], [0.42, -0.02, 0xff6b8a, 0.055, 1], [-0.05, -0.05, 0x8fe3ff, 0.045, 1]] as const) m.at(x, y0 + 0.2 + r * 3, z, () => { m.ball(r, r * 0.62, r * 0.35, 0, 0, 0, glow(c, 0.15), 10, 7); m.prism([[0, 0], [-r * 0.9, r * 0.6], [-r * 0.6, 0], [-r * 0.9, -r * 0.6]], 0.006, -r * 0.8, 0, 0, glow(c, 0.15)); m.ball(r * 0.13, r * 0.13, r * 0.1, r * 0.55, r * 0.12, r * 0.28, matte(0x22303a), 6, 4); }, 0, q > 0 ? 0.2 : Math.PI + 0.2);
  for (const x of [-0.55, 0.3, 0.55]) for (let i = 0; i < 4; i++) m.tube([[x + i * 0.02, y0 + 0.05, -0.1], [x + i * 0.05 - 0.05, y0 + 0.2, -0.1], [x + i * 0.03, y0 + 0.3 + i * 0.03, -0.08]], 0.009, satin(i % 2 ? 0x4fb06d : 0x7ccf7a), 0.003, 5);
  const g = { c: 0xcff4ff, r: 0.05, me: 0, e: 0, d: 1 }; b.glass.box(s.w - 0.01, gh, 0.008, 0, y0 + gh / 2, s.d / 2 - 0.008, g, 0.002); for (const x of [-1, 1]) b.glass.box(0.008, gh, s.d - 0.02, x * (s.w / 2 - 0.008), y0 + gh / 2, 0, g, 0.002);
};

const cart: PropBuilder = (b) => {
  const s = DIM.cart, m = b.body, t = b.theme, k = metal(0xdfe5e8), c = satin(t.accent);
  for (const x of [-1, 1]) for (const z of [-1, 1]) { m.at(x * 0.2, 0.045, z * 0.33, () => m.cyl(0.045, 0.026, 0, -0.013, 0, satin(0x3a3f47), 12), 0, 0, Math.PI / 2); m.box(0.02, 0.05, 0.02, x * 0.2, 0.1, z * 0.33, k, 0.004); }
  m.box(s.w - 0.08, 0.025, s.d - 0.12, 0, 0.13, 0, k, 0.006); const y0 = 0.38, y1 = 0.78, w0 = 0.21, w1 = 0.26, z0 = 0.32, z1 = 0.4;
  for (const x of [-1, 1]) m.tube([[x * 0.2, 0.13, 0.32], [x * 0.22, 0.2, -0.36], [x * 0.25, s.h - 0.02, -0.41]], 0.013, k, 0.013, 6);
  for (const [y, f] of [[y0, 0], [(y0 + y1) / 2, 0.5], [y1, 1]] as const) { const w = w0 + (w1 - w0) * f, z = z0 + (z1 - z0) * f; m.tube([[-w, y, -z], [w, y, -z], [w, y, z], [-w, y, z], [-w, y, -z]], f === 1 ? 0.012 : 0.006, f === 1 ? c : k, undefined, 6); }
  for (let i = 0; i <= 8; i++) { const f = i / 4 - 1; for (const q of [-1, 1]) { m.tube([[q * w0, y0, f * z0], [q * w1, y1, f * z1]], 0.004, k, 0.004, 4); if (i % 2 === 0) m.tube([[f * w0, y0, q * z0], [f * w1, y1, q * z1]], 0.004, k, 0.004, 4); } m.tube([[-w0, y0, f * z0], [w0, y0, f * z0]], 0.004, k, 0.004, 4); }
  m.at(-0.27, s.h - 0.01, -0.42, () => m.cyl(0.02, 0.54, 0, 0, 0, c, 10), 0, 0, -Math.PI / 2);
  sack(m, b, -0.06, y0 + 0.01, 0.1, 0.24, 0.36, 0.15, 1, 0.3); productBox(m, 0.1, y0 + 0.01, -0.12, 0.15, 0.21, 0.1, 0xffb703, b.art('toybox:1'), 0.4);
};

const wallShelf: PropBuilder = (b) => {
  const [w] = parseSize(b.variant, [1]) as [number], s = DIM.wall_shelf, t = b.theme, m = b.body;
  m.box(w, 0.04, s.d, 0, -0.05, 0, wood(t.wood), 0.012); m.box(w - 0.05, 0.034, s.d - 0.05, 0, -0.017, 0, plush(t.plushAlt), 0.012);
  for (const x of [-1, 1]) m.tube([[x * (w / 2 - 0.16), -0.07, s.d / 2 - 0.08], [x * (w / 2 - 0.16), -0.1, 0], [x * (w / 2 - 0.16), -0.25, -s.d / 2 + 0.02]], 0.013, metal(t.metal), 0.013, 7);
};

const platform: PropBuilder = (b) => {
  const [w, d, h] = parseSize(b.variant, [4, 4, 0.28]) as [number, number, number], t = b.theme, m = b.body, store = t.floor === 'vinyl';
  m.box(w, h - 0.03, d, 0, (h - 0.03) / 2, 0, store ? satin(0x8d6bd0) : { ...wood(t.woodDark), p: 'panel', d: 1.2 }, 0.01);
  for (const [x, z, a, l] of [[0, d / 2, 0, w], [0, -d / 2, 0, w], [w / 2, 0, 1, d], [-w / 2, 0, 1, d]] as const) m.box(a ? 0.07 : l + 0.02, 0.05, a ? l + 0.02 : 0.07, x - Math.sign(x) * 0.028, h - 0.025, z - Math.sign(z) * 0.028, store ? satin(t.accent3) : t.floor === 'checker' ? metal(t.metal) : wood(t.wood), 0.012);
  if (store) { m.at(0, h + 0.0005, 0, () => m.label(w - 0.1, d - 0.1, 0, 0, 0, plush(0x9ed67c), undefined, -Math.PI / 2)); return; }
  m.at(0, h - 0.004, 0, () => m.label(w - 0.1, d - 0.1, 0, 0, 0, matte(shade(t.woodDark, 0.8)), undefined, -Math.PI / 2));
  // Floorboards across the short side, each with its own tone.
  const n = Math.round((d - 0.1) / 0.15), pd = (d - 0.1) / n;
  for (let i = 0; i < n; i++) { let x = -w / 2 + 0.05; const end = w / 2 - 0.05; let first = true; while (x < end - 0.01) { const l = Math.min(end - x, first ? 0.5 + ((i * 7) % 5) * 0.25 : 1.4); first = false; const k = wood(shade(t.wood, 0.9 + b.rng() * 0.3)); m.at(x + l / 2, h + 0.0005, -d / 2 + 0.05 + pd * (i + 0.5), () => m.label(pd - 0.005, l - 0.005, 0, 0, 0, k, undefined, -Math.PI / 2, 0, Math.PI / 2)); x += l; } }
};
const step: PropBuilder = (b) => {
  const [w, d, h] = parseSize(b.variant, [1.6, 0.4, 0.14]) as [number, number, number], t = b.theme, m = b.body, store = t.floor === 'vinyl';
  m.box(w - 0.03, h - 0.03, d - 0.03, 0, (h - 0.03) / 2, 0, store ? satin(0x8d6bd0) : wood(t.woodDark), 0.008); m.box(w, 0.035, d, 0, h - 0.0175, 0, store ? satin(t.accent3) : wood(t.woodLight), 0.012); m.box(w > d ? w - 0.16 : d === 0 ? 0 : w - 0.14, 0.008, w > d ? d - 0.14 : d - 0.16, 0, h, 0, plush(t.plushAlt), 0.003);
};
const ramp: PropBuilder = (b) => {
  const [w, d, h] = parseSize(b.variant, [1, 1.4, 0.28]) as [number, number, number], t = b.theme, m = b.body, a = Math.atan2(h, d), l = Math.hypot(d, h);
  m.at(0, h / 2, 0, () => { m.box(w, 0.035, l, 0, -0.0175, 0, wood(t.woodLight), 0.01); m.box(w - 0.14, 0.008, l - 0.04, 0, 0.001, 0, plush(t.plushAlt), 0.003); for (let i = 1; i < 6; i++) m.box(w - 0.14, 0.014, 0.022, 0, 0.005, -l / 2 + (i * l) / 6, fabric(t.cream), 0.005); }, -a);
  for (const x of [-1, 1]) m.at(x * (w / 2 - 0.02), 0, 0, () => m.prism([[-d / 2, 0], [d / 2, 0], [d / 2, h - 0.03]], 0.03, 0, 0, 0, wood(t.wood)), 0, -Math.PI / 2);
};
const partition: PropBuilder = (b) => {
  const [w, h, th] = parseSize(b.variant, [3, 3, 0.16]) as [number, number, number], t = b.theme, m = b.body;
  m.box(w, h, th, 0, h / 2, 0, pattern(t.wall.upper, 'speckle', 0.6), 0.008); m.box(w + 0.012, t.wall.lowerH, th + 0.012, 0, t.wall.lowerH / 2, 0, pattern(t.wall.lower, 'panel', 1), 0.006); m.box(w + 0.03, 0.05, th + 0.04, 0, t.wall.lowerH + 0.01, 0, satin(t.wall.rail), 0.012); m.box(w + 0.025, 0.1, th + 0.03, 0, 0.05, 0, paint(t.trim), 0.008); m.box(w + 0.03, 0.09, th + 0.05, 0, h - 0.045, 0, paint(t.trim), 0.012);
  for (const x of [-1, 1]) m.box(0.07, h - 0.02, th + 0.035, x * (w / 2 - 0.035), h / 2, 0, satin(t.accent), 0.01);
  if (b.def.id === 'storage_wall_s1') { m.label(1.3, 1.67, 0, 1.85, th / 2 + 0.009, print(), b.art('art:0')); m.label(0.9, 1.26, 0, 1.75, -th / 2 - 0.009, print(), b.art('poster:1'), 0, Math.PI); }
  if (b.def.id === 'storage_wall_w') m.at(0, 0, 0, () => { m.label(0.95, 1.33, -0.7, 1.75, th / 2 + 0.009, print(), b.art('poster:1')); m.label(1.0, 1.29, 0.6, 1.75, th / 2 + 0.009, print(), b.art('art:3')); }, 0, Math.PI);
  if (b.def.id === 'storage_wall_s2') { m.at(0, 0, 0, () => m.label(1.5, 0.34, 0, 2.2, th / 2 + 0.009, print(), b.art('sign:員工倉庫|e4572e|ffffff'))); m.label(0.6, 0.84, 0.9, 1.65, th / 2 + 0.009, print(), b.art('poster:0')); }
};
const rug: PropBuilder = (b) => {
  const t = b.theme, m = b.detail, v = b.variant, k = { ...print(0, 0.95) };
  if (v === 'round') { m.cyl(1.35, 0.012, 0, 0, 0, plush(t.floor === 'checker' ? 0x2c4a3e : 0xd9694a), 48, 1.35, 0.004); m.disc(1.34, 0, 0.0125, 0, k, b.art(`rug:${t.rugRound}`), 48); return; }
  const [w, d] = v === 'lounge' ? [t.floor === 'vinyl' ? 3.6 : 3.7, t.floor === 'vinyl' ? 2.6 : 2.7] : v === 'study' ? [2.7, 2.1] : v === 'play' ? [3.6, 3.0] : [1.9, 0.9], key = v === 'lounge' ? t.rugLounge : v;
  m.box(w, 0.012, d, 0, 0.006, 0, plush(t.cream), 0.004); m.label(w - 0.012, d - 0.012, 0, 0.0128, 0, k, b.art(`rug:${key}`), -Math.PI / 2);
  if (v === 'lounge' || v === 'study') for (const x of [-1, 1]) for (let i = 0; i < 34; i++) m.label(0.09, 0.018, x * (w / 2 + 0.04), 0.004, -d / 2 + (i + 0.5) * (d / 34), fabric(t.cream), undefined, -Math.PI / 2);
};

export const STORE: Record<string, PropBuilder> = {
  gondola, wall_rack: wallRack, litter_stack: litterStack, feed_pile: feedPile, feed_sack: feedSack, toy_bin: toyBin, storage_rack: storageRack, carton_stack: cartonStack,
  aquarium, cart, wall_shelf: wallShelf, platform, step, ramp, partition, rug,
};
