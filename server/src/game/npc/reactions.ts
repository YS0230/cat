import { NOISE_RADIUS } from '@shared/constants/index.ts';
import type { NoiseKind, Vec3 } from '@shared/types/index.ts';
import { angleDiff, dist2d } from '../geometry.ts';
import type { NoiseInfo, NpcWorld, Seen } from '../npcController.ts';
import type { Rng } from '../random.ts';
import type { Behaviour } from './behaviour.ts';
import type { Brain } from './brain.ts';
import { spread } from './personality.ts';
import type { Places } from './places.ts';

const ATTENTION: Record<NoiseKind, number> = { meow: 0.55, crash: 1.05, thud: 0.65, scratch: 0.45, rustle: 0.35, machine: 0.55 };
const RUNNING = 3.3;

/**
 * Answers to things that happen. Every cat decides for itself, after its own delay, and often not
 * at all: a crowd that turns its head as one would show who did not get the message.
 * Puffing up ('startled') is not decided here: it is a reflex every cat body has, see ../startle.ts.
 */
export class Reactions {
  private readonly rng: Rng;
  constructor(private readonly world: NpcWorld, private readonly places: Places, private readonly behaviour: Behaviour) { this.rng = world.rng; }

  hear(b: Brain, n: NoiseInfo, now: number): void {
    if (b.inBox || b.body.hidden || n.sourceId === b.body.id || b.heard) return;
    const d = dist2d(b.body.move, n.pos);
    if (d > NOISE_RADIUS[n.kind]) return;
    const asleep = b.body.action === 'sleep' ? (n.kind === 'crash' ? 0.8 : 0.35) : 1;
    const p = ATTENTION[n.kind] * (1 - d / (NOISE_RADIUS[n.kind] * 1.15)) ** 0.6 * (0.5 + b.traits.curious * 0.7) * asleep * (1 - b.habit);
    if (this.rng() >= p) return;
    b.heard = { kind: n.kind, pos: { ...n.pos }, sourceId: n.sourceId, at: now + 140 + this.rng() * this.rng() * 1300 + (asleep < 1 ? 350 : 0) };
  }

  update(b: Brain, now: number, dt: number): void {
    b.habit = Math.max(0, b.habit - dt / 25);
    if (b.inBox) { b.heard = null; return; }
    if (b.heard && now >= b.heard.at && !b.mover.onLink && b.body.move.grounded) this.answer(b, now);
    if (b.state === 'FLEE') this.updateFlee(b, now);
    if (!b.investigate) return;
    // Anything else that came up in the meantime wins.
    if (b.state !== 'REACT') b.investigate = null;
    else if (now >= b.until) {
      const goal = this.places.near({ ...b.investigate, y: 0.14 }, 0.5, 1.9, b);
      const { x, z } = b.investigate;
      b.investigate = null;
      if (goal) this.behaviour.travel(b, goal, now, 'EXPLORE', Math.atan2(x - goal.x, z - goal.z));
    }
  }

  /** Checked a few times per second per cat. */
  watch(b: Brain, now: number): void {
    if (b.inBox || now < b.threatAt || b.state === 'FLEE' || b.mover.onLink) return;
    const s = b.body.move;
    for (const o of this.world.others()) {
      if (o.kind !== 'human' || Math.abs(o.y - s.y) > 1.5) continue;
      const d = dist2d(o, s);
      const facing = angleDiff(Math.atan2(s.x - o.x, s.z - o.z), o.yaw) < 0.8;
      const grabbing = o.action === 'catch' && d < 3;
      const charging = o.speed > RUNNING && d < 4 && facing;
      const looming = o.speed > 1 && d < 1.3 && facing;
      if (!grabbing && !charging && !looming) return;
      b.threatAt = now + 2200 + this.rng() * 3800;
      const nerve = grabbing ? 0.85 : charging ? 0.72 : 0.22;
      if (this.rng() < nerve * (1.25 - b.traits.bold * 0.7) + b.drives.fear * 0.2) this.flee(b, o, now, looming && !charging && !grabbing);
      else if (this.rng() < 0.3) this.look(b, o, now);
    }
  }

  private answer(b: Brain, now: number): void {
    const n = b.heard;
    b.heard = null;
    if (!n || b.state === 'FLEE') return;
    b.habit = Math.min(0.85, b.habit + 0.3);
    const { rng } = this, d = dist2d(b.body.move, n.pos);
    if (n.kind === 'meow') {
      const r = rng();
      if (r < 0.3) { b.nextMeow = now; b.reply = true; return; }
      if (r < 0.45 && n.sourceId !== undefined && this.behaviour.startFollow(b, now, n.sourceId)) return;
    } else if (n.kind === 'crash' && d < 6.5 && rng() < 1.15 - b.traits.bold * 0.8 - d * 0.05) {
      return this.flee(b, n.pos, now, false);
    }
    this.look(b, n.pos, now);
    if (rng() < (n.kind === 'crash' ? 0.4 : 0.28) + b.traits.curious * 0.25) b.investigate = { ...n.pos };
  }

  /** Stops, looks, and goes back to business or has a closer look. */
  private look(b: Brain, at: Vec3 | Seen, now: number): void {
    const s = b.body.move;
    // Some only pause.
    const yaw = Math.atan2(at.x - s.x, at.z - s.z);
    this.behaviour.enter(b, 'REACT');
    b.errand = null; b.pose = null;
    if (b.body.action !== 'meow') b.body.action = 'none';
    if (this.rng() < 0.75) b.mover.face(yaw + (this.rng() - 0.5) * 0.5);
    b.until = now + 250 + spread(this.rng, 1100);
  }

  flee(b: Brain, threat: Vec3, now: number, calmly: boolean): void {
    const goal = this.places.away(threat, b);
    if (!goal) return this.look(b, threat, now);
    this.behaviour.enter(b, 'FLEE');
    b.errand = null; b.pose = null;
    if (b.body.action !== 'meow') b.body.action = 'none';
    if (!calmly) { b.drives.fear = Math.min(1, b.drives.fear + 0.6); if (this.rng() < 0.28) b.mover.hop(); }
    b.mover.go({ x: goal.x, y: goal.y, z: goal.z });
    b.mover.sprint = !calmly || this.rng() < 0.3;
    b.until = now + 1200 + spread(this.rng, 1900);
  }

  private updateFlee(b: Brain, now: number): void {
    const { travel } = b.mover;
    if (travel !== 'arrived' && travel !== 'failed' && now < b.until) return;
    if (b.mover.onLink) return;
    if (this.rng() < 0.35) this.behaviour.choose(b, now); else this.behaviour.settle(b, 'IDLE', null, now);
  }
}
