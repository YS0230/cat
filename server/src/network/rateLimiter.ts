/** Everything except movement and pings: far above what a player can press. */
export const ACTIONS_PER_SEC = 15;

/** Token bucket: `rate` per second with a burst of the same size unless given. */
export class RateLimiter {
  private tokens: number;
  private last = performance.now();

  constructor(private readonly rate: number, private readonly burst = rate) { this.tokens = burst; }

  allow(now = performance.now()): boolean {
    this.tokens = Math.min(this.burst, this.tokens + ((now - this.last) / 1000) * this.rate);
    this.last = now;
    if (this.tokens < 1) return false;
    this.tokens--;
    return true;
  }
}

/** Points for ignored messages (floods, garbage). They wear off, so rare mishaps never add up over a long session. */
export class Strikes {
  private points = 0;
  private last = performance.now();

  constructor(private readonly max: number, private readonly decayPerSec: number) {}

  /** False when the connection has gone too far. */
  add(n: number, now = performance.now()): boolean {
    this.points = Math.max(0, this.points - ((now - this.last) / 1000) * this.decayPerSec) + n;
    this.last = now;
    return this.points <= this.max;
  }
}
