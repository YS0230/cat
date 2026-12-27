import type { BoxCollider, Vec3 } from '../types/index.ts';

function segmentHitsBox(c: BoxCollider, a: Vec3, b: Vec3): boolean {
  const s = Math.sin(c.rotY), k = Math.cos(c.rotY);
  const ax = a.x - c.x, az = a.z - c.z, dx = b.x - a.x, dz = b.z - a.z;
  const o = [ax * k - az * s, a.y - c.y, ax * s + az * k];
  const d = [dx * k - dz * s, b.y - a.y, dx * s + dz * k];
  const h = [c.hx, c.hy, c.hz];
  let t0 = 0, t1 = 1;
  for (let i = 0; i < 3; i++) {
    const oi = o[i] as number, di = d[i] as number, hi = h[i] as number;
    if (Math.abs(di) < 1e-9) { if (Math.abs(oi) >= hi) return false; continue; }
    const u = (-hi - oi) / di, v = (hi - oi) / di;
    t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
    if (t0 >= t1) return false;
  }
  return true;
}

/** True when no solid box lies between the points. Thin `noCamera` boxes do not block sight. */
export function clearLine(colliders: readonly BoxCollider[], a: Vec3, b: Vec3): boolean {
  for (const c of colliders) if (!c.noCamera && segmentHitsBox(c, a, b)) return false;
  return true;
}
