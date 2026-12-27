import { DIM } from '@shared/maps/recipes.ts';
import { card, fabric, matte, metal, paint, plush, print, satin, shade, wood } from '../kit/mats.ts';
import type { PropBuilder } from '../kit/propBuild.ts';
import { book, foliage, GREENS, productBox } from './common.ts';

/** Three hinged cloth panels that break the view across an open floor. */
const foldingScreen: PropBuilder = (b) => {
  const s = DIM.folding_screen, t = b.theme, m = b.body, w = s.w / 3 + 0.03, frame = wood(t.woodDark);
  for (const i of [-1, 0, 1]) m.at(i * (s.w / 3), 0, 0, () => {
    for (const x of [-1, 1]) m.box(0.035, s.h - 0.03, 0.035, x * (w / 2 - 0.018), (s.h - 0.03) / 2 + 0.03, 0, frame, 0.008);
    for (const y of [0.1, s.h * 0.5, s.h - 0.02]) m.box(w - 0.05, 0.035, 0.028, 0, y, 0, frame, 0.006);
    m.box(w - 0.06, s.h * 0.45, 0.012, 0, s.h * 0.74, 0, fabric(i ? t.cream : t.accent3), 0.003); m.box(w - 0.06, s.h * 0.38, 0.012, 0, s.h * 0.3, 0, fabric(i ? t.accent2 : t.cream), 0.003);
    for (const f of [1, -1]) m.at(0, s.h * 0.74, f * 0.008, () => { m.disc(0.075, 0, 0, 0, fabric(t.accent), undefined, 14); for (const a of [-0.75, -0.25, 0.25, 0.75]) m.disc(0.032, Math.sin(a) * 0.12, 0, -f * Math.cos(a) * 0.12, fabric(t.accent), undefined, 10); }, f * Math.PI / 2);
  }, 0, i === 0 ? 0.22 : -0.22);
};

/** Cardboard cat, life-size for a tiger. */
const standee: PropBuilder = (b) => {
  const s = DIM.standee, t = b.theme, m = b.body, c = b.variant === 'b' ? 0x6d7f8f : 0xffa24a, out = matte(0xfffaf0), fur = matte(c), ink = matte(0x3a2a24);
  const shape: (readonly [number, number])[] = [[-0.26, 0], [0.26, 0], [0.3, 0.3], [0.2, 0.62], [0.32, 0.74], [0.34, 0.95], [0.3, 1.22], [0.13, 1.1], [-0.13, 1.1], [-0.3, 1.22], [-0.34, 0.95], [-0.32, 0.74], [-0.2, 0.62], [-0.3, 0.3]];
  m.prism(shape, 0.03, 0, 0, 0, out); m.prism(shape.map(([x, y]) => [x * 0.9, 0.02 + y * 0.97] as const), 0.036, 0, 0, 0, fur);
  for (const f of [1, -1]) m.at(0, 0, 0, () => {
    m.at(0, 0, 0.0195, () => {
      const dot = (x: number, y: number, r: number, k: typeof fur, sz = 1, z = 0) => m.at(x, y, z, () => m.disc(r, 0, 0, 0, k, undefined, 14, sz), Math.PI / 2);
      dot(0, 0.32, 0.17, out, 1.45); for (const x of [-1, 1]) { dot(x * 0.13, 0.9, 0.035, ink, 1.25, 0.001); dot(x * 0.12, 0.915, 0.011, out, 1, 0.002); dot(x * 0.2, 0.82, 0.032, matte(0xff8fa0), 0.7, 0.001); }
      dot(0, 0.84, 0.018, matte(0xf07a8a), 0.8, 0.001);
      for (const x of [-1, 1]) m.tube([[0, 0.82, 0.001], [x * 0.03, 0.79, 0.001], [x * 0.065, 0.805, 0.001]], 0.006, ink, 0.004, 4);
      for (const x of [-0.07, 0, 0.07]) m.box(0.022, 0.09, 0.003, x, 1.02, 0, matte(shade(c, 0.72)), 0.001);
      m.label(0.42, 0.105, 0, 0.5, 0.004, print(), b.art(f > 0 ? 'sign:免費試吃|e4572e|ffffff' : 'sign:玩具天地|f25f5c|ffffff'));
    });
  }, 0, f > 0 ? 0 : Math.PI);
  m.prism([[-0.02, 0], [0.02, 0], [0.02, 0.4]], 0.02, 0, 0, 0, card(0xd3a26c)); m.box(s.w * 0.9, 0.025, 0.2, 0, 0.0125, 0, paint(t.accent2), 0.006);
};

/** Revolving rack of treat pouches. */
const spinnerRack: PropBuilder = (b) => {
  const s = DIM.spinner_rack, t = b.theme, m = b.body, g = b.detail;
  m.cyl(s.r, 0.06, 0, 0, 0, satin(t.accent), 20, s.r * 0.9, 0.015); m.cyl(0.03, s.h - 0.08, 0, 0.05, 0, metal(t.metal), 10); m.lathe([[0.2, 0], [0.21, 0.05], [0.12, 0.09], [0, 0.1]], 0, s.h - 0.1, 0, satin(t.accent3), 18);
  for (let l = 0; l < 3; l++) {
    const y = 0.2 + l * 0.38; m.cyl(s.r * 0.86, 0.018, 0, y - 0.02, 0, metal(t.metal), 16);
    for (let i = 0; i < 6; i++) g.at(0, 0, 0, () => productBox(g, 0, y, s.r * 0.68, 0.18, 0.27, 0.05, [0xff8a4c, 0x3fa7a0, 0xf2b632, 0xe2607f, 0x5b7bd5, 0x79b04a][(i + l * 2) % 6]!, b.art(`snack:${(i + l * 2) % 6}`)), 0, (i / 6) * 6.283 + l * 0.35);
  }
};

/** Planter with a climbing lattice. */
const trellis: PropBuilder = (b) => {
  const s = DIM.trellis, t = b.theme, m = b.body, w = wood(t.wood), y0 = 0.36;
  m.box(s.w, y0, s.d, 0, y0 / 2, 0, wood(t.woodDark), 0.018); m.box(s.w + 0.03, 0.035, s.d + 0.03, 0, y0, 0, satin(t.metal), 0.01); m.box(s.w - 0.07, 0.03, s.d - 0.07, 0, y0 + 0.012, 0, matte(0x4a3226), 0.005);
  for (const x of [-1, 1]) m.box(0.045, s.h - y0, 0.045, x * (s.w / 2 - 0.05), (s.h + y0) / 2, 0, w, 0.01);
  m.box(s.w - 0.04, 0.045, 0.045, 0, s.h - 0.02, 0, w, 0.01);
  for (let i = 0; i < 7; i++) m.at(-s.w / 2 + 0.2 + i * ((s.w - 0.4) / 6), (s.h + y0) / 2, 0, () => m.box(0.018, 0.96, 0.012, 0, 0, i % 2 ? 0.007 : -0.007, w, 0.003), 0, 0, i % 2 ? 0.32 : -0.32);
  const tip = (x: number, y: number, z: number, n: number, len: number) => m.at(x, y, z, () => foliage(m, b, n, len, 0.12, GREENS, [0.2, 1.5], 0.9));
  for (let i = 0; i < 5; i++) tip(-s.w / 2 + 0.16 + i * ((s.w - 0.32) / 4), y0 + 0.02, i % 2 ? 0.05 : -0.05, 6, 0.32);
  for (const [x, y] of [[-0.55, 0.72], [-0.2, 0.98], [0.12, 0.74], [0.45, 1.0], [0.6, 0.7], [-0.5, 1.12]] as const) { tip(x, y, 0.02, 5, 0.19); m.ball(0.032, 0.028, 0.032, x + 0.05, y + 0.06, b.rng() > 0.5 ? 0.06 : -0.06, matte(b.rng() > 0.5 ? t.accent : 0xfff3d8), 8, 6); }
};

/** Cardboard playhouse: a cat runs through it or sits on the roof. */
const catHouse: PropBuilder = (b) => {
  const s = DIM.cat_house, t = b.theme, m = b.body, store = b.variant === 'store', k = store ? paint(t.accent3) : card(0xdba970), roof = store ? paint(t.accent) : card(0xc98f55), x = s.w / 2;
  for (const f of [-1, 1]) {
    m.box(s.t, s.h - 0.05, s.d, f * (x - s.t / 2), (s.h - 0.05) / 2, 0, k, 0.008);
    m.at(f * (x + 0.001), 0.36, 0, () => { m.disc(0.115, 0, 0, 0, matte(0xfffaf0), undefined, 18); m.disc(0.09, 0, 0.002, 0, matte(0x4a3024), undefined, 18); for (const e of [-1, 1]) m.at(0, 0.001, e * 0.085, () => m.disc(0.036, -0.09, 0, 0, matte(0xfffaf0), undefined, 3)); }, 0, 0, -f * Math.PI / 2);
    // Arched door trim on both open ends.
    m.at(0, 0, f * (s.d / 2 - 0.015), () => { for (const e of [-1, 1]) m.box(0.045, s.h - 0.06, 0.02, e * (x - 0.045), (s.h - 0.06) / 2, 0, roof, 0.004); m.box(s.w - 0.06, 0.05, 0.02, 0, s.h - 0.085, 0, roof, 0.004); m.label(0.44, 0.09, 0, s.h - 0.095, f * 0.0115, print(), b.art(store ? 'sign:免費試吃|e4572e|ffffff' : 'boxprint:cat'), 0, f > 0 ? 0 : Math.PI); });
  }
  m.box(s.w + 0.08, 0.045, s.d + 0.1, 0, s.h - 0.0225, 0, roof, 0.012); m.box(s.w - 0.12, 0.02, s.d - 0.04, 0, 0.012, 0, plush(t.accent2), 0.008); m.box(s.w - 0.1, 0.006, s.d - 0.08, 0, s.h, 0, plush(store ? t.accent2 : t.plushAlt), 0.003);
};

const cushionStack: PropBuilder = (b) => {
  const s = DIM.cushion_stack, t = b.theme, m = b.body, n = 3, h = s.h / n;
  [t.accent2, t.accent3, t.accent].forEach((c, i) => m.at((i - 1) * 0.02, i * h + h / 2, (1 - i) * 0.02, () => {
    m.lathe([[0, -0.5], [0.8, -0.5], [0.97, -0.28], [1, 0], [0.97, 0.28], [0.8, 0.5], [0, 0.56]].map(([r, y]) => [r! * s.r, y! * h] as const), 0, 0, 0, i === 1 ? plush(c) : fabric(c), 22, { soft: true });
    m.torus(s.r * 1.0, 0.009, 0, 0, 0, fabric(shade(c, 0.75)), 22, 4); if (i === 2) m.ball(0.03, 0.014, 0.03, 0, 0.55 * h, 0, fabric(shade(c, 0.7)), 10, 5);
  }, 0, i * 1.1));
};

const foamBlocks: PropBuilder = (b) => {
  const s = DIM.foam_blocks, t = b.theme, m = b.body, w = s.w / 3;
  [t.accent, t.accent3, t.accent2].forEach((c, i) => m.at((i - 1) * w, s.h / 2, (i - 1) * 0.015, () => {
    m.box(w - 0.02, s.h, s.d, 0, 0, 0, fabric(c), 0.045);
    for (const f of [1, -1]) m.at(0, 0, f * (s.d / 2 + 0.001), () => { if (i === 1) { m.disc(0.1, 0, 0, 0.02, fabric(t.cream), undefined, 16); for (const a of [-0.8, -0.27, 0.27, 0.8]) m.disc(0.038, Math.sin(a) * 0.15, 0, 0.02 - f * Math.cos(a) * 0.15, fabric(t.cream), undefined, 10); } else m.disc(0.12, 0, 0, 0, fabric(t.cream), undefined, i ? 4 : 20); }, f * Math.PI / 2);
  }, 0, (i - 1) * 0.05));
};

/** Waist-high bookcase used as a room divider, open on both sides. */
const lowShelf: PropBuilder = (b) => {
  const s = DIM.low_shelf, t = b.theme, m = b.body, g = b.detail, k = wood(t.wood), th = 0.035;
  for (const x of [-1, 0, 1]) m.box(th, s.h - 0.05, s.d - 0.01, x * (s.w / 2 - th / 2), (s.h - 0.05) / 2, 0, k, 0.007);
  for (const y of [0.07, 0.42]) m.box(s.w - 0.02, th, s.d - 0.02, 0, y, 0, k, 0.006);
  m.box(s.w + 0.03, 0.04, s.d + 0.03, 0, s.h - 0.02, 0, wood(t.woodDark), 0.01); m.box(s.w - 0.04, s.h - 0.1, 0.012, 0, s.h / 2, 0, paint(t.accent2), 0.003);
  for (const f of [1, -1]) g.at(0, 0, 0, () => {
    for (const [cx, y, first] of [[-0.35, 0.09, 0], [0.35, 0.09, 3], [-0.35, 0.44, 5], [0.35, 0.44, 8]] as const) {
      if ((first + (f > 0 ? 0 : 1)) % 2) { g.box(0.5, 0.2, 0.13, cx, y + 0.1, 0.09, { ...matte(0xe0b070), p: 'wicker', d: 4 }, 0.02); continue; }
      for (let i = 0; i < 9; i++) { const h = 0.2 + ((i * 5 + first) % 4) * 0.018; book(g, b, cx - 0.24 + i * 0.05, y + h / 2, 0.09, 0.044, h, 0.13, i + first); }
    }
  }, 0, f > 0 ? 0 : Math.PI);
  m.at(-0.42, s.h, 0, () => { m.lathe([[0, 0], [0.06, 0], [0.085, 0.09], [0.075, 0.1], [0, 0.09]], 0, 0, 0, satin(t.accent), 14, { soft: true }); m.at(0, 0.09, 0, () => foliage(m, b, 9, 0.2, 0.07, GREENS, [0.2, 1.3], 0.9)); });
};

export const COVER: Record<string, PropBuilder> = {
  folding_screen: foldingScreen, standee, spinner_rack: spinnerRack, trellis, cat_house: catHouse, cushion_stack: cushionStack, foam_blocks: foamBlocks, low_shelf: lowShelf,
};
