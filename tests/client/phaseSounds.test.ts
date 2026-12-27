import { expect, it } from 'vitest';
import { PhaseSounds } from '../../client/src/game/core/phaseSounds.ts';

it('ticks each second once, then signals the start', () => {
  const heard: string[] = [], s = new PhaseSounds({ play: (n) => { heard.push(n); } });
  for (let t = 0; t < 2000; t += 16) s.update('COUNTDOWN', 2000, t);
  s.update('PREPARATION', 22_000, 2000);
  for (let t = 2000; t < 22_000; t += 16) s.update('PREPARATION', 22_000, t);
  s.update('PLAYING', 400_000, 22_000);
  expect(heard).toEqual(['countdown', 'countdown', 'go', 'countdown', 'countdown', 'countdown', 'go']);
});
it('stays quiet when a seat is resumed mid-match', () => {
  const heard: string[] = [], s = new PhaseSounds({ play: (n) => { heard.push(n); } });
  s.update('PLAYING', 400_000, 100_000);
  expect(heard).toEqual([]);
});
