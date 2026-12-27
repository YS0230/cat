import { BODY } from '@shared/constants/index.ts';
import { groundHeight, isFree, rampHeightAt, type CollisionWorld } from '@shared/sim/movement.ts';
import type { MapDef } from '@shared/types/index.ts';

export const CELL = 0.2;
const { radius, height, stepHeight } = BODY.cat;
/** Same footprint the movement controller uses for support. */
const SUPPORT = radius * 0.6;
const COMFORT = 0.13;
const REACH = 1.3;

/** Every place a cat can stand: a grid with several levels per cell. */
export interface NavGrid {
  readonly nx: number; readonly nz: number;
  readonly minX: number; readonly minZ: number;
  readonly x: Float32Array; readonly y: Float32Array; readonly z: Float32Array;
  /** Little room to the side: walkable, but routes and resting cats prefer to keep away. */
  readonly tight: Uint8Array;
  /** Nodes of cell c are cellStart[c] .. cellStart[c + 1]. */
  readonly cellStart: Int32Array;
  /** Colliders close enough to matter to a body that starts in this cell and jumps. */
  worldNear(x: number, z: number): CollisionWorld;
}

/** Only colliders around a cell, so checks cost a handful of boxes instead of the whole map. */
class LocalWorlds {
  private readonly size = 1;
  private readonly cache = new Map<number, CollisionWorld>();
  constructor(private readonly map: MapDef) {}
  at(x: number, z: number): CollisionWorld {
    const ix = Math.floor(x / this.size), iz = Math.floor(z / this.size), key = ix * 4096 + iz;
    let w = this.cache.get(key);
    if (!w) {
      const cx = (ix + 0.5) * this.size, cz = (iz + 0.5) * this.size, r = REACH + this.size * 0.71;
      const near = (c: { x: number; z: number; hx: number; hz: number }) => Math.hypot(c.x - cx, c.z - cz) <= Math.hypot(c.hx, c.hz) + r;
      w = { colliders: this.map.colliders.filter(near), ramps: this.map.ramps.filter(near), bounds: this.map.bounds };
      this.cache.set(key, w);
    }
    return w;
  }
}

function levelsAt(w: CollisionWorld, x: number, z: number, ceiling: number): number[] {
  const tops = new Set<number>([0]);
  let ramp = 0;
  for (const c of w.colliders) {
    if (Math.hypot(c.x - x, c.z - z) <= Math.hypot(c.hx, c.hz) + radius) tops.add(c.y + c.hy);
  }
  for (const r of w.ramps) {
    const h = rampHeightAt(r, x, z);
    if (h !== null) { tops.add(h); ramp = Math.max(ramp, h); }
  }
  const out: number[] = [];
  for (const y of [...tops].sort((a, b) => a - b)) {
    if (y > ceiling - height || y < ramp - 0.01) continue;
    // The controller snaps up onto anything within a step, so a lower level under it never holds a cat.
    if (Math.abs(groundHeight(w, x, z, SUPPORT, y + stepHeight) - y) > 0.005) continue;
    if (!isFree(w, x, y + stepHeight, z, radius, height - stepHeight)) continue;
    if (out.length && y - (out[out.length - 1] ?? 0) < 0.01) continue;
    out.push(y);
  }
  return out;
}

export function buildGrid(map: MapDef): NavGrid {
  const b = map.bounds, local = new LocalWorlds(map);
  const minX = b.minX + CELL / 2, minZ = b.minZ + CELL / 2;
  const nx = Math.floor((b.maxX - b.minX) / CELL), nz = Math.floor((b.maxZ - b.minZ) / CELL);
  const xs: number[] = [], ys: number[] = [], zs: number[] = [], tight: number[] = [];
  const cellStart = new Int32Array(nx * nz + 1);
  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const x = minX + ix * CELL, z = minZ + iz * CELL, w = local.at(x, z);
      cellStart[iz * nx + ix] = xs.length;
      for (const y of levelsAt(w, x, z, b.height)) {
        xs.push(x); ys.push(y); zs.push(z);
        tight.push(isFree(w, x, y + stepHeight, z, radius + COMFORT, height - stepHeight) ? 0 : 1);
      }
    }
  }
  cellStart[nx * nz] = xs.length;
  return {
    nx, nz, minX, minZ, cellStart,
    x: Float32Array.from(xs), y: Float32Array.from(ys), z: Float32Array.from(zs), tight: Uint8Array.from(tight),
    worldNear: (x, z) => local.at(x, z),
  };
}

/** The node of the cell containing (x, z) whose height is within `tol` of y, or -1. */
export function nodeAt(g: NavGrid, x: number, y: number, z: number, tol: number): number {
  const ix = Math.round((x - g.minX) / CELL), iz = Math.round((z - g.minZ) / CELL);
  if (ix < 0 || iz < 0 || ix >= g.nx || iz >= g.nz) return -1;
  const c = iz * g.nx + ix;
  let best = -1, bestDy = tol;
  for (let n = g.cellStart[c]!; n < g.cellStart[c + 1]!; n++) {
    const dy = Math.abs(g.y[n]! - y);
    if (dy <= bestDy) { bestDy = dy; best = n; }
  }
  return best;
}
