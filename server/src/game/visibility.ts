import type { Vec3 } from '@shared/types/index.ts';
import { angleDiff, clearLine, dist2d } from './geometry.ts';
import type { Match } from './match.ts';
import type { Body } from './npcController.ts';
import { shuffled } from './random.ts';

const SIGHT_RANGE = 16;
/** Eye level, and roughly where the third-person camera floats. */
const EYES = [1.5, 2.3] as const;

export function humanCanSeePoint(m: Match, p: Vec3): boolean {
  const h = m.human;
  if (!h || dist2d(h.move, p) > SIGHT_RANGE) return false;
  const to = { x: p.x, y: p.y + 0.3, z: p.z };
  return EYES.some((e) => clearLine(m.map.colliders, { x: h.move.x, y: h.move.y + e, z: h.move.z }, to));
}

export const humanCanSee = (m: Match, b: Body): boolean => humanCanSeePoint(m, b.move);

/** Whether it is probably on the human's screen right now, so nothing may pop there. */
export function onHumanScreen(m: Match, p: Vec3): boolean {
  const h = m.human;
  if (!h) return false;
  if (dist2d(h.move, p) < 4) return true;
  return angleDiff(Math.atan2(p.x - h.move.x, p.z - h.move.z), h.aimYaw) < 1.1 && humanCanSeePoint(m, p);
}

/**
 * NPCs that undergo the same visible change as a player at the same moment. Without them, a new
 * entity id or a changed skin in the human's snapshot would always mean "this one is a player".
 */
export function pickDecoys(m: Match, count: number): Body[] {
  const h = m.human;
  const free = shuffled(m.rng, m.npcs.getEntities().filter((b) => !b.hidden && b.move.grounded));
  const unseen = free.filter((b) => !onHumanScreen(m, b.move)).slice(0, count);
  if (unseen.length === count || !h) return unseen;
  const rest = free.filter((b) => !unseen.includes(b)).sort((a, b) => dist2d(b.move, h.move) - dist2d(a.move, h.move));
  return [...unseen, ...rest.slice(0, count - unseen.length)];
}
