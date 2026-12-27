import { TICK_DT } from '@shared/constants/index.ts';
import type { NpcState } from '@shared/types/index.ts';
import { dist2d } from '../geometry.ts';
import type { Body, NoiseInfo, NpcController, NpcWorld } from '../npcController.ts';
import { Behaviour } from './behaviour.ts';
import { createBrain, type Brain } from './brain.ts';
import { STILL } from './mover.ts';
import { navGraphFor, type NavGraph } from './nav/navGraph.ts';
import { pathFinderFor, type PathFinder } from './nav/pathFinder.ts';
import { spread, tickDrives, type Effort } from './personality.ts';
import { Places } from './places.ts';
import { Reactions } from './reactions.ts';

const MEOW_MS = 700;
const MEOW_GAP_MS = 4000;
const POSTURES: ReadonlySet<string> = new Set(['none', 'sit', 'groom', 'play']);

/** The living NPC cats of one match. */
export class CatController implements NpcController {
  readonly nav: NavGraph;
  private readonly brains = new Map<Body, Brain>();
  private readonly places: Places;
  private readonly behaviour: Behaviour;
  private readonly reactions: Reactions;
  private readonly finder: PathFinder;
  private beat = 0;

  constructor(private readonly world: NpcWorld, private readonly bodies: Body[], now: number) {
    this.nav = navGraphFor(world.map);
    this.finder = pathFinderFor(this.nav);
    this.places = new Places(world, this.nav, this.brains);
    this.behaviour = new Behaviour(world, this.places);
    this.reactions = new Reactions(world, this.places, this.behaviour);
    for (const b of bodies) this.wake(b, false, now, 7000);
  }

  getEntities(): readonly Body[] { return this.bodies; }

  tick(now: number): void {
    this.beat++;
    this.planOne(now);
    for (const b of this.bodies) this.update(this.brains.get(b) ?? this.wake(b, false, now, 1500), now);
  }

  drive(body: Body, now: number): void { this.update(this.brains.get(body) ?? this.wake(body, true, now, 900), now); }

  release(body: Body): void { if (this.brains.get(body)?.guest) this.brains.delete(body); }

  adopt(body: Body): void { this.bodies.push(body); }

  onTeleported(body: Body): void {
    body.action = 'none';
    // Same cat, new life: habits and errands start over so nothing links it to the old id.
    this.brains.delete(body);
  }

  onNoise(noise: NoiseInfo, now: number): void { for (const b of this.brains.values()) this.reactions.hear(b, noise, now); }

  /** For tests and tuning. */
  inspect(body: Body): Brain | undefined { return this.brains.get(body); }
  stateOf(body: Body): NpcState { return this.brains.get(body)?.state ?? 'IDLE'; }

  private wake(body: Body, guest: boolean, now: number, withinMs: number): Brain {
    const b = createBrain(body, guest, this.nav, this.world.rng, now);
    b.until = now + this.world.rng() * withinMs;
    this.brains.set(body, b);
    return b;
  }

  /** One search per tick and match keeps the cost flat; a cat that waits a moment looks undecided, not broken. */
  private planOne(now: number): void {
    let next: Brain | null = null;
    for (const b of this.brains.values()) {
      if (!b.mover.wantsPath || b.body.hidden) continue;
      if (b.state === 'FLEE') { next = b; break; }
      next ??= b;
    }
    if (!next) return;
    // Move to the back of the queue, so the order rotates.
    this.brains.delete(next.body);
    this.brains.set(next.body, next);
    next.mover.plan(this.finder, now);
  }

  private update(b: Brain, now: number): void {
    const { body, mover } = b, s = body.move;
    if (dist2d(b.last, s) > 1.2 || Math.abs(b.last.y - s.y) > 1.2) this.displaced(b, now);
    if (b.inBox && !body.hidden) { b.inBox = false; this.behaviour.settle(b, 'IDLE', null, now); }

    this.reactions.update(b, now, TICK_DT);
    if ((this.beat + body.id) % 5 === 0) this.reactions.watch(b, now);
    if (b.state !== 'FLEE') this.behaviour.update(b, now, TICK_DT);
    this.voice(b, now);
    tickDrives(b.drives, this.effort(b), TICK_DT);

    if (!body.hidden) {
      const keys = mover.step(now, this.world.others());
      // Any key press ends a pose, exactly as it does for players.
      if ((keys.mx || keys.mz || keys.jump) && body.action !== 'none' && body.action !== 'meow') body.action = 'none';
      this.world.step(body, keys.mx || keys.mz || keys.jump || keys.crouch ? keys : STILL);
    }
    b.last.x = s.x; b.last.y = s.y; b.last.z = s.z;
  }

  /** Someone put the body elsewhere: all plans refer to the old place. */
  private displaced(b: Brain, now: number): void {
    if (b.body.hidden) return;
    b.heard = null; b.investigate = null; b.pose = null;
    this.behaviour.settle(b, 'IDLE', null, now);
  }

  private voice(b: Brain, now: number): void {
    const { rng } = this.world, { body } = b;
    if (b.meowUntil && now >= b.meowUntil) { b.meowUntil = 0; if (body.action === 'meow') body.action = 'none'; }
    if (now < b.nextMeow || body.hidden || b.mover.onLink || !POSTURES.has(body.action)) return;
    const posed = body.action;
    this.world.meow(body, b.reply);
    b.reply = false;
    body.action = 'meow';
    b.meowUntil = now + MEOW_MS;
    b.nextMeow = now + MEOW_GAP_MS + spread(rng, 95_000 - b.traits.chatty * 60_000, 0.8);
    // Meowing ends a pose for players too; some take it up again.
    if (posed !== 'none' && rng() < 0.6) b.pose = { action: posed, crouch: false, at: now + MEOW_MS + 150 + rng() * 1500 };
  }

  private effort(b: Brain): Effort {
    const { action, move } = b.body;
    if (action === 'sleep') return 'sleep';
    if (action === 'eat') return 'eat';
    const v = Math.hypot(move.vx, move.vz);
    return v > 3 ? 'sprint' : v > 0.4 ? 'move' : 'rest';
  }
}
