import type { CatSkinId } from '../types/index.ts';

interface Look { skin: CatSkinId; hidden: boolean; x: number; y: number; z: number }

/** The look F copies: that of the nearest cat which looks different. Used by the server to decide and by the client to announce it. */
export function nearestLook(cats: Iterable<Look>, at: { x: number; y: number; z: number }, not: CatSkinId): CatSkinId | null {
  let best: CatSkinId | null = null, top = Infinity;
  for (const c of cats) {
    if (c.hidden || c.skin === not) continue;
    const d = Math.hypot(c.x - at.x, c.y - at.y, c.z - at.z);
    if (d < top) { top = d; best = c.skin; }
  }
  return best;
}
