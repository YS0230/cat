import { DIM } from '@shared/maps/recipes.ts';
import { card, ceramic, fabric, marble, matte, metal, paint, pattern, print, satin, shade, wood } from '../kit/mats.ts';
import type { Mesher } from '../kit/mesher.ts';
import type { PropBuild, PropBuilder } from '../kit/propBuild.ts';
import { BRAND_COLORS, bookStack, foliage, GREENS, knob, lampShade, leg, mug, pawPrints, plate, productBox, puddle, tin } from './common.ts';

/** Clear footprint radius on the floor in front of the prop for fallen things. */
function papers(m: Mesher, b: PropBuild, x: number, y: number, z: number, n: number): void {
  for (let i = 0; i < n; i++) m.at(x + (b.rng() - 0.5) * 0.7, y + 0.004 + i * 0.002, z + (b.rng() - 0.5) * 0.4, () => m.box(0.15, 0.002, 0.21, 0, 0, 0, matte([0xfffdf4, 0xfff0c9, 0xe4f3f5][i % 3]!), 0.0008), 0, b.rng() * 6);
}

const coffeeTable: PropBuilder = (b) => {
  const s = DIM.coffee_table, m = b.body, t = b.theme;
  if (b.variant === 'marble') {
    m.box(s.w, 0.05, s.d, 0, s.h - 0.025, 0, marble(0xfbf4ee), 0.02); m.box(s.w - 0.03, 0.018, s.d - 0.03, 0, s.h - 0.058, 0, metal(t.metal), 0.004);
    m.box(s.w * 0.62, 0.3, s.d * 0.55, 0, 0.19, 0, pattern(t.accent2, 'fluted', 1.4, 0.4), 0.03); m.box(s.w * 0.7, 0.04, s.d * 0.64, 0, 0.02, 0, metal(t.metal), 0.01);
  } else {
    m.box(s.w, 0.055, s.d, 0, s.h - 0.0275, 0, wood(t.wood), 0.022); m.box(s.w - 0.16, 0.05, s.d - 0.16, 0, s.h - 0.08, 0, wood(shade(t.wood, 0.85)), 0.008);
    for (const x of [-1, 1]) for (const z of [-1, 1]) leg(m, x * (s.w / 2 - 0.13), z * (s.d / 2 - 0.12), s.h - 0.06, wood(t.woodDark), 0.034, 0.05);
    m.box(s.w - 0.3, 0.025, s.d - 0.28, 0, 0.14, 0, wood(t.woodLight), 0.008);
    m.at(0, 0, 0, () => { bookStack(m, b, -0.25, 0.153, 0, 3, 1); m.cyl(0.13, 0.1, 0.25, 0.153, 0, { ...matte(t.cream), p: 'wicker', d: 5 }, 16, 0.15); });
  }
  b.part([-0.38, s.h, 0.12], { to: { p: [-0.1, 0.045, 0.1], r: [0, 0.6, 1.5] } }, (p) => mug(p, 0, 0, 0, t.accent2, 0x6b3d22, 1.15));
  b.part([-0.1, s.h, -0.18], { to: { p: [-0.25, 0, 0.05], r: [0, 0.9, 0] } }, (p) => { bookStack(p, b, 0, 0, 0, 2, 3); });
  b.debris([-0.38, s.h, 0.12], (d) => { puddle(d, 0.02, 0.003, 0.1, 0.13, 0x7a4526); pawPrints(d, [[0.35, 0, 1.2], [0.48, -0.1, 1.4], [0.62, 0.02, 1.3], [0.76, -0.1, 1.5]], 0.004); });
  b.debris([0.5, 0, s.d / 2 + 0.24], (d) => papers(d, b, 0, 0, 0, 5));
};

const diningTable: PropBuilder = (b) => {
  const s = DIM.dining_table, m = b.body, t = b.theme;
  m.box(s.w, 0.055, s.d, 0, s.h - 0.0275, 0, wood(t.wood), 0.02);
  m.box(s.w - 0.2, 0.08, 0.03, 0, s.h - 0.09, s.d / 2 - 0.12, wood(t.woodDark), 0.006); m.box(s.w - 0.2, 0.08, 0.03, 0, s.h - 0.09, -s.d / 2 + 0.12, wood(t.woodDark), 0.006);
  for (const x of [-1, 1]) for (const z of [-1, 1]) m.lathe([[0, 0], [0.026, 0], [0.032, 0.05], [0.042, 0.4], [0.05, 0.56], [0.036, 0.6], [0.052, 0.64], [0.052, s.h - 0.055]], x * (s.w / 2 - s.leg), 0, z * (s.d / 2 - s.leg), wood(t.woodDark), 12);
  // Runner with stripes, then four settings.
  m.box(s.w * 0.86, 0.006, 0.36, 0, s.h + 0.003, 0, fabric(t.cream), 0.002);
  for (const z of [-0.15, 0.15]) m.box(s.w * 0.86, 0.007, 0.022, 0, s.h + 0.0035, z, fabric(t.accent), 0.002);
  const setting = (g: Mesher, x: number, z: number, k: number) => g.at(x, s.h, z, () => {
    plate(g, 0, 0, 0, 0.13, 0xfffaf2, t.metal); g.lathe([[0, 0], [0.05, 0], [0.075, 0.035], [0.07, 0.036], [0.046, 0.008], [0, 0.008]], 0, 0.012, 0, ceramic(k ? t.accent2 : t.accent3), 16);
    g.box(0.012, 0.004, 0.17, 0.17, 0.004, 0, metal(0xe3e6e8), 0.002); g.box(0.014, 0.004, 0.17, -0.17, 0.004, 0, metal(0xe3e6e8), 0.002);
    mug(g, 0.17, 0, -0.17, k ? t.accent : t.cream, 0xe8b45a, 0.9);
  }, 0, z > 0 ? 0 : Math.PI);
  setting(m, -0.7, 0.38, 0); setting(m, -0.7, -0.38, 1); setting(m, 0.72, -0.38, 0);
  b.part([0.72, 0, 0.38], { to: { p: [0.02, 0, 0.09], r: [0, 0.7, 0] } }, (p) => setting(p, 0, 0, 1));
  b.debris([0, s.h, 0], (d) => { puddle(d, 0.35, 0.009, 0.24, 0.17, 0xe9a93f); pawPrints(d, [[-0.35, 0.3, 1.5], [-0.2, 0.2, 1.4], [-0.05, 0.31, 1.6], [0.1, 0.2, 1.5], [0.86, 0.02, 0.4], [0.98, -0.1, 0.5]], 0.01, 0xb0743c); });
  b.debris([0.45, 0, s.d / 2 + 0.42], (d) => {
    for (let i = 0; i < 5; i++) d.at((i - 2) * 0.12, 0.012, ((i * 7) % 3) * 0.1, () => d.prism([[0, 0], [0.09, 0.02], [0.05, 0.09]], 0.008, -0.04, -0.04, 0, ceramic(0xfffaf2)), -Math.PI / 2, 0, i * 1.7);
    mug(d, 0.32, 0.046, 0.05, t.cream); d.box(0.012, 0.005, 0.17, -0.3, 0.004, 0.1, metal(0xe3e6e8), 0.002);
  });
};

const roundTable: PropBuilder = (b) => {
  const s = DIM.round_table, m = b.body, t = b.theme;
  m.cyl(s.r, 0.032, 0, s.h - 0.032, 0, marble(0xfbf5ee), 28, s.r, 0.01); m.torus(s.r + 0.002, 0.011, 0, s.h - 0.02, 0, metal(t.metal), 30, 6);
  m.lathe([[0, 0], [0.24, 0], [0.24, 0.014], [0.08, 0.04], [0.032, 0.1], [0.026, 0.5], [0.05, 0.62], [0.12, s.h - 0.032]], 0, 0, 0, metal(t.metal), 18);
  m.at(0.2, s.h, -0.18, () => { m.box(0.1, 0.09, 0.05, 0, 0.045, 0, wood(t.wood), 0.008); m.box(0.085, 0.1, 0.03, 0, 0.055, 0, matte(0xfffdf6), 0.004); }, 0, 0.5);
  b.part([-0.16, s.h, 0.14], { to: { p: [0.02, 0.045, 0.06], r: [0, 0.4, 1.5] } }, (p) => mug(p, 0, 0, 0, t.accent, 0x9a5b32, 1.15));
  b.part([0.15, s.h, 0.16], { to: { p: [0.12, 0, 0.02], r: [0, 1.2, 0] } }, (p) => { plate(p, 0, 0, 0, 0.1, 0xfffaf2, t.metal); p.lathe([[0, 0], [0.045, 0], [0.055, 0.03], [0.04, 0.05], [0, 0.058]], 0, 0.012, 0, matte(0xc98a4b), 12, { soft: true }); });
  b.debris([0, s.h, 0], (d) => { puddle(d, -0.13, 0.003, 0.2, 0.11, 0x8c5230); pawPrints(d, [[-0.2, -0.16, 0.6], [-0.08, -0.22, 0.8], [0.05, -0.1, 0.7]], 0.004, 0x9a6b4a); });
  b.debris([0.5, 0, 0.35], (d) => { papers(d, b, 0, 0, 0, 4); mug(d, 0.12, 0.05, 0.1, t.cream); });
};

const desk: PropBuilder = (b) => {
  const s = DIM.desk, m = b.body, t = b.theme;
  m.box(s.w, s.top, s.d, 0, s.h - s.top / 2, 0, wood(t.woodLight), 0.014);
  for (const x of [-1, 1]) { m.box(s.side, s.h - s.top, s.d - 0.04, x * (s.w / 2 - s.side / 2), (s.h - s.top) / 2, 0, paint(t.accent2), 0.01); m.box(0.012, 0.26, 0.3, x * (s.w / 2 + 0.002), 0.42, 0, paint(shade(t.accent2, 1.15)), 0.004); }
  m.box(s.w - 0.12, 0.09, s.d - 0.08, 0, s.h - 0.095, -0.02, wood(t.wood), 0.006);
  for (const x of [-0.36, 0.36]) { m.box(0.62, 0.075, 0.014, x, s.h - 0.095, s.d / 2 - 0.055, wood(t.woodLight), 0.005); knob(m, x, s.h - 0.095, s.d / 2 - 0.036, t.metal); }
  // Lamp, plant, laptop.
  m.cyl(0.075, 0.02, -0.62, s.h, -0.16, metal(t.accent), 16); m.tube([[-0.62, s.h, -0.16], [-0.68, s.h + 0.26, -0.18], [-0.5, s.h + 0.42, -0.1]], 0.009, metal(t.metal));
  m.at(-0.5, s.h + 0.35, -0.08, () => lampShade(m, 0, 0, 0, 0.09, 0.035, 0.1, t.accent, 0.3), 0.35);
  m.at(-0.32, s.h, -0.17, () => { m.cyl(0.04, 0.07, 0, 0, 0, ceramic(t.cream), 12, 0.05); m.at(0, 0.06, 0, () => foliage(m, b, 9, 0.14, 0.05, GREENS)); });
  b.part([0.02, s.h, 0.02], { to: { p: [0.02, 0, 0.06], r: [0, -0.35, 0] } }, (p) => {
    p.box(0.36, 0.016, 0.25, 0, 0.009, 0, metal(0xc9ced3), 0.005); p.box(0.31, 0.003, 0.12, 0, 0.018, -0.03, satin(0x3c4048), 0.001);
    p.at(0, 0.014, -0.125, () => { p.box(0.36, 0.24, 0.012, 0, 0.12, 0, metal(0xc9ced3), 0.005); p.label(0.335, 0.215, 0, 0.12, 0.0075, print(0.35), b.art('laptop')); }, -0.28);
  });
  b.part([0.36, s.h, -0.18], { to: { p: [0.05, 0.035, 0.1], r: [0, 0, -1.45] } }, (p) => {
    p.lathe([[0, 0], [0.036, 0], [0.04, 0.1], [0.035, 0.1], [0.032, 0.01], [0, 0.01]], 0, 0, 0, ceramic(t.accent3), 12);
    [0xe0674a, 0x2f8a84, 0xf2b544, 0x5b7bd5].forEach((c, i) => p.tube([[(i - 1.5) * 0.01, 0.012, 0], [(i - 1.5) * 0.024, 0.17 + (i % 2) * 0.02, (i % 2) * 0.02 - 0.01]], 0.0055, paint(c), 0.004, 5));
  });
  b.debris([0, 0, s.d / 2 + 0.3], (d) => { papers(d, b, 0.2, 0, 0, 7); [0xe0674a, 0x2f8a84, 0xf2b544].forEach((c, i) => d.at(-0.35 + i * 0.2, 0.008, 0.1, () => d.tube([[-0.08, 0, 0], [0.08, 0, 0]], 0.0065, paint(c), 0.005, 6), 0, i * 1.1)); });
  b.debris([0, s.h, 0.2], (d) => pawPrints(d, [[-0.35, 0, 1.4], [-0.24, 0.08, 1.5], [0.3, 0.05, 1.5], [0.42, 0.12, 1.6]], 0.004));
};

const consoleTable: PropBuilder = (b) => {
  const s = DIM.console, m = b.body, t = b.theme;
  m.box(s.w, 0.04, s.d, 0, s.h - 0.02, 0, wood(t.wood), 0.012); m.box(s.w - 0.1, 0.1, s.d - 0.05, 0, s.h - 0.09, 0, wood(t.woodLight), 0.008);
  for (const x of [-1, 1]) { for (const z of [-1, 1]) m.box(0.045, s.h - 0.04, 0.045, x * (s.w / 2 - 0.03), (s.h - 0.04) / 2, z * (s.d / 2 - 0.03), wood(t.woodDark), 0.01); m.box(0.03, 0.03, s.d - 0.08, x * (s.w / 2 - 0.03), 0.16, 0, wood(t.woodDark), 0.006); }
  for (const x of [-0.42, 0.42]) knob(m, x, s.h - 0.09, s.d / 2 - 0.012, t.metal);
  m.at(0, s.h, 0, () => { bookStack(m, b, 0.02, 0, 0, 3, 2); });
};

const sideTable: PropBuilder = (b) => {
  const s = DIM.side_table, m = b.body, t = b.theme;
  m.cyl(s.r, 0.03, 0, s.h - 0.03, 0, wood(t.wood), 24, s.r, 0.01); m.torus(s.r - 0.012, 0.009, 0, s.h, 0, wood(t.woodDark), 24, 6);
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; leg(m, Math.cos(a) * 0.13, Math.sin(a) * 0.13, s.h - 0.03, wood(t.woodDark), 0.02, 0.05); }
  m.cyl(0.14, 0.014, 0, 0.2, 0, wood(t.woodLight), 18);
  if (b.def.id === 'side_table_1') { m.lathe([[0, 0], [0.06, 0], [0.075, 0.06], [0.03, 0.15], [0.014, 0.17], [0.014, 0.22]], 0, s.h, 0, ceramic(t.accent2), 16, { soft: true }); lampShade(m, 0, s.h + 0.2, 0, 0.14, 0.09, 0.17, 0xffe3ad); }
};

const plinth: PropBuilder = (b) => {
  const s = DIM.plinth, m = b.body, t = b.theme;
  m.box(s.w, 0.06, s.w, 0, 0.03, 0, marble(0xf8f0e6), 0.012); m.box(s.w - 0.07, s.h - 0.1, s.w - 0.07, 0, s.h / 2, 0, pattern(t.cream, 'fluted', 1.6, 0.5), 0.012); m.box(s.w, 0.05, s.w, 0, s.h - 0.025, 0, marble(0xf8f0e6), 0.014);
};

const checkout: PropBuilder = (b) => {
  const s = DIM.checkout, m = b.body, t = b.theme, other = b.variant === 'b';
  m.box(s.w - 0.06, 0.08, s.d - 0.06, 0, 0.04, 0, satin(0x4b5a66), 0.01); m.box(s.w, s.h - 0.14, s.d, 0, 0.08 + (s.h - 0.14) / 2, 0, paint(other ? t.accent2 : t.accent), 0.03);
  m.box(s.w + 0.02, 0.06, s.d + 0.02, 0, s.h - 0.03, 0, wood(t.woodLight), 0.018);
  for (const z of [-1, 1]) m.at(0, 0, 0, () => { m.box(s.w - 0.16, 0.42, 0.014, 0, 0.43, s.d / 2, paint(t.cream), 0.006); m.label(1.36, 0.31, 0, 0.43, s.d / 2 + 0.0085, print(), b.art('sign:結帳櫃台|e4572e|ffffff')); }, 0, z > 0 ? 0 : Math.PI);
  m.box(1.05, 0.012, 0.42, -0.42, s.h + 0.004, 0, satin(0x3f474f), 0.004);
  m.at(0.72, s.h, 0, () => { m.box(0.34, 0.1, 0.32, 0, 0.05, 0, satin(0xf4f7f8), 0.014); m.box(0.3, 0.02, 0.11, 0, 0.108, 0.07, satin(0x59636c), 0.005); m.at(0, 0.1, -0.08, () => { m.box(0.3, 0.22, 0.03, 0, 0.14, 0, satin(0xf4f7f8), 0.01); m.label(0.26, 0.18, 0, 0.14, 0.017, print(0.5), b.art('register')); }, -0.2); }, 0, Math.PI);
  // Impulse goods: the part a cat sweeps off.
  b.part([-0.55, s.h + 0.01, 0.02], { to: { p: [0.1, 0, 0.12], r: [0, 0.8, 0] } }, (p) => { for (let i = 0; i < 3; i++) tin(p, b, i * 0.11 - 0.1, 0, 0, i); });
  b.part([0.24, s.h, 0.1], { to: { p: [0.02, 0.06, 0.08], r: [1.45, 0.3, 0] } }, (p) => { p.box(0.2, 0.2, 0.05, 0, 0.1, 0, card(0xe8b877), 0.006); for (let i = 0; i < 4; i++) p.label(0.09, 0.125, (i % 2) * 0.095 - 0.048, 0.07 + Math.floor(i / 2) * 0.09, 0.027 + i * 0.001, print(), b.art(`snack:${i}`)); });
  b.debris([0, s.h, 0], (d) => { pawPrints(d, [[-0.85, 0.15, 1.5], [-0.7, 0.05, 1.5], [0.05, -0.1, 1.5], [0.2, -0.2, 1.4]], 0.012, 0xd8e2e6);
    // A receipt roll unwinding over the edge.
    d.box(0.075, 0.004, 0.36, 0.5, 0.006, 0.2, matte(0xffffff), 0.001); d.box(0.075, 0.56, 0.004, 0.5, -0.27, s.d / 2 + 0.02, matte(0xffffff), 0.001); });
  b.debris([-0.2, 0, s.d / 2 + 0.3], (d) => { for (let i = 0; i < 5; i++) d.at(i * 0.17 - 0.3, 0.05, ((i * 5) % 3) * 0.1, () => tin(d, b, 0, -0.037, 0, i), 1.57, i); d.box(0.075, 0.004, 0.5, 0.72, 0.004, -0.08, matte(0xffffff), 0.001); });
};

const displayTable: PropBuilder = (b) => {
  const s = DIM.display_table, m = b.body, t = b.theme;
  m.box(s.w - 0.02, s.h - 0.05, s.d - 0.02, 0, (s.h - 0.05) / 2, 0, pattern(t.accent, 'fluted', 0.7, 0.85), 0.02); m.box(s.w + 0.03, 0.05, s.d + 0.03, 0, s.h - 0.025, 0, wood(t.woodLight), 0.014);
  m.box(s.w, 0.1, s.d + 0.004, 0, s.h - 0.11, 0, fabric(t.accent3), 0.01);
  for (const z of [-1, 1]) m.at(0, 0, 0, () => m.label(0.62, 0.44, 0, 0.27, s.d / 2 + 0.004, print(), b.art('sale')), 0, z > 0 ? 0 : Math.PI);
  m.at(0, s.h, -0.36, () => { m.box(0.03, 0.62, 0.03, 0, 0.31, 0, metal(t.metal), 0.006); m.box(0.5, 0.36, 0.02, 0, 0.72, 0, paint(t.cream), 0.008); m.label(0.47, 0.335, 0, 0.72, 0.012, print(), b.art('sale')); m.label(0.47, 0.335, 0, 0.72, -0.012, print(), b.art('sale'), 0, Math.PI); });
  for (let i = 0; i < 4; i++) productBox(m, -0.6 + (i % 2) * 0.16, s.h, -0.32 + Math.floor(i / 2) * 0.13, 0.13, 0.17, 0.09, BRAND_COLORS[i]!, b.art(`toybox:${i}`), 0.1 * i);
  b.part([0.05, s.h, 0.28], { to: { p: [0.02, 0, 0.1], r: [0, 0.8, 0] } }, (p) => { for (let i = 0; i < 3; i++) productBox(p, i * 0.15 - 0.15, 0, 0, 0.13, 0.17, 0.09, BRAND_COLORS[i + 2]!, b.art(`toybox:${i + 1}`)); });
  b.debris([0.1, 0, s.d / 2 + 0.3], (d) => { for (let i = 0; i < 5; i++) d.at(i * 0.24 - 0.5, 0.046, ((i * 7) % 3) * 0.12, () => productBox(d, 0, -0.085, 0, 0.13, 0.17, 0.09, BRAND_COLORS[i]!, b.art(`toybox:${i}`)), -1.57, 0, i * 1.3); });
  b.debris([0, s.h, 0], (d) => pawPrints(d, [[-0.4, 0.38, 1.5], [-0.27, 0.3, 1.5], [0.3, -0.05, 0.6], [0.4, -0.2, 0.7]], 0.004));
};

export const TABLES: Record<string, PropBuilder> = {
  coffee_table: coffeeTable, dining_table: diningTable, round_table: roundTable, desk, console: consoleTable, side_table: sideTable, plinth,
  checkout, display_table: displayTable,
};
