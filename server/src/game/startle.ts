import type { ActionId, Vec3 } from '@shared/types/index.ts';
import { dist2d } from './geometry.ts';
import type { Match } from './match.ts';
import type { Body } from './npcController.ts';

export const STARTLE = { RADIUS: 3.5, CHANCE: 0.6, DELAY_MIN_MS: 40, DELAY_MAX_MS: 140, MIN_MS: 700, MAX_MS: 1100 } as const;
/** What the reflex may cover. Everything else a cat does is deliberate and stays visible. */
const CALM: ReadonlySet<ActionId> = new Set(['none', 'sit', 'sleep', 'eat', 'groom', 'play']);

export interface Startle { from: number; until: number }

/**
 * A crash close by makes cats puff up. It is a reflex of the body, not a decision of a brain or a
 * player: one rule for all cats, so it says nothing about who is who. The delay ends before an NPC
 * can answer a noise, or brains would cut it short more often than players do.
 */
export function startleNear(m: Match, pos: Vec3): void {
  const { rng, now } = m;
  for (const b of m.catBodies()) {
    if (b.hidden || dist2d(b.move, pos) > STARTLE.RADIUS || Math.abs(b.move.y - pos.y) > 2) continue;
    // Always three draws per cat, and the culprit draws like everybody else.
    const hit = rng() < STARTLE.CHANCE, wait = rng(), length = rng();
    if (!hit || m.startles.has(b)) continue;
    const from = now + STARTLE.DELAY_MIN_MS + wait * (STARTLE.DELAY_MAX_MS - STARTLE.DELAY_MIN_MS);
    m.startles.set(b, { from, until: from + STARTLE.MIN_MS + length * (STARTLE.MAX_MS - STARTLE.MIN_MS) });
  }
}

/** Moving ends it at once. The pose underneath was never touched and simply goes on. */
export function tickStartles(m: Match): void {
  for (const [b, s] of m.startles) {
    const { vx, vz, grounded } = b.move;
    if (m.now >= s.until || b.hidden || b.action === 'caught' || !grounded || Math.hypot(vx, vz) > 0.3) m.startles.delete(b);
  }
}

/** The action to show for a body that appears to be doing `action`. */
export function withStartle(m: Match, b: Body, action: ActionId): ActionId {
  const s = m.startles.get(b);
  return s && m.now >= s.from && CALM.has(action) ? 'startled' : action;
}
