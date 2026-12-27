import type { CollisionWorld } from '@shared/sim/movement.ts';
import type { BoxCollider, RampCollider, Vec3 } from '@shared/types/index.ts';

/** Distance from a point to a box; 0 inside. */
export function boxDistance(c: BoxCollider, p: Vec3): number {
  const dx = p.x - c.x, dz = p.z - c.z, s = Math.sin(c.rotY), k = Math.cos(c.rotY);
  return Math.hypot(
    Math.max(Math.abs(dx * k - dz * s) - c.hx, 0),
    Math.max(Math.abs(p.y - c.y) - c.hy, 0),
    Math.max(Math.abs(dx * s + dz * k) - c.hz, 0),
  );
}

/** Per-axis distance outside a box: by how much it can grow before it swallows the point. */
function growRoom(c: BoxCollider, p: Vec3): number {
  const dx = p.x - c.x, dz = p.z - c.z, s = Math.sin(c.rotY), k = Math.cos(c.rotY);
  return Math.max(Math.abs(dx * k - dz * s) - c.hx, Math.abs(p.y - c.y) - c.hy, Math.abs(dx * s + dz * k) - c.hz);
}

const RAMP_STEP = 0.05;

/** Free space between a point and the solid wedge under a ramp; negative inside. */
export function rampGap(ramp: RampCollider, p: Vec3): number {
  const dx = p.x - ramp.x, dz = p.z - ramp.z, s = Math.sin(ramp.rotY), k = Math.cos(ramp.rotY);
  const lx = dx * k - dz * s, lz = dx * s + dz * k;
  const qz = Math.max(-ramp.hz, Math.min(ramp.hz, lz));
  const top = ramp.y0 + (ramp.y1 - ramp.y0) * ((qz + ramp.hz) / (2 * ramp.hz));
  const side = Math.hypot(Math.max(Math.abs(lx) - ramp.hx, 0), lz - qz), above = p.y - top;
  return side > 0 ? Math.hypot(side, Math.max(above, 0)) : above;
}

/** First hit of a ray with the box grown by r, or Infinity. A start inside the grown box is not a hit. */
function rayBox(c: BoxCollider, o: Vec3, d: Vec3, r: number): number {
  const s = Math.sin(c.rotY), k = Math.cos(c.rotY), dx = o.x - c.x, dz = o.z - c.z;
  const po = [dx * k - dz * s, o.y - c.y, dx * s + dz * k];
  const pd = [d.x * k - d.z * s, d.y, d.x * s + d.z * k];
  const h = [c.hx + r, c.hy + r, c.hz + r];
  let t0 = -Infinity, t1 = Infinity;
  for (let i = 0; i < 3; i++) {
    const a = po[i] as number, b = pd[i] as number, e = h[i] as number;
    if (Math.abs(b) < 1e-9) { if (Math.abs(a) > e) return Infinity; continue; }
    const u = (-e - a) / b, v = (e - a) / b;
    t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
  }
  return t0 <= t1 && t0 >= 0 ? t0 : Infinity;
}

const thinPropAt = (w: CollisionWorld, p: Vec3, r: number) => w.colliders.find((c) => c.noCamera && boxDistance(c, p) < r * 0.6);

/** While easing out from `t` towards the clear distance `free`, hop over thin props instead of resting inside. */
export function hopThinProps(w: CollisionWorld, from: Vec3, dir: Vec3, t: number, free: number, r: number): number {
  for (; t < free; t += 0.05) if (!thinPropAt(w, { x: from.x + dir.x * t, y: from.y + dir.y * t, z: from.z + dir.z * t }, r)) return t;
  return free;
}

/**
 * How far a sphere can travel from `from` along unit `dir`.
 * The start must be a free point (the character's body); close to a surface the sphere shrinks to fit.
 */
export function sweepCamera(w: CollisionWorld, from: Vec3, dir: Vec3, max: number, r: number): number {
  let t = max;
  const b = w.bounds;
  const plane = (o: number, d: number, lo: number, hi: number) => {
    if (d > 1e-9) t = Math.min(t, Math.max(0, (hi - r - o) / d));
    else if (d < -1e-9) t = Math.min(t, Math.max(0, (lo + r - o) / d));
  };
  plane(from.x, dir.x, b.minX, b.maxX);
  plane(from.y, dir.y, 0, b.height);
  plane(from.z, dir.z, b.minZ, b.maxZ);

  for (const c of w.colliders) {
    if (c.noCamera) continue;
    const gap = growRoom(c, from);
    if (gap <= 0) continue;
    t = Math.min(t, rayBox(c, from, dir, Math.min(r, gap - 0.001)));
  }
  for (const ramp of w.ramps) {
    // Ramps are solid down to the floor: walk the ray and stop before entering the wedge.
    const room = Math.min(r, rampGap(ramp, from) - 0.001);
    if (room <= 0) continue;
    for (let s = RAMP_STEP; s < t + RAMP_STEP; s += RAMP_STEP) {
      const at = Math.min(s, t);
      if (rampGap(ramp, { x: from.x + dir.x * at, y: from.y + dir.y * at, z: from.z + dir.z * at }) >= room) continue;
      t = Math.max(0, s - RAMP_STEP);
      break;
    }
  }
  // Thin props may cross the boom, but the camera must not come to rest inside one.
  for (let i = 0; i < 6; i++) {
    const p = { x: from.x + dir.x * t, y: from.y + dir.y * t, z: from.z + dir.z * t };
    const hit = thinPropAt(w, p, r);
    if (!hit) break;
    const entry = rayBox(hit, from, dir, Math.min(r * 0.61, growRoom(hit, from) - 0.001));
    if (entry >= t) break;
    t = entry;
  }
  return t;
}
