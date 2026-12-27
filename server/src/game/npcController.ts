import type { ActionId, CatSkinId, MapDef, MoveInput, MoveState, NoiseKind, ObjectState, Role, Vec3 } from '@shared/types/index.ts';
import type { Rng } from './random.ts';

/**
 * Boundary between the match and the NPC AI.
 *
 * The match owns every cat body (id, skin, spawn point, hiding, invulnerability). A controller only
 * decides what bodies do. Implementations live in server/src/game/npc; swap the default in match.ts.
 *
 * Rules an implementation must keep, because breaking them lets the human tell NPCs from players:
 *  - Move only through `world.step`, exactly once per body per tick. It uses the player's
 *    movement function and mirrors players' network jitter. Never write `body.move`.
 *  - Never change `body.id`, `skin`, `hidden` or `invulnUntil`. Boxes go through enterBox/leaveBox.
 *  - Pose only with ActionIds a player can produce: MIMIC_ACTIONS and 'meow'. The match adds the 'startled' reflex itself.
 *  - Sometimes sprint, crouch, jump, meow and hide in boxes; if NPCs never do, doing it gives a player away.
 *  - `world.others()` does not say who is a player. Do not try to infer it.
 */
export interface Body {
  id: number;
  skin: CatSkinId;
  move: MoveState;
  action: ActionId;
  crouch: boolean;
  /** Inside a box: not drawn, not catchable, must not be stepped. Read-only for controllers. */
  hidden: boolean;
  invulnUntil: number;
}

/** What an NPC may perceive of another creature, the human included. */
export interface Seen { id: number; kind: Role; x: number; y: number; z: number; yaw: number; speed: number; action: ActionId }

export interface NoiseInfo { kind: NoiseKind; pos: Vec3; sourceId?: number }

export interface NpcWorld {
  readonly map: MapDef;
  readonly rng: Rng;
  /** Every visible creature this tick, in no meaningful order; includes the asking body. */
  others(): readonly Seen[];
  objectState(objectId: string): ObjectState;
  /** Advances the body by one tick. `seq` and `yaw` of the input are ignored. */
  step(body: Body, input: Pick<MoveInput, 'mx' | 'mz' | 'sprint' | 'jump' | 'crouch'>): void;
  /** Meow audibly. Set `reply` when answering another noise: replies are not forwarded to onNoise, which prevents endless choirs. */
  meow(body: Body, reply: boolean): void;
  /** False when the body is too far away or the box is taken. The match may evict the body at any time (`hidden` turns false). */
  enterBox(body: Body, objectId: string): boolean;
  leaveBox(body: Body): void;
}

export interface NpcController {
  getEntities(): readonly Body[];
  /** Once per simulation tick (30 Hz), in every phase. `now` is ms. */
  tick(now: number): void;
  /** A noise nobody has reacted to yet. The controller applies NOISE_RADIUS itself. */
  onNoise(noise: NoiseInfo, now: number): void;
  /** The match moved this body elsewhere and gave it a new id: forget paths and targets. */
  onTeleported(body: Body): void;
  /** A player left for good: this body is an NPC from now on. */
  adopt(body: Body): void;
  /**
   * Steer a player's body for this tick (act_npc skill, or a disconnected player). Must look like any
   * NPC and must stay out of boxes. Call `world.step` once, as for own bodies.
   */
  drive(body: Body, now: number): void;
  /** The player is in control again: drop the state kept for `drive`. */
  release(body: Body): void;
}

export type CreateNpcController = (world: NpcWorld, bodies: Body[], now: number) => NpcController;
