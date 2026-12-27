import type { ActionId, NoiseKind, NpcState, Vec3 } from '@shared/types/index.ts';
import type { Body } from '../npcController.ts';
import type { Rng } from '../random.ts';
import { Mover } from './mover.ts';
import type { NavGraph } from './nav/navGraph.ts';
import { createDrives, createPersonality, type Drives, type Personality } from './personality.ts';

/** States a cat chooses by itself. REACT and FLEE are only triggered by the world. */
export type Wish = Exclude<NpcState, 'REACT' | 'FLEE'>;

/** What happens at the end of the current trip. */
export interface Errand { state: Wish; yaw: number | null; boxId: string | null; /** Further stops of an exploration. */ legs: number }

export interface HeardNoise { kind: NoiseKind; pos: Vec3; sourceId: number | undefined; at: number }

export interface Brain {
  readonly body: Body;
  /** Belongs to a player: must stay out of boxes. */
  readonly guest: boolean;
  readonly mover: Mover;
  readonly traits: Personality;
  readonly drives: Drives;
  /** Favourite places; keeps the cats from all walking the same rounds. */
  readonly homes: readonly Vec3[];
  state: NpcState;
  errand: Errand | null;
  /** End of the current pose, stop or trip. */
  until: number;
  /** Pose to take up after a short hesitation. */
  pose: { action: ActionId; crouch: boolean; at: number } | null;
  inBox: boolean;
  heard: HeardNoise | null;
  /** After looking at a noise: go there. */
  investigate: Vec3 | null;
  /** Rises with every reaction, so repeated noise stops working and choirs die out. */
  habit: number;
  threatAt: number;
  follow: { id: number; next: number; near: number } | null;
  meowUntil: number; nextMeow: number; reply: boolean;
  burstUntil: number;
  previous: NpcState;
  groomedAt: number;
  last: Vec3;
}

export function createBrain(body: Body, guest: boolean, nav: NavGraph, rng: Rng, now: number): Brain {
  const homes: Vec3[] = [];
  for (let i = 0; i < 3 && nav.roomy.length; i++) {
    const n = nav.roomy[Math.floor(rng() * nav.roomy.length)]!;
    homes.push({ x: nav.x[n]!, y: nav.y[n]!, z: nav.z[n]! });
  }
  const traits = createPersonality(rng);
  const mover = new Mover(nav, rng, body);
  mover.climb = 0.5 + (1 - traits.agile) * 2;
  return {
    body, guest, mover, traits, homes, drives: createDrives(rng),
    state: 'IDLE', errand: null, until: now, pose: null, inBox: false, heard: null, investigate: null, habit: 0, threatAt: 0, follow: null,
    meowUntil: 0, nextMeow: now + rng() * 80_000, reply: false, burstUntil: 0, previous: 'IDLE', groomedAt: now - rng() * 60_000,
    last: { x: body.move.x, y: body.move.y, z: body.move.z },
  };
}
