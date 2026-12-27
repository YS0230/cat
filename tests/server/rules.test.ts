import { describe, expect, it, vi } from 'vitest';
import { BODY, CATCH, FINAL_RUSH, PEACE, RESPAWN, SCORE, TRANSFORM, WITNESSED_FACTOR, humanScoreMultiplier } from '@shared/constants/index.ts';
import { parseClientMessage } from '@shared/protocols/index.ts';
import { isFree } from '@shared/sim/movement.ts';
import { ACTION_IDS, MAP_IDS } from '@shared/types/index.ts';
import { loadConfig } from '../../server/src/config.ts';
import { award, buildResults } from '../../server/src/game/scoring.ts';
import { findCatSpawn } from '../../server/src/game/spawns.ts';
import { createWanderNpcs } from '../../server/src/game/npcStub.ts';
import { Harness, fixtureMap, seededRng, statues } from './fixture.ts';

const npc = (h: Harness, i = 0) => { const b = h.match.npcs.getEntities()[i]; if (!b) throw new Error('no npc'); return b; };
const swing = (h: Harness, targetId?: number, yaw = 0) => { h.req('human', 'CATCH_ATTEMPT', { yaw, ...(targetId === undefined ? {} : { targetId }) }); h.ms(CATCH.WINDUP_MS + 40); };
const lastSwing = (h: Harness) => h.of('human', 'WORLD_EVENT').filter((e) => e.e === 'catch_swing').at(-1);

describe('movement authority', () => {
  it('gives no extra speed for sending inputs faster', () => {
    const run = (perTick: number) => {
      const h = new Harness().play();
      const c = h.put('cat0', -9, 1.5);
      h.tick(60, () => h.move('cat0', { mx: 1 }, perTick));
      return c.move.x + 9;
    };
    const normal = run(1), cheat = run(4);
    expect(normal).toBeGreaterThan(3);
    // Only the small one-off catch-up budget.
    expect(cheat - normal).toBeLessThan(BODY.cat.walk * 0.2);
  });
  it('makes up for a short hiccup and ignores old sequence numbers', () => {
    const h = new Harness().play();
    const c = h.put('cat0', -9, 1.5);
    h.tick(30, () => h.move('cat0', { mx: 1 }));
    const x = c.move.x;
    h.tick(3);
    h.move('cat0', { mx: 1 }, 4);
    h.tick(3);
    expect(c.move.x - x).toBeGreaterThan(BODY.cat.walk * 4 / 30 * 0.9);
    const ack = c.inputs.ack;
    h.req('cat0', 'PLAYER_INPUT', { inputs: [{ seq: 1, mx: 1, mz: 0, yaw: 0, sprint: false, jump: false, crouch: false }] });
    h.tick(2);
    expect(c.inputs.ack).toBe(ack);
  });
  it('survives half a second of network stall without losing inputs, and stalling on purpose is never faster', () => {
    const run = (stall: number) => {
      const h = new Harness(2, { map: fixtureMap({ colliders: [], bounds: { minX: -200, maxX: 200, minZ: -8, maxZ: 8, height: 3 } }) }).play();
      const c = h.put('cat0', -100, 1.5);
      let skipped = 0, ack = 0, owed = 0;
      h.tick(600, () => {
        owed++;
        // All inputs of the stall arrive at once.
        if (!stall || h.match.tickCount % (stall + 15) >= stall) while (owed > 0) { const n = Math.min(8, owed); h.move('cat0', { mx: 1 }, n); owed -= n; }
        if (c.inputs.ack > ack + 3) skipped++;
        ack = Math.max(ack, c.inputs.ack);
      });
      return { x: c.move.x + 100, skipped };
    };
    const honest = run(0);
    for (const stall of [4, 8, 15, 30]) expect(run(stall).x).toBeLessThan(honest.x + 0.01);
    expect(run(15).skipped).toBe(0);
  });
  it('does not let a silent client hang in the air', () => {
    const h = new Harness().play();
    const c = h.put('cat0', -9, 1.5, 2);
    c.move.grounded = false;
    h.tick(60);
    expect(c.move.y).toBe(0);
  });
  it('locks everyone in COUNTDOWN and only the human in PREPARATION', () => {
    const h = new Harness();
    const c = h.put('cat0', -9, 1.5), hu = h.put('human', 0, 2);
    const both = () => { h.move('cat0', { mx: 1 }); h.move('human', { mx: 1 }); };
    h.tick(20, both);
    expect(c.move.x).toBe(-9);
    h.match.setPhase('PREPARATION');
    h.tick(20, both);
    expect(c.move.x).toBeGreaterThan(-8.5);
    expect(hu.move.x).toBe(0);
    expect(h.self('human').locked).toBe(true);
    expect(h.ents('human')).toHaveLength(1);
    expect(h.ents('cat0').length).toBe(1 + 2 + 8);
  });
});

describe('transform', () => {
  it('copies the nearest cat that looks different, with cooldown', () => {
    const h = new Harness().play();
    h.parkNpcs();
    for (const b of h.match.npcs.getEntities()) b.skin = 'orange';
    h.put('cat1', 9, 7).skin = 'orange';
    const c = h.put('cat0', 0, 0), twin = npc(h), near = npc(h, 1), far = npc(h, 2);
    c.skin = 'orange';
    // The nearest cat already looks like this one, so the next one counts.
    twin.move.x = 1; twin.move.z = 0;
    near.move.x = 2; near.move.z = 0; near.skin = 'siamese';
    far.move.x = 6; far.move.z = 6; far.skin = 'white';
    const { id, score } = c;
    h.req('cat0', 'TRANSFORM', {});
    h.tick(3);
    expect(h.self('cat0').locked).toBe(true);
    h.req('cat0', 'TRANSFORM', {});
    expect(h.last('cat0', 'ERROR')?.code).toBe('NOT_ALLOWED');
    h.ms(TRANSFORM.DURATION_MS);
    expect(c.skin).toBe('siamese');
    expect([c.id, c.score]).toEqual([id, score]);
    h.req('cat0', 'TRANSFORM', {});
    expect(h.last('cat0', 'ERROR')?.code).toBe('ON_COOLDOWN');
    h.ms(TRANSFORM.COOLDOWN_MS);
    twin.skin = near.skin = 'siamese';
    h.req('cat0', 'TRANSFORM', {});
    h.ms(TRANSFORM.DURATION_MS + 40);
    expect(['orange', 'white']).toContain(c.skin);
  });
  it('ignores cats in boxes, has no range limit and says so when nobody looks different', () => {
    const h = new Harness();
    h.match.setPhase('PREPARATION');
    h.parkNpcs(-9.5, -7.5);
    const c = h.put('cat0', 9, 7);
    for (const b of h.match.catBodies()) b.skin = 'gray';
    h.req('cat0', 'TRANSFORM', {});
    expect(h.last('cat0', 'ERROR')?.message).toBe('沒有不一樣的貓可以模仿');
    const boxed = npc(h), far = npc(h, 1);
    boxed.move.x = 8.5; boxed.move.z = 7; boxed.skin = 'black'; boxed.hidden = true;
    far.skin = 'cow';
    h.req('cat0', 'TRANSFORM', {});
    h.ms(TRANSFORM.DURATION_MS + 40);
    expect(c.skin).toBe('cow');
  });
  it('takes no wish from the client', () => {
    const p = parseClientMessage(JSON.stringify({ t: 'TRANSFORM', room: '', pid: '', seq: 0, p: { skin: 'white', entityId: 4 } }));
    expect(p?.p).toEqual({});
  });
  it('decoys of an unseen change follow the same rule, and looks do not die out', () => {
    const h = new Harness(2, { playingMs: 3_600_000, rng: seededRng(3), createNpcs: createWanderNpcs, map: fixtureMap({ npcCount: 14, colliders: [] }) }).play();
    h.put('human', 9, 7); h.human.aimYaw = 0;
    let natural = 0, changed = 0;
    for (let i = 0; i < 80; i++) {
      const c = h.put('cat0', -6, -5);
      c.cooldowns.clear();
      h.req('cat0', 'TRANSFORM', {});
      h.ms(TRANSFORM.DURATION_MS - 60);
      const before = [...h.match.catBodies()].map((b) => ({ b, skin: b.skin, x: b.move.x, z: b.move.z }));
      while (c.transform) h.tick(1);
      for (const o of before) if (o.b !== c && o.b.skin !== o.skin) {
        changed++;
        const best = before.filter((q) => q.b !== o.b && q.skin !== o.skin && !q.b.hidden).sort((q, r) => Math.hypot(q.x - o.x, q.z - o.z) - Math.hypot(r.x - o.x, r.z - o.z));
        // They have walked a little since, so one of the closest will do.
        if (best.slice(0, 2).some((q) => q.skin === o.b.skin)) natural++;
      }
    }
    expect(changed).toBeGreaterThan(100);
    expect(natural).toBeGreaterThan(80 * 1.7);
    expect(new Set(h.match.npcs.getEntities().map((b) => b.skin)).size).toBeGreaterThanOrEqual(6);
  });
  it('is refused when caught, hidden, or human', () => {
    const h = new Harness().play();
    h.parkNpcs();
    h.req('human', 'TRANSFORM', {});
    expect(h.last('human', 'ERROR')?.code).toBe('NOT_ALLOWED');
    const c = h.put('cat0', 0, 6); h.req('cat0', 'INTERACT_OBJECT', { objectId: 'box1' });
    expect(c.hidden).toBe(true);
    h.req('cat0', 'TRANSFORM', {});
    h.ms(1500);
    expect(c.transform).toBeNull();
    h.req('cat0', 'INTERACT_OBJECT', { objectId: 'box1' });
    h.put('human', 0, 4.8);
    swing(h, c.id);
    expect(c.caught).toBe(true);
    h.req('cat0', 'TRANSFORM', {});
    expect(c.transform).toBeNull();
  });
});

describe('mischief', () => {
  it('checks range, state and cooldown and pays with diminishing repeats', () => {
    const h = new Harness(2, { playingMs: 600_000 }).play();
    h.put('human', 9, 7); h.parkNpcs(9, -7);
    const c = h.put('cat0', 5, 0);
    h.req('cat0', 'INTERACT_OBJECT', { objectId: 'food1' });
    expect(h.last('cat0', 'ERROR')?.code).toBe('OUT_OF_RANGE');
    h.put('cat0', -8, -6);
    h.req('cat0', 'USE_SKILL', { skill: 'break_vase', objectId: 'food1' });
    expect(h.last('cat0', 'ERROR')?.message).toContain('這裡不能');
    h.req('cat0', 'INTERACT_OBJECT', { objectId: 'food1' });
    expect(c.score).toBe(SCORE.STEAL_FOOD);
    expect(h.match.objects.get('food1')?.state).toBe('disturbed');
    h.ms(1300);
    h.req('cat0', 'INTERACT_OBJECT', { objectId: 'food1' });
    expect(h.last('cat0', 'ERROR')?.code).toBe('ON_COOLDOWN');
    h.ms(6000);
    h.req('cat0', 'INTERACT_OBJECT', { objectId: 'food1' });
    expect(h.last('cat0', 'ERROR')?.message).toBe('這裡已經被吃光了');
    // Touching broken things is not the human's business.
    h.put('human', -8, -4.9);
    h.req('human', 'INTERACT_OBJECT', { objectId: 'food1' });
    expect(h.last('human', 'ERROR')?.code).toBe('NOT_ALLOWED');
    expect([h.human.score, h.human.action, h.match.objects.get('food1')?.state]).toEqual([0, 'none', 'disturbed']);
    h.put('human', 9, 7);
    h.ms(61_000);
    expect(h.match.objects.get('food1')?.state).toBe('intact');
    c.task = null; c.score = 0;
    h.req('cat0', 'INTERACT_OBJECT', { objectId: 'food1' });
    expect(c.score).toBe(SCORE.STEAL_FOOD * 0.6);
  });
  it('pays half for a prank the human is watching', () => {
    const h = new Harness().play();
    h.parkNpcs(9, -7);
    const c = h.put('cat0', -8, -6);
    h.put('human', -8, 0);
    h.human.aimYaw = Math.PI;
    h.req('cat0', 'INTERACT_OBJECT', { objectId: 'food1' });
    expect(c.score).toBe(SCORE.STEAL_FOOD * WITNESSED_FACTOR);
    expect(h.last('cat0', 'SCORE_UPDATED')?.reason).toContain('被人類看見');
    h.human.aimYaw = 0;
    const d = h.put('cat1', -5, -6);
    h.req('cat1', 'INTERACT_OBJECT', { objectId: 'food2' });
    expect(d.score).toBe(SCORE.STEAL_FOOD);
  });
  it('makes a caught cat lie low before the next prank', () => {
    const h = new Harness().play();
    h.parkNpcs();
    h.put('human', 0, 0); const c = h.put('cat0', 0, 1.2);
    swing(h, c.id);
    h.ms(RESPAWN.CAUGHT_MS);
    h.put('human', 9, 7); h.put('cat0', -8, -6);
    h.req('cat0', 'INTERACT_OBJECT', { objectId: 'food1' });
    expect(h.last('cat0', 'ERROR')?.code).toBe('ON_COOLDOWN');
    h.ms(RESPAWN.CALM_MS);
    h.put('cat0', -8, -6);
    h.req('cat0', 'INTERACT_OBJECT', { objectId: 'food1' });
    expect(h.match.objects.get('food1')?.state).toBe('disturbed');
  });
  it('does not allow pranks before the hunt', () => {
    const h = new Harness();
    h.match.setPhase('PREPARATION');
    h.put('cat0', -8, -6);
    h.req('cat0', 'INTERACT_OBJECT', { objectId: 'food1' });
    expect(h.match.objects.get('food1')?.state).toBe('intact');
  });
  it('hides in a box, one cat at a time, and the human can empty it', () => {
    const h = new Harness().play();
    const a = h.put('cat0', 0, 6), b = h.put('cat1', 0.3, 6);
    h.req('cat0', 'USE_SKILL', { skill: 'hide_box' });
    h.req('cat1', 'USE_SKILL', { skill: 'hide_box' });
    expect([a.hidden, b.hidden]).toEqual([true, false]);
    h.tick(10, () => h.move('cat0', { mx: 1 }));
    expect(a.move.x).toBe(0);
    expect(h.ents('human').some((e) => e[0] === a.id)).toBe(false);
    h.put('human', 0, 4.8);
    h.req('human', 'INTERACT_OBJECT', { objectId: 'box1' });
    expect(a.hidden).toBe(false);
    h.req('cat0', 'USE_SKILL', { skill: 'hide_box' });
    expect(h.last('cat0', 'ERROR')?.code).toBe('ON_COOLDOWN');
  });
  it('dash is faster but bounded, act_npc steers and ends on input, poses end on movement', () => {
    const h = new Harness().play();
    const c = h.put('cat0', -9, 1.5);
    h.req('cat0', 'USE_SKILL', { skill: 'dash' });
    let top = 0;
    h.tick(60, () => { h.move('cat0', { mx: 1, sprint: true }); top = Math.max(top, c.move.vx); });
    expect(top).toBeGreaterThan(BODY.cat.sprint * 1.3);
    expect(top).toBeLessThan(BODY.cat.sprint * 1.6);
    expect(c.move.vx).toBeLessThanOrEqual(BODY.cat.sprint + 0.01);

    h.put('cat0', -9, 1.5);
    h.req('cat0', 'USE_SKILL', { skill: 'act_npc' });
    h.ms(400);
    expect(c.move.x).toBeGreaterThan(-9);
    expect(h.self('cat0').locked).toBe(true);
    h.ms(300);
    h.move('cat0', { mz: 1 });
    h.tick(3);
    expect(h.self('cat0').locked).toBe(false);

    h.match.mimic('cat0', 'groom');
    h.tick(2);
    expect(c.action).toBe('groom');
    h.move('cat0', { mz: 1 });
    h.tick(1);
    expect(c.action).toBe('none');
  });
  it('a meow is answered by nearby NPCs', () => {
    const h = new Harness(2, { createNpcs: createWanderNpcs, map: fixtureMap({ npcCount: 20 }) }).play();
    const c = h.put('cat0', 0, 0);
    for (const b of h.match.npcs.getEntities()) { b.move.x = 1; b.move.z = 0; }
    h.tick(1);
    h.clear();
    h.req('cat0', 'USE_SKILL', { skill: 'meow' });
    h.ms(2500);
    const meows = h.of('human', 'WORLD_EVENT').filter((e) => e.e === 'noise' && e.kind === 'meow');
    expect(meows.length).toBeGreaterThan(2);
    expect(meows.some((e) => e.e === 'noise' && e.entityId !== c.id)).toBe(true);
  });
});

describe('catch', () => {
  it('catches, respawns with a new id and look, and protects for a while', () => {
    const h = new Harness().play();
    h.parkNpcs();
    h.put('human', 0, 0);
    const c = h.put('cat0', 0, 1.2);
    const { id, skin } = c;
    swing(h, id);
    expect(lastSwing(h)).toMatchObject({ result: 'hit', targetId: id });
    expect(h.last('human', 'PLAYER_CAUGHT')).toMatchObject({ entityId: id, name: 'name-cat0' });
    expect(h.human.score).toBe(SCORE.CATCH);
    h.tick(20, () => h.move('cat0', { mx: 1 }));
    expect(c.move.x).toBe(0);
    h.ms(RESPAWN.CAUGHT_MS);
    expect(c.id).not.toBe(id);
    expect(c.skin).not.toBe(skin);
    expect(Math.hypot(c.move.x, c.move.z)).toBeGreaterThanOrEqual(RESPAWN.MIN_HUMAN_DIST);
    expect(h.last('cat0', 'PLAYER_MOVED')?.reason).toBe('respawn');
    expect(h.last('cat1', 'PLAYER_RESPAWNED')?.allies?.cat0).toBe(c.id);
    // Invulnerable: looks like a miss.
    h.put('cat0', 0, 1.2);
    h.human.cooldowns.clear();
    swing(h, c.id);
    expect(lastSwing(h)?.e === 'catch_swing' && lastSwing(h)).toMatchObject({ result: 'miss' });
    expect(c.caught).toBe(false);
    h.ms(RESPAWN.INVULN_MS);
    h.put('cat0', 0, 1.2);
    h.human.cooldowns.clear();
    swing(h, c.id);
    expect(c.caught).toBe(true);
    expect(c.stats.timesCaught).toBe(2);
  });
  it.each([
    ['too far', { x: 0, y: 0, z: CATCH.RANGE + 0.3 }],
    ['behind', { x: 0, y: 0, z: -1.2 }],
    ['too high', { x: 0, y: 2, z: 1 }],
  ])('misses when %s', (_n, at) => {
    const h = new Harness().play();
    h.parkNpcs();
    h.put('human', 0, 0);
    const c = h.put('cat0', at.x, at.z);
    h.req('human', 'CATCH_ATTEMPT', { yaw: 0, targetId: c.id });
    h.ms(CATCH.WINDUP_MS + 40, () => { c.move.y = at.y; });
    expect(c.caught).toBe(false);
    expect(lastSwing(h)).toMatchObject({ result: 'miss' });
    expect(h.self('human').locked).toBe(true);
  });
  it('does not reach through a wall', () => {
    const h = new Harness().play();
    h.parkNpcs();
    h.put('human', 0, -3.5);
    const c = h.put('cat0', 0, -2.6);
    swing(h, c.id);
    expect(c.caught).toBe(false);
  });
  it('enforces the cooldown and role', () => {
    const h = new Harness().play();
    h.parkNpcs();
    h.put('human', 0, 0); h.put('cat0', 5, 0); h.put('cat1', 5, 1);
    swing(h);
    h.ms(CATCH.MISS_STUN_MS + 50);
    h.req('human', 'CATCH_ATTEMPT', { yaw: 0 });
    expect(h.last('human', 'ERROR')?.code).toBe('ON_COOLDOWN');
    // A miss costs far less waiting than a catch.
    h.ms(CATCH.MISS_COOLDOWN_MS - CATCH.MISS_STUN_MS);
    const swings = h.of('human', 'WORLD_EVENT').length;
    swing(h);
    expect(h.of('human', 'WORLD_EVENT').length).toBe(swings + 1);
    h.req('cat0', 'CATCH_ATTEMPT', { yaw: 0 });
    expect(h.last('cat0', 'ERROR')?.code).toBe('NOT_ALLOWED');
  });
  it('punishes catching an NPC and rewards the player who was next to it', () => {
    const h = new Harness().play();
    h.parkNpcs();
    h.put('human', 0, 0);
    const n = npc(h); n.move.x = 0; n.move.z = 1.2;
    const c = h.put('cat0', 1, 3);
    swing(h, n.id);
    expect(lastSwing(h)).toMatchObject({ result: 'npc', targetId: n.id });
    expect(h.self('human').cooldowns.catch).toBeCloseTo(h.now - 40 + CATCH.NPC_COOLDOWN_MS, -2);
    expect([h.human.score, c.score, c.stats.deceptions]).toEqual([0, SCORE.DECEIVE, 1]);
    const { x } = h.human.move;
    h.tick(20, () => h.move('human', { mx: 1 }));
    expect(h.human.move.x).toBe(x);
  });
  it('never respawns anyone inside an obstacle', () => {
    const map = fixtureMap({ colliders: Array.from({ length: 40 }, (_, i) => ({ x: -9 + (i % 8) * 2.4, y: 0.4, z: -6 + Math.floor(i / 8) * 3, hx: 0.6, hy: 0.4, hz: 0.6, rotY: i })) });
    const h = new Harness(2, { map }).play();
    for (let i = 0; i < 300; i++) {
      const p = findCatSpawn(h.match, []);
      expect(isFree(map, p.x, p.y, p.z, BODY.cat.radius, BODY.cat.height)).toBe(true);
    }
  });
});

describe('encounters and scoring', () => {
  it('rewards a near miss once per cooldown', () => {
    const h = new Harness().play();
    h.parkNpcs();
    h.put('human', 0, 0); const c = h.put('cat0', 0, -1.5);
    swing(h);
    h.human.cooldowns.clear(); h.ms(CATCH.MISS_STUN_MS + 40);
    swing(h);
    expect([c.stats.escapes, c.score]).toEqual([1, SCORE.ESCAPE]);
  });
  it('rewards breaking a chase', () => {
    const h = new Harness().play();
    h.parkNpcs();
    h.put('human', -9, 1.5); const c = h.put('cat0', -6.5, 1.5);
    h.tick(75, () => { h.move('human', { mx: 1, sprint: true }); h.move('cat0', { mx: 1, sprint: true }); });
    h.tick(5);
    expect(c.stats.escapes).toBe(0);
    h.tick(75, () => { h.move('cat0', { mx: 1, sprint: true }); h.move('human', { mx: -1 }); });
    expect(c.stats.escapes).toBe(1);
  });
  it('rewards a human strolling past a disguised cat', () => {
    const h = new Harness().play();
    h.parkNpcs();
    h.put('human', -6, 1.5); const c = h.put('cat0', 0, 2.5);
    h.match.mimic('cat0', 'sleep');
    h.tick(180, () => h.move('human', { mx: 1 }));
    expect([c.stats.deceptions, c.score]).toEqual([1, SCORE.DECEIVE]);
  });
  it('detect skills respect roles and limits, and the scan never pins one cat', () => {
    const h = new Harness().play();
    h.req('cat0', 'USE_SKILL', { skill: 'area_scan' });
    expect(h.last('cat0', 'ERROR')?.code).toBe('NOT_ALLOWED');
    for (let i = 0; i < 40; i++) {
      h.human.cooldowns.clear();
      h.req('human', 'USE_SKILL', { skill: 'area_scan' });
      const clue = h.last('human', 'CLUE');
      expect(clue?.markers).toHaveLength(4);
      for (const k of clue?.markers ?? []) {
        expect(k.objectId).toBeUndefined();
        for (const c of h.match.cats()) expect(Math.hypot(k.pos.x - c.move.x, k.pos.z - c.move.z)).toBeGreaterThan(1e-6);
        const inside = [...h.match.catBodies()].filter((b) => Math.hypot(b.move.x - k.pos.x, b.move.z - k.pos.z) <= k.radius).length;
        if (k.radius < 6) expect(inside).toBeGreaterThanOrEqual(2);
      }
    }
    h.req('human', 'USE_SKILL', { skill: 'area_scan' });
    expect(h.last('human', 'ERROR')?.code).toBe('ON_COOLDOWN');
  });
  it('fake_sleep lowers the chance to be scanned', () => {
    const hits = (sleeping: boolean, busy = false) => {
      const h = new Harness(1).play();
      h.parkNpcs();
      const c = h.put('cat0', 8, 6);
      if (sleeping) h.req('cat0', 'USE_SKILL', { skill: 'fake_sleep' });
      let n = 0;
      for (let i = 0; i < 300; i++) {
        if (busy) c.lastPrankAt = h.now;
        h.human.cooldowns.clear();
        h.req('human', 'USE_SKILL', { skill: 'area_scan' });
        if (h.last('human', 'CLUE')?.markers.some((k) => Math.hypot(k.pos.x - c.move.x, k.pos.z - c.move.z) < 2.3)) n++;
      }
      return n / 300;
    };
    const calm = hits(false);
    expect(calm).toBeGreaterThan(0.48);
    expect(hits(true)).toBeLessThan(0.35);
    // Fresh mischief stands out.
    expect(hits(false, true)).toBeGreaterThan(calm + 0.12);
  });
  it('doubles what is earned in the last minute, but not the survival bonus', () => {
    const h = new Harness(2, { playingMs: 360_000 }).play();
    h.parkNpcs();
    const c = h.player('cat0');
    const earn = () => { c.score = 0; award(h.match, c, 100, ''); return c.score; };
    h.ms(299_000);
    expect(earn()).toBe(100);
    h.ms(1500);
    expect(earn()).toBe(100 * FINAL_RUSH.FACTOR);
    h.match.paused = true; h.ms(5000); h.match.paused = false;
    c.score = 0; c.stats.timesCaught = 0;
    h.match.finish(true);
    expect(c.score).toBe(SCORE.SURVIVE);
  });
  it('pays the human for a quiet home, and mischief restarts the wait', () => {
    const h = new Harness().play();
    h.parkNpcs();
    h.put('human', 9, 7);
    const peace = () => h.of('human', 'SCORE_UPDATED').filter((s) => s.reason === '家裡很平靜').length;
    h.ms(PEACE.MS - 1000);
    expect(peace()).toBe(0);
    h.put('cat0', -8, -6);
    h.req('cat0', 'INTERACT_OBJECT', { objectId: 'food1' });
    h.ms(PEACE.MS - 1000);
    expect(peace()).toBe(0);
    h.ms(1100);
    expect(peace()).toBe(1);
    h.ms(PEACE.MS + 100);
    expect(peace()).toBe(2);
  });
  it('weights the human by room size and map', () => {
    for (const map of MAP_IDS) for (let n = 2; n < 8; n++) expect(humanScoreMultiplier(n + 1, map)).toBeGreaterThan(humanScoreMultiplier(n, map));
    expect(humanScoreMultiplier(5, 'pet_store')).toBeGreaterThan(humanScoreMultiplier(5, 'cat_cafe'));
    for (const map of MAP_IDS) for (let n = 0; n <= 8; n++) expect(String(humanScoreMultiplier(n, map)).length).toBeLessThanOrEqual(3);
  });
  it('gives cats rotating tasks, the human none, and survival points and scales the human score', () => {
    const h = new Harness(4).play();
    h.tick(2);
    expect([h.human.task, h.of('human', 'TASK_UPDATED').length]).toEqual([null, 0]);
    for (const id of ['cat0', 'cat3']) expect(h.last(id, 'TASK_UPDATED')?.task.done).toBe(false);
    const c = h.player('cat0');
    c.task = { id: 'meow-0', text: '', progress: 1, goal: 2, reward: 150, done: false };
    h.put('human', 0, 0); h.put('cat0', 0, 3);
    h.req('cat0', 'USE_SKILL', { skill: 'meow' });
    expect(c.score).toBe(150);
    h.ms(4200);
    expect(c.task).toMatchObject({ done: false });
    expect(c.task.id).not.toBe('meow-0');
    h.human.score = 400;
    h.player('cat1').stats.timesCaught = 1;
    const r = h.match.finish(true);
    expect(r.humanTeamScore).toBe(Math.round(400 * humanScoreMultiplier(4, 'living_room')));
    expect(r.players.find((p) => p.id === 'cat0')?.score).toBe(150 + SCORE.SURVIVE);
    expect(r.catTeamScore).toBe(r.players.filter((p) => p.role === 'cat').reduce((n, p) => n + p.score, 0));
    expect(r.mvpId).toBe('human');
    expect(buildResults([], 'living_room').winner).toBe('draw');
  });
});

describe('leaving', () => {
  it('keeps the cat of a gone player as an NPC and detects an unplayable match', () => {
    const h = new Harness(2, { createNpcs: createWanderNpcs }).play();
    const { id } = h.player('cat0');
    h.match.removePlayer('cat0');
    h.tick(2);
    expect(h.ents('human').some((e) => e[0] === id)).toBe(true);
    expect(h.match.unplayable).toBe(false);
    h.match.removePlayer('cat1');
    expect(h.match.unplayable).toBe(true);
  });
  it('moves a disconnected cat like an NPC', () => {
    const h = new Harness(2, { createNpcs: createWanderNpcs }).play();
    const c = h.put('cat0', -6, 0);
    h.match.setConnected('cat0', false);
    let moved = 0, last = c.move.x;
    h.ms(30_000, () => { moved += Math.abs(c.move.x - last); last = c.move.x; });
    expect(moved).toBeGreaterThan(0.5);
    h.match.setConnected('cat0', true);
    h.tick(2);
    expect(h.self('cat0').locked).toBe(false);
  });
});

it('config reads overrides and ignores nonsense', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const c = loadConfig({ PHASE_PLAYING_SECONDS: '2.5', PHASE_RESULTS_SECONDS: 'x' });
  expect([c.phaseMs.PLAYING, c.phaseMs.RESULTS]).toEqual([2500, 45_000]);
  warn.mockRestore();
  expect(statues).toBeDefined();
  expect(ACTION_IDS[0]).toBe('none');
});
