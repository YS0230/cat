import type { InteractableDef, ObjectState, Role, SkillId, Vec3 } from '@shared/types/index.ts';

/** Slightly inside the server's own limits, so a shown prompt is never refused as out of range. */
const REACH_MARGIN = 0.2, REACH_DY = 1.5;

export interface InteractContext {
  states: ReadonlyMap<string, ObjectState>; pos: Vec3; role: Role;
  /** Inside a box: the only option is to climb out. */
  hidden: boolean;
  /** Before the hunt only boxes can be used. */
  preparing: boolean;
}

/** Nearest usable object: cats act on intact things, the human only searches boxes. */
export function nearestInteractable(defs: readonly InteractableDef[], c: InteractContext, skill?: SkillId): InteractableDef | null {
  let best: InteractableDef | null = null, bestScore = Infinity;
  for (const d of defs) {
    if (skill && d.skill !== skill) continue;
    const box = d.kind === 'box', state = c.states.get(d.id) ?? 'intact';
    const usable = c.role === 'human' ? !c.preparing && box : box || (!c.hidden && !c.preparing && state === 'intact');
    if (!usable || Math.abs(d.pos.y - c.pos.y) > REACH_DY) continue;
    const r = Math.hypot(d.pos.x - c.pos.x, d.pos.z - c.pos.z);
    if (r <= d.radius + REACH_MARGIN && r < bestScore) { best = d; bestScore = r; }
  }
  return best;
}

export { pickLockOn, type LockOn } from '@shared/sim/lockOn.ts';
