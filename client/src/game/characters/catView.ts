import type { ActionId, CatSkinId } from '@shared/types/index.ts';
import { CAT_ACTIONS, CAT_FALLBACK, type CatAction } from '../animation/catActions.ts';
import { type CatCtx, applyMood, fall, idle, jump, land, move, skid, sneak, strideLength } from '../animation/catLocomotion.ts';
import { CAT_MOODS, type CatMood } from '../animation/catMoods.ts';
import type { CatBody } from '../animation/catMoods.ts';
import { CatRig, type TailLag } from '../animation/catRig.ts';
import { CAT_KEYS, type CatPose, clamp } from '../animation/pose.ts';
import { Spring } from '../animation/spring.ts';
import type { AnimState } from '../animation/stateSelect.ts';
import type { CharacterAsset } from './assets.ts';
import { BaseView, type FrameInfo } from './baseView.ts';
import type { FaceState } from './characterMaterial.ts';
import { CAT_BOUND, CAT_LOOKS } from './looks.ts';

const LOCO: Partial<Record<AnimState, (p: CatPose, c: CatCtx) => void>> = { idle, move, sneak, jump, fall, land, skid };
const LOCO_FADE: Partial<Record<AnimState, number>> = { idle: 0.2, move: 0.13, sneak: 0.2, jump: 0.07, fall: 0.18, land: 0.04, skid: 0.06 };

/** Resolves an action for a cat, including the fallbacks for human-only ids. */
export function catAction(id: AnimState): CatAction | undefined {
  const a = id as ActionId;
  return CAT_ACTIONS[a] ?? CAT_ACTIONS[CAT_FALLBACK[a] ?? 'none'];
}

export class CatView extends BaseView<(typeof CAT_KEYS)[number]> {
  readonly kind = 'cat' as const;
  private readonly rig: CatRig;
  private readonly mood: CatMood;
  private readonly body: CatBody;
  private readonly lag: TailLag = { x: new Float32Array(5), y: new Float32Array(5) };
  private readonly tailX = [130, 100, 80, 64, 52].map((k) => new Spring(k, 11));
  private readonly tailY = [130, 100, 80, 64, 52].map((k) => new Spring(k, 11));
  private readonly ear = new Spring(260, 13);
  private readonly lean = new Spring(120, 18);

  constructor(readonly skin: CatSkinId, asset: CharacterAsset) {
    super(asset, CAT_LOOKS[skin], CAT_KEYS, CAT_BOUND);
    this.rig = new CatRig(this.bones);
    this.mood = CAT_MOODS[skin];
    this.body = { hipsY: this.bones.get('hips')?.position.y ?? 0.18, radius: asset.meta.bodyR, tailUp: this.rig.tailUp };
  }

  protected fadeFor(s: AnimState): number { return LOCO_FADE[s] ?? catAction(s)?.fade ?? 0.15; }
  protected stride(speed: number): number { return strideLength(speed); }

  /** A cat that appears mid-transform is the new coat: it starts at the pop, not the inflation. */
  protected override entryTime(s: AnimState): number { return s === 'transform' ? 0.9 : 0; }

  protected evaluate(p: CatPose, f: FrameInfo): void {
    const at = f.now % this.mood.every;
    const c: CatCtx = {
      t: f.t, clock: f.clock, speed: f.speed, vy: f.vy, phase: f.phase, body: this.body, mood: this.mood,
      quirk: f.state === 'idle' && at < this.mood.dur ? at : -1,
    };
    applyMood(p, this.mood);
    const loco = LOCO[f.state];
    if (loco) { loco(p, c); return; }
    const a = catAction(f.state);
    if (!a) { idle(p, c); return; }
    if (a.base === 'loco') (f.speed > 0.14 ? move : idle)(p, c);
    a.run(p, c);
  }

  protected solve(p: CatPose, f: FrameInfo): void {
    const fast = clamp(f.speed / 4);
    const lean = this.lean.step(-f.turn * 0.045 * fast, f.dt);
    p.rz += lean; p.hz -= lean * 0.6; p.hy += clamp(f.turn * 0.06, -0.35, 0.35);
    const tx = clamp(-f.vy * 0.045 - f.accel * 0.006, -0.35, 0.35), ty = clamp(-f.turn * 0.055, -0.4, 0.4);
    for (let i = 0; i < 5; i++) {
      this.lag.x[i] = (this.tailX[i] as Spring).step(tx, f.dt);
      this.lag.y[i] = (this.tailY[i] as Spring).step(ty, f.dt);
    }
    const e = this.ear.step(clamp(f.vy * 0.07 + f.accel * 0.012, -0.5, 0.6), f.dt);
    p.earL += e; p.earR += e;
    this.rig.apply(p, this.lag);
  }

  protected face(p: CatPose): FaceState { return p; }
}
