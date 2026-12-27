import type { ActionId } from '@shared/types/index.ts';
import {
  HUMAN_ACTIONS, HUMAN_FALLBACK, type HumanAction, type HumanCtx, humanFall, humanIdle, humanJump, humanLand, humanMove, humanRest, humanSkid, humanSneak, humanStride,
} from '../animation/humanAnims.ts';
import { type BagSway, HumanRig } from '../animation/humanRig.ts';
import { clamp, HUMAN_KEYS, type HumanPose } from '../animation/pose.ts';
import { Spring } from '../animation/spring.ts';
import type { AnimState } from '../animation/stateSelect.ts';
import type { CharacterAsset } from './assets.ts';
import { BaseView, type FrameInfo } from './baseView.ts';
import type { FaceState } from './characterMaterial.ts';
import { HUMAN_BOUND, HUMAN_LOOK } from './looks.ts';

const LOCO: Partial<Record<AnimState, (p: HumanPose, c: HumanCtx) => void>> = {
  idle: humanIdle, move: humanMove, sneak: humanSneak, jump: humanJump, fall: humanFall, land: humanLand, skid: humanSkid,
};
const LOCO_FADE: Partial<Record<AnimState, number>> = { idle: 0.24, move: 0.16, sneak: 0.22, jump: 0.09, fall: 0.2, land: 0.05, skid: 0.08 };

export function humanAction(id: AnimState): HumanAction | undefined {
  const a = id as ActionId;
  return HUMAN_ACTIONS[a] ?? HUMAN_ACTIONS[HUMAN_FALLBACK[a] ?? 'none'];
}

export class HumanView extends BaseView<(typeof HUMAN_KEYS)[number]> {
  readonly kind = 'human' as const;
  readonly skin = null;
  private readonly rig: HumanRig;
  private readonly sway: BagSway = { x: 0, z: 0, hat: 0 };
  private readonly bagX = new Spring(70, 5);
  private readonly bagZ = new Spring(70, 5);
  private readonly hat = new Spring(170, 7);
  private lastArm = 0;

  constructor(asset: CharacterAsset) {
    super(asset, HUMAN_LOOK, HUMAN_KEYS, HUMAN_BOUND);
    this.rig = new HumanRig(this.bones);
  }

  protected fadeFor(s: AnimState): number { return LOCO_FADE[s] ?? humanAction(s)?.fade ?? 0.15; }
  protected stride(speed: number): number { return humanStride(speed); }

  protected evaluate(p: HumanPose, f: FrameInfo): void {
    const c: HumanCtx = { t: f.t, clock: f.clock, now: f.now, speed: f.speed, vy: f.vy, phase: f.phase };
    humanRest(p);
    const loco = LOCO[f.state];
    if (loco) { loco(p, c); return; }
    const a = humanAction(f.state);
    if (!a) { humanIdle(p, c); return; }
    if (a.base === 'loco' && f.speed > 0.14) humanMove(p, c);
    a.run(p, c);
  }

  protected solve(p: HumanPose, f: FrameInfo): void {
    p.rz += clamp(-f.turn * 0.03, -0.18, 0.18) * clamp(f.speed / 3);
    p.hy += clamp(f.turn * 0.05, -0.3, 0.3);
    // The bag trails whatever the arm and body are doing.
    const arm = p.aRx + p.eR * 0.6 - p.netX;
    const armV = f.dt > 0 ? clamp((arm - this.lastArm) / f.dt, -12, 12) : 0;
    this.lastArm = arm;
    this.sway.x = this.bagX.step(clamp(f.speed * 0.13 + f.accel * 0.02 + armV * 0.07 + f.vy * 0.05, -1.1, 1.1), f.dt);
    this.sway.z = this.bagZ.step(clamp(f.turn * 0.12, -0.8, 0.8), f.dt);
    this.sway.hat = this.hat.step(clamp(p.hz * 0.35 + p.rz * 0.5 - f.accel * 0.004, -0.16, 0.16), f.dt);
    this.rig.apply(p, this.sway);
  }

  protected face(p: HumanPose): FaceState { return p; }
}
