/** Semi-implicit damped spring; sub-stepped so long frames stay stable. */
export class Spring {
  x = 0;
  v = 0;
  constructor(private readonly stiffness: number, private readonly damping: number) {}

  step(target: number, dt: number): number {
    const n = Math.max(1, Math.ceil(dt * 90));
    const h = Math.min(dt, 0.1) / n;
    for (let i = 0; i < n; i++) {
      this.v += ((target - this.x) * this.stiffness - this.v * this.damping) * h;
      this.x += this.v * h;
    }
    return this.x;
  }

  reset(x: number): void { this.x = x; this.v = 0; }
}
