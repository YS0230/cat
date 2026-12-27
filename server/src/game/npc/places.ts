import type { InteractableDef, PoiKind, PointOfInterest, Vec3 } from '@shared/types/index.ts';
import { dist2d } from '../geometry.ts';
import type { NpcWorld } from '../npcController.ts';
import type { Rng } from '../random.ts';
import type { Brain } from './brain.ts';
import { nodeAt } from './nav/navGrid.ts';
import { clearWalk, nearestNode, type NavGraph } from './nav/navGraph.ts';

/** Room a resting cat wants to other cats. */
const GAP = 0.6;
const FLOOR = 0.32;

export function weighted<T>(rng: Rng, list: readonly T[], weight: (t: T) => number): T | null {
  const w = list.map((t) => Math.max(0, weight(t)));
  let r = rng() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < list.length; i++) { r -= w[i]!; if (r < 0) return list[i]!; }
  return null;
}

/** Finds destinations. Knows the map only through its data, never through its layout. */
export class Places {
  private readonly reachable: PointOfInterest[];

  constructor(private readonly world: NpcWorld, readonly nav: NavGraph, private readonly brains: ReadonlyMap<unknown, Brain>) {
    this.reachable = world.map.pois.filter((p) => nearestNode(nav, p.pos, 0.15, nav.main) >= 0);
  }

  /** Nobody rests there and nobody is on the way to it. */
  isFree(p: Vec3, self: Brain, gap = GAP): boolean {
    for (const o of this.world.others()) {
      if (o.id !== self.body.id && Math.abs(o.y - p.y) < 0.4 && dist2d(o, p) < gap) return false;
    }
    for (const b of this.brains.values()) {
      const g = b.mover.goal;
      if (b !== self && g && Math.abs(g.y - p.y) < 0.4 && dist2d(g, p) < gap) return false;
    }
    return true;
  }

  /** A random free standing place in a ring around a point. */
  near(c: Vec3, rMin: number, rMax: number, self: Brain, tolY = 0.3, tries = 14): Vec3 | null {
    const { nav, world: { rng } } = this;
    let fallback: Vec3 | null = null;
    for (let i = 0; i < tries; i++) {
      const a = rng() * Math.PI * 2, r = Math.sqrt(rMin * rMin + rng() * (rMax * rMax - rMin * rMin));
      const x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r, n = nodeAt(nav, x, c.y, z, tolY);
      if (n < 0 || !nav.main[n]) continue;
      const p = { x: nav.x[n]!, y: nav.y[n]!, z: nav.z[n]! };
      if (!this.isFree(p, self)) continue;
      if (!nav.tight[n]) return p;
      fallback ??= p;
    }
    return fallback;
  }

  /** Somewhere on the floor, more often close to home or to the cat than far away. */
  anywhere(self: Brain): Vec3 | null {
    const { rng } = this.world;
    const c = rng() < 0.4 ? self.body.move : rng() < 0.75 ? self.homes[Math.floor(rng() * self.homes.length)] : undefined;
    if (c) return this.near({ x: c.x, y: 0.14, z: c.z }, 1, 5, self);
    const { roomy, x, y, z } = this.nav;
    if (!roomy.length) return null;
    const n = roomy[Math.floor(rng() * roomy.length)]!;
    return { x: x[n]!, y: y[n]!, z: z[n]! };
  }

  poi(kinds: readonly PoiKind[], self: Brain): { pos: Vec3; yaw: number } | null {
    const { rng } = this.world, s = self.body.move;
    const list = this.reachable.filter((p) => kinds.includes(p.kind));
    const p = weighted(rng, list, (q) => {
      const home = Math.min(...self.homes.map((h) => dist2d(h, q.pos)));
      const climb = q.pos.y > FLOOR ? 0.35 + self.traits.agile : 1;
      return ((0.25 + Math.exp(-home / 3.5)) * climb) / (1.5 + dist2d(s, q.pos));
    });
    if (!p) return null;
    // Resting on exactly the same point every time would mark a cat as an NPC.
    const floor = p.pos.y <= FLOOR;
    if (floor || !this.isFree(p.pos, self)) {
      const spread = p.kind === 'food' ? 0.85 : 0.6;
      const spot = this.near(p.pos, 0, floor ? spread : 0.4, self, 0.05);
      if (!spot) return null;
      const n = nodeAt(this.nav, p.pos.x, p.pos.y, p.pos.z, 0.1);
      // Never the other side of a wall.
      if (n < 0 || !clearWalk(this.nav, p.pos.x, p.pos.y, p.pos.z, spot.x, spot.z)) return this.isFree(p.pos, self) ? { pos: p.pos, yaw: p.yaw } : null;
      const toward = dist2d(spot, p.pos) > 0.3 && p.kind === 'food' ? Math.atan2(p.pos.x - spot.x, p.pos.z - spot.z) : p.yaw;
      return { pos: spot, yaw: toward + (rng() - 0.5) * 0.9 };
    }
    return { pos: p.pos, yaw: p.yaw };
  }

  /** A place to stand beside something that can be knocked over, eaten or hidden in. */
  beside(o: InteractableDef, self: Brain): Vec3 | null {
    const reach = Math.max(0.7, o.radius);
    return this.near({ x: o.pos.x, y: Math.min(o.pos.y, 0.14), z: o.pos.z }, 0.3, reach, self)
      ?? this.near(o.pos, 0, reach, self, 0.6);
  }

  interesting(self: Brain): InteractableDef | null {
    const s = self.body.move;
    return weighted(this.world.rng, this.world.map.interactables, (o) => {
      if (o.kind === 'box' && self.guest) return 0.05;
      const d = dist2d(s, o.pos), fresh = this.world.objectState(o.id) === 'disturbed' && d < 9 ? 2.5 : 1;
      const home = Math.min(...self.homes.map((h) => dist2d(h, o.pos)));
      return (fresh * (0.3 + Math.exp(-home / 4)) * (o.kind === 'box' ? 1.5 : 1)) / (1.5 + d);
    });
  }

  /** A way out: far from the threat and not past it. */
  away(threat: Vec3, self: Brain): Vec3 | null {
    const { rng } = this.world, s = self.body.move;
    const out = Math.atan2(s.x - threat.x, s.z - threat.z);
    let best: Vec3 | null = null, bestScore = -Infinity;
    for (let i = 0; i < 8; i++) {
      const a = out + (rng() - 0.5) * 2.6, r = 2.5 + rng() * 4.5;
      const p = this.near({ x: s.x + Math.sin(a) * r, y: 0.14, z: s.z + Math.cos(a) * r }, 0, 0.8, self, 0.3, 3);
      if (!p) continue;
      const score = dist2d(p, threat) - dist2d(p, s) * 0.25 + rng() * 2;
      if (score > bestScore) { bestScore = score; best = p; }
    }
    return best;
  }
}
