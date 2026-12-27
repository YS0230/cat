import { NOISE_RADIUS } from '@shared/constants/index.ts';
import type { ActionId, PoiKind, Vec3 } from '@shared/types/index.ts';
import { dist2d } from './geometry.ts';
import type { Body, CreateNpcController, NoiseInfo, NpcController, NpcWorld } from './npcController.ts';
import { pick } from './random.ts';

interface Brain {
  mode: 'walk' | 'pose' | 'box' | 'flee';
  until: number;
  target: Vec3;
  boxId: string | null;
  onArrive: ActionId;
  sprint: boolean; crouch: boolean;
  jumpAt: number;
  stuckSince: number;
  replyAt: number;
  meowEnds: number;
}

const POSES: readonly ActionId[] = ['sit', 'sit', 'groom', 'sleep', 'play', 'none'];
const POI_ACTION: Record<PoiKind, ActionId> = { sleep: 'sleep', food: 'eat', play: 'play', groom: 'groom', look: 'sit', perch: 'sit' };
const STILL = { mx: 0, mz: 0, sprint: false, jump: false, crouch: false };

/** Placeholder AI: straight-line wandering without path finding. */
class WanderController implements NpcController {
  private readonly brains = new Map<Body, Brain>();

  constructor(private readonly world: NpcWorld, private readonly bodies: Body[], now: number) {
    for (const b of bodies) this.brains.set(b, this.pose(b, now, this.world.rng() * 5000));
  }

  getEntities(): readonly Body[] { return this.bodies; }

  tick(now: number): void { for (const b of this.bodies) this.update(b, now, true); }

  drive(body: Body, now: number): void { this.update(body, now, false); }
  release(body: Body): void { this.brains.delete(body); }
  onTeleported(body: Body): void { body.action = 'none'; this.brains.delete(body); }
  adopt(body: Body): void { this.bodies.push(body); }

  onNoise(noise: NoiseInfo, now: number): void {
    for (const b of this.bodies) {
      const brain = this.brains.get(b);
      if (!brain || b.hidden || b.id === noise.sourceId) continue;
      const d = dist2d(b.move, noise.pos);
      if (d > NOISE_RADIUS[noise.kind]) continue;
      if (noise.kind === 'meow') {
        if (!brain.replyAt && this.world.rng() < 0.35) brain.replyAt = now + 300 + this.world.rng() * 1200;
      } else if (noise.kind === 'crash' && d < 6 && this.world.rng() < 0.7) {
        const k = 4 / Math.max(d, 0.1);
        brain.mode = 'flee';
        brain.until = now + 1800;
        brain.target = this.clamp({ x: b.move.x + (b.move.x - noise.pos.x) * k, y: 0, z: b.move.z + (b.move.z - noise.pos.z) * k });
        b.action = 'startled';
      }
    }
  }

  private update(b: Body, now: number, own: boolean): void {
    const { world } = this;
    const { rng } = world;
    let brain = this.brains.get(b);
    if (!brain) { brain = this.pose(b, now, 300); this.brains.set(b, brain); }

    if (brain.mode === 'box') {
      if (b.hidden && now < brain.until) return;
      if (b.hidden) world.leaveBox(b);
      this.walk(b, brain, now, own);
    }
    if (brain.meowEnds && now > brain.meowEnds) { brain.meowEnds = 0; if (b.action === 'meow') b.action = 'none'; }
    const spontaneous = own && rng() < 1 / (30 * 45);
    if (b.action === 'none' && (spontaneous || (brain.replyAt && now >= brain.replyAt))) {
      world.meow(b, !spontaneous);
      b.action = 'meow';
      brain.meowEnds = now + 700;
      brain.replyAt = 0;
    }

    if (brain.mode === 'pose') {
      if (now >= brain.until) this.walk(b, brain, now, own);
      return world.step(b, STILL);
    }
    if (brain.mode === 'flee' && now < brain.until - 1300) return world.step(b, STILL);
    if (b.action === 'startled') b.action = 'none';

    const dx = brain.target.x - b.move.x, dz = brain.target.z - b.move.z, d = Math.hypot(dx, dz);
    const slow = Math.hypot(b.move.vx, b.move.vz) < 0.3;
    if (!slow || !brain.stuckSince) brain.stuckSince = now;
    if (d < 0.35 || now >= brain.until || now - brain.stuckSince > 900) {
      if (brain.boxId && world.enterBox(b, brain.boxId)) { brain.mode = 'box'; brain.until = now + 3000 + rng() * 7000; return; }
      Object.assign(brain, this.pose(b, now, 1500 + rng() * 7000), { replyAt: brain.replyAt });
      b.action = d < 0.6 ? brain.onArrive : pick(rng, POSES);
      return world.step(b, STILL);
    }
    const jump = now >= brain.jumpAt && now < brain.jumpAt + 120;
    world.step(b, { mx: dx / d, mz: dz / d, sprint: brain.sprint || brain.mode === 'flee', jump, crouch: brain.crouch });
  }

  private pose(b: Body, now: number, ms: number): Brain {
    const previous = this.brains.get(b);
    return {
      mode: 'pose', until: now + ms, target: { x: b.move.x, y: 0, z: b.move.z }, boxId: null, onArrive: previous?.onArrive ?? 'none',
      sprint: false, crouch: false, jumpAt: Infinity, stuckSince: 0, replyAt: 0, meowEnds: 0,
    };
  }

  private walk(b: Body, brain: Brain, now: number, own: boolean): void {
    const { rng, map } = this.world;
    const { bounds } = map;
    const boxes = own ? map.interactables.filter((o) => o.kind === 'box') : [];
    brain.boxId = null;
    brain.onArrive = pick(rng, POSES);
    const roll = rng();
    if (boxes.length && roll < 0.08) {
      const box = pick(rng, boxes);
      brain.boxId = box.id; brain.target = box.pos;
    } else if (map.pois.length && roll < 0.6) {
      const poi = pick(rng, map.pois);
      brain.target = poi.pos; brain.onArrive = POI_ACTION[poi.kind];
    } else {
      brain.target = this.clamp({ x: bounds.minX + rng() * (bounds.maxX - bounds.minX), y: 0, z: bounds.minZ + rng() * (bounds.maxZ - bounds.minZ) });
    }
    brain.mode = 'walk';
    brain.until = now + 2500 + rng() * 6000;
    brain.sprint = rng() < 0.12;
    brain.crouch = !brain.sprint && rng() < 0.08;
    brain.jumpAt = rng() < 0.15 ? now + rng() * 2500 : Infinity;
    brain.stuckSince = 0;
    b.action = 'none';
  }

  private clamp(p: Vec3): Vec3 {
    const b = this.world.map.bounds;
    return { x: Math.max(b.minX + 0.5, Math.min(b.maxX - 0.5, p.x)), y: p.y, z: Math.max(b.minZ + 0.5, Math.min(b.maxZ - 0.5, p.z)) };
  }
}

export const createWanderNpcs: CreateNpcController = (world, bodies, now) => new WanderController(world, bodies, now);
