import { TICK_DT } from '@shared/constants/index.ts';
import { wrapAngle } from '@shared/sim/movement.ts';
import type { Vec3 } from '@shared/types/index.ts';
import type { Body, Seen } from '../npcController.ts';
import type { Rng } from '../random.ts';
import { Heading } from './heading.ts';
import { linkDone, linkInput, LinkKind, type Steps } from './nav/links.ts';
import { nodeAt } from './nav/navGrid.ts';
import { clearWalk, nearestNode, type NavGraph } from './nav/navGraph.ts';
import type { Path, PathFinder } from './nav/pathFinder.ts';

export const STILL: Steps = { mx: 0, mz: 0, sprint: false, jump: false, crouch: false };
export type Travel = 'none' | 'waiting' | 'moving' | 'arrived' | 'failed';

/** Above this a fall is possible, so cats steer exactly. */
const HIGH = 0.33;
const LOOK_AHEAD = 14;
const STUCK_MS = 850;
const LINK_MS = 1500;

/** Moves one body along paths using only key presses a player has. */
export class Mover {
  travel: Travel = 'none';
  goal: Vec3 | null = null;
  sprint = false;
  crouch = false;
  /** Standing still in the middle of a trip until then. */
  pausedUntil = 0;
  climb = 1;
  /** For tests and tuning. */
  readonly stats = { stuck: 0, wriggles: 0, linkFails: 0 };

  private path: Path | null = null;
  private at = 0;
  private aim = 0;
  private link: { index: number; since: number; flew: boolean } | null = null;
  private needsPath = false;
  private anchor = { x: 0, z: 0, at: 0 };
  private troubles = 0;
  private hopping = false;
  private dodge = 0;
  private shove: { yaw: number; until: number } | null = null;
  private turn: { yaw: number; ticks: number } | null = null;
  private tired = false;
  private beat: number;
  private readonly heading: Heading;

  constructor(private readonly nav: NavGraph, private readonly rng: Rng, private readonly body: Body) {
    this.heading = new Heading(rng, body.move.yaw);
    this.beat = Math.floor(rng() * 60);
  }

  get wantsPath(): boolean { return this.needsPath && this.body.move.grounded && !this.link; }
  get onLink(): boolean { return this.link !== null; }
  get turning(): boolean { return this.turn !== null; }
  /** Metres left in a straight line. */
  get remaining(): number { return this.goal ? Math.hypot(this.goal.x - this.body.move.x, this.goal.z - this.body.move.z) : 0; }

  go(goal: Vec3): void {
    if (this.travel !== 'moving') { this.travel = 'waiting'; this.path = null; this.heading.newHabit(); }
    this.goal = goal;
    this.needsPath = true;
    this.troubles = 0;
    this.turn = null;
  }

  stop(): void {
    this.travel = 'none'; this.goal = null; this.path = null; this.needsPath = false;
    this.link = null; this.shove = null; this.turn = null;
    this.sprint = false; this.crouch = false; this.pausedUntil = 0; this.dodge = 0;
  }

  /** Taps a direction key to look that way, if there is room for the step this costs. */
  face(yaw: number): void {
    const s = this.body.move, x = s.x + Math.sin(yaw) * 0.32, z = s.z + Math.cos(yaw) * 0.32;
    if (Math.abs(wrapAngle(yaw - s.yaw)) < 0.45 || !s.grounded) return;
    const n = nodeAt(this.nav, x, s.y, z, 0.05);
    if (n >= 0 && clearWalk(this.nav, s.x, s.y, s.z, x, z)) this.turn = { yaw, ticks: 2 + Math.floor(this.rng() * 5) };
  }

  hop(): void { if (this.body.move.grounded && !this.link) this.hopping = true; }

  plan(finder: PathFinder, now: number): void {
    this.needsPath = false;
    const { goal, nav, body: { move: s } } = this;
    if (!goal) return;
    const from = nearestNode(nav, s, 0.3, nav.escapes), to = nearestNode(nav, goal, 0.3, nav.main);
    const path = finder.find(from, to, { salt: Math.floor(this.rng() * 1e9), climb: this.climb });
    if (!path) {
      if (from < 0) this.wriggle(now); else this.travel = 'failed';
      return;
    }
    this.path = path; this.at = 0; this.aim = 0; this.link = null;
    this.travel = 'moving';
    this.anchor.at = 0;
  }

  /** The keys for this tick. */
  step(now: number, others: readonly Seen[]): Steps {
    this.beat++;
    const s = this.body.move;
    if (this.link) return this.cross(now);
    let out = this.walk(now, others);
    if (this.hopping) {
      if (s.grounded) out = { ...out, jump: true, crouch: false }; else this.hopping = false;
    }
    return out;
  }

  private walk(now: number, others: readonly Seen[]): Steps {
    const { nav, path, goal, body: { move: s } } = this;
    if (this.shove) {
      if (now < this.shove.until) return this.keys(this.shove.yaw, false);
      this.shove = null; this.needsPath = true; this.anchor.at = 0;
    }
    if (this.turn) {
      if (this.turn.ticks-- > 0 && Math.abs(wrapAngle(this.turn.yaw - s.yaw)) > 0.2) return this.keys(this.turn.yaw, false);
      this.turn = null;
    }
    if (this.travel !== 'moving' || !path || !goal) return this.crouch ? { ...STILL, crouch: true } : STILL;
    if (now < this.pausedUntil) { this.anchor.at = 0; return STILL; }

    const speed = Math.hypot(s.vx, s.vz);
    const last = path.nodes.length - 1;
    if (this.beat % 4 === 0 || this.aim <= this.at) this.lookAhead(path, last);
    const stopNode = this.segmentEnd(path, last);
    const final = stopNode === last;
    const end = path.nodes[stopNode]!;
    const ex = final ? goal.x : nav.x[end]!, ez = final ? goal.z : nav.z[end]!;
    const left = Math.hypot(ex - s.x, ez - s.z);

    if (this.aim >= stopNode && s.grounded) {
      if (!final && left < 0.13 && Math.abs(nav.y[end]! - s.y) < 0.17) { this.link = { index: stopNode, since: now, flew: false }; return this.cross(now); }
      if (final && left < 0.09 + (speed * speed) / 44) { this.travel = 'arrived'; return STILL; }
    }
    if (this.lost(now, path)) return STILL;

    const aimNode = path.nodes[this.aim]!, atEnd = this.aim >= stopNode;
    const tx = atEnd ? ex : nav.x[aimNode]!, tz = atEnd ? ez : nav.z[aimNode]!;
    const wish = Math.atan2(tx - s.x, tz - s.z);
    const here = nodeAt(nav, s.x, s.y, s.z, 0.2);
    const precise = !s.grounded || s.y > HIGH || left < 0.7 || here < 0 || nav.tight[here] === 1 || nav.tight[aimNode] === 1;

    if (this.beat % 3 === 0) this.dodge = left > 0.6 && s.y < HIGH ? this.avoid(wish, others) : 0;
    let yaw = this.heading.steer(wish + this.dodge, precise && this.dodge === 0, now, TICK_DT);
    // Free steering must not run into furniture; fall back to the safe line.
    if (yaw !== wish && !clearWalk(nav, s.x, s.y, s.z, s.x + Math.sin(yaw) * 0.45, s.z + Math.cos(yaw) * 0.45)) yaw = wish;
    this.tired = s.stamina < 0.05 || (this.tired && s.stamina < 0.3);
    // Brake in time for landings, jumps and the destination.
    const run = this.sprint && !this.tired && left > 1 && !(precise && nav.tight[aimNode] === 1 && left < 1.6);
    return this.keys(yaw, run);
  }

  private keys(yaw: number, sprint: boolean): Steps {
    return { mx: Math.sin(yaw), mz: Math.cos(yaw), sprint, jump: false, crouch: this.crouch && !sprint };
  }

  private cross(now: number): Steps {
    const { link, path, nav, body: { move: s } } = this;
    if (!link || !path) return STILL;
    const kind = path.kinds[link.index] as LinkKind, n = path.nodes[link.index + 1]!;
    const to = { x: nav.x[n]!, y: nav.y[n]!, z: nav.z[n]! };
    if (!s.grounded) link.flew = true;
    const landed = link.flew && s.grounded;
    if (landed || linkDone(kind, s, to)) {
      this.link = null; this.anchor.at = 0;
      if (Math.abs(s.y - to.y) < 0.17) { this.at = this.aim = link.index + 1; return STILL; }
      this.stats.linkFails++;
      return this.trouble(now);
    }
    if (now - link.since > LINK_MS && s.grounded) { this.link = null; this.stats.linkFails++; return this.trouble(now); }
    return linkInput(kind, s, to);
  }

  private segmentEnd(path: Path, last: number): number {
    let i = this.at;
    while (i < last && path.kinds[i] === LinkKind.Walk) i++;
    return i;
  }

  /** Aims for the farthest point in a clear line, which rounds off the grid's corners. */
  private lookAhead(path: Path, last: number): void {
    const { nav, body: { move: s } } = this;
    const end = Math.min(this.segmentEnd(path, last), this.at + LOOK_AHEAD);
    let best = this.at, bestD = Infinity;
    for (let i = this.at; i <= end; i++) {
      const n = path.nodes[i]!, d = Math.hypot(nav.x[n]! - s.x, nav.z[n]! - s.z);
      if (d <= bestD) { bestD = d; best = i; }
    }
    this.at = best;
    this.aim = Math.min(best + 1, end);
    for (let i = end; i > best; i -= i - best > 6 ? 3 : 1) {
      const n = path.nodes[i]!;
      if (clearWalk(nav, s.x, s.y, s.z, nav.x[n]!, nav.z[n]!)) { this.aim = i; break; }
    }
  }

  /** Bends the course around other bodies. Returns an angle to add. */
  private avoid(wish: number, others: readonly Seen[]): number {
    const s = this.body.move;
    let bend = 0;
    for (const o of others) {
      if (o.id === this.body.id || Math.abs(o.y - s.y) > 0.5) continue;
      const reach = o.kind === 'human' ? 1.5 : 1.15;
      const dx = o.x - s.x, dz = o.z - s.z, d = Math.hypot(dx, dz);
      if (d > reach) continue;
      const side = wrapAngle(Math.atan2(dx, dz) - wish);
      if (Math.abs(side) < 1.15) bend += (side > 0 ? -1 : 1) * (0.35 + (1 - d / reach) * 1.1);
    }
    if (!bend) return 0;
    bend = Math.max(-1.2, Math.min(1.2, bend));
    const open = (a: number) => clearWalk(this.nav, s.x, s.y, s.z, s.x + Math.sin(wish + a) * 0.6, s.z + Math.cos(wish + a) * 0.6);
    return open(bend) ? bend : open(-bend) ? -bend : 0;
  }

  /** Notices when a trip no longer works out: no progress, or the cat is not where the path is. */
  private lost(now: number, path: Path): boolean {
    const { nav, anchor, body: { move: s } } = this;
    if (!anchor.at || Math.hypot(s.x - anchor.x, s.z - anchor.z) > 0.3) { anchor.x = s.x; anchor.z = s.z; anchor.at = now; }
    const n = path.nodes[this.at]!;
    const off = s.grounded && this.beat % 8 === 0 && (Math.abs(nav.y[n]! - s.y) > 0.35 || Math.hypot(nav.x[n]! - s.x, nav.z[n]! - s.z) > 1.4);
    if (off) { this.needsPath = true; this.path = null; this.travel = 'waiting'; return true; }
    if (now - anchor.at < STUCK_MS) return false;
    this.stats.stuck++;
    this.trouble(now);
    return true;
  }

  private trouble(now: number): Steps {
    this.anchor.at = 0;
    if (++this.troubles > 4) { this.travel = 'failed'; return STILL; }
    if (this.troubles > 1) this.wriggle(now); else this.needsPath = true;
    return STILL;
  }

  /** Last resort: a few steps and a hop in a random direction, then a new path. */
  private wriggle(now: number): void {
    this.stats.wriggles++;
    this.path = null; this.travel = 'moving';
    this.shove = { yaw: this.rng() * Math.PI * 2, until: now + 250 + this.rng() * 350 };
    if (this.rng() < 0.6) this.hop();
  }
}

