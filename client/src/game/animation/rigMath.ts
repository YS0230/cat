import { type Bone, Euler, Quaternion, Vector3 } from 'three';

const a = new Vector3(), b = new Vector3(), k = new Vector3(), n = new Vector3(), pole = new Vector3();
const qa = new Quaternion(), qi = new Quaternion();
export const eulerYXZ = new Euler(0, 0, 0, 'YXZ');

export const setRot = (q: Quaternion, x: number, y: number, z: number): Quaternion => q.setFromEuler(eulerYXZ.set(x, y, z, 'YXZ'));

export interface Limb { upper: Bone; lower: Bone; end: Bone; hip: Vector3; l1: number; l2: number; d1: Vector3; d2: Vector3; bend: Vector3 }

export function makeLimb(upper: Bone, lower: Bone, end: Bone, bend: Vector3): Limb {
  return {
    upper, lower, end, bend, hip: upper.position.clone(),
    l1: lower.position.length(), l2: end.position.length(),
    d1: lower.position.clone().normalize(), d2: end.position.clone().normalize(),
  };
}

/**
 * Two-bone IK in the parent bone's space. Stubby cartoon legs stretch a little rather than lift off,
 * which is why the joint offsets are rescaled. Returns the end joint's rotation relative to the parent.
 */
export function solveLimb(l: Limb, target: Vector3, maxStretch: number, out: Quaternion): Quaternion {
  a.copy(target).sub(l.hip);
  const total = l.l1 + l.l2;
  const dist = Math.max(a.length(), 1e-4);
  const s = Math.min(maxStretch, Math.max(1, dist / (total * 0.995)));
  // Folding tighter than the bones allow shortens them, so paws never punch through the floor.
  const squash = Math.max(0.35, Math.min(1, dist / (total * 0.45)));
  const l1 = l.l1 * s * squash, l2 = l.l2 * s * squash;
  const d = Math.min(dist, (l1 + l2) * 0.9995);
  n.copy(a).multiplyScalar(1 / dist);
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  pole.copy(l.bend).addScaledVector(n, -l.bend.dot(n));
  if (pole.lengthSq() < 1e-6) pole.set(0, 0, 1);
  pole.normalize();
  k.copy(n).multiplyScalar(along).addScaledVector(pole, h);
  l.upper.quaternion.setFromUnitVectors(l.d1, b.copy(k).normalize());
  l.lower.position.copy(l.d1).multiplyScalar(l1);
  b.copy(n).multiplyScalar(d).sub(k).normalize().applyQuaternion(qi.copy(l.upper.quaternion).invert());
  l.lower.quaternion.setFromUnitVectors(l.d2, b);
  l.end.position.copy(l.d2).multiplyScalar(l2);
  return out.copy(l.upper.quaternion).multiply(qa.copy(l.lower.quaternion));
}
