import { createMoveState } from '@shared/sim/movement.ts';
import type { ActionId, CatSkinId, DetectSkillId, Role, SkillId, TaskInfo, Vec3 } from '@shared/types/index.ts';
import { BodyTurn } from '@shared/sim/bodyTurn.ts';
import { InputQueue } from './inputQueue.ts';
import type { Body } from './npcController.ts';

export type CooldownKey = SkillId | DetectSkillId | 'transform' | 'catch';

export interface PlayerStats { mischief: number; escapes: number; deceptions: number; timesCaught: number; catches: number }

/** A seated player's body and match state. */
export class Player implements Body {
  move = createMoveState(0, 0, 0);
  action: ActionId = 'none';
  /** Infinity = held until cancelled. */
  actionUntil = 0;
  crouch = false;
  hidden = false;
  invulnUntil = 0;

  readonly inputs = new InputQueue();
  /** Camera yaw from the latest input. */
  aimYaw = 0;
  readonly bodyTurn = new BodyTurn();
  lockUntil = 0;
  caughtUntil = 0;
  speedMul = 1;
  speedUntil = 0;
  /** Held pose, so moving can cancel it. */
  pose: 'mimic' | 'fake_sleep' | null = null;
  /** act_npc is steering until then. */
  driveUntil = 0;
  /** Start of the current uninterrupted imitation; 0 = none. */
  mimicSince = 0;
  transform: { skin: CatSkinId; doneAt: number } | null = null;
  boxId: string | null = null;
  boxUntil = 0;

  connected = true;
  /** Left for good; kept only for the results. */
  gone = false;
  score = 0;
  readonly cooldowns = new Map<CooldownKey, number>();
  readonly stats: PlayerStats = { mischief: 0, escapes: 0, deceptions: 0, timesCaught: 0, catches: 0 };
  task: TaskInfo | null = null;
  nextTaskAt = 0;
  lifeSince = 0;
  lastPrankAt = -Infinity;

  constructor(readonly playerId: string, readonly name: string, readonly lobbySkin: CatSkinId, readonly role: Role, public id: number, public skin: CatSkinId) {}

  get pos(): Vec3 { return { x: this.move.x, y: this.move.y, z: this.move.z }; }
  get caught(): boolean { return this.caughtUntil > 0; }

  place(pos: Vec3, yaw: number): void { this.move = createMoveState(pos.x, pos.y, pos.z, yaw); }

  act(action: ActionId, until: number): void { this.action = action; this.actionUntil = until; }

  /** Ends poses and act_npc without touching a timed action. */
  stopMimic(): void {
    if (this.pose) { this.pose = null; this.act('none', 0); }
    this.driveUntil = 0;
    this.mimicSince = 0;
  }

  onCooldown(key: CooldownKey, now: number): number { return Math.max(0, (this.cooldowns.get(key) ?? 0) - now); }
}
