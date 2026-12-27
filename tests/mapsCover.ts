import { BODY } from '@shared/constants/index.ts';
import { groundHeight, isFree } from '@shared/sim/movement.ts';
import type { MapDef } from '@shared/types/index.ts';

/** How far a cat has to run until a chasing human loses sight of it. */
const CELL = 0.25;
const EYE = 1.55;
/** Cover is judged on the cat's back: ears sticking out still count as hidden. */
const CAT_TOP = 0.26;
/** Where the pursuer may stand, metres from the cat. */
const CHASE = [3, 5] as const;
const DIRS = 12;
const LIMIT = 6;

export interface CoverPoint {
  x: number; z: number;
  /** Mean run over all pursuer positions that see the cat. */
  run: number;
  /** Distance to the nearest thing that can hide a cat. */
  near: number;
}
export interface CoverReport { points: CoverPoint[]; meanRun: number; p90Run: number; maxRun: number; within3: number; meanNear: number; p90Near: number; maxNear: number }

interface Occ { x: number; z: number; hx: number; hz: number; s: number; k: number; lo: number; hi: number; r: number }

function blocks(o: Occ, ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
  let t0 = 0, t1 = 1;
  const px = ax - o.x, pz = az - o.z, dx = bx - ax, dz = bz - az;
  const axes = [[px * o.k - pz * o.s, dx * o.k - dz * o.s, -o.hx, o.hx], [px * o.s + pz * o.k, dx * o.s + dz * o.k, -o.hz, o.hz], [ay, by - ay, o.lo, o.hi]] as const;
  for (const [p, d, lo, hi] of axes) {
    if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) return false; continue; }
    const a = (lo - p) / d, b = (hi - p) / d;
    t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
    if (t0 > t1) return false;
  }
  return true;
}

export function measureCover(map: MapDef): CoverReport {
  const b = map.bounds, cat = BODY.cat;
  const occ: Occ[] = map.colliders.map((c) => ({ x: c.x, z: c.z, hx: c.hx, hz: c.hz, s: Math.sin(c.rotY), k: Math.cos(c.rotY), lo: c.y - c.hy, hi: c.y + c.hy, r: Math.hypot(c.hx, c.hz) }));
  const nx = Math.floor((b.maxX - b.minX) / CELL) + 1, nz = Math.floor((b.maxZ - b.minZ) / CELL) + 1;
  const ys = new Float32Array(nx * nz).fill(-1);
  const X = (i: number): number => b.minX + (i % nx) * CELL, Z = (i: number): number => b.minZ + Math.floor(i / nx) * CELL;
  for (let i = 0; i < ys.length; i++) {
    const y = groundHeight(map, X(i), Z(i), cat.radius * 0.6, 0.3);
    if (isFree(map, X(i), y + cat.stepHeight, Z(i), cat.radius, cat.height - cat.stepHeight)) ys[i] = y;
  }
  const hidden = (hx: number, hz: number, i: number): boolean => {
    const x = X(i), z = Z(i), y = ys[i]!, len2 = (x - hx) ** 2 + (z - hz) ** 2 || 1;
    for (const o of occ) {
      if (o.hi < y + 0.1) continue;
      const t = Math.max(0, Math.min(1, ((o.x - hx) * (x - hx) + (o.z - hz) * (z - hz)) / len2));
      if ((hx + (x - hx) * t - o.x) ** 2 + (hz + (z - hz) * t - o.z) ** 2 > o.r * o.r) continue;
      if (blocks(o, hx, EYE, hz, x, y + CAT_TOP, z)) return true;
    }
    return false;
  };
  const steps = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
  /** Cells the cat can walk to, nearest first. */
  const reach = (start: number): [number, number][] => {
    const d = new Map([[start, 0]]), buckets: number[][] = Array.from({ length: LIMIT * 10 + 1 }, () => []);
    buckets[0]!.push(start);
    for (const bucket of buckets) for (const c of bucket) {
      const dc = d.get(c)!, cx = c % nx, cz = Math.floor(c / nx);
      for (const [sx, sz] of steps) {
        const x = cx + sx, z = cz + sz, n = z * nx + x, nd = dc + CELL * Math.hypot(sx, sz);
        if (x < 0 || z < 0 || x >= nx || z >= nz || ys[n]! < 0 || nd > LIMIT || nd >= (d.get(n) ?? Infinity) - 1e-6 || ys[n]! - ys[c]! > 0.3) continue;
        d.set(n, nd); buckets[Math.floor(nd * 10)]!.push(n);
      }
    }
    return [...d].sort((p, q) => p[1] - q[1]);
  };
  const points: CoverPoint[] = [];
  for (let i = 0; i < ys.length; i++) {
    if (ys[i]! < 0 || (i % nx) % 2 || Math.floor(i / nx) % 2) continue;
    const x = X(i), z = Z(i);
    let near = Infinity;
    for (const o of occ) {
      // Tall enough to hide a cat and standing on the ground.
      if (o.hi < ys[i]! + 0.36 || o.lo > ys[i]! + 0.12 || Math.max(o.hx, o.hz) < 0.17) continue;
      const lx = Math.abs((x - o.x) * o.k - (z - o.z) * o.s) - o.hx, lz = Math.abs((x - o.x) * o.s + (z - o.z) * o.k) - o.hz;
      near = Math.min(near, Math.hypot(Math.max(0, lx), Math.max(0, lz)));
    }
    const cells = reach(i);
    let sum = 0, n = 0;
    for (const r of CHASE) for (let a = 0; a < DIRS; a++) {
      const hx = x + Math.sin((a / DIRS) * Math.PI * 2) * r, hz = z + Math.cos((a / DIRS) * Math.PI * 2) * r;
      if (!isFree(map, hx, 0.3, hz, BODY.human.radius, 1.3) || hidden(hx, hz, i)) continue;
      sum += cells.find(([c]) => hidden(hx, hz, c))?.[1] ?? LIMIT; n++;
    }
    points.push({ x, z, near, run: n ? sum / n : 0 });
  }
  const stat = (v: number[]): { mean: number; p90: number; max: number } => { const s = [...v].sort((p, q) => p - q); return { mean: s.reduce((p, q) => p + q, 0) / s.length, p90: s[Math.floor(s.length * 0.9)]!, max: s.at(-1)! }; };
  const run = stat(points.map((p) => p.run)), near = stat(points.map((p) => p.near));
  return { points, meanRun: run.mean, p90Run: run.p90, maxRun: run.max, within3: points.filter((p) => p.run <= 3).length / points.length, meanNear: near.mean, p90Near: near.p90, maxNear: near.max };
}
