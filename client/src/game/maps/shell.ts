import { CanvasTexture, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace } from 'three';
import type { MapDef } from '@shared/types/index.ts';
import type { Atlas } from './kit/atlas.ts';
import { ceramic, fabric, glow, matte, metal, paint, pattern, plush, print, satin, shade, wood } from './kit/mats.ts';
import { Mesher } from './kit/mesher.ts';
import { makeRng } from './kit/rng.ts';
import { bar, foliage, GREENS, lampShade } from './props/common.ts';
import type { MapTheme, Opening } from './themes.ts';

type Side = Opening['side'];

/** Runs fn in a wall's frame: x along the wall (left to right as seen from inside), +Z into the room, origin at floor level. */
function onWall(meshers: readonly Mesher[], def: MapDef, side: Side, fn: (x: (c: number) => number, length: number) => void): void {
  const b = def.bounds, cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2, w = b.maxX - b.minX, d = b.maxZ - b.minZ;
  const at = (x: number, z: number, ry: number, run: () => void) => meshers.reduceRight<() => void>((next, m) => () => m.at(x, 0, z, next, 0, ry), run)();
  if (side === 'N') at(cx, b.minZ, 0, () => fn((c) => c - cx, w));
  else if (side === 'S') at(cx, b.maxZ, Math.PI, () => fn((c) => cx - c, w));
  else if (side === 'W') at(b.minX, cz, Math.PI / 2, () => fn((c) => cz - c, d));
  else at(b.maxX, cz, -Math.PI / 2, () => fn((c) => c - cz, d));
}

function curtain(m: Mesher, x: number, w: number, y0: number, y1: number, c: number, c2: number, dir: number): void {
  const n = 26, pts = Array.from({ length: n + 1 }, (_, i) => [x + (i / n - 0.5) * w, 0.1 + Math.sin((i / n) * Math.PI * 9) * 0.032] as const);
  // Tied back: full at the top, gathered below.
  const tie = y0 + (y1 - y0) * 0.42, g = pts.map(([px, z]) => [x - dir * w * 0.18 + (px - x) * 0.5, z] as const), mid = pts.map(([px, z]) => [x - dir * w * 0.08 + (px - x) * 0.78, z] as const);
  m.ribbon(pts, y1 - (y1 - y0) * 0.3, y1, fabric(c)); m.ribbon(mid, tie, y1 - (y1 - y0) * 0.29, fabric(shade(c, 0.96))); m.ribbon(g, y0, tie, fabric(shade(c, 0.92)));
  m.box(w * 0.56, 0.05, 0.1, x - dir * w * 0.18, tie, 0.1, fabric(c2), 0.018);
}

function windowAt(m: Mesher, glass: Mesher, t: MapTheme, atlas: Atlas, o: Opening, x: number, rng: () => number): void {
  const w = o.w, h = o.y1 - o.y0, cy = (o.y0 + o.y1) / 2, f = paint(t.trim), panes = o.panes ?? 2;
  // Reveal, casing, sill and mullions.
  for (const s of [-1, 1]) { m.box(0.03, h, 0.2, x + s * (w / 2 - 0.005), cy, -0.1, f, 0.004); m.box(0.09, h + 0.18, 0.045, x + s * (w / 2 + 0.035), cy, 0.012, f, 0.012); }
  m.box(w, 0.03, 0.2, x, o.y1 - 0.005, -0.1, f, 0.004); m.box(w + 0.22, 0.12, 0.05, x, o.y1 + 0.05, 0.014, f, 0.014); m.box(w + 0.26, 0.03, 0.09, x, o.y1 + 0.12, 0.03, f, 0.01);
  m.box(w + 0.24, 0.05, 0.3, x, o.y0 - 0.02, 0.02, f, 0.014); m.box(w + 0.14, 0.07, 0.04, x, o.y0 - 0.08, 0.012, f, 0.01);
  for (let i = 0; i <= panes; i++) m.box(i % panes ? 0.045 : 0.06, h, 0.05, x - w / 2 + (i * w) / panes, cy, -0.09, f, 0.01);
  m.box(w, 0.045, 0.05, x, cy + (h / 2) * 0.35, -0.09, f, 0.01); for (const y of [o.y0 + 0.025, o.y1 - 0.025]) m.box(w, 0.05, 0.05, x, y, -0.09, f, 0.01);
  // A painted exterior set back from the glass gives parallax.
  const v = atlas.get(`view:${t.view}`), span = Math.min(1, (w * 1.7) / 6.4), u0 = v.u0 + (v.u1 - v.u0) * rng() * (1 - span);
  m.label(w * 1.7, h * 1.5, x, cy + 0.05, -0.75, print(0.27), { u0, u1: u0 + (v.u1 - v.u0) * span, v0: v.v0, v1: v.v1 });
  glass.box(w, h, 0.006, x, cy, -0.09, { c: 0xe6f7ff, r: 0.04, me: 0, e: 0, d: 1 }, 0.001);
  if (o.curtain) {
    const y0 = Math.max(0.12, o.y0 - 0.45), y1 = o.y1 + 0.16, cw = 0.5;
    for (const s of [-1, 1]) curtain(m, x + s * (w / 2 + 0.06), cw, y0, y1, t.floor === 'checker' ? t.accent : 0xffc46b, t.accent, -s);
    m.at(x, y1 + 0.02, 0.1, () => { m.tube([[-w / 2 - 0.42, 0, 0], [w / 2 + 0.42, 0, 0]], 0.018, wood(t.woodDark), 0.018, 8); for (const s of [-1, 1]) m.ball(0.038, 0.038, 0.038, s * (w / 2 + 0.44), 0, 0, metal(t.metal), 10, 8); });
  }
  if (o.y0 > 0.95 && w < 3) { const px = x + w * 0.3; m.cyl(0.055, 0.1, px, o.y0 + 0.006, 0.06, ceramic(t.accent), 14, 0.07); m.at(px, o.y0 + 0.1, 0.06, () => foliage(m, { rng } as never, 11, 0.17, 0.06, GREENS, [0.1, 1.2])); m.cyl(0.04, 0.07, px - 0.22, o.y0 + 0.006, 0.06, ceramic(t.accent3), 12, 0.05); m.ball(0.045, 0.05, 0.045, px - 0.22, o.y0 + 0.1, 0.06, satin(0x7cb87a), 9, 7); }
}

function doorAt(m: Mesher, glass: Mesher, t: MapTheme, atlas: Atlas, o: Opening, x: number): void {
  const w = o.w, h = o.y1, shop = t.floor !== 'oak', f = paint(t.trim);
  for (const s of [-1, 1]) m.box(0.12, h + 0.06, 0.07, x + s * (w / 2 + 0.04), h / 2, 0.012, f, 0.014);
  m.box(w + 0.32, 0.15, 0.08, x, h + 0.05, 0.016, f, 0.016); m.box(w, 0.03, 0.24, x, 0.012, -0.05, metal(t.metal), 0.006);
  const leaves = shop && w > 1.4 ? 2 : 1, lw = w / leaves, c = shop ? t.accent2 : 0xc9553d;
  for (let i = 0; i < leaves; i++) {
    const cx = x - w / 2 + lw * (i + 0.5), k = paint(c), side = leaves === 2 ? (i ? -1 : 1) : 1;
    if (shop) {
      for (const s of [-1, 1]) m.box(0.1, h - 0.02, 0.05, cx + s * (lw / 2 - 0.055), h / 2, -0.05, k, 0.012);
      m.box(lw - 0.02, 0.3, 0.05, cx, 0.16, -0.05, k, 0.012); m.box(lw - 0.02, 0.12, 0.05, cx, h - 0.07, -0.05, k, 0.012);
      glass.box(lw - 0.18, h - 0.4, 0.006, cx, h / 2 + 0.08, -0.05, { c: 0xe6f7ff, r: 0.04, me: 0, e: 0, d: 1 }, 0.001); bar(m, cx + side * (lw / 2 - 0.055), 1.05, -0.02, 0.5, t.metal, true);
    } else {
      m.box(lw - 0.02, h - 0.02, 0.05, cx, h / 2, -0.03, k, 0.012);
      for (const [y, ph] of [[0.5, 0.62], [1.18, 0.5]] as const) for (const s of [-1, 1]) { m.box(lw * 0.38, ph, 0.02, cx + s * lw * 0.225, y, 0, paint(shade(c, 0.9)), 0.012); m.box(lw * 0.38 - 0.08, ph - 0.08, 0.02, cx + s * lw * 0.225, y, 0.008, paint(shade(c, 1.1)), 0.01); }
      m.label(lw * 0.72, 0.5, cx, 1.86, -0.004, print(0.27), atlas.get(`view:${t.view}`)); for (let q = -1; q <= 1; q++) m.box(0.03, 0.54, 0.02, cx + q * lw * 0.36, 1.86, 0.002, paint(t.trim), 0.006); for (const y of [1.6, 1.86, 2.12]) m.box(lw * 0.76, 0.03, 0.02, cx, y, 0.003, paint(t.trim), 0.006);
      m.ball(0.036, 0.036, 0.036, cx + lw / 2 - 0.11, 1.02, 0.045, metal(t.metal), 12, 8); m.cyl(0.03, 0.008, cx + lw / 2 - 0.11, 1.1, 0, metal(t.metal), 10);
    }
  }
  if (shop) m.label(w * 1.7, h * 1.15, x, h * 0.56, -0.8, print(0.27), atlas.get(`view:${t.view}`));
  m.at(x, 0.008, 0.62, () => { m.box(w * 0.95, 0.014, 0.6, 0, 0, 0, plush(shade(t.accent2, 0.75)), 0.004); m.box(w * 0.95 - 0.12, 0.016, 0.48, 0, 0, 0, plush(t.accent2), 0.004); });
}

/** Walls (inside faces only, so an outside camera sees into the room), trim, openings, ceiling and wall decoration. */
export function buildShell(def: MapDef, t: MapTheme, atlas: Atlas, m: Mesher, glass: Mesher): void {
  const H = def.bounds.height, wl = t.wall, rng = makeRng(def.id);
  // A touch of self-light stands in for bounce on walls the sun never reaches.
  const upper = { ...pattern(wl.upper, wl.upperPattern, wl.upperPattern === 'paws' ? 0.55 : 0.7, 0.85), e: 0.085 }, lower = pattern(wl.lower, wl.lowerPattern, 1, 0.5);
  for (const side of ['N', 'S', 'E', 'W'] as const) onWall([m, glass], def, side, (X, L) => {
    const ops = t.openings.filter((o) => o.side === side).map((o) => ({ ...o, x: X(o.c) })).sort((a, b) => a.x - b.x);
    // One wall rectangle, split where the lower cladding ends and at most 2.5 m wide so baked shading stays local.
    const piece = (x0: number, x1: number, y0: number, y1: number) => {
      const n = Math.max(1, Math.ceil((x1 - x0) / 2.5));
      for (let i = 0; i < n; i++) {
        const a = x0 + ((x1 - x0) * i) / n, b = x0 + ((x1 - x0) * (i + 1)) / n, cuts = [y0, ...[0.35, wl.lowerH, H - 0.5].filter((y) => y > y0 + 0.01 && y < y1 - 0.01), y1];
        for (let k = 0; k < cuts.length - 1; k++) { const lo = cuts[k]!, hi = cuts[k + 1]!, mat = hi <= wl.lowerH + 0.01 ? lower : upper, uv = { u0: a * mat.d, u1: b * mat.d, v0: lo * mat.d, v1: hi * mat.d }; m.panel(a, b, lo, hi, 0, mat, uv); }
      }
    };
    const strip = (y: number, h: number, d: number, mat: ReturnType<typeof paint>) => {
      let x = -L / 2; for (const o of [...ops, null]) { const hit = o && o.y0 < y + h / 2 && o.y1 > y - h / 2, end = o ? (hit ? o.x - o.w / 2 - 0.08 : x) : L / 2; if (end > x + 0.02) m.box(end - x, h, d, (x + end) / 2, y, d / 2 - 0.004, mat, 0.01); if (hit && o) x = o.x + o.w / 2 + 0.08; }
    };
    let x = -L / 2;
    for (const o of ops) { piece(x, o.x - o.w / 2, 0, H); if (o.y0 > 0) piece(o.x - o.w / 2, o.x + o.w / 2, 0, o.y0); piece(o.x - o.w / 2, o.x + o.w / 2, o.y1, H); x = o.x + o.w / 2; }
    piece(x, L / 2, 0, H);
    strip(0.07, 0.14, 0.03, paint(t.trim)); strip(wl.lowerH, 0.06, 0.045, satin(wl.rail)); strip(wl.lowerH + 0.045, 0.02, 0.06, satin(wl.rail)); strip(H - 0.06, 0.12, 0.07, paint(t.trim)); strip(H - 0.14, 0.045, 0.04, paint(t.trim));
    for (const o of ops) if (o.kind === 'window') windowAt(m, glass, t, atlas, o, o.x, rng); else doorAt(m, glass, t, atlas, o, o.x);
    for (const a of t.art) if (a.side === side) {
      const ax = X(a.c), sign = a.key.startsWith('sign') || a.key === 'board', fr = a.frame ?? [t.woodDark, t.woodLight, t.accent3][Math.floor(rng() * 3)]!;
      m.box(a.w + 0.09, a.h + 0.09, 0.04, ax, a.y, 0.022, a.frame === 0xe0b45c ? metal(fr) : satin(fr), 0.014);
      if (!sign && !a.key.startsWith('poster')) m.box(a.w + 0.01, a.h + 0.01, 0.01, ax, a.y, 0.0415, matte(0xfffaf0), 0.002);
      const mat = sign ? 0 : a.key.startsWith('poster') ? 0 : 0.1; m.label(a.w - mat, a.h - mat, ax, a.y, 0.0485, print(sign ? 0.12 : 0, 0.5), atlas.get(a.key));
    }
  });
  buildCeiling(def, t, m);
  for (const g of t.garlands) {
    const [a, b] = [g.from, g.to], len = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.round(len / 0.42), sag = g.sag ?? 0.26, loops = Math.max(1, Math.round(len / 3.6));
    const at = (k: number) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - sag * Math.abs(Math.sin(k * loops * Math.PI)), a[2] + (b[2] - a[2]) * k] as const;
    m.tube(Array.from({ length: n * 2 + 1 }, (_, i) => at(i / (n * 2))), 0.007, satin(g.kind === 'bulbs' ? 0x4a3a34 : 0xffffff), 0.007, 4);
    const ry = -Math.atan2(b[2] - a[2], b[0] - a[0]), cs = [t.accent, t.accent3, t.accent2, t.cream];
    for (let i = 0; i < n; i++) { const [x, y, z] = at((i + 0.5) / n); if (g.kind === 'bulbs') { m.box(0.024, 0.03, 0.024, x, y - 0.02, z, satin(0x4a3a34), 0.004); m.ball(0.032, 0.04, 0.032, x, y - 0.07, z, glow(0xffd58a, 0.8), 6, 4); } else m.at(x, y, z, () => m.prism([[-0.15, 0], [0, -0.26], [0.15, 0]], 0.008, 0, 0, 0, fabric(cs[i % 4]!)), 0, ry); }
  }
  for (const p of t.pendants) m.at(p.x, p.y, p.z, () => {
    const cord = H - p.y;
    if (p.kind === 'plant') {
      m.lathe([[0, 0], [0.09, 0.01], [0.15, 0.08], [0.16, 0.17], [0.14, 0.18]], 0, 0, 0, ceramic(t.cream), 16, { soft: true });
      for (let i = 0; i < 3; i++) { const a = i * 2.094; m.tube([[Math.cos(a) * 0.15, 0.17, Math.sin(a) * 0.15], [0, 0.55, 0]], 0.006, fabric(t.woodLight), 0.006, 4); }
      m.tube([[0, 0.55, 0], [0, cord, 0]], 0.006, fabric(t.woodLight), 0.006, 4);
      m.at(0, 0.16, 0, () => foliage(m, { rng } as never, 18, 0.34, 0.09, GREENS, [-0.5, 1.1], 1.3));
      for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.3, l = 0.4 + (i % 3) * 0.17; m.tube([[Math.cos(a) * 0.13, 0.17, Math.sin(a) * 0.13], [Math.cos(a) * 0.2, 0.05, Math.sin(a) * 0.2], [Math.cos(a) * 0.21, -l, Math.sin(a) * 0.21]], 0.005, satin(GREENS[2]), 0.004, 4); for (let k = 0; k < 5; k++) m.at(Math.cos(a) * 0.205, 0.02 - (k * l) / 5, Math.sin(a) * 0.205, () => m.leaf(0.09, 0.055, 0.8, satin(GREENS[(i + k) % 4]!), 0.2, 2), -0.2, k * 2.2); }
      return;
    }
    if (p.kind === 'balloons') {
      [t.accent, t.accent3, t.accent2, 0xe2607f, 0x79b04a].forEach((c, i) => { const a = i * 1.257, bx = Math.cos(a) * 0.17, bz = Math.sin(a) * 0.17, by = (i % 2) * 0.2; m.ball(0.15, 0.18, 0.15, bx, by, bz, { ...satin(c), r: 0.18 }, 14, 10); m.lathe([[0.02, -0.02], [0, 0.01]], bx, by - 0.18, bz, satin(c), 6); m.tube([[bx, by - 0.2, bz], [bx * 0.4, -p.y * 0.5, bz * 0.4], [0, -p.y + 0.1, 0]], 0.003, matte(0xffffff), 0.003, 4); });
      m.cyl(0.07, 0.1, 0, -p.y, 0, satin(t.accent3), 12, 0.05); return;
    }
    if (p.kind === 'panel') { m.box(1.9, 0.06, 0.34, 0, 0, 0, satin(0xffffff), 0.014); m.box(1.8, 0.012, 0.26, 0, -0.032, 0, glow(0xfffbee, 0.75), 0.004); for (const s of [-1, 1]) m.tube([[s * 0.8, 0.02, 0], [s * 0.8, cord, 0]], 0.005, metal(0xb8c2c8), 0.005, 4); return; }
    if (p.kind === 'sign') { m.box(2.1, 0.5, 0.05, 0, 0, 0, satin(0xffffff), 0.02); for (const s of [0, Math.PI]) m.at(0, 0, 0, () => m.label(2.02, 0.44, 0, 0, 0.0265, print(0.15), atlas.get(p.key!)), 0, s); for (const s of [-1, 1]) m.tube([[s * 0.85, 0.24, 0], [s * 0.85, cord, 0]], 0.006, metal(0xb8c2c8), 0.006, 4); return; }
    m.tube([[0, p.kind === 'dome' ? 0.3 : 0.16, 0], [0, cord - 0.02, 0]], 0.006, satin(0x3a3230), 0.006, 5); m.cyl(0.06, 0.035, 0, cord - 0.035, 0, metal(t.metal), 14);
    if (p.kind === 'globe') { m.ball(0.17, 0.17, 0.17, 0, 0, 0, glow(0xfff0d0, 0.42), 18, 12); m.cyl(0.05, 0.05, 0, 0.15, 0, metal(t.metal), 12); m.torus(0.172, 0.006, 0, 0, 0, metal(t.metal), 22, 5); }
    else { lampShade(m, 0, 0, 0, 0.3, 0.07, 0.24, t.floor === 'checker' ? t.accent2 : t.accent, 0.06); m.cyl(0.04, 0.07, 0, 0.24, 0, metal(t.metal), 12); m.ball(0.075, 0.075, 0.075, 0, 0.05, 0, glow(0xfff0c8, 0.95), 12, 8); }
  });
}

function buildCeiling(def: MapDef, t: MapTheme, m: Mesher): void {
  const b = def.bounds, H = b.height, w = b.maxX - b.minX, d = b.maxZ - b.minZ, cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
  // Faces down only: an overhead camera sees through it.
  m.label(w, d, cx, H, cz, { ...matte(t.ceiling), e: 0.3 }, undefined, Math.PI / 2);
  if (t.beams === 'wood') for (let i = 1; i < 5; i++) m.box(w, 0.16, 0.18, cx, H - 0.08, b.minZ + (d * i) / 5, wood(t.wood), 0.02);
  else if (t.beams === 'coffer') { for (let i = 1; i < 6; i++) m.box(0.16, 0.12, d, b.minX + (w * i) / 6, H - 0.06, cz, paint(t.trim), 0.018); for (let i = 1; i < 5; i++) m.box(w, 0.12, 0.16, cx, H - 0.061, b.minZ + (d * i) / 5, paint(t.trim), 0.018); }
  else for (let i = 1; i < 5; i++) { const z = b.minZ + (d * i) / 5; for (const y of [0.05, 0.4]) m.box(w, 0.05, 0.05, cx, H - y, z, satin(0xb4d4e0), 0.008); const n = 26; for (let k = 0; k < n; k++) { const x0 = b.minX + (w * k) / n, x1 = x0 + w / n; m.tube([[x0, H - (k % 2 ? 0.05 : 0.4), z], [x1, H - (k % 2 ? 0.4 : 0.05), z]], 0.013, satin(0xb4d4e0), 0.013, 4); } }
  if (t.floor === 'vinyl') m.tube([[b.minX, H - 0.25, 4.5], [b.maxX, H - 0.25, 4.5]], 0.16, satin(0xeaf4f7), 0.16, 12);
}

export function buildZones(t: MapTheme, m: Mesher): void {
  for (const z of t.zones) m.at(z.x, 0.0025, z.z, () => m.label(z.w, z.d, 0, 0, 0, pattern(z.c, z.pattern, z.pattern === 'tiles' ? 1.1 : 0.8, 0.4), undefined, -Math.PI / 2));
}

/** Tileable floor colour. Returns the texture and its size in metres. */
export function paintFloor(kind: MapTheme['floor']): { map: CanvasTexture; tile: number } {
  const N = 1024, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d')!, rng = makeRng(kind);
  if (kind === 'oak') {
    const rows = 14, h = N / rows;
    for (let r = 0; r < rows; r++) {
      let x = -rng() * 420; const parts: number[] = []; let left = N;
      while (left > 0) { const l = left < 460 ? left : 250 + rng() * 210; parts.push(l); left -= l; }
      for (let rep = 0; rep < 2; rep++) for (const [i, l] of parts.entries()) {
        const k = makeRng(`${r}/${i}`), hue = 30 + k() * 5, sat = 56 + k() * 12, li = 54 + k() * 7;
        g.fillStyle = `hsl(${hue} ${sat}% ${li}%)`; g.fillRect(x, r * h, l + 1, h);
        g.save(); g.beginPath(); g.rect(x, r * h, l, h); g.clip();
        for (let q = 0; q < 11; q++) { const y = r * h + k() * h, a = (k() - 0.5) * 9; g.strokeStyle = `hsla(${hue - 6} 55% ${li - 17}% / ${0.13 + k() * 0.17})`; g.lineWidth = 0.8 + k() * 1.8; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + l * 0.3, y + a, x + l * 0.7, y - a, x + l, y + a * 0.3); g.stroke(); }
        if (k() > 0.72) { g.fillStyle = `hsla(${hue - 8} 50% ${li - 24}% / .5)`; g.beginPath(); g.ellipse(x + l * k(), r * h + h * (0.3 + k() * 0.4), 9, 4, 0, 0, 6.3); g.fill(); }
        g.restore();
        g.fillStyle = 'rgba(92,52,24,.55)'; g.fillRect(x, r * h, 2, h); g.fillStyle = 'rgba(255,240,210,.22)'; g.fillRect(x + 2, r * h, 1.5, h);
        x += l; if (rep === 1 && x > N) break;
      }
      g.fillStyle = 'rgba(92,52,24,.55)'; g.fillRect(0, r * h, N, 2); g.fillStyle = 'rgba(255,240,210,.2)'; g.fillRect(0, r * h + 2, N, 1.5);
    }
  } else {
    const n = 4, s = N / n, check = kind === 'checker';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const dark = (x + y) % 2 === 1, base = check ? (dark ? [150, 30, 50] : [36, 58, 86]) : dark ? [36, 62, 84] : [40, 70, 89];
      g.fillStyle = `hsl(${base[0]} ${base[1]}% ${base[2]! + (rng() - 0.5) * 2.5}%)`; g.fillRect(x * s, y * s, s, s);
      g.save(); g.beginPath(); g.rect(x * s, y * s, s, s); g.clip();
      if (check) for (let q = 0; q < 4; q++) { g.strokeStyle = dark ? 'rgba(235,248,240,.2)' : 'rgba(170,140,110,.17)'; g.lineWidth = 1 + rng() * 3; let px = (x + rng()) * s, py = y * s; g.beginPath(); g.moveTo(px, py); for (let k = 0; k < 6; k++) { px += (rng() - 0.45) * 70; py += s / 5; g.lineTo(px, py); } g.stroke(); }
      else for (let q = 0; q < 90; q++) { g.fillStyle = ['rgba(120,150,170,.2)', 'rgba(235,150,80,.24)', 'rgba(255,255,255,.55)'][q % 3]!; g.fillRect((x + rng()) * s, (y + rng()) * s, 2 + rng() * 4, 2 + rng() * 3); }
      g.restore();
      g.strokeStyle = check ? 'rgba(120,96,78,.5)' : 'rgba(170,130,90,.35)'; g.lineWidth = 3; g.strokeRect(x * s, y * s, s, s); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1.5; g.strokeRect(x * s + 3, y * s + 3, s - 6, s - 6);
    }
  }
  const map = new CanvasTexture(c); map.colorSpace = SRGBColorSpace; map.wrapS = map.wrapT = RepeatWrapping; map.minFilter = LinearMipmapLinearFilter; map.anisotropy = 8;
  return { map, tile: kind === 'oak' ? 2.1 : 2.4 };
}
