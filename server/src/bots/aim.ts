import { wrapAngle } from '@shared/sim/movement.ts';
import type { Rng } from '../game/random.ts';

const DT = 1 / 30;

/**
 * A hand on a mouse: a turn speeds up, slows down, overshoots a little, and is never quite the same twice.
 * Between turns the view drifts slightly instead of standing perfectly still.
 */
export class Aim {
  yaw = 0;
  private speed = 0;
  private target = 0;
  private stiffness = 6;
  private damping = 0.85;
  private drift = 0;

  constructor(private readonly rng: Rng, private readonly skill: number) {}

  /** `haste` 0 = looking around, 1 = keeping up with a running cat. */
  turn(to: number, haste: number): number {
    const { rng, skill } = this;
    // A new thing to look at is a new movement of the hand.
    if (Math.abs(wrapAngle(to - this.target)) > 0.35) { this.stiffness = 0.8 + rng() * 0.45; this.damping = 0.72 + rng() * 0.3; }
    this.target = to;
    this.drift += -this.drift * 0.05 + (rng() - 0.5) * 0.02 * (1.4 - skill);
    const w = (4.5 + haste * (5 + 3 * skill)) * this.stiffness, max = 3.2 + haste * (3 + 2.5 * skill);
    const off = wrapAngle(to + this.drift - this.yaw);
    this.speed += (w * w * off - 2 * this.damping * w * this.speed) * DT;
    this.speed = Math.max(-max, Math.min(max, this.speed));
    this.yaw = wrapAngle(this.yaw + this.speed * DT);
    return this.yaw;
  }

  /** Nothing to look at: the hand comes to rest. */
  rest(): number { return this.turn(this.target, 0); }
}
