import { DIM, parseSize } from '@shared/maps/recipes.ts';
import { fabric, metal, paint, plush, satin, shade, wood, type Mat } from '../kit/mats.ts';
import type { Mesher } from '../kit/mesher.ts';
import type { PropBuild, PropBuilder } from '../kit/propBuild.ts';
import { clawMarks, fluffPile, leg } from './common.ts';

interface SeatDim { w: number; d: number; h: number; seat: number; arm: number; armH: number; back: number }

function cushion(m: Mesher, x: number, y: number, z: number, s: number, mat: Mat, rx: number, ry: number, rz: number): void {
  m.at(x, y, z, () => { m.pillow(s, s, s * 0.34, 0, 0, 0, mat, 0.6, 4); m.ball(0.014, 0.014, 0.01, 0, 0, s * 0.21, satin(shade(mat.c, 0.8)), 6, 4); }, rx, ry, rz);
}

function upholstered(b: PropBuild, s: SeatDim, color: number, seats: number, tufted: boolean): void {
  const t = b.theme, m = b.body, f = tufted ? plush(color) : fabric(color), dark = fabric(shade(color, 0.86));
  const inner = s.w - s.arm * 2, cw = inner / seats, zc = s.back / 2;
  const legMat = tufted ? metal(t.metal) : wood(t.woodDark);
  for (const x of [-1, 1]) for (const z of [-1, 1]) leg(m, x * (s.w / 2 - 0.12), z * (s.d / 2 - 0.12), 0.12, legMat, 0.03, 0.02);
  m.box(s.w - 0.03, 0.2, s.d - 0.05, 0, 0.2, 0, dark, 0.035);
  // Seat, back and arms as separate cushions with visible gaps between them.
  for (let i = 0; i < seats; i++) {
    const x = -inner / 2 + cw * (i + 0.5);
    m.pillow(cw - 0.008, 0.2, s.d - s.back + 0.03, x, s.seat - 0.09, zc, f, 0.16, 5);
    m.tube([[x - cw / 2 + 0.05, s.seat - 0.145, s.d / 2 + 0.014], [x + cw / 2 - 0.05, s.seat - 0.145, s.d / 2 + 0.014]], 0.007, fabric(shade(color, 1.25)));
  }
  m.box(s.w - 0.1, s.h - 0.3, 0.14, 0, 0.26 + (s.h - 0.36) / 2, -s.d / 2 + 0.085, dark, 0.05);
  const bz = -s.d / 2 + s.back / 2 + 0.04, bh = s.h - s.seat + 0.1;
  if (tufted) {
    const n = Math.round((s.w - 0.1) / 0.17), w = (s.w - 0.1) / n;
    for (let i = 0; i < n; i++) m.pillow(w + 0.004, bh - Math.abs(i - (n - 1) / 2) * 0.014, 0.2, -s.w / 2 + 0.05 + w * (i + 0.5), s.seat + bh / 2 - 0.06, bz, f, 0.22, 3);
  } else for (let i = 0; i < seats; i++) m.at(-inner / 2 + cw * (i + 0.5), s.seat + bh / 2 - 0.06, bz, () => {
    m.pillow(cw - 0.01, bh, 0.23, 0, 0, 0, f, 0.3, 5);
    for (const q of [-0.25, 0.25]) m.ball(0.017, 0.017, 0.012, q * cw, 0.03, 0.135, dark, 6, 4);
  }, -0.08);
  for (const x of [-1, 1]) {
    m.pillow(s.arm, s.armH - 0.12, s.d - 0.06, x * (s.w / 2 - s.arm / 2), 0.12 + (s.armH - 0.12) / 2, 0.015, f, 0.1, 5);
    m.torus(s.arm * 0.34, 0.007, x * (s.w / 2 - s.arm / 2), s.armH - 0.14, s.d / 2 - 0.018, fabric(shade(color, 1.25)), 16, 5, Math.PI * 2, Math.PI / 2);
  }
}

const seatProp = (s: SeatDim, seats: number): PropBuilder => (b) => {
  const t = b.theme, velvet = b.variant === 'velvet', color = velvet ? (seats > 1 ? t.sofa : t.sofa2) : b.variant === 'pet' ? t.sofa : b.variant === 'mustard' ? t.accent3 : seats > 1 ? t.sofa : t.sofa2;
  upholstered(b, s, color, seats, velvet);
  const m = b.body, pz = -s.d / 2 + s.back + 0.12, ix = s.w / 2 - s.arm - 0.2;
  if (seats > 1) {
    cushion(m, -ix, s.seat + 0.21, pz, 0.38, fabric(t.accent2), -0.3, 0.25, 0.1);
    cushion(m, -ix + 0.3, s.seat + 0.18, pz + 0.07, 0.33, fabric(t.cushion), -0.35, 0.1, -0.12);
    b.part([ix, s.seat + 0.2, pz], { to: { p: [-0.05, -s.seat - 0.13, s.d / 2 + 0.42], r: [-1.25, 0.7, 0] }, arc: 0.35, time: 0.6 }, (p) => cushion(p, 0, 0, 0, 0.38, fabric(t.cushion), -0.3, -0.25, -0.08));
    // Throw blanket over one arm.
    const bx = s.w / 2 - s.arm / 2;
    m.box(s.arm + 0.035, 0.022, 0.42, bx, s.armH + 0.014, 0.06, plush(t.cream), 0.01);
    m.box(0.022, 0.34, 0.42, bx + s.arm / 2 + 0.012, s.armH - 0.16, 0.06, plush(t.cream), 0.01); m.box(0.022, 0.16, 0.42, bx - s.arm / 2 - 0.012, s.armH - 0.07, 0.06, plush(t.cream), 0.01);
    for (const z of [-0.07, 0.01, 0.15]) { m.box(s.arm + 0.04, 0.024, 0.035, bx, s.armH + 0.0155, 0.06 + z, plush(t.accent3), 0.004); m.box(0.024, 0.345, 0.035, bx + s.arm / 2 + 0.0135, s.armH - 0.16, 0.06 + z, plush(t.accent3), 0.004); }
  } else b.part([0, s.seat + 0.18, pz], { to: { p: [0.25, -s.seat - 0.11, s.d / 2 + 0.35], r: [-1.2, 0.5, 0] }, arc: 0.3, time: 0.6 }, (p) => cushion(p, 0, 0, 0, 0.36, fabric(t.cushion), -0.32, 0, 0.1));
  b.debris([0, 0, 0], (d) => {
    clawMarks(d, -s.w * 0.18, 0.26, s.d / 2 + 0.028, 0.3); if (seats > 1) clawMarks(d, s.w * 0.16, 0.27, s.d / 2 + 0.028, 0.26);
    clawMarks(d, s.w / 2 - s.arm / 2, s.armH - 0.24, s.d / 2 + 0.012, 0.3);
    d.at(-s.w * 0.1, 0, -s.d / 2 + 0.012, () => clawMarks(d, 0, s.h * 0.55, 0, 0.36), 0, Math.PI);
    fluffPile(d, -s.w * 0.2, 0, s.d / 2 + 0.18); fluffPile(d, s.w * 0.3, 0, s.d / 2 + 0.12);
  });
};

const bench: PropBuilder = (b) => {
  const [w] = parseSize(b.variant, [2]) as [number], s = DIM.bench, t = b.theme, m = b.body;
  m.box(w - 0.04, 0.07, s.d - 0.08, 0, 0.035, -0.02, wood(t.woodDark), 0.01);
  m.box(w, 0.26, s.d - 0.02, 0, 0.2, 0, paint(t.trim), 0.012);
  const n = Math.max(2, Math.round(w / 0.8)), cw = w / n;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + cw * (i + 0.5);
    m.box(cw - 0.06, 0.18, 0.016, x, 0.2, s.d / 2 - 0.006, paint(shade(t.trim, 0.94)), 0.005);
    m.box(cw - 0.16, 0.1, 0.012, x, 0.2, s.d / 2 + 0.004, paint(t.trim), 0.004);
    m.ball(0.018, 0.018, 0.018, x, 0.2, s.d / 2 + 0.022, metal(t.metal), 8, 6);
    m.pillow(cw - 0.012, 0.15, s.d - 0.01, x, 0.4, 0, fabric(i % 2 ? t.sofa2 : shade(t.sofa2, 1.12)), 0.16, 5);
  }
  const cols = [t.accent, t.cushion, t.cream, t.accent3];
  for (let i = 0; i < Math.round(w / 0.9); i++) if (i !== 1) cushion(m, -w / 2 + 0.3 + i * 0.86, 0.63, -s.d / 2 + 0.13, 0.35, fabric(cols[i % 4]!), -0.24, 0.1 - (i % 3) * 0.1, (i % 2) * 0.16 - 0.08);
  b.part([-w / 2 + 1.16, 0.62, -s.d / 2 + 0.13], { to: { p: [0.15, -0.54, s.d + 0.1], r: [-1.2, 0.9, 0] }, arc: 0.3, time: 0.6 }, (p) => cushion(p, 0, 0, 0, 0.36, fabric(t.accent), -0.24, 0, 0.1));
  b.debris([0, 0, 0], (d) => {
    for (const x of [-w * 0.3, w * 0.12, w * 0.36]) d.at(x, 0.4, s.d / 2 + 0.008, () => clawMarks(d, 0, 0, 0, 0.13));
    d.at(w * 0.02, 0.484, 0.06, () => clawMarks(d, 0, 0, 0, 0.3), -Math.PI / 2);
    fluffPile(d, -w * 0.28, 0, s.d / 2 + 0.2); fluffPile(d, w * 0.2, 0, s.d / 2 + 0.14);
  });
};

const banquette: PropBuilder = (b) => {
  const [w] = parseSize(b.variant, [3]) as [number], s = DIM.banquette, t = b.theme, m = b.body;
  m.box(w, 0.08, s.d - 0.1, 0, 0.04, -0.04, wood(t.woodDark), 0.01);
  m.box(w, 0.24, s.d - 0.04, 0, 0.2, -0.01, { ...wood(t.wood), p: 'panel', d: 1.2 }, 0.015);
  m.box(w, 0.02, s.d, 0, 0.325, 0, metal(t.metal), 0.004);
  const n = Math.round(w / 0.86), cw = w / n;
  for (let i = 0; i < n; i++) m.pillow(cw - 0.01, 0.15, s.d - 0.1, -w / 2 + cw * (i + 0.5), 0.4, 0.05, plush(t.sofa2), 0.18, 5);
  m.box(w, s.backH - 0.34, 0.07, 0, 0.33 + (s.backH - 0.34) / 2, -s.d / 2 + 0.04, wood(t.woodDark), 0.015);
  const k = Math.round(w / 0.19), kw = w / k;
  for (let i = 0; i < k; i++) m.pillow(kw + 0.003, 0.52, 0.15, -w / 2 + kw * (i + 0.5), 0.71, -s.d / 2 + 0.12, plush(t.sofa2), 0.25, 3);
  m.box(w + 0.02, 0.035, 0.12, 0, s.backH + 0.005, -s.d / 2 + 0.07, metal(t.metal), 0.008);
  for (const [x, c, r] of [[-w * 0.42, t.accent, 0.1], [-w * 0.05, t.cushion, -0.1], [w * 0.4, t.accent, 0.12]] as const) cushion(m, x, 0.67, -0.1, 0.37, fabric(c), -0.28, 0, r);
  b.part([w * 0.18, 0.67, -0.1], { to: { p: [0.1, -0.59, 0.85], r: [-1.2, 0.6, 0] }, arc: 0.3, time: 0.6 }, (p) => cushion(p, 0, 0, 0, 0.37, fabric(t.cream), -0.28, 0, 0.1));
  b.debris([0, 0, 0], (d) => {
    for (const x of [-w * 0.22, w * 0.06, w * 0.3]) clawMarks(d, x, 0.74, -s.d / 2 + 0.215, 0.34);
    d.at(-w * 0.1, 0.486, 0.08, () => clawMarks(d, 0, 0, 0, 0.32), -Math.PI / 2);
    fluffPile(d, -w * 0.22, 0.475, 0.1); fluffPile(d, w * 0.1, 0, s.d / 2 + 0.16); fluffPile(d, -w * 0.3, 0, s.d / 2 + 0.12);
  });
};

const chair: PropBuilder = (b) => {
  const s = DIM.chair, t = b.theme, m = b.body, hw = s.w / 2 - 0.03;
  if (b.variant === 'desk') {
    m.cyl(0.03, 0.3, 0, 0.1, 0, metal(0xb9c0c4), 10);
    for (let i = 0; i < 5; i++) m.at(0, 0, 0, () => { m.tube([[0, 0.12, 0], [0, 0.07, 0.24]], 0.022, satin(0x40444c), 0.016); m.ball(0.03, 0.03, 0.022, 0, 0.03, 0.25, satin(0x2c2f36), 8, 6); }, 0, (i / 5) * 6.283);
    m.pillow(s.w, 0.12, s.d, 0, s.seat - 0.05, 0.01, fabric(t.accent3), 0.25, 5);
    m.box(0.05, 0.3, 0.02, 0, 0.55, -s.d / 2 - 0.01, metal(0xb9c0c4), 0.006);
    m.pillow(s.w - 0.02, 0.4, 0.09, 0, 0.76, -s.d / 2 + 0.03, fabric(t.accent3), 0.3, 5);
    return;
  }
  if (b.variant === 'bistro') {
    const g = metal(t.metal);
    for (const x of [-1, 1]) for (const z of [-1, 1]) leg(m, x * (hw - 0.04), z * (hw - 0.04), s.seat - 0.06, g, 0.018, 0.05);
    m.torus(hw - 0.06, 0.008, 0, 0.2, 0, g, 18, 5);
    m.lathe([[0, 0], [0.2, 0], [0.225, 0.03], [0.215, 0.07], [0.15, 0.092], [0, 0.098]], 0, s.seat - 0.09, 0, plush(t.sofa), 20, { soft: true });
    // Shell back wraps around the sitter.
    for (let i = 0; i < 7; i++) { const a = Math.PI + (i - 3) * 0.3; m.at(Math.sin(a) * 0.205, 0.7 - Math.abs(i - 3) * 0.02, Math.cos(a) * 0.205, () => m.pillow(0.075, 0.42 - Math.abs(i - 3) * 0.05, 0.06, 0, 0, 0, plush(t.sofa), 0.3, 3), 0, a + Math.PI); }
    m.torus(0.228, 0.011, 0, s.seat - 0.035, 0, g, 20, 6);
    return;
  }
  const w = wood(t.wood);
  for (const x of [-1, 1]) { leg(m, x * (hw - 0.02), hw - 0.03, s.seat - 0.05, w, 0.026, 0.03); m.tube([[x * hw, 0, -hw - 0.03], [x * (hw - 0.01), s.seat, -hw + 0.03], [x * (hw - 0.015), s.h, -hw - 0.02]], 0.02, w, 0.017, 8); }
  m.box(s.w, 0.045, s.d, 0, s.seat - 0.055, 0, w, 0.016);
  m.pillow(s.w - 0.05, 0.075, s.d - 0.05, 0, s.seat - 0.02, 0.01, fabric(t.accent2), 0.3, 4);
  for (const y of [0.63, 0.75, 0.88]) m.box(s.w - 0.07, y > 0.8 ? 0.1 : 0.045, 0.024, 0, y, -hw + 0.012 - (y - 0.46) * 0.09, w, 0.01);
};

const stool: PropBuilder = (b) => {
  const s = DIM.stool, m = b.body, t = b.theme;
  for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.785; leg(m, Math.cos(a) * 0.12, Math.sin(a) * 0.12, s.h - 0.06, metal(t.metal), 0.016, 0.05); }
  m.torus(0.15, 0.008, 0, 0.2, 0, metal(t.metal)); m.cyl(s.r, 0.07, 0, s.h - 0.07, 0, plush(t.accent), 18, s.r * 0.97, 0.025);
};

const ottoman: PropBuilder = (b) => {
  const s = DIM.ottoman, m = b.body, t = b.theme, c = b.def.id.endsWith('1') ? t.accent3 : t.accent;
  m.lathe([[0, 0], [s.r * 0.8, 0], [s.r * 0.98, 0.09], [s.r, 0.2], [s.r * 0.92, 0.31], [s.r * 0.6, s.h - 0.012], [0, s.h - 0.004]], 0, 0, 0, { ...plush(c), p: 'rope', d: 6 }, 24, { soft: true });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; m.tube([[Math.cos(a) * 0.05, s.h, Math.sin(a) * 0.05], [Math.cos(a) * s.r * 0.65, s.h - 0.02, Math.sin(a) * s.r * 0.65], [Math.cos(a) * s.r * 0.95, 0.3, Math.sin(a) * s.r * 0.95], [Math.cos(a) * (s.r + 0.006), 0.18, Math.sin(a) * (s.r + 0.006)], [Math.cos(a) * s.r * 0.84, 0.02, Math.sin(a) * s.r * 0.84]], 0.009, plush(shade(c, 1.2)), 0.009, 5); }
  m.ball(0.035, 0.018, 0.035, 0, s.h, 0, satin(shade(c, 0.8)), 10, 6);
};

export const SEATING: Record<string, PropBuilder> = {
  sofa: seatProp(DIM.sofa, 3), armchair: seatProp(DIM.armchair, 1), bench, banquette, chair, stool, ottoman,
};
