import { describe, expect, it } from 'vitest';
import { CATCH, NET } from '@shared/constants/index.ts';
import { MAPS } from '@shared/maps/index.ts';
import { ACTION_IDS, type EntityState } from '@shared/types/index.ts';
import { unpackEntity } from '@shared/protocols/index.ts';
import { nearestInteractable } from '../../client/src/game/interactions/targeting.ts';
import { createCatNpcs } from '../../server/src/game/npc/index.ts';
import type { Body, NpcWorld } from '../../server/src/game/npcController.ts';
import { STARTLE } from '../../server/src/game/startle.ts';
import { Harness, fixtureMap, seededRng, statues } from './fixture.ts';

const seen = (h: Harness, to: string, id: number): EntityState => {
  const e = h.ents(to).find((x) => x[0] === id);
  if (!e) throw new Error('not in snapshot');
  return unpackEntity(e);
};
const crash = (h: Harness, x: number, z: number) => h.match.noise({ kind: 'crash', pos: { x, y: 0, z } });

describe('idle human', () => {
  it('turns towards the view when it looks far enough aside, for everybody to see', () => {
    const h = new Harness().play();
    h.put('human', 0, 0);
    h.tick(30, () => h.move('human', { yaw: 0.4 }));
    expect(seen(h, 'cat0', h.human.id).yaw).toBe(0);
    h.tick(40, () => h.move('human', { yaw: 2 }));
    expect(seen(h, 'cat0', h.human.id).yaw).toBeGreaterThan(1.9);
    expect(h.human.move).toMatchObject({ x: 0, z: 0 });
  });
  it('does not turn while walking, stunned, or as a cat', () => {
    const h = new Harness().play();
    h.parkNpcs();
    h.put('human', -5, 1.5); h.put('cat0', 5, 6);
    h.tick(30, () => { h.move('human', { mx: 1, yaw: -2 }); h.move('cat0', { yaw: 2 }); });
    expect(h.human.move.yaw).toBeCloseTo(Math.PI / 2, 2);
    expect(h.player('cat0').move.yaw).toBe(0);
    h.req('human', 'CATCH_ATTEMPT', { yaw: 0 });
    h.ms(CATCH.WINDUP_MS + 40);
    h.tick(Math.floor(((CATCH.MISS_STUN_MS - 80) / 1000) * 30), () => h.move('human', { yaw: 2.5 }));
    expect(h.human.move.yaw).toBeCloseTo(0, 5);
  });
});

describe('startle reflex', () => {
  /** A real room full of NPCs and posing players; many crashes. */
  function crashes() {
    const h = new Harness(8, { rng: seededRng(5), createNpcs: createCatNpcs, map: { ...MAPS.living_room, npcCount: 16 }, playingMs: 1e9 }).play();
    const stats = { npc: { n: 0, hit: 0, delay: 0, posesKept: 0 }, player: { n: 0, hit: 0, delay: 0, posesKept: 0 } };
    const rng = seededRng(77);
    for (let round = 0; round < 200; round++) {
      h.tick(110);
      const bodies = [...h.match.catBodies()];
      const target = bodies[Math.floor(rng() * bodies.length)];
      if (!target) continue;
      for (const c of h.match.cats()) if (!c.pose) h.match.mimic(c.playerId, 'groom');
      // Players gather where NPCs are, or few crashes would have both kinds around.
      h.match.cats().forEach((c, i) => { c.move.x = target.move.x + Math.sin(i) * 1.5; c.move.z = target.move.z + Math.cos(i) * 1.5; });
      h.tick(2);
      const at = { x: target.move.x, z: target.move.z };
      const near = bodies.filter((b) => !b.hidden && b.action !== 'meow' && b.move.y < 1 && Math.hypot(b.move.vx, b.move.vz) < 0.05 && Math.hypot(b.move.x - at.x, b.move.z - at.z) < STARTLE.RADIUS);
      const first = new Map<Body, number>();
      crash(h, at.x, at.z);
      for (let t = 1; t <= 14; t++) {
        h.tick(1);
        for (const b of near) if (!first.has(b) && ACTION_IDS[h.ents('human').find((e) => e[0] === b.id)?.[7] ?? 0] === 'startled') first.set(b, t);
      }
      for (const b of near) {
        const s = stats[h.match.playerOf(b) ? 'player' : 'npc'], t = first.get(b);
        s.n++;
        if (t !== undefined) { s.hit++; s.delay += t; }
      }
    }
    return stats;
  }
  it('is as frequent and as quick for players as for NPCs, in what the human receives', () => {
    const { npc, player } = crashes();
    expect(npc.n).toBeGreaterThan(250);
    expect(player.n).toBeGreaterThan(250);
    expect(player.hit / player.n).toBeGreaterThan(STARTLE.CHANCE - 0.08);
    expect(Math.abs(npc.hit / npc.n - player.hit / player.n)).toBeLessThan(0.08);
    expect(Math.abs(npc.delay / npc.hit - player.delay / player.hit)).toBeLessThan(0.5);
  }, 60_000);
  const always = () => { const base = seededRng(3); let forced = false; return { rng: () => (forced ? 0.5 : base()), force: () => { forced = true; } }; };
  it('leaves the pose and its reward alone, and ends', () => {
    const r = always(), h = new Harness(2, { rng: r.rng }).play();
    const c = h.put('cat0', 0, 0);
    h.match.mimic('cat0', 'sleep');
    h.tick(2);
    const since = c.mimicSince;
    r.force(); crash(h, 1, 0);
    h.ms(400);
    expect(seen(h, 'human', c.id).action).toBe('startled');
    expect(seen(h, 'cat1', c.id).action).toBe('startled');
    h.match.mimic('cat0', 'sleep');
    h.ms(STARTLE.MAX_MS + STARTLE.DELAY_MAX_MS);
    expect(seen(h, 'human', c.id).action).toBe('sleep');
    expect([c.action, c.pose, c.mimicSince]).toEqual(['sleep', 'mimic', since]);
  });
  it('is cancelled by moving, and far cats do not notice', () => {
    const r = always(), h = new Harness(2, { rng: r.rng }).play();
    const c = h.put('cat0', 0, 0), far = h.put('cat1', 6, 6);
    r.force(); crash(h, 1, 0);
    h.ms(300);
    expect(seen(h, 'human', c.id).action).toBe('startled');
    expect(seen(h, 'human', far.id).action).toBe('none');
    h.tick(6, () => h.move('cat0', { mx: 1 }));
    h.tick(6);
    expect(seen(h, 'human', c.id).action).toBe('none');
  });
  it('shows the culprit behind a wall exactly like an NPC beside it', () => {
    const r = always();
    const h = new Harness(2, { rng: r.rng, map: fixtureMap({ interactables: [{ ...fixtureMap().interactables[2]!, pos: { x: 0, y: 0, z: -5 } }] }) }).play();
    h.put('human', 0, 0);
    const c = h.put('cat0', 0, -4.5), n = h.match.npcs.getEntities()[0]!;
    n.move.x = 0.5; n.move.z = -5;
    r.force();
    h.req('cat0', 'USE_SKILL', { skill: 'break_vase' });
    const shown = { culprit: [] as string[], npc: [] as string[] };
    h.tick(45, () => { if (!h.sent.some((s) => s.t === 'GAME_STATE')) return; shown.culprit.push(seen(h, 'human', c.id).action); shown.npc.push(seen(h, 'human', n.id).action); });
    expect(shown.npc).toContain('startled');
    expect(shown.culprit).toEqual(shown.npc);
  });
});

describe('boxes', () => {
  it('a cat that climbed in from the edge of reach can always climb out with E', () => {
    const h = new Harness().play();
    const box = h.match.objects.get('box1')!.def, c = h.put('cat0', box.pos.x + box.radius + 0.33, box.pos.z);
    h.req('cat0', 'INTERACT_OBJECT', { objectId: 'box1' });
    expect(c.hidden).toBe(true);
    // The client offers nothing from here, and may name anything else that is near.
    expect(nearestInteractable(h.match.map.interactables, { states: new Map(), pos: c.pos, role: 'cat', hidden: true, preparing: false })).toBeNull();
    h.req('cat0', 'INTERACT_OBJECT', { objectId: 'food1' });
    expect(c.hidden).toBe(false);
  });
  it('a request from a running cat is not refused because its last steps are still queued', () => {
    const h = new Harness().play();
    const box = h.match.objects.get('box1')!.def, c = h.put('cat0', box.pos.x - box.radius - 0.55, box.pos.z);
    c.move.vx = 4.9;
    h.req('cat0', 'INTERACT_OBJECT', { objectId: 'box1' });
    expect(c.hidden).toBe(true);
  });
  it('an NPC inside keeps players out without costing them the cooldown', () => {
    let world: NpcWorld | null = null;
    const h = new Harness(2, { createNpcs: (w, b, now) => { world = w; return statues(w, b, now); } }).play();
    const npc = h.match.npcs.getEntities()[0]!;
    npc.move.x = 0; npc.move.z = 6; npc.move.y = 0;
    expect((world as NpcWorld | null)?.enterBox(npc, 'box1')).toBe(true);
    const c = h.put('cat0', 0, 6);
    h.req('cat0', 'INTERACT_OBJECT', { objectId: 'box1' });
    expect(h.last('cat0', 'ERROR')?.message).toBe('紙箱裡已經有貓了');
    h.put('human', 0, 4.8);
    h.req('human', 'INTERACT_OBJECT', { objectId: 'box1' });
    expect(npc.hidden).toBe(false);
    h.req('cat0', 'INTERACT_OBJECT', { objectId: 'box1' });
    expect(c.hidden).toBe(true);
  });
});

describe('pause', () => {
  it('stops everything and shifts every timer', () => {
    const h = new Harness(2, { createNpcs: createCatNpcs }).play();
    h.tick(30);
    h.req('cat0', 'USE_SKILL', { skill: 'dash' });
    h.tick(2);
    const ready = h.self('cat0').cooldowns.dash ?? 0, where = JSON.stringify(h.ents('cat0')), score = h.player('cat0').score;
    h.match.paused = true;
    const task = JSON.stringify(h.player('cat0').task);
    h.ms(10_000, () => h.move('cat0', { mx: 1 }));
    expect(h.self('cat0').locked).toBe(true);
    expect(JSON.stringify(h.ents('cat0'))).toBe(where);
    expect((h.self('cat0').cooldowns.dash ?? 0) - ready).toBeGreaterThan(9900);
    h.req('cat0', 'USE_SKILL', { skill: 'meow' });
    expect(h.last('cat0', 'ERROR')?.message).toContain('暫停');
    expect([h.player('cat0').score, JSON.stringify(h.player('cat0').task)]).toEqual([score, task]);
    h.match.paused = false;
    const x = h.player('cat0').move.x;
    h.tick(10, () => h.move('cat0', { mx: 1 }));
    expect(h.player('cat0').move.x).not.toBe(x);
    expect(NET.RESUME_MS).toBeGreaterThan(0);
  });
});
