import { type Bone, Quaternion, Vector3 } from 'three';
import type { CatPose } from './pose.ts';
import { type Limb, makeLimb, setRot, solveLimb } from './rigMath.ts';

const FEET = ['fL', 'fR', 'hL', 'hR'] as const;
type Foot = (typeof FEET)[number];

const qHips = new Quaternion(), qChest = new Quaternion(), qPar = new Quaternion(), qInv = new Quaternion(), qEnd = new Quaternion(), qFoot = new Quaternion();
const pHips = new Vector3(), pChest = new Vector3(), pPar = new Vector3(), t = new Vector3(), t2 = new Vector3();

/** Extra bend per tail segment from secondary motion. */
export interface TailLag { x: Float32Array; y: Float32Array }

/** Turns a CatPose into bone transforms. Bind rotations are all identity. */
export class CatRig {
  private readonly rest = new Map<string, Vector3>();
  private readonly world = new Map<string, Vector3>();
  private readonly limbs: Record<Foot, Limb>;
  readonly tailUp: number;
  /** Sideways curl axis, square to the tail so a curl stays in one plane. */
  private readonly tailAxis: Vector3;
  private readonly bone: (n: string) => Bone;

  constructor(bones: Map<string, Bone>) {
    this.bone = (n) => {
      const b = bones.get(n);
      if (!b) throw new Error(`Missing cat bone ${n}`);
      return b;
    };
    for (const [n, b] of bones) {
      this.rest.set(n, b.position.clone());
      const w = b.position.clone();
      for (let p = b.parent as Bone | null; p?.isBone; p = p.parent as Bone | null) w.add(p.position);
      this.world.set(n, w);
    }
    const dir = this.r('tail2').clone().normalize();
    this.tailUp = Math.atan2(dir.y, -dir.z);
    this.tailAxis = new Vector3(0, -dir.z, dir.y);
    const limb = (f: Foot): Limb => makeLimb(this.bone(`${f}U`), this.bone(`${f}L`), this.bone(`${f}P`), new Vector3(0, 0, f[0] === 'f' ? -1 : 1));
    this.limbs = { fL: limb('fL'), fR: limb('fR'), hL: limb('hL'), hR: limb('hR') };
  }

  private r(n: string): Vector3 { return this.rest.get(n) as Vector3; }

  apply(p: CatPose, lag: TailLag): void {
    const { bone } = this;
    const sq = Math.max(0.3, p.sq);
    const wide = 1 / Math.sqrt(sq);
    bone('root').scale.set(wide, sq, wide);

    const hips = bone('hips');
    pHips.copy(this.r('hips'));
    pHips.x += p.px; pHips.y += p.py; pHips.z += p.pz;
    hips.position.copy(pHips);
    setRot(qHips, p.rx, p.ry, p.rz);
    hips.quaternion.copy(qHips);
    hips.scale.setScalar(p.body);

    const chest = bone('chest');
    setRot(chest.quaternion, p.cx, p.cy, p.cz);
    pChest.copy(this.r('chest')).multiplyScalar(p.body).applyQuaternion(qHips).add(pHips);
    qChest.copy(qHips).multiply(chest.quaternion);

    const head = bone('head');
    head.position.copy(this.r('head'));
    head.position.y += p.hpy;
    head.position.z += p.hpz;
    setRot(head.quaternion, p.hx, p.hy, p.hz);
    head.scale.setScalar(p.headS / p.body);

    const belly = bone('belly');
    belly.scale.set(p.belly, p.belly, 1 + (p.belly - 1) * 0.4);

    for (const f of FEET) {
      const front = f[0] === 'f';
      const parentName = front ? 'chest' : 'hips';
      qPar.copy(front ? qChest : qHips);
      pPar.copy(front ? pChest : pHips);
      const restFoot = this.world.get(`${f}P`) as Vector3;
      const s = p[`${f}s`];
      const ox = p[`${f}x`], oy = p[`${f}y`], oz = p[`${f}z`];
      qInv.copy(qPar).invert();
      // Planted target, expressed in the parent's (scaled) space.
      t.set(restFoot.x + ox, restFoot.y + oy, restFoot.z + oz).sub(pPar).applyQuaternion(qInv).multiplyScalar(1 / p.body);
      // Carried target: rest offset from the parent plus the same offsets.
      t2.copy(restFoot).sub(this.world.get(parentName) as Vector3);
      t2.x += ox; t2.y += oy; t2.z += oz;
      t.lerp(t2, s);
      solveLimb(this.limbs[f], t, 1.55, qEnd);
      setRot(qFoot, p[`${f}p`], 0, 0);
      qInv.slerp(IDENT, s).multiply(qFoot);
      bone(`${f}P`).quaternion.copy(qEnd.invert()).multiply(qInv);
    }

    for (let i = 0; i < 5; i++) {
      const b = bone(`tail${i + 1}`);
      const x = (i === 0 ? p.tx : p.tcx) + (lag.x[i] ?? 0), y = (i === 0 ? p.ty : p.tcy) + (lag.y[i] ?? 0);
      b.quaternion.setFromAxisAngle(X_AXIS, x).multiply(qFoot.setFromAxisAngle(this.tailAxis, y));
    }
    bone('tail1').scale.setScalar(p.tS / p.body);

    for (const [n, x, v] of [['earL', 1, p.earL], ['earR', -1, p.earR]] as const) {
      const out = p.earOut + Math.max(0, v) * 0.55;
      setRot(bone(n).quaternion, -v * 0.65, x * v * 0.5, -x * out);
    }
    const jaw = bone('jaw');
    jaw.quaternion.identity();
    setRot(jaw.quaternion, p.open * 0.32, 0, 0);
    for (const [n, x] of [['cheekL', 1], ['cheekR', -1]] as const) {
      const c = bone(n);
      c.position.copy(this.r(n));
      c.position.y += (p.smile + p.smirk * x) * 0.004 + p.open * 0.002;
      c.position.x += x * p.smile * 0.002;
    }
  }
}
const IDENT = new Quaternion();
const X_AXIS = new Vector3(1, 0, 0);
