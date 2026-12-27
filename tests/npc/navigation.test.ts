import { describe, expect, it } from 'vitest';
import { BODY } from '@shared/constants/index.ts';
import { MAPS } from '@shared/maps/index.ts';
import { createMoveState, stepMovement } from '@shared/sim/movement.ts';
import { MAP_IDS, type BoxCollider, type MapDef, type Vec3 } from '@shared/types/index.ts';
import { Mover } from '../../server/src/game/npc/mover.ts';
import { LinkKind } from '../../server/src/game/npc/nav/links.ts';
import { nodeAt } from '../../server/src/game/npc/nav/navGrid.ts';
import { buildNavGraph, clearWalk, navGraphFor, nearestNode, type NavGraph } from '../../server/src/game/npc/nav/navGraph.ts';
import { PathFinder } from '../../server/src/game/npc/nav/pathFinder.ts';
import type { Body } from '../../server/src/game/npcController.ts';
import { fixtureMap } from '../server/fixture.ts';
import { seeded } from './simulate.ts';

const box = (x: number, z: number, hx: number, top: number, hz: number, rotY = 0): BoxCollider => ({ x, z, y: top / 2, hx, hy: top / 2, hz, rotY });
const room = (colliders: BoxCollider[], over: Partial<MapDef> = {}): MapDef => fixtureMap({ colliders, catSpawns: [{ x: -8, y: 0, z: 0 }], ...over });
const at = (g: NavGraph, x: number, y: number, z: number): number => nearestNode(g, { x, y, z });
const plain = { salt: 1, climb: 1 };

/** Walks a real body to the goal with the real movement function. */
function travel(map: MapDef, from: Vec3, to: Vec3, seed: number): { arrived: boolean; seconds: number; end: Vec3 } {
  const g = navGraphFor(map), body: Body = { id: 1, skin: 'gray', move: createMoveState(from.x, from.y, from.z), action: 'none', crouch: false, hidden: false, invulnUntil: 0 };
  const mover = new Mover(g, seeded(seed), body), finder = new PathFinder(g);
  mover.go(to);
  for (let t = 0; t < 30 * 60; t++) {
    const now = 1000 + t * 33.3;
    if (mover.wantsPath) mover.plan(finder, now);
    stepMovement(body.move, { seq: 0, yaw: 0, ...mover.step(now, []) }, BODY.cat, map, 1 / 30);
    if (mover.travel === 'arrived' || mover.travel === 'failed') return { arrived: mover.travel === 'arrived', seconds: t / 30, end: body.move };
  }
  return { arrived: false, seconds: 60, end: body.move };
}

describe('navigation', () => {
  it('goes around a wall through the only gap', () => {
    const map = room([box(0, -1, 0.1, 3, 7)]), g = buildNavGraph(map), f = new PathFinder(g);
    const p = f.find(at(g, -5, 0, -5), at(g, 5, 0, -5), plain);
    expect(p).not.toBeNull();
    const z = [...p!.nodes].filter((n) => Math.abs(g.x[n]!) < 0.2).map((n) => g.z[n]!);
    expect(Math.min(...z)).toBeGreaterThan(6.2);
    expect(clearWalk(g, -5, 0, -5, 5, -5)).toBe(false);
  });

  it('returns null at once for places nobody can reach', () => {
    const map = room([box(5, 0, 0.1, 3, 8)]), g = buildNavGraph(map), f = new PathFinder(g);
    const to = at(g, 8, 0, 0);
    expect(to).toBeGreaterThanOrEqual(0);
    expect(g.main[to]).toBe(0);
    expect(f.find(at(g, -5, 0, 0), to, plain)).toBeNull();
    expect(f.expanded).toBe(0);
  });

  it('climbs in stages and finds a way down again', () => {
    const map = room([box(0, 0, 0.8, 0.8, 0.8), box(1.5, 0, 0.6, 1.6, 0.8)]), g = buildNavGraph(map), f = new PathFinder(g);
    const floor = at(g, -4, 0, 0), top = at(g, 1.5, 1.6, 0);
    const up = f.find(floor, top, plain), down = f.find(top, floor, plain);
    expect([...up!.kinds].filter((k) => k === LinkKind.Jump || k === LinkKind.JumpHold)).toHaveLength(2);
    expect([...down!.kinds]).toContain(LinkKind.Drop);
    expect(travel(map, { x: -4, y: 0, z: 0 }, { x: 1.5, y: 1.6, z: 0 }, 3)).toMatchObject({ arrived: true, end: { y: 1.6 } });
  });

  it('never offers a ledge that is out of reach', () => {
    const map = room([box(0, 0, 1, 1.5, 1)]), g = buildNavGraph(map);
    expect(g.main[nodeAt(g, 0, 1.5, 0, 0.05)]).toBe(0);
  });

  it('gives different cats different routes', () => {
    const g = navGraphFor(MAPS.living_room), f = new PathFinder(g);
    const routes = new Set(Array.from({ length: 10 }, (_, i) => f.find(at(g, -8.3, 0, -1), at(g, 7.9, 0, -4.6), { salt: i * 7919, climb: 1 })!.nodes.join()));
    expect(routes.size).toBeGreaterThan(5);
  });

  it('shares one graph per map', () => expect(navGraphFor(MAPS.pet_store)).toBe(navGraphFor(MAPS.pet_store)));

  it.each(MAP_IDS)('%s: cats really get to every POI and back to a spawn', (id) => {
    const map = MAPS[id], bad: string[] = [];
    map.pois.forEach((p, i) => {
      const spawn = map.catSpawns[i % map.catSpawns.length]!;
      const there = travel(map, spawn, p.pos, i), back = travel(map, p.pos, spawn, i + 100);
      if (!there.arrived || Math.abs(there.end.y - p.pos.y) > 0.15 || Math.hypot(there.end.x - p.pos.x, there.end.z - p.pos.z) > 0.3) bad.push(`${p.kind} ${i} at ${JSON.stringify(p.pos)}: ${JSON.stringify(there)}`);
      if (!back.arrived) bad.push(`${p.kind} ${i} way back`);
    });
    expect(bad).toEqual([]);
  });
});
