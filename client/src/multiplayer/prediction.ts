import { TICK_DT, type BodyParams } from '@shared/constants/index.ts';
import { stepMovement, wrapAngle, type CollisionWorld } from '@shared/sim/movement.ts';
import type { MoveInput, MoveState, SelfState } from '@shared/types/index.ts';

interface Pending { input: MoveInput; after: MoveState; mul: number }
export interface Pose { x: number; y: number; z: number; yaw: number }

/** Corrections above this are teleports, not drift. */
const SNAP_DISTANCE = 2.5;
const EPS = 0.004;
const MAX_PENDING = 120;
const SMOOTH_RATE = 9;

/** Predicts the local body ahead of the server and hides corrections behind a decaying offset. */
export class Predictor {
  /** False until the first authoritative state arrives. */
  ready = false;
  state: MoveState | null = null;
  readonly offset = { x: 0, y: 0, z: 0, yaw: 0 };
  /** Size of the last correction in metres, for tests and the debug hook. */
  lastError = 0;
  corrections = 0;
  private prev: MoveState | null = null;
  private pending: Pending[] = [];
  private speedMul = 1;
  private locked = false;
  private snapNext = false;
  /** The pose on screen comes from elsewhere, so snapshots must not touch the blend offset. */
  external = false;

  constructor(private readonly body: BodyParams, private readonly world: CollisionWorld) {}

  get pendingCount(): number { return this.pending.length; }

  private simulate(s: MoveState, input: MoveInput): void {
    stepMovement(s, input, this.body, this.world, TICK_DT, this.speedMul);
  }

  /** One fixed 30 Hz tick. */
  step(input: MoveInput): void {
    // Locked: the server decides alone (caught, transforming, act_npc). Nothing is predicted.
    if (!this.state || this.locked) return;
    this.prev = { ...this.state };
    this.simulate(this.state, input);
    this.pending.push({ input, after: { ...this.state }, mul: this.speedMul });
    if (this.pending.length > MAX_PENDING) this.pending.shift();
  }

  /** `alpha` is the current render fraction, so the correction is hidden from exactly what is on screen. */
  reconcile(self: Pick<SelfState, 'ack' | 'move' | 'speedMul' | 'locked'>, alpha = 1): void {
    if (!this.state || !this.prev) {
      this.reset(self.move);
      this.speedMul = self.speedMul; this.locked = self.locked;
      return;
    }
    let acked: Pending | undefined;
    while (this.pending[0] && this.pending[0].input.seq <= self.ack) acked = this.pending.shift();
    const a = acked?.after, m = self.move;
    this.speedMul = self.speedMul; this.locked = self.locked;
    if (self.locked) this.pending = [];
    const agrees = a !== undefined && !this.snapNext && !self.locked
      && Math.abs(a.x - m.x) < EPS && Math.abs(a.y - m.y) < EPS && Math.abs(a.z - m.z) < EPS
      && Math.abs(a.vx - m.vx) < 0.02 && Math.abs(a.vy - m.vy) < 0.02 && Math.abs(a.vz - m.vz) < 0.02
      && a.grounded === m.grounded
      && this.pending.every((p) => p.mul === self.speedMul);
    if (agrees) return;

    const before = this.pose(alpha), old = this.state;
    const s = { ...m };
    let prev = s;
    for (const p of this.pending) {
      prev = { ...s };
      this.simulate(s, p.input);
      p.after = { ...s }; p.mul = this.speedMul;
    }
    if (self.locked) prev = s;
    else if (this.pending.length === 0) {
      // Nothing to replay: shift the previous tick too, or render interpolation would hitch.
      prev = { ...this.prev, x: this.prev.x + s.x - old.x, y: this.prev.y + s.y - old.y, z: this.prev.z + s.z - old.z };
    }
    this.state = s; this.prev = prev;

    if (this.snapNext) { this.snapNext = false; this.clearOffset(); return; }
    if (this.external) return;
    const shown = { ...this.offset };
    this.clearOffset();
    const now = this.pose(alpha);
    const dx = before.x - now.x, dy = before.y - now.y, dz = before.z - now.z;
    this.lastError = Math.hypot(dx - shown.x, dy - shown.y, dz - shown.z);
    if (this.lastError > EPS) this.corrections++;
    if (this.lastError > SNAP_DISTANCE) return;
    this.offset.x = dx; this.offset.y = dy; this.offset.z = dz;
    this.offset.yaw = wrapAngle(before.yaw - now.yaw);
  }

  /** Server teleport: jump there at once and take the next snapshot unsmoothed. */
  snap(pos: { x: number; y: number; z: number }, yaw: number): void {
    const base = this.state;
    if (!base) return;
    this.state = { ...base, x: pos.x, y: pos.y, z: pos.z, yaw, vx: 0, vy: 0, vz: 0, grounded: true, airTime: 0 };
    this.prev = { ...this.state };
    this.snapNext = true;
    this.clearOffset();
  }

  reset(move: MoveState): void {
    this.state = { ...move }; this.prev = { ...move };
    this.pending = []; this.ready = true; this.snapNext = false;
    this.clearOffset();
  }

  private clearOffset(): void { this.offset.x = this.offset.y = this.offset.z = this.offset.yaw = 0; }

  /** The body turned on the spot (see BodyTurn): walking on must start from that facing. */
  faceStanding(yaw: number): void {
    if (this.state) this.state.yaw = yaw;
    if (this.prev) this.prev.yaw = yaw;
    this.offset.yaw = 0;
  }

  get isLocked(): boolean { return this.locked; }

  /** Continue smoothly from `shown` when the pose starts coming from another source. */
  blendFrom(shown: Pose, target: Pose): void {
    const o = this.offset, dx = shown.x - target.x, dy = shown.y - target.y, dz = shown.z - target.z;
    if (Math.hypot(dx, dy, dz) > SNAP_DISTANCE) { this.clearOffset(); return; }
    o.x = dx; o.y = dy; o.z = dz; o.yaw = wrapAngle(shown.yaw - target.yaw);
  }

  /** Call once per rendered frame. */
  decay(dt: number): void {
    const k = Math.exp(-SMOOTH_RATE * dt), o = this.offset;
    o.x *= k; o.y *= k; o.z *= k; o.yaw *= k;
  }

  /** Position between the last two ticks (0..1), with the correction offset applied. */
  pose(alpha: number): Pose {
    const a = this.prev, b = this.state, o = this.offset;
    if (!a || !b) return { x: 0, y: 0, z: 0, yaw: 0 };
    return {
      x: a.x + (b.x - a.x) * alpha + o.x, y: a.y + (b.y - a.y) * alpha + o.y, z: a.z + (b.z - a.z) * alpha + o.z,
      yaw: wrapAngle(a.yaw + wrapAngle(b.yaw - a.yaw) * alpha + o.yaw),
    };
  }
}
