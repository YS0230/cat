import type { FaceState } from '../characters/characterMaterial.ts';

/**
 * A pose is a flat record of numbers. Animations write whole poses and the state machine
 * interpolates them channel by channel, so any two animations can blend and legs stay solved by IK.
 * Angles are radians; +x pitches the nose down, +y turns left (+X), +z rolls toward the character's right (-X).
 */
const FACE = ['lidL', 'lidR', 'lidLow', 'lidTilt', 'pupil', 'lookX', 'lookY', 'open', 'smile', 'mouthW', 'smirk', 'grit', 'tear', 'puff'] as const;

const FEET = <const T extends string>(k: T) => [`${k}x`, `${k}y`, `${k}z`, `${k}p`, `${k}s`] as const;

export const CAT_KEYS = [
  // Hips offset and rotation, ground squash, body balloon scale and head scale.
  'px', 'py', 'pz', 'rx', 'ry', 'rz', 'sq', 'body', 'headS',
  'cx', 'cy', 'cz', 'hx', 'hy', 'hz', 'hpy', 'hpz', 'belly',
  // Feet: offset from the rest position, paw pitch, and s = 0 planted in the world / 1 carried by the body.
  ...FEET('fL'), ...FEET('fR'), ...FEET('hL'), ...FEET('hR'),
  // Tail: base pitch/yaw, curl per segment, thickness.
  'tx', 'ty', 'tcx', 'tcy', 'tS',
  // Ears: back = flattened, out = rotated sideways.
  'earL', 'earR', 'earOut',
  ...FACE,
] as const;

export const HUMAN_KEYS = [
  'px', 'py', 'pz', 'rx', 'ry', 'rz', 'sq',
  'sx', 'sy', 'sz', 'cx', 'cy', 'cz', 'hx', 'hy', 'hz', 'headS',
  // Arms: shoulder swing (x), twist (y), lift (z, away from the body), elbow bend, wrist.
  'aLx', 'aLy', 'aLz', 'eL', 'wLx', 'wLy', 'wLz',
  'aRx', 'aRy', 'aRz', 'eR', 'wRx', 'wRy', 'wRz',
  ...FEET('fL'), ...FEET('fR'),
  'netX', 'netZ', 'bag', 'browL', 'browR', 'browT', 'hat',
  ...FACE,
] as const;

export type CatPose = Record<(typeof CAT_KEYS)[number], number>;
export type HumanPose = Record<(typeof HUMAN_KEYS)[number], number>;
type FaceCheck = CatPose & HumanPose extends FaceState ? true : never;
export const FACE_IS_IN_EVERY_POSE: FaceCheck = true;

const ONES = new Set(['sq', 'body', 'headS', 'tS', 'mouthW', 'belly']);

export function newPose<K extends string>(keys: readonly K[]): Record<K, number> {
  return Object.fromEntries(keys.map((k) => [k, ONES.has(k) ? 1 : 0])) as Record<K, number>;
}

export function copyPose<K extends string>(keys: readonly K[], out: Record<K, number>, a: Record<K, number>): void {
  for (const k of keys) out[k] = a[k];
}

export function blendPose<K extends string>(keys: readonly K[], out: Record<K, number>, a: Record<K, number>, b: Record<K, number>, t: number): void {
  for (const k of keys) out[k] = a[k] + (b[k] - a[k]) * t;
}

/* ---------- curve helpers ---------- */

export const TAU = Math.PI * 2;
export const clamp = (v: number, a = 0, b = 1): number => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const ease = (t: number): number => { const x = clamp(t); return x * x * (3 - 2 * x); };
/** Eased ramp from a to b. */
export const ramp = (t: number, a: number, b: number): number => ease((t - a) / (b - a));
/** Rises between a and b, falls between c and d. */
export const pulse = (t: number, a: number, b: number, c: number, d: number): number => ramp(t, a, b) * (1 - ramp(t, c, d));
export const wave = (t: number, hz: number, phase = 0): number => Math.sin((t * hz + phase) * TAU);
/** Overshooting settle: 0 -> 1 with a springy wobble. */
export const pop = (t: number, dur: number): number => {
  const x = clamp(t / dur);
  return 1 - Math.exp(-6 * x) * Math.cos(x * 11);
};
