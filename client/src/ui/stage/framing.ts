import { MathUtils, type PerspectiveCamera } from 'three';

export interface Framing {
  /** Point to look at. */
  x: number; y: number; z: number;
  /** Metres that must stay visible around it. */
  w: number; h: number;
  yaw: number; pitch: number; fov: number;
  /** Where the subject sits in the free part of the screen: centre in NDC and size as a fraction of the screen. */
  cx: number; cy: number; fw: number; fh: number;
}

const KEYS = ['x', 'y', 'z', 'w', 'h', 'yaw', 'pitch', 'fov', 'cx', 'cy', 'fw', 'fh'] as const;

/** Glides one framing towards another. */
export function approach(now: Framing, to: Framing, k: number): void { for (const key of KEYS) now[key] += (to[key] - now[key]) * k; }

/**
 * Fits the subject into its part of the screen. The camera slides sideways rather than turning, so no projection
 * offset is left behind on the camera the match uses.
 */
export function applyFraming(camera: PerspectiveCamera, f: Framing): void {
  const t = Math.tan(MathUtils.degToRad(f.fov) / 2);
  const dist = Math.max(f.h / (2 * t * f.fh), f.w / (2 * t * camera.aspect * f.fw));
  const right = -f.cx * t * camera.aspect * dist, up = -f.cy * t * dist;
  const sy = Math.sin(f.yaw), cy = Math.cos(f.yaw), sp = Math.sin(f.pitch), cp = Math.cos(f.pitch);
  // Screen axes in world space for a camera behind +Z rotated by yaw.
  const tx = f.x + cy * right - sy * sp * up, ty = f.y + cp * up, tz = f.z - sy * right - cy * sp * up;
  camera.position.set(tx + sy * cp * dist, Math.max(0.05, ty + sp * dist), tz + cy * cp * dist);
  camera.lookAt(tx, ty, tz);
  if (Math.abs(camera.fov - f.fov) > 0.01) { camera.fov = f.fov; camera.updateProjectionMatrix(); }
}
