import { BODY, RESPAWN } from '@shared/constants/index.ts';
import { groundHeight, isFree } from '@shared/sim/movement.ts';
import type { Vec3 } from '@shared/types/index.ts';
import { clearLine, dist2d } from './geometry.ts';
import type { Match } from './match.ts';
import { pick, shuffled } from './random.ts';
import { onHumanScreen } from './visibility.ts';

const { radius, height } = BODY.cat;
const usable = (m: Match, p: Vec3): boolean => isFree(m.map, p.x, p.y, p.z, radius + 0.03, height);

/** Points near the map's cat spawns, plus random floor. All are free of obstacles. */
function candidates(m: Match): Vec3[] {
  const { rng, map } = m;
  const out: Vec3[] = [];
  for (const s of shuffled(rng, map.catSpawns)) {
    if (usable(m, s)) out.push({ ...s });
    for (let i = 0; i < 4; i++) {
      const a = rng() * Math.PI * 2, r = 0.4 + rng() * 0.9;
      const p = { x: s.x + Math.sin(a) * r, y: s.y, z: s.z + Math.cos(a) * r };
      // Same height and nothing in between: never the far side of a wall or thin air.
      if (Math.abs(groundHeight(map, p.x, p.z, radius * 0.6, p.y + 0.05) - p.y) > 0.05) continue;
      if (usable(m, p) && clearLine(map.colliders, { ...s, y: s.y + 0.25 }, { ...p, y: p.y + 0.25 })) out.push(p);
    }
  }
  return out;
}

function randomFloor(m: Match, tries: number): Vec3[] {
  const { minX, maxX, minZ, maxZ } = m.map.bounds;
  const out: Vec3[] = [];
  for (let i = 0; i < tries; i++) {
    const p = { x: minX + m.rng() * (maxX - minX), y: 0, z: minZ + m.rng() * (maxZ - minZ) };
    if (usable(m, p)) out.push(p);
  }
  return out;
}

/** A free point away from the human, preferably off screen and not on top of another cat. */
export function findCatSpawn(m: Match, taken: readonly Vec3[]): Vec3 {
  const human = m.human?.move ?? m.map.humanSpawn;
  const far = (p: Vec3) => dist2d(p, human) >= RESPAWN.MIN_HUMAN_DIST;
  const roomy = (p: Vec3) => taken.every((t) => dist2d(t, p) > 0.6);
  let pool = candidates(m);
  if (!pool.some(far)) pool = [...pool, ...randomFloor(m, 80)];
  const tiers = [
    pool.filter((p) => far(p) && roomy(p) && !onHumanScreen(m, p)),
    pool.filter((p) => far(p) && roomy(p)),
    pool.filter(far),
  ];
  for (const tier of tiers) if (tier.length) return pick(m.rng, tier);
  // Small or crowded map: as far away as possible.
  return pool.sort((a, b) => dist2d(b, human) - dist2d(a, human))[0] ?? { ...(m.map.catSpawns[0] ?? m.map.humanSpawn) };
}
