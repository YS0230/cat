import type { MapDef, Vec3 } from '@shared/types/index.ts';
import { findLinks, findSqueezes, LinkKind, walkEdges, type Link } from './links.ts';
import { buildGrid, CELL, nodeAt, type NavGrid } from './navGrid.ts';

/** Immutable after building; shared by every room that plays the map. */
export interface NavGraph extends NavGrid {
  readonly count: number;
  /** Edges of node n are edgeStart[n] .. edgeStart[n + 1]. */
  readonly edgeStart: Int32Array;
  readonly edgeTo: Int32Array;
  readonly edgeCost: Float32Array;
  readonly edgeKind: Uint8Array;
  readonly links: readonly Link[];
  /** 1 = part of the area where every place can be reached from every other. Goals are chosen here only. */
  readonly main: Uint8Array;
  /** 1 = can walk back into the main area. */
  readonly escapes: Uint8Array;
  /** Main nodes on the ground floor or a deck, for picking destinations. */
  readonly roomy: Int32Array;
}

const LINK_BASE = { [LinkKind.Jump]: 1.6, [LinkKind.JumpHold]: 2, [LinkKind.Drop]: 0.8, [LinkKind.Squeeze]: 0.1 } as const;

function csr(count: number, from: number[], fill: (slot: number, edge: number) => void): Int32Array {
  const start = new Int32Array(count + 1);
  for (const f of from) start[f + 1]!++;
  for (let i = 0; i < count; i++) start[i + 1]! += start[i]!;
  const next = start.slice();
  from.forEach((f, i) => fill(next[f]!++, i));
  return start;
}

function flood(seed: number, start: Int32Array, to: Int32Array, count: number): Uint8Array {
  const seen = new Uint8Array(count), stack = [seed];
  seen[seed] = 1;
  for (let n = stack.pop(); n !== undefined; n = stack.pop()) {
    for (let e = start[n]!; e < start[n + 1]!; e++) { const t = to[e]!; if (!seen[t]) { seen[t] = 1; stack.push(t); } }
  }
  return seen;
}

export function buildNavGraph(map: MapDef): NavGraph {
  const grid = buildGrid(map), links = findLinks(grid);
  const first = connect(map, grid, links);
  const squeezes = findSqueezes(grid, first.main);
  return squeezes.length ? connect(map, grid, [...links, ...squeezes]) : first;
}

function connect(map: MapDef, grid: NavGrid, links: readonly Link[]): NavGraph {
  const count = grid.x.length;
  const from: number[] = [], to: number[] = [], cost: number[] = [], kind: number[] = [];
  const add = (a: number, b: number, c: number, k: LinkKind) => { from.push(a); to.push(b); cost.push(c); kind.push(k); };
  walkEdges(grid, (a, b) => {
    const d = Math.hypot(grid.x[b]! - grid.x[a]!, grid.z[b]! - grid.z[a]!);
    add(a, b, d * (grid.tight[b]! ? 1.7 : 1), LinkKind.Walk);
  });
  for (const l of links) {
    if (l.kind === LinkKind.Walk) continue;
    const d = Math.hypot(grid.x[l.to]! - grid.x[l.from]!, grid.z[l.to]! - grid.z[l.from]!), dy = Math.abs(grid.y[l.to]! - grid.y[l.from]!);
    add(l.from, l.to, d + dy + LINK_BASE[l.kind], l.kind);
  }

  const edgeTo = new Int32Array(from.length), edgeCost = new Float32Array(from.length), edgeKind = new Uint8Array(from.length), backTo = new Int32Array(from.length);
  const edgeStart = csr(count, from, (slot, i) => { edgeTo[slot] = to[i]!; edgeCost[slot] = cost[i]!; edgeKind[slot] = kind[i]!; });
  const backStart = csr(count, to, (slot, i) => { backTo[slot] = from[i]!; });

  // Spawn points decide what "the map" is; the first one that yields a sizeable area wins.
  let main: Uint8Array = new Uint8Array(count), escapes: Uint8Array = new Uint8Array(count), best = 0;
  for (const s of [...map.catSpawns, map.humanSpawn]) {
    const seed = nearestNode(grid, s);
    if (seed < 0 || main[seed]) continue;
    const out = flood(seed, edgeStart, edgeTo, count), back = flood(seed, backStart, backTo, count);
    const both = out.map((v, i) => v & back[i]!);
    const size = both.reduce((a, v) => a + v, 0);
    if (size > best) { best = size; main = both; escapes = back; }
  }
  const roomy: number[] = [];
  for (let n = 0; n < count; n++) if (main[n] && !grid.tight[n] && grid.y[n]! < 0.32) roomy.push(n);
  return { ...grid, count, edgeStart, edgeTo, edgeCost, edgeKind, links, main, escapes, roomy: Int32Array.from(roomy) };
}

/** Closest node around a point; `ok` can restrict the choice. -1 when there is none within ~0.6 m. */
export function nearestNode(g: NavGrid, p: Vec3, tolY = 0.3, ok?: Uint8Array): number {
  const ix = Math.round((p.x - g.minX) / CELL), iz = Math.round((p.z - g.minZ) / CELL);
  let best = -1, bestD = Infinity;
  for (let r = 0; r <= 3 && best < 0; r++) {
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      const jx = ix + dx, jz = iz + dz;
      if (jx < 0 || jz < 0 || jx >= g.nx || jz >= g.nz) continue;
      const c = jz * g.nx + jx;
      for (let n = g.cellStart[c]!; n < g.cellStart[c + 1]!; n++) {
        const dy = Math.abs(g.y[n]! - p.y);
        if (dy > tolY || (ok && !ok[n])) continue;
        const d = Math.hypot(g.x[n]! - p.x, g.z[n]! - p.z) + dy;
        if (d < bestD) { bestD = d; best = n; }
      }
    }
  }
  return best;
}

/** True when a cat can go straight from a to b on foot. */
export function clearWalk(g: NavGrid, ax: number, ay: number, az: number, bx: number, bz: number): boolean {
  const d = Math.hypot(bx - ax, bz - az), steps = Math.ceil(d / (CELL / 2));
  let y = ay;
  for (let i = 1; i <= steps; i++) {
    const n = nodeAt(g, ax + ((bx - ax) * i) / steps, y, az + ((bz - az) * i) / steps, 0.17);
    if (n < 0) return false;
    y = g.y[n]!;
  }
  return true;
}

const cache = new WeakMap<MapDef, NavGraph>();
/** One graph per map definition, however many rooms play it. */
export function navGraphFor(map: MapDef): NavGraph {
  let g = cache.get(map);
  if (!g) { g = buildNavGraph(map); cache.set(map, g); }
  return g;
}
