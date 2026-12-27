import type { BoxCollider, MapDef, Vec3 } from '@shared/types/index.ts';

/** Pieces dropped onto a surface at most this far above the prop's base; taller props spill from a side. */
const LOW_PROP = 0.75;
const MARGIN = 0.14;

function local(b: BoxCollider, x: number, z: number): { x: number; z: number } {
  const s = Math.sin(b.rotY), c = Math.cos(b.rotY), dx = x - b.x, dz = z - b.z;
  return { x: dx * c - dz * s, z: dx * s + dz * c };
}
function world(b: BoxCollider, lx: number, lz: number): { x: number; z: number } {
  const s = Math.sin(b.rotY), c = Math.cos(b.rotY);
  return { x: b.x + lx * c + lz * s, z: b.z - lx * s + lz * c };
}
const covers = (b: BoxCollider, x: number, z: number): boolean => {
  const l = local(b, x, z);
  return Math.abs(l.x) < b.hx && Math.abs(l.z) < b.hz;
};
const contains = (b: BoxCollider, p: Vec3): boolean => p.y >= b.y - b.hy - 0.01 && p.y < b.y + b.hy - 0.005 && covers(b, p.x, p.z);

/** Height of the surface below a point: furniture top, platform or floor. */
export function supportHeight(map: MapDef | null, p: Vec3): number {
  let h = 0;
  if (map) for (const b of map.colliders) {
    const top = b.y + b.hy;
    if (top <= p.y + 0.06 && top > h && covers(b, p.x, p.z)) h = top;
  }
  return h;
}

/**
 * Interactable positions sit at the prop's base, often inside its collider. Effects there would be
 * hidden and debris would be flung out, so move them on top of low props and in front of tall ones.
 */
export function clearOfProps(map: MapDef | null, p: Vec3): Vec3 {
  if (!map) return p;
  let out = p;
  for (let pass = 0; pass < 4; pass++) {
    const hit = map.colliders.find((b) => contains(b, out));
    if (!hit) return out;
    const top = hit.y + hit.hy;
    if (top - out.y <= LOW_PROP) { out = { x: out.x, y: top + 0.02, z: out.z }; continue; }
    const side = freeSide(map, hit, out);
    if (!side) return { x: out.x, y: top + 0.02, z: out.z };
    out = side;
  }
  return out;
}

function freeSide(map: MapDef, b: BoxCollider, p: Vec3): Vec3 | null {
  const l = local(b, p.x, p.z), { minX, maxX, minZ, maxZ } = map.bounds, y = p.y + (b.y + b.hy - p.y) * 0.55;
  const midX = (minX + maxX) / 2, midZ = (minZ + maxZ) / 2;
  let best: Vec3 | null = null, cost = Infinity;
  for (const [lx, lz] of [[b.hx + MARGIN, l.z], [-b.hx - MARGIN, l.z], [l.x, b.hz + MARGIN], [l.x, -b.hz - MARGIN]] as const) {
    const w = world(b, lx, lz), q = { x: w.x, y, z: w.z };
    if (q.x < minX + 0.1 || q.x > maxX - 0.1 || q.z < minZ + 0.1 || q.z > maxZ - 0.1 || map.colliders.some((o) => contains(o, q))) continue;
    // The nearest face wins; the distance to the middle of the room breaks ties.
    const k = Math.hypot(lx - l.x, lz - l.z) + Math.hypot(q.x - midX, q.z - midZ) * 0.02;
    if (k < cost) { cost = k; best = q; }
  }
  return best;
}
