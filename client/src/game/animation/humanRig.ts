import { type Bone, Euler, Quaternion, Vector3 } from 'three';
import { HUMAN_SCALE } from './humanAnims.ts';
import type { HumanPose } from './pose.ts';
import { type Limb, makeLimb, setRot, solveLimb } from './rigMath.ts';

const e = new Euler();
const qHips = new Quaternion(), qInv = new Quaternion(), qEnd = new Quaternion(), qFoot = new Quaternion(), IDENT = new Quaternion();
const pHips = new Vector3(), t = new Vector3(), t2 = new Vector3();

/** Sway of the net bag, a two-axis pendulum. */
export interface BagSway { x: number; z: number; hat: number }

export class HumanRig {
  private readonly rest = new Map<string, Vector3>();
  private readonly world = new Map<string, Vector3>();
  private readonly legs: { L: Limb; R: Limb };

  constructor(private readonly bones: Map<string, Bone>) {
    for (const [n, b] of bones) {
      this.rest.set(n, b.position.clone());
      const w = b.position.clone();
      for (let p = b.parent as Bone | null; p?.isBone; p = p.parent as Bone | null) w.add(p.position);
      this.world.set(n, w);
    }
    const leg = (s: 'L' | 'R'): Limb => makeLimb(this.bone(`f${s}U`), this.bone(`f${s}L`), this.bone(`f${s}P`), new Vector3(0, 0, 1));
    this.legs = { L: leg('L'), R: leg('R') };
  }

  private bone(n: string): Bone {
    const b = this.bones.get(n);
    if (!b) throw new Error(`Missing human bone ${n}`);
    return b;
  }

  apply(p: HumanPose, sway: BagSway): void {
    const sq = Math.max(0.3, p.sq), wide = 1 / Math.sqrt(sq);
    this.bone('root').scale.set(wide * HUMAN_SCALE, sq * HUMAN_SCALE, wide * HUMAN_SCALE);
    const hips = this.bone('hips');
    pHips.copy(this.rest.get('hips') as Vector3);
    pHips.x += p.px; pHips.y += p.py; pHips.z += p.pz;
    hips.position.copy(pHips);
    hips.quaternion.copy(setRot(qHips, p.rx, p.ry, p.rz));
    setRot(this.bone('spine').quaternion, p.sx, p.sy, p.sz);
    setRot(this.bone('chest').quaternion, p.cx, p.cy, p.cz);
    const head = this.bone('head');
    setRot(head.quaternion, p.hx, p.hy, p.hz);
    head.scale.setScalar(p.headS);
    const hat = this.bone('hat');
    setRot(hat.quaternion, sway.hat * 0.6, 0, sway.hat);
    hat.position.copy(this.rest.get('hat') as Vector3);
    hat.position.y += p.hat;

    for (const [s, x] of [['L', 1], ['R', -1]] as const) {
      // Rest is an A-pose: lift first, then swing forward, then twist.
      this.bone(`a${s}U`).quaternion.setFromEuler(e.set(-p[`a${s}x`], p[`a${s}y`] * x, p[`a${s}z`] * x, 'XZY'));
      this.bone(`a${s}L`).quaternion.setFromEuler(e.set(-p[`e${s}`], 0, 0, 'XZY'));
      setRot(this.bone(`a${s}H`).quaternion, p[`w${s}x`], p[`w${s}y`] * x, p[`w${s}z`] * x);

      const f = `f${s}` as const;
      const restFoot = this.world.get(`${f}P`) as Vector3;
      qInv.copy(qHips).invert();
      t.set(restFoot.x + p[`${f}x`], restFoot.y + p[`${f}y`], restFoot.z + p[`${f}z`]).sub(pHips).applyQuaternion(qInv);
      t2.copy(restFoot).sub(this.world.get('hips') as Vector3);
      t2.x += p[`${f}x`]; t2.y += p[`${f}y`]; t2.z += p[`${f}z`];
      t.lerp(t2, p[`${f}s`]);
      solveLimb(this.legs[s], t, 1.25, qEnd);
      setRot(qFoot, p[`${f}p`], 0, 0);
      qInv.slerp(IDENT, p[`${f}s`]).multiply(qFoot);
      this.bone(`${f}P`).quaternion.copy(qEnd.invert()).multiply(qInv);

      const brow = this.bone(`brow${s}`);
      brow.position.copy(this.rest.get(`brow${s}`) as Vector3);
      brow.position.y += p[`brow${s}`] * 0.030;
      setRot(brow.quaternion, 0, 0, x * p.browT * 0.5);
    }
    setRot(this.bone('net').quaternion, p.netX, 0, p.netZ);
    setRot(this.bone('bag').quaternion, sway.x + p.bag, 0, sway.z);
    setRot(this.bone('jaw').quaternion, p.open * 0.22, 0, 0);
  }
}
