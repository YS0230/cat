import { beforeAll, describe, expect, it } from 'vitest';
import type { MapId } from '@shared/types/index.ts';
import { simulate, type SimResult } from './simulate.ts';

const SEEDS = [11, 22, 33, 44];
const MINUTES = 5;
const mean = (l: number[]): number => l.reduce((a, b) => a + b, 0) / l.length;

/** One file per map, so vitest spreads them over the cores. */
export function headlessSimulation(id: MapId): void {
  describe(`16 NPCs in ${id}, ${SEEDS.length} x ${MINUTES} min`, () => {
    let runs: SimResult[] = [];
    beforeAll(() => {
      runs = SEEDS.map((s) => simulate(id, s, MINUTES));
      const [first] = runs;
      const states = Object.fromEntries(Object.keys(first!.statePct).map((k) => [k, Math.round(mean(runs.map((r) => r.statePct[k as keyof SimResult['statePct']])) * 10) / 10]));
      console.log(id, JSON.stringify({ states, overlapPct: runs.map((r) => Math.round(r.overlapPct * 100) / 100), stuckEvents: runs.map((r) => r.stuckEvents), linkFails: runs.map((r) => r.linkFails), wriggles: runs.map((r) => r.wriggles), crashReactPct: runs.map((r) => Math.round(r.crashReactPct)), baselinePct: runs.map((r) => Math.round(r.baselinePct)) }),
        '\nnpc   ', JSON.stringify(first!.npc.summary()), '\ndriven', JSON.stringify(first!.guests.summary()));
    }, 60_000);

    it('keeps every cat inside the room', () => expect(runs.flatMap((r) => r.outside)).toEqual([]));

    it('keeps every cat out of furniture', () => {
      // The shared movement function may overlap an edge for a single tick when landing.
      for (const r of runs) expect(r.lodged).toEqual([]);
      expect(Math.max(...runs.map((r) => r.inside.length))).toBeLessThan(20);
    });

    it('leaves nobody stuck for 3 seconds', () => expect(runs.flatMap((r) => r.stuck)).toEqual([]));

    it('shows all ten states in sensible proportions', () => {
      for (const r of runs) {
        for (const [state, pct] of Object.entries(r.statePct)) {
          expect(pct, state).toBeGreaterThan(0.3);
          expect(pct, state).toBeLessThan(45);
        }
        const { speedPct } = r.npc.summary();
        expect(speedPct[0]).toBeGreaterThan(35);
        expect(speedPct[0]).toBeLessThan(75);
      }
    });

    it('spreads the cats out', () => { for (const r of runs) { expect(r.overlapPct).toBeLessThan(4); expect(r.visited).toBeGreaterThan(150); } });

    it('reacts to crashes, individually', () => {
      expect(mean(runs.map((r) => r.crashReactPct))).toBeGreaterThan(mean(runs.map((r) => r.baselinePct)) + 25);
      expect(mean(runs.map((r) => r.crashReactPct))).toBeLessThan(95);
      // Some coincide by chance among 16 cats; what must not happen is a chorus.
      expect(mean(runs.map((r) => r.crashSameTickMax))).toBeLessThanOrEqual(3);
      expect(Math.max(...runs.map((r) => r.crashSameTickMax))).toBeLessThanOrEqual(5);
    });

    it('moves without ruler-straight lines, and mixes in what players do', () => {
      for (const r of runs) {
        const s = r.npc.summary();
        expect(s.straight2sPct).toBeLessThan(25);
        for (const v of [s.sprints, s.jumps, s.crouches, s.meows]) expect(v).toBeGreaterThan(0.2);
        expect(s.actionsPct.hidden ?? 0).toBeGreaterThan(0);
        for (const a of Object.keys(s.actionsPct)) expect(['none', 'sit', 'sleep', 'groom', 'eat', 'play', 'meow', 'hidden']).toContain(a);
      }
    });

    it('steers player bodies like its own', () => {
      const pair = (f: (s: ReturnType<SimResult['npc']['summary']>) => number): [number, number] => [mean(runs.map((r) => f(r.npc.summary()))), mean(runs.map((r) => f(r.guests.summary())))];
      for (const [i, tol] of [[0, 9], [2, 9], [3, 3]] as const) { const [a, b] = pair((s) => s.speedPct[i]!); expect(Math.abs(a - b), `speed ${i}`).toBeLessThan(tol); }
      for (const key of ['stops', 'sprints', 'jumps'] as const) { const [a, b] = pair((s) => s[key]); expect(b / a, key).toBeGreaterThan(0.65); expect(b / a, key).toBeLessThan(1.5); }
      // Boxes are off limits: a player's body must never vanish on its own.
      for (const r of runs) expect(r.guests.actions.has('hidden')).toBe(false);
    });
  });
}
