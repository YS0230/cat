import type { InteractableDef, NoiseKind, ObjectState, SkillId } from '@shared/types/index.ts';
import { dist2d } from './geometry.ts';
import type { Match } from './match.ts';
import type { Body } from './npcController.ts';
import type { Player } from './player.ts';
import { humanCanSeePoint } from './visibility.ts';

const RESET_MS = 60_000;
/** The same object pays the same cat once per window, and less each time. */
const PAY_WINDOW_MS = 45_000;
const PAY_FACTORS = [1, 0.6, 0.35, 0.2] as const;
const REACH_MARGIN = 0.35;
/** A request overtakes the last inputs still queued, so a running cat is really a little further on. */
const REACH_LEAD_S = 0.07;
const REACH_DY = 1.6;

export interface WorldObject {
  readonly def: InteractableDef;
  state: ObjectState;
  disturbedAt: number;
  resetAt: number;
  occupant: Body | null;
  readonly paid: Map<string, { until: number; count: number }>;
  /** State the human's client knows, and when it learns the real one at the latest. */
  humanState: ObjectState;
  humanLearnsAt: number;
}

export function createObjects(defs: readonly InteractableDef[]): Map<string, WorldObject> {
  return new Map(defs.map((def) => [def.id, {
    def, state: 'intact', disturbedAt: 0, resetAt: 0, occupant: null, paid: new Map(), humanState: 'intact', humanLearnsAt: 0,
  }]));
}

export function setObjectState(m: Match, o: WorldObject, state: ObjectState, now: number): void {
  if (o.state === state) return;
  o.state = state;
  if (state === 'disturbed') { o.disturbedAt = now; o.resetAt = now + RESET_MS; }
  m.toCats('OBJECT_UPDATED', { id: o.def.id, state });
  // Telling the human the instant it happens would single out the cat standing next to it.
  o.humanLearnsAt = now + 2500 + m.rng() * 3500;
}

export function tickObjects(m: Match, now: number): void {
  const checkSight = m.tickCount % 5 === 0;
  for (const o of m.objects.values()) {
    if (o.state !== 'intact' && now >= o.resetAt) setObjectState(m, o, 'intact', now);
    if (o.humanState !== o.state && m.phase === 'PLAYING' && (now >= o.humanLearnsAt || (checkSight && humanCanSeePoint(m, o.def.pos)))) tellHuman(m, o);
  }
}

export function tellHuman(m: Match, o: WorldObject): void {
  if (o.humanState === o.state) return;
  o.humanState = o.state;
  m.toHuman('OBJECT_UPDATED', { id: o.def.id, state: o.state });
}

export function inReach(body: Body, o: WorldObject, extra = 0): boolean {
  const lead = Math.hypot(body.move.vx, body.move.vz) * REACH_LEAD_S;
  return dist2d(body.move, o.def.pos) <= o.def.radius + REACH_MARGIN + lead + extra && Math.abs(body.move.y - o.def.pos.y) <= REACH_DY;
}

/** Points for this prank; 0 inside the window. */
export function payout(o: WorldObject, p: Player, base: number, now: number): number {
  const record = o.paid.get(p.playerId) ?? { until: 0, count: 0 };
  if (now < record.until) return 0;
  const factor = PAY_FACTORS[Math.min(record.count, PAY_FACTORS.length - 1)] ?? 0;
  o.paid.set(p.playerId, { until: now + PAY_WINDOW_MS, count: record.count + 1 });
  return Math.round(base * factor);
}

export function noiseOf(o: WorldObject, skill: SkillId): NoiseKind {
  if (skill === 'steal_food' || skill === 'hide_box') return 'rustle';
  if (skill === 'scratch_sofa') return 'scratch';
  if (skill === 'break_vase' || skill === 'topple_trash') return 'crash';
  return ['tv', 'coffee_machine', 'auto_toy'].includes(o.def.kind) ? 'machine' : 'thud';
}

/* ---------- boxes ---------- */

export function enterBox(m: Match, body: Body, o: WorldObject): boolean {
  if (o.def.kind !== 'box' || o.occupant || body.hidden || !inReach(body, o)) return false;
  o.occupant = body;
  body.hidden = true;
  body.action = 'hide';
  body.crouch = false;
  body.move.vx = 0; body.move.vy = 0; body.move.vz = 0;
  m.noise({ kind: 'rustle', pos: o.def.pos });
  return true;
}

export function leaveBox(m: Match, body: Body): void {
  for (const o of m.objects.values()) {
    if (o.occupant !== body) continue;
    o.occupant = null;
    m.noise({ kind: 'rustle', pos: o.def.pos });
  }
  body.hidden = false;
  if (body.action === 'hide') body.action = 'none';
}
