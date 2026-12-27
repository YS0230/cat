import { expect, it } from 'vitest';
import { TICK_DT } from '@shared/constants/index.ts';
import { MAPS } from '@shared/maps/index.ts';
import { MAP_IDS } from '@shared/types/index.ts';
import { navGraphFor } from '../../server/src/game/npc/nav/navGraph.ts';
import { pathFinderFor } from '../../server/src/game/npc/nav/pathFinder.ts';
import { catMatch } from './simulate.ts';

/** CPU time, not wall time: other test files run at the same time. */
const cpuMs = (): number => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; };

it('runs 8 rooms of 16 NPCs cheaply', () => {
  // Rooms share the map object, and with it the graph, as they do on the server.
  const maps = MAP_IDS.map((id) => ({ ...MAPS[id], npcCount: 16 }));
  const rooms = Array.from({ length: 8 }, (_, i) => catMatch(maps[i % 3]!, i + 1, 2));
  const rounds: number[] = [], searches: number[] = [];
  for (const map of maps) {
    const finder = pathFinderFor(navGraphFor(map)), find = finder.find.bind(finder);
    finder.find = (...a) => { const t = performance.now(), p = find(...a); searches.push(performance.now() - t); return p; };
  }
  let now = 1_000_000;
  for (const r of rooms) { r.match.setPhase('PLAYING'); const tick = r.cats.tick.bind(r.cats); r.cats.tick = (n) => { const t = performance.now(); tick(n); round += performance.now() - t; }; }
  let round = 0, cpu = 0;
  const TICKS = 30 * 60;
  for (let t = 0; t < TICKS; t++) {
    now += TICK_DT * 1000; round = 0;
    if (t === 300) { cpu = cpuMs(); searches.length = 0; }
    for (const r of rooms) r.match.tick(now);
    if (t >= 300) rounds.push(round);
  }
  const whole = (cpuMs() - cpu) / rounds.length;
  const avg = rounds.reduce((a, b) => a + b, 0) / rounds.length;
  const top = (l: number[], q: number) => [...l].sort((a, b) => a - b)[Math.floor(q * (l.length - 1))]!.toFixed(2);
  console.log(`NPC tick, 8 rooms x 16: avg ${avg.toFixed(3)} ms, p99 ${top(rounds, 0.99)}, max ${top(rounds, 1)}; whole match tick ${whole.toFixed(3)} ms CPU; ${searches.length} searches, p99 ${top(searches, 0.99)}, max ${top(searches, 1)} ms`);
  expect(avg).toBeLessThan(3);
  expect(Number(top(searches, 0.995))).toBeLessThan(8);
});
