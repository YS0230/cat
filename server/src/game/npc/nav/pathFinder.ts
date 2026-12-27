import type { NavGraph } from './navGraph.ts';
import { LinkKind } from './links.ts';

export interface PathOptions {
  /** Differs per cat and trip: gives two cats with the same errand different routes. */
  salt: number;
  /** Below 1 the cat likes to climb, above 1 it stays on the floor. */
  climb: number;
}
export interface Path { nodes: Int32Array; /** kinds[i] leads from nodes[i] to nodes[i + 1]. */ kinds: Uint8Array }

/** Terrain preference in 1..1.7, constant over ~1.4 m patches. */
function whim(salt: number, x: number, z: number): number {
  let h = (Math.imul(Math.floor(x / 1.4) + 512, 73856093) ^ Math.imul(Math.floor(z / 1.4) + 512, 19349663) ^ salt) | 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h ^= h >>> 12;
  return 1 + ((h >>> 0) % 1024) / 1463;
}

/** A* over the shared graph. Buffers are reused between searches and rooms: everything runs on one thread. */
export class PathFinder {
  private readonly g: Float32Array;
  private readonly f: Float32Array;
  private readonly parentEdge: Int32Array;
  private readonly parent: Int32Array;
  private readonly stamp: Int32Array;
  private readonly closed: Int32Array;
  private readonly heap: Int32Array;
  private size = 0;
  private run = 0;
  /** Nodes expanded by the latest search. */
  expanded = 0;

  constructor(readonly graph: NavGraph) {
    const n = graph.count;
    this.g = new Float32Array(n); this.f = new Float32Array(n);
    this.parent = new Int32Array(n); this.parentEdge = new Int32Array(n);
    this.stamp = new Int32Array(n); this.closed = new Int32Array(n);
    this.heap = new Int32Array(graph.edgeTo.length + 1);
  }

  find(from: number, to: number, o: PathOptions): Path | null {
    const { graph: nav, g, f, stamp, closed } = this;
    this.expanded = 0;
    // Without this check an impossible request would search the whole map.
    if (from < 0 || to < 0 || !nav.main[to] || !nav.escapes[from]) return null;
    const run = ++this.run, tx = nav.x[to]!, tz = nav.z[to]!;
    const h = (n: number) => Math.hypot(nav.x[n]! - tx, nav.z[n]! - tz) * 1.15;
    this.size = 0;
    g[from] = 0; f[from] = h(from); stamp[from] = run; this.parent[from] = -1;
    this.push(from);
    while (this.size) {
      const n = this.pop();
      if (closed[n] === run) continue;
      if (n === to) return this.trace(to);
      closed[n] = run;
      this.expanded++;
      const base = g[n]!, w = whim(o.salt, nav.x[n]!, nav.z[n]!);
      for (let e = nav.edgeStart[n]!; e < nav.edgeStart[n + 1]!; e++) {
        const t = nav.edgeTo[e]!;
        if (closed[t] === run) continue;
        const cost = base + nav.edgeCost[e]! * (nav.edgeKind[e] === LinkKind.Walk ? w : o.climb);
        if (stamp[t] === run && cost >= g[t]!) continue;
        stamp[t] = run; g[t] = cost; f[t] = cost + h(t); this.parent[t] = n; this.parentEdge[t] = e;
        this.push(t);
      }
    }
    return null;
  }

  private trace(to: number): Path {
    const nodes: number[] = [], kinds: number[] = [];
    for (let n = to; n >= 0; n = this.parent[n]!) {
      nodes.push(n);
      if (this.parent[n]! >= 0) kinds.push(this.graph.edgeKind[this.parentEdge[n]!]!);
    }
    return { nodes: Int32Array.from(nodes.reverse()), kinds: Uint8Array.from(kinds.reverse()) };
  }

  private push(n: number): void {
    const { heap, f } = this;
    // Grows only if an unusual graph re-opens nodes more often than it has edges, which cannot happen.
    let i = this.size++;
    const v = f[n]!;
    while (i > 0) {
      const p = (i - 1) >> 1, pn = heap[p]!;
      if (f[pn]! <= v) break;
      heap[i] = pn; i = p;
    }
    heap[i] = n;
  }

  private pop(): number {
    const { heap, f } = this;
    const top = heap[0]!, last = heap[--this.size]!, v = f[last]!;
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c >= this.size) break;
      if (c + 1 < this.size && f[heap[c + 1]!]! < f[heap[c]!]!) c++;
      if (f[heap[c]!]! >= v) break;
      heap[i] = heap[c]!; i = c;
    }
    heap[i] = last;
    return top;
  }
}

const finders = new WeakMap<NavGraph, PathFinder>();
export function pathFinderFor(graph: NavGraph): PathFinder {
  let p = finders.get(graph);
  if (!p) { p = new PathFinder(graph); finders.set(graph, p); }
  return p;
}
