import { NET } from '@shared/constants/index.ts';
import { wrapAngle } from '@shared/sim/movement.ts';
import type { EntityState } from '@shared/types/index.ts';

const SNAPSHOT_MS = 1000 / NET.SNAPSHOT_HZ;
const TICK_MS = 1000 / NET.TICK_HZ;
const MAX_DELAY_MS = 450;
const MAX_EXTRAPOLATE_MS = 120;
/** Faster than anything can move, so it was a teleport. */
const TELEPORT_SPEED = 16;

/** Playback clock for remote entities: smooth, slightly in the past, later on bad connections. */
export class PlaybackClock {
  time = 0;
  delay: number = NET.INTERP_DELAY_MS;
  private worstAge = 0;

  /** `age` = estimated server time at arrival minus the snapshot's own time. */
  onSnapshot(age: number): void {
    this.worstAge = Math.max(age, this.worstAge * 0.98);
    const want = Math.min(MAX_DELAY_MS, Math.max(NET.INTERP_DELAY_MS, this.worstAge + SNAPSHOT_MS + 10));
    this.delay += (want - this.delay) * 0.1;
  }

  /** Snapshots handled late because loading blocked the page say nothing about the network. */
  forgetDelays(): void { this.worstAge = 0; this.delay = NET.INTERP_DELAY_MS; }

  advance(dtMs: number, serverNow: number): number {
    const target = serverNow - this.delay, err = target - this.time;
    // Clock estimates jump by a few ms: slew playback speed instead of jumping with them.
    if (Math.abs(err - dtMs) > 400) this.time = target;
    else this.time += Math.max(dtMs * 0.85, Math.min(dtMs * 1.15, dtMs + (err - dtMs) * 0.08));
    return this.time;
  }
}

/** Snapshots are simulated at even ticks but stamped with a jittery wall clock; this recovers even times. */
export class TickTime {
  private base = NaN;
  private lastTick = -1;

  at(tick: number, now: number): number {
    const raw = now - tick * TICK_MS;
    if (Number.isNaN(this.base) || tick < this.lastTick || Math.abs(raw - this.base) > 150) this.base = raw;
    else this.base += (raw - this.base) * 0.05;
    this.lastTick = tick;
    return tick * TICK_MS + this.base;
  }
}

export interface Sample extends EntityState { t: number }

/** Recent authoritative states of one entity. */
export class EntityTrack {
  private readonly samples: Sample[] = [];
  readonly firstTime: number;
  /** Server time at which it vanished from snapshots. */
  goneAt = Infinity;

  constructor(first: EntityState, t: number) {
    this.firstTime = t;
    this.push(first, t);
  }

  get latest(): Sample { return this.samples[this.samples.length - 1] as Sample; }

  push(e: EntityState, t: number): void {
    if (this.samples.length && t <= this.latest.t) return;
    this.samples.push({ ...e, t });
    if (this.samples.length > 24) this.samples.shift();
  }

  /** Discrete fields come from the newest sample already reached, motion from interpolation. */
  sample(t: number): Sample {
    const s = this.samples;
    let i = s.length - 1;
    while (i > 0 && (s[i] as Sample).t > t) i--;
    const a = s[i] as Sample, b = s[i + 1];
    if (t <= a.t) return a;
    if (!b) {
      const p = s[i - 1];
      if (!p) return a;
      const k = Math.min(t - a.t, MAX_EXTRAPOLATE_MS) / (a.t - p.t);
      if (tooFast(p, a)) return a;
      return { ...a, x: a.x + (a.x - p.x) * k, z: a.z + (a.z - p.z) * k };
    }
    if (tooFast(a, b)) return a;
    const k = (t - a.t) / (b.t - a.t);
    return {
      ...a, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k,
      yaw: wrapAngle(a.yaw + wrapAngle(b.yaw - a.yaw) * k),
    };
  }

  /**
   * Averages over one snapshot interval. A late input makes the server skip a step and double the next;
   * without this the body would visibly stutter in every other client.
   */
  smooth(t: number): Sample {
    const s = { ...this.sample(t) };
    let { x, y, z } = s, n = 1;
    for (const back of [SNAPSHOT_MS / 2, SNAPSHOT_MS]) {
      const q = this.sample(t - back);
      if (Math.hypot(q.x - s.x, q.y - s.y, q.z - s.z) > 0.8) break;
      x += q.x; y += q.y; z += q.z; n++;
    }
    s.x = x / n; s.y = y / n; s.z = z / n;
    return s;
  }
}

function tooFast(a: Sample, b: Sample): boolean {
  return Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) > TELEPORT_SPEED * Math.max(0.05, (b.t - a.t) / 1000);
}

/** Faster than a dash: a step this big on screen is late data arriving, not motion. */
const MAX_VISUAL_SPEED = 8.5, MAX_CORRECTION_SPEED = 4;

/**
 * Plays one track without visible corrections. After a gap in the data the body has been guessed ahead or
 * held still, so the first real sample disagrees; the difference is blended out instead of jumped.
 */
export class TrackPlayer {
  private last: Sample | null = null;
  private lastRaw: Sample | null = null;
  private guessed = false;
  private ox = 0; private oy = 0; private oz = 0;

  update(track: EntityTrack, t: number, dt: number): Sample {
    const raw = track.smooth(t), guessing = t > track.latest.t;
    const off = Math.hypot(this.ox, this.oy, this.oz);
    // Eased, but never faster than a brisk walk: a big correction would otherwise look like the jump it hides.
    const k = off > 1e-4 ? 1 - Math.min(1 - Math.exp(-10 * dt), (MAX_CORRECTION_SPEED * dt) / off) : 0;
    this.ox *= k; this.oy *= k; this.oz *= k;
    const { last, lastRaw } = this;
    if (last && lastRaw) {
      const step = Math.hypot(raw.x - lastRaw.x, raw.y - lastRaw.y, raw.z - lastRaw.z);
      if (step > 2) this.ox = this.oy = this.oz = 0;
      else if ((this.guessed && !guessing) || step > MAX_VISUAL_SPEED * dt + 0.03) {
        this.ox = last.x - raw.x; this.oy = last.y - raw.y; this.oz = last.z - raw.z;
      }
    }
    this.guessed = guessing;
    this.lastRaw = raw;
    this.last = { ...raw, x: raw.x + this.ox, y: raw.y + this.oy, z: raw.z + this.oz };
    return this.last;
  }
}

/** Client tick length factor. Inputs queued on the server after a stall only add lag, so tick a little slower until they are gone. */
export function tickStretch(pending: number, rttMs: number): number {
  const late = pending * TICK_MS - rttMs;
  // After a network stall the server works off a long queue; requests would overtake it, so shrink it sooner.
  return late > 330 ? 1.15 : late > 130 ? 1.05 : 1;
}

/**
 * Animation speeds from what is on screen. Every body goes through this one path,
 * so an NPC and a player with the same motion animate the same.
 */
export class MotionEstimator {
  speed = 0; vy = 0; turnRate = 0;
  private last: { x: number; y: number; z: number; yaw: number } | null = null;

  update(dt: number, p: { x: number; y: number; z: number; yaw: number }): void {
    const l = this.last;
    if (l && dt > 0) {
      const d = Math.hypot(p.x - l.x, p.z - l.z);
      if (d / dt > 30) this.speed = this.vy = this.turnRate = 0;
      else {
        this.speed += (d / dt - this.speed) * (1 - Math.exp(-dt / 0.06));
        this.vy += ((p.y - l.y) / dt - this.vy) * (1 - Math.exp(-dt / 0.035));
        this.turnRate += (wrapAngle(p.yaw - l.yaw) / dt - this.turnRate) * (1 - Math.exp(-dt / 0.08));
      }
      if (this.speed < 0.02) this.speed = 0;
    }
    this.last = { x: p.x, y: p.y, z: p.z, yaw: p.yaw };
  }
}
