import type { ActionId, NpcState, PoiKind, Vec3 } from '@shared/types/index.ts';
import { dist2d } from '../geometry.ts';
import type { NpcWorld } from '../npcController.ts';
import type { Rng } from '../random.ts';
import type { Brain, Wish } from './brain.ts';
import { spread } from './personality.ts';
import { weighted, type Places } from './places.ts';

const WISHES: readonly Wish[] = ['IDLE', 'WALK', 'SLEEP', 'EAT', 'GROOM', 'PLAY', 'EXPLORE', 'FOLLOW'];
/** Median seconds in a pose. */
const DWELL: Record<Wish, number> = { IDLE: 3.2, WALK: 1, SLEEP: 15, EAT: 4.5, GROOM: 6.5, PLAY: 6, EXPLORE: 1.8, FOLLOW: 6.5 };
const SPOTS: Partial<Record<Wish, readonly PoiKind[]>> = { SLEEP: ['sleep'], EAT: ['food'], GROOM: ['groom'], PLAY: ['play'], IDLE: ['look', 'perch'] };
const TRIP_MS = 22_000;

/** How much the cat wants each state right now. Exported for tests. */
export function utility(b: Brain, wish: Wish, now: number, company: number): number {
  const { traits: t, drives: d } = b;
  const base = ((): number => {
    switch (wish) {
      case 'SLEEP': return (1 - d.energy) ** 1.2 * (1 + t.lazy * 1.4);
      case 'EAT': return d.hunger ** 1.5 * (0.8 + t.appetite * 0.9);
      case 'GROOM': return Math.min(1, (now - b.groomedAt) / 55_000) * 0.72;
      case 'PLAY': return d.energy * (0.35 + t.playful * 0.75);
      case 'EXPLORE': return d.curiosity * (0.5 + t.curious * 0.8);
      case 'WALK': return 0.3 + t.restless * 0.45;
      case 'FOLLOW': return company * d.sociability * (0.25 + t.social * 0.75);
      case 'IDLE': return 0.42 + (1 - t.restless) * 0.2;
    }
  })();
  // A frightened cat neither sleeps nor plays; doing the same thing twice is dull.
  const calm = wish === 'SLEEP' || wish === 'PLAY' || wish === 'EAT' ? 1 - d.fear * 0.8 : 1;
  return base * calm * (b.previous === wish ? 0.35 : 1);
}

/** Chooses, starts and runs a cat's own activities. */
export class Behaviour {
  private readonly rng: Rng;
  constructor(private readonly world: NpcWorld, private readonly places: Places) { this.rng = world.rng; }

  choose(b: Brain, now: number): void {
    const company = this.world.others().filter((o) => o.id !== b.body.id && Math.abs(o.y - b.body.move.y) < 0.6 && dist2d(o, b.body.move) < 8);
    const wish = weighted(this.rng, WISHES, (w) => utility(b, w, now, company.length ? 1 : 0) ** 2) ?? 'IDLE';
    if (!this.start(b, wish, now)) this.settle(b, 'IDLE', null, now);
  }

  /** Sets off for a wish, or satisfies it on the spot. False when there is nowhere to go. */
  start(b: Brain, wish: Wish, now: number): boolean {
    const { rng, places } = this;
    if (wish === 'FOLLOW') return this.startFollow(b, now, null);
    if (wish === 'EXPLORE') return this.explore(b, now, 1 + Math.floor(rng() * 3));
    if (wish === 'WALK') { const p = places.anywhere(b); return p !== null && this.travel(b, p, now, 'WALK'); }
    // People often just change the pose without walking anywhere.
    if (rng() < (b.previous === 'WALK' || b.previous === 'EXPLORE' ? 0.3 : 0.14) && wish !== 'EAT') { this.settle(b, wish, null, now); return true; }
    const kinds = SPOTS[wish];
    const poi = kinds && rng() < 0.7 ? places.poi(kinds, b) : null;
    if (poi) return this.travel(b, poi.pos, now, wish, poi.yaw);
    if (wish === 'EAT') {
      const food = weighted(rng, this.world.map.interactables.filter((o) => o.skill === 'steal_food'), (o) => 1 / (1 + dist2d(o.pos, b.body.move)));
      const p = food && places.beside(food, b);
      return p ? this.travel(b, p, now, wish, Math.atan2(food.pos.x - p.x, food.pos.z - p.z)) : false;
    }
    const p = places.anywhere(b);
    return p !== null && this.travel(b, p, now, wish);
  }

  travel(b: Brain, goal: Vec3, now: number, state: Wish, yaw: number | null = null, legs = 0, boxId: string | null = null): boolean {
    this.enter(b, state === 'EXPLORE' ? 'EXPLORE' : 'WALK');
    b.errand = { state, yaw, boxId, legs };
    b.until = now + TRIP_MS;
    b.pose = null;
    if (b.body.action !== 'meow') b.body.action = 'none';
    const { mover, traits, drives } = b;
    mover.go(goal);
    mover.sprint = this.rng() < 0.04 + drives.energy * traits.playful * 0.12;
    mover.crouch = !mover.sprint && this.rng() < 0.05;
    b.burstUntil = mover.sprint || mover.crouch ? now + spread(this.rng, 1600) : 0;
    return true;
  }

  explore(b: Brain, now: number, legs: number): boolean {
    const { rng, places } = this;
    b.drives.curiosity *= 0.7;
    const o = rng() < 0.62 ? places.interesting(b) : null;
    if (!o) { const p = places.anywhere(b); return p !== null && this.travel(b, p, now, 'EXPLORE', null, legs - 1); }
    const p = places.beside(o, b);
    if (!p) return false;
    return this.travel(b, p, now, 'EXPLORE', Math.atan2(o.pos.x - p.x, o.pos.z - p.z), legs - 1, o.kind === 'box' && !b.guest && rng() < 0.75 ? o.id : null);
  }

  startFollow(b: Brain, now: number, id: number | null): boolean {
    const s = b.body.move;
    const target = weighted(this.rng, this.world.others(), (o) => {
      if (o.id === b.body.id || (id !== null && o.id !== id) || Math.abs(o.y - s.y) > 0.6) return 0;
      const d = dist2d(o, s);
      return d > 8 ? 0 : ((o.kind === 'human' ? 0.3 + b.traits.bold : 1) * (o.speed > 0.4 ? 2.5 : 1)) / (1 + d);
    });
    if (!target) return false;
    this.enter(b, 'FOLLOW');
    b.errand = null; b.pose = null;
    if (b.body.action !== 'meow') b.body.action = 'none';
    b.drives.sociability *= 0.3;
    b.follow = { id: target.id, next: 0, near: 0.9 + this.rng() * 1.1 };
    b.until = now + spread(this.rng, DWELL.FOLLOW * 1000, 0.4);
    return true;
  }

  enter(b: Brain, state: NpcState): void {
    if (b.state !== state) b.previous = b.state === 'REACT' ? b.previous : b.state;
    b.state = state;
    b.follow = null;
    b.mover.stop();
  }

  /** Stops here and does something without going anywhere. */
  settle(b: Brain, state: Wish, yaw: number | null, now: number): void {
    const { rng } = this;
    this.enter(b, state);
    b.errand = null;
    if (yaw !== null && rng() < 0.85) b.mover.face(yaw);
    const sleepy = state === 'SLEEP' ? 0.6 + b.traits.lazy * 0.8 : 1;
    b.until = now + 300 + spread(rng, DWELL[state] * 1000 * sleepy, 0.65);
    b.pose = { ...this.poseFor(state), at: now + 80 + rng() * rng() * 1100 };
    if (state === 'GROOM') b.groomedAt = now;
  }

  private poseFor(state: Wish): { action: ActionId; crouch: boolean } {
    const r = this.rng();
    const pose = (action: ActionId, crouch = false) => ({ action, crouch });
    switch (state) {
      case 'SLEEP': return pose('sleep');
      case 'EAT': return pose('eat');
      case 'GROOM': return pose('groom');
      case 'PLAY': return pose('play');
      case 'EXPLORE': return pose(r < 0.62 ? 'none' : r < 0.85 ? 'sit' : r < 0.93 ? 'eat' : 'play', r < 0.08);
      default: return pose(r < 0.6 ? 'sit' : 'none', r > 0.9);
    }
  }

  /** Runs the current own activity for one tick. */
  update(b: Brain, now: number, dt: number): void {
    const { rng } = this;
    if (b.inBox) { this.updateBox(b, now); return; }
    if (b.pose && now >= b.pose.at && !b.mover.turning && b.body.move.grounded) {
      b.body.action = b.body.action === 'meow' ? 'meow' : b.pose.action;
      b.mover.crouch = b.pose.crouch;
      if (b.body.action !== 'meow') b.pose = null;
    }
    if (b.state === 'FOLLOW') return this.updateFollow(b, now);
    if (b.errand) return this.updateTrip(b, now, dt);
    if (now >= b.until) return this.choose(b, now);
    // Two cats on one spot look odd: sooner or later one of them moves over.
    if (rng() < 0.25 * dt && this.crowded(b)) {
      const p = this.places.near(b.body.move, 0.7, 1.6, b, 0.17);
      if (p) this.travel(b, p, now, b.state === 'REACT' || b.state === 'FLEE' ? 'IDLE' : b.state);
    }
  }

  private crowded(b: Brain): boolean {
    const s = b.body.move;
    return this.world.others().some((o) => o.id !== b.body.id && Math.abs(o.y - s.y) < 0.4 && dist2d(o, s) < 0.4);
  }

  private updateBox(b: Brain, now: number): void {
    if (b.body.hidden && now < b.until) return;
    if (b.body.hidden) this.world.leaveBox(b.body);
    b.inBox = false;
    if (this.rng() < 0.5) this.settle(b, 'IDLE', null, now); else this.choose(b, now);
  }

  private updateTrip(b: Brain, now: number, dt: number): void {
    const { mover, errand } = b;
    if (!errand) return;
    if (mover.travel === 'failed' || now >= b.until) return this.settle(b, 'IDLE', null, now);
    // Someone was faster: look for room next to them.
    const taken = mover.remaining < 0.9 && !mover.onLink && mover.goal && !this.places.isFree(mover.goal, b, 0.42);
    if (mover.travel === 'arrived' || (taken && mover.remaining < 0.5)) {
      if (errand.boxId && this.world.enterBox(b.body, errand.boxId)) {
        this.enter(b, 'EXPLORE');
        b.errand = null; b.inBox = true; b.until = now + 2500 + spread(this.rng, 5500);
        return;
      }
      if (errand.state === 'EXPLORE') {
        const legs = errand.legs;
        this.settle(b, 'EXPLORE', errand.yaw, now);
        if (legs > 0 && this.rng() < 0.3) this.explore(b, now, legs);
        return;
      }
      if (errand.state === 'WALK' && this.rng() < 0.5) return this.choose(b, now);
      return this.settle(b, errand.state === 'WALK' ? 'IDLE' : errand.state, errand.yaw, now);
    }
    if (taken) {
      const p = this.places.near(mover.goal!, 0.6, 1.2, b, 0.17);
      if (p) mover.go(p); else this.settle(b, 'IDLE', null, now);
      return;
    }
    this.improvise(b, now, dt);
  }

  /** Small deviations of a cat under way: stops, second thoughts, bursts of speed, hops. */
  private improvise(b: Brain, now: number, dt: number): void {
    const { rng } = this, { mover, traits, drives } = b;
    if (mover.travel !== 'moving' || mover.onLink || now < mover.pausedUntil) return;
    if (b.burstUntil && now >= b.burstUntil) { mover.sprint = false; mover.crouch = false; b.burstUntil = 0; }
    const chance = (perSecond: number) => rng() < perSecond * dt;
    if (chance(0.11)) mover.pausedUntil = now + spread(rng, 650, 0.8);
    else if (chance(0.035)) this.settle(b, 'IDLE', null, now);
    else if (chance(0.025)) this.choose(b, now);
    else if (!b.burstUntil && chance(0.03 + drives.energy * 0.05 + traits.playful * 0.04)) { mover.sprint = true; b.burstUntil = now + spread(rng, 1100); }
    else if (!b.burstUntil && chance(0.02)) { mover.crouch = true; b.burstUntil = now + spread(rng, 1500); }
    else if (chance(0.02 + traits.agile * 0.035)) mover.hop();
  }

  private updateFollow(b: Brain, now: number): void {
    const { follow, mover, body: { move: s } } = b;
    const target = follow && this.world.others().find((o) => o.id === follow.id);
    if (!follow || !target || now >= b.until || dist2d(target, s) > 10 || (now > b.until - 3000 && mover.travel === 'failed')) return this.settle(b, 'IDLE', null, now);
    const d = dist2d(target, s);
    if (now < follow.next) return;
    follow.next = now + 450 + this.rng() * 900;
    if (d < follow.near + 0.4) {
      if (mover.travel !== 'none') { mover.stop(); if (this.rng() < 0.4) b.pose = { action: 'sit', crouch: false, at: now + 200 + this.rng() * 900 }; }
      return;
    }
    if (d < follow.near + 1 && mover.travel === 'none') return;
    const p = this.places.near(target, follow.near * 0.7, follow.near + 0.4, b, 0.4);
    if (!p) return;
    b.pose = null;
    if (b.body.action !== 'meow') b.body.action = 'none';
    mover.go(p);
    mover.sprint = d > 4 && this.rng() < 0.5;
  }
}
