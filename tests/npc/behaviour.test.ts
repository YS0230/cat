import { describe, expect, it } from 'vitest';
import { TICK_DT } from '@shared/constants/index.ts';
import { MAPS } from '@shared/maps/index.ts';
import type { MapDef } from '@shared/types/index.ts';
import type { Match } from '../../server/src/game/match.ts';
import { utility } from '../../server/src/game/npc/behaviour.ts';
import type { Brain } from '../../server/src/game/npc/brain.ts';
import type { CatController } from '../../server/src/game/npc/controller.ts';
import type { Body } from '../../server/src/game/npcController.ts';
import { fixtureMap } from '../server/fixture.ts';
import { catMatch, placeAt } from './simulate.ts';

const empty = (npcCount: number): MapDef => fixtureMap({ colliders: [], npcCount });

class Stage {
  now = 1_000_000;
  readonly match: Match;
  readonly cats: CatController;
  constructor(map: MapDef, seed: number) {
    ({ match: this.match, cats: this.cats } = catMatch(map, seed, 2));
    this.match.setPhase('PLAYING');
    placeAt(this.match.human!, 9, 0, 7);
  }
  run(ms: number, each?: () => boolean | void): void {
    for (let t = 0; t < ms; t += TICK_DT * 1000) { this.now += TICK_DT * 1000; this.match.tick(this.now); if (each?.()) return; }
  }
  body(i = 0): Body { return this.match.npcs.getEntities()[i]!; }
  brain(i = 0): Brain { return this.cats.inspect(this.body(i))!; }
}

/** Share of seeds for which something happens: single cats are free to ignore things. */
function share(n: number, run: (seed: number) => boolean): number {
  let hits = 0;
  for (let seed = 1; seed <= n; seed++) if (run(seed)) hits++;
  return hits / n;
}

describe('drives', () => {
  it('make tired cats sleepy, hungry cats eat and scared cats restless', () => {
    const s = new Stage(empty(1), 1), b = s.brain();
    b.previous = 'WALK';
    Object.assign(b.drives, { energy: 0.05, hunger: 0.1, fear: 0 });
    expect(utility(b, 'SLEEP', s.now, 0)).toBeGreaterThan(utility(b, 'PLAY', s.now, 0));
    const calm = utility(b, 'SLEEP', s.now, 0);
    b.drives.fear = 1;
    expect(utility(b, 'SLEEP', s.now, 0)).toBeLessThan(calm / 2);
    Object.assign(b.drives, { energy: 1, hunger: 1, fear: 0 });
    expect(utility(b, 'EAT', s.now, 0)).toBeGreaterThan(utility(b, 'SLEEP', s.now, 0));
    expect(utility(b, 'FOLLOW', s.now, 0)).toBe(0);
  });

  it('sleep restores energy, food stills hunger', () => {
    const s = new Stage(empty(1), 2), b = s.brain();
    b.until = Infinity;
    Object.assign(b.drives, { energy: 0.2, hunger: 0.9 });
    b.body.action = 'sleep'; s.run(5000);
    expect(b.drives.energy).toBeGreaterThan(0.3);
    b.body.action = 'eat'; s.run(4000);
    expect(b.drives.hunger).toBeLessThan(0.65);
  });
});

describe('state changes', () => {
  it('a hungry cat walks to food and eats there', () => {
    const rate = share(20, (seed) => {
      const s = new Stage(empty(1), seed), b = s.brain();
      placeAt(b.body, 0, 0, 0); s.run(50);
      Object.assign(b.drives, { hunger: 1, energy: 1, curiosity: 0 }); b.traits.appetite = 1;
      let walked = false, ate = false;
      s.run(40_000, () => {
        walked ||= b.state === 'WALK' && b.errand?.state === 'EAT';
        if (b.state === 'EAT' && b.body.action === 'eat') ate = [[6, -5], [-8, -6], [-5, -6]].some(([x, z]) => Math.hypot(b.body.move.x - x!, b.body.move.z - z!) < 1.6);
        return ate;
      });
      return walked && ate;
    });
    expect(rate).toBeGreaterThan(0.6);
  });

  it('a crash nearby makes most cats flee, away from it, then calm down', () => {
    const fled = share(40, (seed) => {
      const s = new Stage(empty(1), seed), b = s.brain();
      placeAt(b.body, 0, 0, 0); s.run(50);
      s.match.noise({ kind: 'crash', pos: { x: 1.5, y: 0, z: 0 } });
      let flee = false;
      s.run(2500, () => { flee ||= b.state === 'FLEE'; });
      if (!flee) return false;
      expect(Math.hypot(b.body.move.x - 1.5, b.body.move.z)).toBeGreaterThan(1.6);
      s.run(12_000, () => b.state !== 'FLEE');
      expect(b.state).not.toBe('FLEE');
      return true;
    });
    expect(fled).toBeGreaterThan(0.4);
    expect(fled).toBeLessThan(0.98);
  });

  it('a running human scares cats, a distant one does not', () => {
    const flees = (z: number, seed: number) => {
      const s = new Stage(empty(1), seed), b = s.brain(), h = s.match.human!;
      placeAt(b.body, 0, 0, 0); b.until = Infinity; b.nextMeow = Infinity; s.run(50); b.until = Infinity;
      let flee = false;
      s.run(700, () => { Object.assign(h.move, { x: 0, z, vx: 0, vz: 4.6, yaw: 0 }); flee ||= b.state === 'FLEE'; });
      return flee;
    };
    expect(share(30, (seed) => flees(-3, seed))).toBeGreaterThan(0.35);
    expect(share(30, (seed) => flees(-7, seed))).toBe(0);
  });

  it('some cats answer a meow; replies do not go on forever', () => {
    const s = new Stage(empty(12), 5);
    for (let i = 0; i < 12; i++) { placeAt(s.body(i), -3 + (i % 4) * 2, 0, -2 + Math.floor(i / 4) * 2); }
    s.run(100);
    let first = 0, late = 0;
    const count = () => s.match.npcs.getEntities().filter((b) => b.action === 'meow').length;
    for (let round = 0; round < 6; round++) {
      s.match.noise({ kind: 'meow', pos: { x: 0, y: 0, z: 0 } });
      s.run(2500, () => { first = Math.max(first, count()); });
      s.run(5000);
      s.run(2000, () => { late += count(); });
    }
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThan(8);
    expect(late / (6 * 60 * 12)).toBeLessThan(0.08);
  });

  it('forgets everything on teleport and lets go of released players', () => {
    const s = new Stage(empty(3), 7), b = s.body();
    const before = s.cats.inspect(b);
    placeAt(b, 5, 0, 5);
    s.cats.onTeleported(b);
    expect(s.cats.inspect(b)).toBeUndefined();
    s.run(100);
    expect(s.cats.inspect(b)).not.toBe(before);
    const player = s.match.players.get('cat1')!;
    expect(s.cats.inspect(player)?.guest).toBe(true);
    s.cats.release(player);
    expect(s.cats.inspect(player)).toBeUndefined();
    s.cats.release(b);
    expect(s.cats.inspect(b)).toBeDefined();
  });

  it('survives eviction from a box', () => {
    let evicted = 0;
    for (let seed = 1; seed <= 3; seed++) {
      const s = new Stage({ ...MAPS.living_room, npcCount: 16 }, seed);
      s.run(90_000, () => { for (const b of s.match.npcs.getEntities()) if (b.hidden && evicted < 5) { b.hidden = false; b.action = 'none'; for (const o of s.match.objects.values()) if (o.occupant === b) o.occupant = null; evicted++; } });
      for (const b of s.match.npcs.getEntities()) expect(b.hidden).toBe(s.cats.inspect(b)!.inBox);
    }
    expect(evicted).toBeGreaterThan(0);
  });
});
