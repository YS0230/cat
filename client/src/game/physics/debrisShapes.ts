import {
  BoxGeometry, BufferAttribute, Color, ConeGeometry, CylinderGeometry, DodecahedronGeometry, IcosahedronGeometry, SphereGeometry, TorusGeometry, type BufferGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type DebrisKind =
  | 'shardA' | 'shardB' | 'shardC' | 'rim' | 'stem' | 'cup' | 'can' | 'paper' | 'peel' | 'fishbone' | 'carton'
  | 'ball' | 'mouse' | 'block' | 'kibble';

/** Collision stand-in: box half extents, a ball radius, or a cylinder along Y. */
export type DebrisBody = { box: [number, number, number] } | { ball: number } | { cyl: [halfHeight: number, radius: number] };

interface Part { g: BufferGeometry; color: number; at?: [number, number, number]; rot?: [number, number, number]; scale?: [number, number, number] }

/** Bakes parts into one flat-shaded, vertex-coloured geometry. White parts take the instance colour. */
function bake(parts: Part[], smooth = false): BufferGeometry {
  const baked = parts.map(({ g, color, at, rot, scale }) => {
    const n = g.index ? g.toNonIndexed() : g;
    if (scale) n.scale(...scale);
    if (rot) n.rotateX(rot[0]).rotateY(rot[1]).rotateZ(rot[2]);
    if (at) n.translate(...at);
    if (!smooth) n.computeVertexNormals();
    const c = new Color(color), count = n.getAttribute('position').count, col = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) c.toArray(col, i * 3);
    n.setAttribute('color', new BufferAttribute(col, 3));
    n.deleteAttribute('uv');
    return n;
  });
  const out = mergeGeometries(baked);
  baked.forEach((b) => b.dispose());
  return out;
}

/** Curved porcelain piece cut from a vase wall. */
const shard = (r: number, arc: number, h: number, skew: number): BufferGeometry => {
  const outer = new CylinderGeometry(r, r * 1.15, h, 3, 1, true, -arc / 2, arc), inner = new CylinderGeometry(r * 0.88, r * 1.02, h, 3, 1, true, -arc / 2, arc);
  for (const g of [outer, inner]) {
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setY(i, p.getY(i) * (1 + skew * p.getX(i) / r)); p.setX(i, p.getX(i) * 0.55); }
    g.translate(0, 0, -r);
  }
  const idx = inner.getIndex();
  if (idx) for (let i = 0; i < idx.count; i += 3) { const a = idx.getX(i); idx.setX(i, idx.getX(i + 1)); idx.setX(i + 1, a); }
  return bake([{ g: outer, color: 0xffffff }, { g: inner, color: 0xf3e6d2 }]);
};

const W = 0xffffff, DARK = 0x3a3038;

export const DEBRIS: Record<DebrisKind, { build: () => BufferGeometry; body: DebrisBody; bounce: number }> = {
  shardA: { build: () => shard(0.1, 1.3, 0.12, 0.5), body: { box: [0.045, 0.05, 0.014] }, bounce: 0.25 },
  shardB: { build: () => shard(0.09, 1.0, 0.08, -0.7), body: { box: [0.035, 0.035, 0.012] }, bounce: 0.25 },
  shardC: { build: () => shard(0.07, 0.8, 0.05, 0.9), body: { box: [0.022, 0.022, 0.01] }, bounce: 0.3 },
  rim: { build: () => bake([{ g: new TorusGeometry(0.075, 0.016, 5, 12, 4.4), color: W }]), body: { cyl: [0.016, 0.085] }, bounce: 0.3 },
  stem: {
    build: () => bake([
      { g: new CylinderGeometry(0.008, 0.008, 0.26, 5), color: 0x5fa05a }, { g: new ConeGeometry(0.03, 0.09, 4), color: 0x6fb567, at: [0.03, -0.02, 0], rot: [0, 0, -0.9] },
      { g: new DodecahedronGeometry(0.05), color: W, at: [0, 0.14, 0], scale: [1, 0.6, 1] }, { g: new IcosahedronGeometry(0.022), color: 0xffd45e, at: [0, 0.165, 0] },
    ]), body: { box: [0.035, 0.15, 0.035] }, bounce: 0.1,
  },
  cup: {
    build: () => bake([
      { g: new CylinderGeometry(0.055, 0.042, 0.1, 12, 1, true), color: W }, { g: new CylinderGeometry(0.048, 0.036, 0.1, 12, 1, true), color: 0xf6e3cb, scale: [-1, 1, 1] },
      { g: new CylinderGeometry(0.042, 0.042, 0.012, 12), color: W, at: [0, -0.046, 0] }, { g: new TorusGeometry(0.028, 0.009, 5, 8), color: W, at: [0.062, 0, 0] },
    ]), body: { cyl: [0.05, 0.055] }, bounce: 0.3,
  },
  can: {
    build: () => bake([
      { g: new CylinderGeometry(0.045, 0.045, 0.1, 12), color: W }, { g: new CylinderGeometry(0.047, 0.047, 0.012, 12), color: 0xd5d9de, at: [0, 0.05, 0] },
      { g: new CylinderGeometry(0.047, 0.047, 0.012, 12), color: 0xd5d9de, at: [0, -0.05, 0] }, { g: new CylinderGeometry(0.0462, 0.0462, 0.03, 12), color: 0xfff1d6 },
    ]), body: { cyl: [0.055, 0.047] }, bounce: 0.35,
  },
  paper: { build: () => {
    const g = new IcosahedronGeometry(0.06, 1), p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) { const k = 0.8 + 0.32 * Math.abs(Math.sin(p.getX(i) * 190 + p.getY(i) * 310 + p.getZ(i) * 130)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); }
    return bake([{ g, color: W }]);
  }, body: { ball: 0.055 }, bounce: 0.2 },
  peel: { build: () => bake([
    ...[0, 1, 2, 3].map((i): Part => ({ g: new ConeGeometry(0.03, 0.16, 4), color: 0xffd94f, scale: [1, 1, 0.35], rot: [1.15, (i * Math.PI) / 2, 0], at: [Math.sin((i * Math.PI) / 2) * 0.06, 0.02, Math.cos((i * Math.PI) / 2) * 0.06] })),
    { g: new CylinderGeometry(0.012, 0.018, 0.06, 5), color: 0x8a6a35, at: [0, 0.06, 0] },
  ]), body: { box: [0.09, 0.028, 0.09] }, bounce: 0.05 },
  fishbone: { build: () => bake([
    { g: new CylinderGeometry(0.008, 0.008, 0.2, 5), color: 0xfff6e2, rot: [0, 0, Math.PI / 2] },
    ...[-0.055, -0.015, 0.025].map((x, i): Part => ({ g: new BoxGeometry(0.011, 0.09 - i * 0.014, 0.012), color: 0xfff6e2, at: [x, 0, 0] })),
    { g: new ConeGeometry(0.045, 0.075, 4), color: 0xfff6e2, rot: [0, 0, Math.PI / 2], at: [-0.115, 0, 0], scale: [1, 1, 0.4] },
    { g: new SphereGeometry(0.01, 6, 4), color: DARK, at: [-0.105, 0.012, 0.018] },
    { g: new ConeGeometry(0.045, 0.06, 3), color: 0xfff6e2, rot: [0, 0, Math.PI / 2], at: [0.11, 0, 0], scale: [1, 1, 0.3] },
  ]), body: { box: [0.13, 0.04, 0.015] }, bounce: 0.2 },
  carton: { build: () => bake([
    { g: new BoxGeometry(0.1, 0.13, 0.07), color: W }, { g: new BoxGeometry(0.102, 0.035, 0.072), color: 0xfff6e2 }, { g: new ConeGeometry(0.07, 0.04, 4), color: 0xfff6e2, rot: [0, Math.PI / 4, 0], at: [0, 0.085, 0], scale: [1, 1, 0.75] },
  ]), body: { box: [0.05, 0.075, 0.036] }, bounce: 0.15 },
  ball: { build: () => bake([
    { g: new SphereGeometry(0.06, 14, 10), color: W }, { g: new TorusGeometry(0.0595, 0.005, 4, 20), color: 0xfff6e2 }, { g: new TorusGeometry(0.0595, 0.005, 4, 20), color: 0xfff6e2, rot: [0, Math.PI / 2, 0] },
  ], true), body: { ball: 0.061 }, bounce: 0.75 },
  mouse: { build: () => bake([
    { g: new SphereGeometry(0.05, 10, 8), color: W, scale: [1, 0.75, 1.5] }, { g: new SphereGeometry(0.022, 8, 6), color: 0xffb3c1, at: [-0.032, 0.035, 0.035], scale: [1, 1, 0.5] },
    { g: new SphereGeometry(0.022, 8, 6), color: 0xffb3c1, at: [0.032, 0.035, 0.035], scale: [1, 1, 0.5] }, { g: new SphereGeometry(0.01, 6, 4), color: DARK, at: [0, 0.004, 0.077] },
    { g: new CylinderGeometry(0.004, 0.006, 0.12, 4), color: 0xffb3c1, rot: [1.3, 0, 0], at: [0, 0.005, -0.125] },
  ], true), body: { box: [0.045, 0.035, 0.075] }, bounce: 0.3 },
  block: { build: () => bake([{ g: new BoxGeometry(0.085, 0.085, 0.085), color: W }, { g: new BoxGeometry(0.088, 0.05, 0.05), color: 0xfff6e2 }, { g: new BoxGeometry(0.05, 0.088, 0.05), color: 0xfff6e2 }]), body: { box: [0.044, 0.044, 0.044] }, bounce: 0.25 },
  kibble: { build: () => bake([{ g: new CylinderGeometry(0.018, 0.018, 0.013, 7), color: W }]), body: { cyl: [0.0075, 0.018] }, bounce: 0.3 },
};
