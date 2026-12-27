// Paths on the server's own navigation graph, for bots and for keyboard-driven browsers.
import { MAPS } from '../../../shared/maps/index.ts';
import { navGraphFor, nearestNode } from '../../../server/src/game/npc/nav/navGraph.ts';
import { pathFinderFor } from '../../../server/src/game/npc/nav/pathFinder.ts';

export { MAPS };

/** Way points on the floor from a to b, or null. `kinds` 0 means walking; those routes need no jump. */
export function route(mapId, from, to) {
  const nav = navGraphFor(MAPS[mapId]), a = nearestNode(nav, from, 0.4, nav.escapes), b = nearestNode(nav, to, 0.5, nav.main);
  const path = pathFinderFor(nav).find(a, b, { salt: 1, climb: 40 });
  return path && Array.from(path.nodes, (n) => ({ x: nav.x[n], y: nav.y[n], z: nav.z[n] }));
}

/** Reachable floor point from which the object can be used. */
const spots = new Map();
export function spotFor(mapId, def) {
  const key = `${mapId}/${def.id}`;
  if (!spots.has(key)) {
    const nav = navGraphFor(MAPS[mapId]);
    let best = null, bestD = def.radius + 0.1;
    for (const n of nav.roomy) {
      const d = Math.hypot(nav.x[n] - def.pos.x, nav.z[n] - def.pos.z);
      if (d < bestD && Math.abs(nav.y[n] - def.pos.y) < 1.4) { best = { x: nav.x[n], y: nav.y[n], z: nav.z[n] }; bestD = d; }
    }
    spots.set(key, best);
  }
  return spots.get(key);
}
