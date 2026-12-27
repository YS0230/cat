import { CATCH } from '../constants/index.ts';
import type { EntityState, Vec3 } from '../types/index.ts';
import { wrapAngle } from './movement.ts';

export interface LockOn { id: number; inRange: boolean; yaw: number }

/** Soft lock: the cat closest to the aim direction, with a bonus for the current one so it does not flicker. */
export function pickLockOn(ents: Iterable<EntityState>, pos: Vec3, aimYaw: number, current: number | null): LockOn | null {
  let best: LockOn | null = null, bestScore = Infinity;
  for (const e of ents) {
    if (e.kind !== 'cat' || e.hidden || e.action === 'caught' || Math.abs(e.y - pos.y) > CATCH.MAX_DY) continue;
    const d = Math.hypot(e.x - pos.x, e.z - pos.z);
    if (d > CATCH.RANGE * 2) continue;
    const yaw = Math.atan2(e.x - pos.x, e.z - pos.z), off = Math.abs(wrapAngle(yaw - aimYaw));
    if (off > CATCH.HALF_ANGLE && d > 0.5) continue;
    const score = d + off * 1.6 - (e.id === current ? 0.4 : 0);
    if (score < bestScore) { bestScore = score; best = { id: e.id, inRange: d <= CATCH.RANGE, yaw }; }
  }
  return best;
}
