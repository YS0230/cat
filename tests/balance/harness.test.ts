import { describe, expect, it } from 'vitest';
import { BODY } from '@shared/constants/index.ts';
import { MAPS } from '@shared/maps/index.ts';
import { groundHeight, isFree } from '@shared/sim/movement.ts';
import { MAP_IDS } from '@shared/types/index.ts';
import { HumanNav } from '../../server/src/bots/humanNav.ts';
import { play } from './play.ts';

const { radius, height, stepHeight } = BODY.human;

describe('balance harness', () => {
  // The bot once stood on a litter box for the rest of the match, which looked like a weak human side.
  it.each(MAP_IDS)('finds a way back to the spawn from every spot in %s', (id) => {
    const map = MAPS[id], nav = HumanNav.for(map), stranded: string[] = [];
    for (let x = map.bounds.minX + 0.4; x < map.bounds.maxX; x += 0.5) for (let z = map.bounds.minZ + 0.4; z < map.bounds.maxZ; z += 0.5) {
      const y = groundHeight(map, x, z, radius * 0.6, 0.45);
      if (isFree(map, x, y + stepHeight, z, radius, height - stepHeight) && !nav.path({ x, z }, map.humanSpawn).length) stranded.push(`${x.toFixed(1)},${z.toFixed(1)}`);
    }
    expect(stranded).toEqual([]);
  });

  it('plays a whole match with both sides active, the same way for the same seed', () => {
    const cats = [0, 1].map(() => ({ skill: 0.5, style: 'play' as const }));
    const run = () => play({ map: 'pet_store', cats, human: { skill: 0.5, style: 'think' }, seed: 7 });
    const a = run();
    expect(a.still).toBeLessThan(60);
    expect(a.results.humanTeamScore).toBeGreaterThan(0);
    expect(a.results.players.filter((p) => p.role === 'cat').every((p) => p.mischief > 0)).toBe(true);
    expect(run().results.players.map((p) => p.score)).toEqual(a.results.players.map((p) => p.score));
  }, 30_000);
});
