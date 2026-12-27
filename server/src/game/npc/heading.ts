import { wrapAngle } from '@shared/sim/movement.ts';
import type { Rng } from '../random.ts';

const KEY = Math.PI / 4;

/**
 * Turns "where I want to go" into the direction a person at a keyboard would produce: one of eight
 * keys relative to a camera that follows by hand, late and not quite accurately. That gives curved
 * routes, small corrections and sudden 45 degree changes instead of ruler-straight lines.
 */
export class Heading {
  private camera: number;
  private key = 0;
  private wrongSince = 0;
  private rate = 2;
  private slack = 0.15;
  private patience = 200;
  private drift = 0;
  private turning = false;

  constructor(private readonly rng: Rng, yaw: number) { this.camera = yaw; this.newHabit(); }

  /** Each trip is steered a little differently. */
  newHabit(): void {
    const { rng } = this;
    this.rate = 1.1 + rng() * 3.2;
    // Some people steer all the time, others hold a key and correct late.
    this.slack = rng() < 0.4 ? 0.3 + rng() * 0.14 : 0.05 + rng() * 0.2;
    this.patience = 90 + rng() * 260;
  }

  /** `now` in ms. `precise` follows the wish exactly: narrow passages, furniture and landings. */
  steer(wish: number, precise: boolean, now: number, dt: number): number {
    if (precise) {
      // Keep the camera close, so leaving precise mode does not cause a jerk.
      this.camera = wrapAngle(this.camera + wrapAngle(wish - this.camera - this.key * KEY) * Math.min(1, 4 * dt));
      this.wrongSince = 0;
      return wish;
    }
    this.drift += (-this.drift * 0.6 + (this.rng() - 0.5) * 5) * dt;
    const error = wrapAngle(wish + this.drift - this.camera - this.key * KEY);
    if (Math.abs(error) > 0.45) {
      this.wrongSince ||= now;
      if (now - this.wrongSince > this.patience) {
        this.key = Math.round(wrapAngle(wish - this.camera) / KEY);
        this.wrongSince = 0;
      }
    } else this.wrongSince = 0;
    if (Math.abs(error) > this.slack) this.turning = true;
    else if (Math.abs(error) < 0.03) this.turning = false;
    if (this.turning) this.camera = wrapAngle(this.camera + Math.max(-this.rate * dt, Math.min(this.rate * dt, error * 6 * dt)));
    return wrapAngle(this.camera + this.key * KEY);
  }
}
