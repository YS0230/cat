import { SCORE } from '@shared/constants/index.ts';
import { clearLine, dist2d } from './geometry.ts';
import type { Match } from './match.ts';
import type { Player } from './player.ts';
import { award } from './scoring.ts';

const ESCAPE_COOLDOWN_MS = 8000;
const DECEIVE_COOLDOWN_MS = 10_000;
const CHASE = { NEAR: 4.5, MIN_MS: 1500, BREAK_DIST: 7.5, BREAK_HIDDEN_MS: 2000 } as const;
const PASS = { NEAR: 3, AWAY: 4.5, MIN_POSE_MS: 1500 } as const;

export interface Encounter {
  chaseMs: number; unseenMs: number;
  /** The human came close while this cat was imitating an NPC. */
  passing: boolean;
  escapeReadyAt: number; deceiveReadyAt: number;
}
export const newEncounter = (): Encounter => ({ chaseMs: 0, unseenMs: 0, passing: false, escapeReadyAt: 0, deceiveReadyAt: 0 });

export function scoreEscape(m: Match, cat: Player, reason: string): void {
  const e = m.encounter(cat);
  e.chaseMs = 0; e.unseenMs = 0;
  if (m.now < e.escapeReadyAt || !cat.connected) return;
  e.escapeReadyAt = m.now + ESCAPE_COOLDOWN_MS;
  cat.stats.escapes++;
  award(m, cat, SCORE.ESCAPE, reason);
  m.toCats('WORLD_EVENT', { e: 'chase_taunt', pos: cat.pos });
  // The human hears the taunt around their own head: the cat's position would give it away.
  if (m.human) m.toHuman('WORLD_EVENT', { e: 'chase_taunt', pos: m.human.pos });
}

export function scoreDeceive(m: Match, cat: Player, reason: string): void {
  const e = m.encounter(cat);
  if (m.now < e.deceiveReadyAt || !cat.connected) return;
  e.deceiveReadyAt = m.now + DECEIVE_COOLDOWN_MS;
  cat.stats.deceptions++;
  award(m, cat, SCORE.DECEIVE, reason);
}

/** Detects broken chases and humans strolling past a disguised cat. */
export function tickEncounters(m: Match, now: number, dtMs: number): void {
  const h = m.human;
  if (!h) return;
  for (const cat of m.cats()) {
    const e = m.encounter(cat);
    if (cat.caught) { Object.assign(e, { chaseMs: 0, unseenMs: 0, passing: false }); continue; }
    const dx = cat.move.x - h.move.x, dz = cat.move.z - h.move.z, d = Math.hypot(dx, dz);

    const mimicking = cat.mimicSince > 0 && now - cat.mimicSince >= PASS.MIN_POSE_MS;
    if (!mimicking || m.swing) e.passing = false;
    else if (d < PASS.NEAR) e.passing = true;
    else if (e.passing && d > PASS.AWAY) { e.passing = false; scoreDeceive(m, cat, '人類從你面前走過'); }

    const closing = (h.move.vx * dx + h.move.vz * dz) / Math.max(d, 0.1);
    const fleeing = Math.hypot(cat.move.vx, cat.move.vz) > 1.5;
    if (d < CHASE.NEAR && closing > 1.8 && fleeing) { e.chaseMs += dtMs; e.unseenMs = 0; continue; }
    if (e.chaseMs < CHASE.MIN_MS) { e.chaseMs = Math.max(0, e.chaseMs - dtMs / 2); continue; }
    const seen = clearLine(m.map.colliders, { x: h.move.x, y: h.move.y + 1.5, z: h.move.z }, { x: cat.move.x, y: cat.move.y + 0.3, z: cat.move.z });
    e.unseenMs = seen && !cat.hidden ? 0 : e.unseenMs + dtMs;
    if (d > CHASE.BREAK_DIST || e.unseenMs > CHASE.BREAK_HIDDEN_MS) scoreEscape(m, cat, '甩開人類');
  }
}
