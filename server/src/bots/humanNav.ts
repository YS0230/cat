import { BODY } from '@shared/constants/index.ts';
import { groundHeight, isFree } from '@shared/sim/movement.ts';
import type { MapDef } from '@shared/types/index.ts';

const CELL = 0.25;
const { radius, height, stepHeight } = BODY.human;
type P = { x: number; z: number };

/** Binary heap of cells by cost. */
class Heap {
  private readonly ids: number[] = [];
  private readonly keys: number[] = [];
  get size(): number { return this.ids.length; }
  clear(): void { this.ids.length = 0; this.keys.length = 0; }
  push(id: number, key: number): void {
    const { ids, keys } = this;
    let i = ids.length;
    ids.push(id); keys.push(key);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (keys[p]! <= key) break;
      ids[i] = ids[p]!; keys[i] = keys[p]!; i = p;
    }
    ids[i] = id; keys[i] = key;
  }
  pop(): number {
    const { ids, keys } = this, top = ids[0]!, id = ids.pop()!, key = keys.pop()!, n = ids.length;
    if (!n) return top;
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c >= n) break;
      if (c + 1 < n && keys[c + 1]! < keys[c]!) c++;
      if (keys[c]! >= key) break;
      ids[i] = ids[c]!; keys[i] = keys[c]!; i = c;
    }
    ids[i] = id; keys[i] = key;
    return top;
  }
}

/** Walkable floor for the human's body, with A* over it. */
export class HumanNav {
  private readonly nx: number; private readonly nz: number;
  private readonly h: Float32Array;
  private readonly g: Float32Array; private readonly from: Int32Array; private readonly mark: Int32Array; private readonly done: Int32Array;
  private readonly heap = new Heap();
  private run = 0;

  private constructor(private readonly map: MapDef) {
    const b = map.bounds;
    this.nx = Math.floor((b.maxX - b.minX) / CELL); this.nz = Math.floor((b.maxZ - b.minZ) / CELL);
    const n = this.nx * this.nz;
    this.h = new Float32Array(n).fill(-1); this.g = new Float32Array(n); this.from = new Int32Array(n); this.mark = new Int32Array(n); this.done = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      const p = this.at(i), y = groundHeight(map, p.x, p.z, radius * 0.6, 0.45);
      if (isFree(map, p.x, y + stepHeight, p.z, radius + 0.02, height - stepHeight)) this.h[i] = y;
    }
    // Keep only what connects to the spawn. A body on an isolated spot, such as a litter box, then heads for the nearest real floor.
    const seen = new Uint8Array(n), todo = [this.nearest(map.humanSpawn)];
    seen[todo[0]!] = 1;
    while (todo.length) this.around(todo.pop()!, (m) => { if (!seen[m]) { seen[m] = 1; todo.push(m); } });
    for (let i = 0; i < n; i++) if (!seen[i]) this.h[i] = -1;
  }
  private static readonly cache = new WeakMap<MapDef, HumanNav>();
  static for(map: MapDef): HumanNav { let n = this.cache.get(map); if (!n) { n = new HumanNav(map); this.cache.set(map, n); } return n; }

  private at(i: number): P { const b = this.map.bounds; return { x: b.minX + ((i % this.nx) + 0.5) * CELL, z: b.minZ + (Math.floor(i / this.nx) + 0.5) * CELL }; }
  private cell(p: P): number {
    const b = this.map.bounds, ix = Math.max(0, Math.min(this.nx - 1, Math.floor((p.x - b.minX) / CELL))), iz = Math.max(0, Math.min(this.nz - 1, Math.floor((p.z - b.minZ) / CELL)));
    return iz * this.nx + ix;
  }
  private nearest(p: P): number {
    const c = this.cell(p);
    if (this.h[c]! >= 0) return c;
    let best = -1, bestD = Infinity;
    const cx = c % this.nx, cz = Math.floor(c / this.nx);
    for (let r = 1; r <= 9 && best < 0; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      const x = cx + dx, z = cz + dz;
      if (x < 0 || z < 0 || x >= this.nx || z >= this.nz || Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      const i = z * this.nx + x, q = this.at(i), d = Math.hypot(q.x - p.x, q.z - p.z);
      if (this.h[i]! >= 0 && d < bestD) { best = i; bestD = d; }
    }
    return best;
  }
  private around(n: number, visit: (m: number, diagonal: boolean) => void): void {
    const x = n % this.nx, z = Math.floor(n / this.nx);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const jx = x + dx, jz = z + dz, m = jz * this.nx + jx;
      if ((!dx && !dz) || jx < 0 || jz < 0 || jx >= this.nx || jz >= this.nz || this.h[m]! < 0 || Math.abs(this.h[m]! - this.h[n]!) > stepHeight) continue;
      if (dx && dz && (this.h[n + dx]! < 0 || this.h[n + dz * this.nx]! < 0)) continue;
      visit(m, dx !== 0 && dz !== 0);
    }
  }
  private clear(a: P, b: P): boolean {
    const n = Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) / 0.12);
    for (let i = 0; i <= n; i++) if (this.h[this.cell({ x: a.x + ((b.x - a.x) * i) / n, z: a.z + ((b.z - a.z) * i) / n })]! < 0) return false;
    return true;
  }

  path(a: P, b: P): P[] {
    const s = this.nearest(a), t = this.nearest(b);
    if (s < 0 || t < 0) return [];
    const run = ++this.run, goal = this.at(t), { heap } = this;
    heap.clear();
    this.g[s] = 0; this.mark[s] = run; this.from[s] = -1;
    heap.push(s, 0);
    while (heap.size) {
      const n = heap.pop();
      if (n === t) break;
      if (this.done[n] === run) continue;
      this.done[n] = run;
      this.around(n, (m, diagonal) => {
        const cost = this.g[n]! + (diagonal ? 1.41 : 1) * CELL;
        if (this.mark[m] === run && cost >= this.g[m]!) return;
        this.mark[m] = run; this.g[m] = cost; this.from[m] = n;
        const q = this.at(m);
        heap.push(m, cost + Math.hypot(q.x - goal.x, q.z - goal.z));
      });
    }
    if (this.mark[t] !== run) return [];
    const out: P[] = [];
    for (let n = t; n >= 0; n = this.from[n]!) out.push(this.at(n));
    return out.reverse();
  }

  /** Farthest point of the path in a straight line. */
  aim(path: P[], at: P): P | null {
    let best = 0, bestD = Infinity;
    path.forEach((p, i) => { const d = Math.hypot(p.x - at.x, p.z - at.z); if (d <= bestD) { bestD = d; best = i; } });
    for (let i = Math.min(path.length - 1, best + 24); i > best; i--) if (this.clear(at, path[i]!)) return path[i]!;
    return path[Math.min(path.length - 1, best + 1)] ?? null;
  }
}
