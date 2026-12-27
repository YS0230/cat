import type { EntityState, MapDef, MimicAction, PoiKind, Vec3 } from '@shared/types/index.ts';
import { nearestNode, type NavGraph } from '../game/npc/nav/navGraph.ts';
import type { Rng } from '../game/random.ts';
import { dist, type Own } from './view.ts';

export interface Spot { kind: PoiKind; pos: Vec3 }
type Poses = readonly (readonly [MimicAction, number])[];

/** What a cat plausibly does at each sort of place. */
const POSES: Record<PoiKind, Poses> = {
  sleep: [['sleep', 7], ['groom', 2], ['sit', 1]], food: [['eat', 8], ['sit', 1], ['groom', 1]], play: [['play', 8], ['sit', 2]],
  groom: [['groom', 7], ['sit', 3]], look: [['sit', 7], ['groom', 3]], perch: [['sit', 6], ['sleep', 2], ['groom', 2]],
};
const ANYWHERE: Poses = [['sit', 5], ['groom', 4], ['sleep', 1]];
const NEAR = 1.2;
const WISH: Record<PoiKind, number> = { sleep: 1, food: 1, play: 1.1, groom: 1, look: 0.9, perch: 0.35 };

/** Places with a purpose on a map: beds, bowls, toys. The same public data the NPCs and every client have. */
export class CatSpots {
  readonly list: readonly Spot[];
  private static readonly cache = new WeakMap<MapDef, CatSpots>();
  static for(map: MapDef, nav: NavGraph): CatSpots {
    let s = this.cache.get(map);
    if (!s) { s = new CatSpots(map, nav); this.cache.set(map, s); }
    return s;
  }

  private constructor(map: MapDef, nav: NavGraph) {
    const bowls = map.interactables.filter((o) => o.skill === 'steal_food' && o.pos.y < 0.35).map((o) => ({ kind: 'food' as const, pos: o.pos }));
    const toys = map.interactables.filter((o) => o.kind === 'toy_bin' || o.kind === 'auto_toy').map((o) => ({ kind: 'play' as const, pos: o.pos }));
    this.list = [...map.pois.map((p) => ({ kind: p.kind, pos: p.pos })), ...bowls, ...toys].filter((s) => nearestNode(nav, s.pos, 0.6, nav.main) >= 0);
  }

  /** The place a cat standing here seems to be using. */
  at(own: Own): Spot | null {
    let best: Spot | null = null, bestD = NEAR;
    for (const s of this.list) {
      const d = dist(s.pos, own);
      if (d < bestD && Math.abs(s.pos.y - own.y) < 0.4) { best = s; bestD = d; }
    }
    return best;
  }

  poseAt(own: Own, rng: Rng): MimicAction {
    const spot = this.at(own), poses = spot ? POSES[spot.kind] : ANYWHERE;
    let r = rng() * poses.reduce((n, [, w]) => n + w, 0);
    for (const [action, w] of poses) { r -= w; if (r < 0) return action; }
    return 'sit';
  }

  /** Somewhere free, rather close, and not where the crowd is. */
  pick(own: Own, cats: readonly EntityState[], rng: Rng): Spot | null {
    let best: Spot | null = null, top = 0;
    for (const s of this.list) {
      const d = dist(s.pos, own), crowd = cats.filter((e) => Math.abs(e.y - s.pos.y) < 0.6 && dist(e, s.pos) < 1.4).length;
      if (d < 1 || cats.some((e) => dist(e, s.pos) < 0.6)) continue;
      const w = (WISH[s.kind] * (0.2 + rng())) / ((2 + d) * (1 + crowd * 1.5));
      if (w > top) { top = w; best = s; }
    }
    return best;
  }
}
