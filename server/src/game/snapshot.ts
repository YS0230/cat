import { packEntity, type PackedEntity } from '@shared/protocols/index.ts';
import type { ActionId, EntityState, MoveState, Role, SelfState } from '@shared/types/index.ts';
import type { Match } from './match.ts';
import type { Body } from './npcController.ts';
import type { Player } from './player.ts';
import { teamsFor } from './scoring.ts';
import { withStartle } from './startle.ts';
import { humanCanSee } from './visibility.ts';

/** Actions NPCs rarely or never perform. The human only gets them for cats in plain sight. */
const TELLING: ReadonlySet<ActionId> = new Set(['transform', 'swat', 'push', 'scratch', 'slip', 'smug', 'sneak']);

function toState(b: Body, kind: Role, now: number): EntityState {
  const { x, y, z, yaw, grounded } = b.move;
  return { id: b.id, kind, skin: b.skin, x, y, z, yaw, action: b.action, grounded, crouch: b.crouch, hidden: b.hidden, invulnerable: b.invulnUntil > now };
}

// Ids are random, so sorting by them removes any trace of internal order.
const sorted = (list: PackedEntity[]): PackedEntity[] => list.sort((a, b) => a[0] - b[0]);

export function entitiesForCats(m: Match): PackedEntity[] {
  const out = [...m.catBodies()].map((b) => {
    const state = toState(b, 'cat', m.now);
    state.action = withStartle(m, b, state.action);
    return packEntity(state);
  });
  if (m.human && !m.human.gone) out.push(packEntity(toState(m.human, 'human', m.now)));
  return sorted(out);
}

/** The human's view, with everything removed that would tell a player cat from an NPC. */
export function entitiesForHuman(m: Match): PackedEntity[] {
  if (m.phase === 'RESULTS') return entitiesForCats(m);
  const out: PackedEntity[] = [];
  if (m.human) out.push(packEntity(toState(m.human, 'human', m.now)));
  if (m.phase !== 'PLAYING') return out;
  for (const b of m.catBodies()) {
    if (b.hidden) continue;
    const state = toState(b, 'cat', m.now);
    state.invulnerable = false;
    if (b.action === 'respawn' || (TELLING.has(b.action) && !humanCanSee(m, b))) state.action = 'none';
    state.action = withStartle(m, b, state.action);
    out.push(packEntity(state));
  }
  return sorted(out);
}

const r4 = (v: number): number => Math.round(v * 1e4) / 1e4;
function roundMove(s: MoveState): MoveState {
  return {
    x: r4(s.x), y: r4(s.y), z: r4(s.z), vx: r4(s.vx), vy: r4(s.vy), vz: r4(s.vz), yaw: r4(s.yaw),
    grounded: s.grounded, stamina: r4(s.stamina), jumpHeld: s.jumpHeld, airTime: r4(s.airTime),
  };
}

export function selfState(m: Match, p: Player): SelfState {
  const cooldowns: SelfState['cooldowns'] = {};
  for (const [key, at] of p.cooldowns) if (at > m.now) cooldowns[key] = Math.round(at + m.pausedMs);
  const dirty = m.paws.dirtyUntil(p);
  return {
    entityId: p.id, ack: Math.max(0, p.inputs.ack), move: roundMove(p.move), locked: m.isLocked(p), speedMul: p.speedMul,
    cooldowns, score: p.score, teams: teamsFor(m, p), catches: p.stats.catches, task: p.task,
    ...(dirty ? { pawsDirtyUntil: Math.round(dirty + m.pausedMs) } : {}),
  };
}
