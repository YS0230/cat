import { wrapAngle } from './movement.ts';

const START = 0.6, STOP = 0.06;

/**
 * Turns a human towards its view while it stands still. The simulated facing only follows movement,
 * so without this everyone would see an old facing. The server runs it for what others see, the
 * client for its own body; both get the same yaw, so they agree without correcting each other.
 */
export class BodyTurn {
  private yaw = 0;
  private turning = false;

  reset(yaw: number): void { this.yaw = yaw; this.turning = false; }
  /** A catch points the net at once instead of waiting for the server's answer. */
  swing(yaw: number): void { this.yaw = yaw; this.turning = false; }

  /** `steered`: walking or in the middle of an action, so the simulated facing rules. */
  update(dt: number, simulated: number, aim: number, steered: boolean): number {
    const target = steered ? simulated : aim, off = wrapAngle(target - this.yaw);
    if (steered) this.turning = true;
    else if (Math.abs(off) > START) this.turning = true;
    else if (Math.abs(off) < STOP) this.turning = false;
    if (this.turning) this.yaw = wrapAngle(this.yaw + off * (1 - Math.exp(-(steered ? 16 : 9) * dt)));
    return this.yaw;
  }

  /** Server side: `move` is the truth while walking; standing, it follows the view. */
  face(move: { yaw: number }, aim: number, standing: boolean, dt: number): void {
    if (!standing) { this.yaw = move.yaw; this.turning = false; return; }
    if (Math.abs(wrapAngle(move.yaw - this.yaw)) > 1e-6) this.reset(move.yaw);
    move.yaw = this.update(dt, move.yaw, aim, false);
  }
}
