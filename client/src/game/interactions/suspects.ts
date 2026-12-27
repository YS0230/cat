import type { CatSkinId, EntityState, Vec3 } from '@shared/types/index.ts';

export const SUSPECTS = { MAX: 3, LIFE_MS: 40_000, SPREAD_MS: 25_000, RANGE: 16 } as const;
interface Suspect { id: number; skin: CatSkinId; until: number; ended: boolean }

/**
 * The human's private notes on cats. A mark ends when its cat changes its look or is caught. Out of sight
 * that must stay unnoticed: marks are only drawn over cats in view, nothing counts them, and an
 * ended mark keeps its slot until its random time is up. So a missing mark can mean any of these things.
 */
export class Suspects {
  private list: Suspect[] = [];

  constructor(private readonly rng: () => number = Math.random) {}

  /** Marks the cat, or takes its mark away. With all slots in use the oldest mark goes. */
  toggle(e: EntityState, now: number): boolean {
    const old = this.list.find((s) => s.id === e.id && !s.ended);
    if (old) { this.list = this.list.filter((s) => s !== old); return false; }
    this.list.push({ id: e.id, skin: e.skin, until: now + SUSPECTS.LIFE_MS + this.rng() * SUSPECTS.SPREAD_MS, ended: false });
    if (this.list.length > SUSPECTS.MAX) this.list.shift();
    return true;
  }

  /** `find` returns the cat as last sent, or nothing while it is in a box or gone for good under a new id. */
  update(now: number, find: (id: number) => EntityState | undefined): void {
    this.list = this.list.filter((s) => s.until > now);
    for (const s of this.list) { const e = find(s.id); if (e && (e.skin !== s.skin || e.action === 'caught')) s.ended = true; }
  }

  *ids(): Generator<number> { for (const s of this.list) if (!s.ended) yield s.id; }
  clear(): void { this.list = []; }
}

/** The cat under the crosshair. `dir` is a unit vector. */
export function pickAimed(cats: Iterable<EntityState>, eye: Vec3, dir: Vec3, visible: (e: EntityState) => boolean): EntityState | null {
  let best: EntityState | null = null, top = Infinity;
  for (const e of cats) {
    if (e.kind !== 'cat' || e.hidden || e.action === 'caught') continue;
    const x = e.x - eye.x, y = e.y + 0.28 - eye.y, z = e.z - eye.z, d = Math.hypot(x, y, z);
    if (d > SUSPECTS.RANGE || d < 0.01) continue;
    const off = Math.acos(Math.max(-1, Math.min(1, (x * dir.x + y * dir.y + z * dir.z) / d)));
    // About a cat's width beside it still counts; far away a little more than that.
    if (off < Math.max(0.06, 0.5 / d) && off < top && visible(e)) { top = off; best = e; }
  }
  return best;
}
