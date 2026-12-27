import { describe, expect, it } from 'vitest';
import { NET, RESPAWN, TEAM_SCORE_BEAT_MS } from '@shared/constants/index.ts';
import type { ServerPayloads } from '@shared/protocols/index.ts';
import { ACTION_IDS } from '@shared/types/index.ts';
import { createWanderNpcs } from '../../server/src/game/npcStub.ts';
import { Harness, fixtureMap, seededRng } from './fixture.ts';

/** Cats, of either kind, that were inside a box when the hunt began: they are first seen when they climb out. */
const boxedAtStart = new Set<number>();

/** A busy match with scripted players; afterwards everything the human received is examined. */
function busyMatch(): Harness {
  const h = new Harness(4, { rng: seededRng(20), createNpcs: createWanderNpcs, map: fixtureMap({ npcCount: 14 }) });
  h.tick(30);
  h.match.setPhase('PREPARATION');
  h.req('cat0', 'TRANSFORM', {});
  h.req('cat1', 'USE_SKILL', { skill: 'meow' });
  h.ms(3000);
  h.match.setPhase('PLAYING');
  for (const b of h.match.catBodies()) if (b.hidden) boxedAtStart.add(b.id);
  h.tick(1);
  const objects = [...h.match.objects.values()];
  for (let round = 0; round < 60; round++) {
    const cat = `cat${round % 4}`;
    const c = h.player(cat);
    const o = objects[round % objects.length];
    if (o && !c.caught && !c.hidden) { c.move.x = o.def.pos.x; c.move.z = o.def.pos.z; h.req(cat, 'INTERACT_OBJECT', { objectId: o.def.id }); }
    if (round % 5 === 0) h.req(cat, 'TRANSFORM', {});
    if (round % 7 === 0) h.req(cat, 'USE_SKILL', { skill: 'fake_sleep' });
    if (round % 9 === 0) h.match.setConnected(cat, false);
    if (round % 6 === 0) h.req('human', 'USE_SKILL', { skill: 'area_scan' });
    if (round % 8 === 0 && !c.caught && !c.hidden) {
      const { x, z } = c.move;
      h.human.move.x = x; h.human.move.z = z - 1;
      h.human.cooldowns.clear(); h.human.lockUntil = 0;
      h.req('human', 'CATCH_ATTEMPT', { yaw: 0, targetId: c.id });
    }
    h.ms(1200, () => { for (let i = 0; i < 4; i++) h.move(`cat${i}`, { mx: Math.sin(round + i), mz: Math.cos(round + i) }); });
    h.match.setConnected(cat, true);
  }
  return h;
}

describe('information hiding', () => {
  const h = busyMatch();
  const toHuman = h.sent.filter((s) => s.to === 'human');
  const catIds = ['cat0', 'cat1', 'cat2', 'cat3'];

  it('covered something', () => {
    expect(h.of('human', 'PLAYER_CAUGHT').length).toBeGreaterThan(2);
    expect(h.of('cat0', 'PLAYER_TRANSFORMED').length).toBeGreaterThan(2);
    expect(h.of('human', 'GAME_STATE').length).toBeGreaterThan(500);
    expect(h.of('human', 'PAW_PRINTS').length).toBeGreaterThan(5);
    expect(h.of('human', 'WORLD_EVENT').some((e) => e.e === 'witness')).toBe(true);
  });
  it('never sends the human a cat player id, name or allies, except the name on a catch', () => {
    for (const s of toHuman) {
      const json = JSON.stringify(s.p);
      expect(json).not.toContain('allies');
      if (s.t === 'PLAYER_CAUGHT') continue;
      // The cats' scores come by seat, on a beat, without any reason or entity.
      if (s.t === 'SCORE_UPDATED' && (s.p as ServerPayloads['SCORE_UPDATED']).playerId !== 'human') { expect(s.p).toEqual({ playerId: expect.any(String), score: expect.any(Number), delta: 0, reason: '' }); expect(s.at % TEAM_SCORE_BEAT_MS).toBeLessThan(34); continue; }
      for (const id of catIds) expect(s.t === 'SCORE_UPDATED' && json.includes(`抓到 name-${id}`) ? '' : json).not.toContain(id);
    }
    const start = new Harness(2);
    start.match.sendStart(start.human);
    expect(Object.keys(start.last('human', 'GAME_STARTED') ?? {}).sort()).toEqual(['entityId', 'map', 'objects', 'role']);
    start.match.sendStart(start.player('cat0'));
    expect(start.last('cat0', 'GAME_STARTED')?.allies).toBeDefined();
  });
  it('sends the human nothing about cats before the hunt', () => {
    const early = toHuman.filter((s) => s.at < 1_000_000 + 1000 + 3000 - 50);
    for (const s of early) {
      expect(s.t).toBe('GAME_STATE');
      expect((s.p as ServerPayloads['GAME_STATE']).ents).toHaveLength(1);
    }
  });
  it('orders snapshots by random id and shows no invulnerable, hidden or respawning cats', () => {
    for (const { ents } of h.of('human', 'GAME_STATE')) {
      const ids = ents.map((e) => e[0]);
      expect(ids).toEqual([...ids].sort((a, b) => a - b));
      for (const e of ents) {
        expect(e).toHaveLength(9);
        expect(e[8] & (4 | 8)).toBe(0);
        expect(ACTION_IDS[e[7]]).not.toBe('respawn');
        for (const v of e) expect(Math.abs(v * 100 - Math.round(v * 100))).toBeLessThan(1e-6);
      }
    }
  });
  it('never tells the human the skills that only disguise', () => {
    for (const e of h.of('human', 'WORLD_EVENT')) if (e.e === 'skill') expect(['fake_sleep', 'act_npc', 'meow', 'hide_box']).not.toContain(e.skill);
    for (const p of h.of('human', 'PLAYER_RESPAWNED')) expect(p).toEqual({});
  });
  it('clues name places, never a cat', () => {
    for (const { prints } of h.of('human', 'PAW_PRINTS')) for (const p of prints) {
      expect(p).toHaveLength(6);
      expect([0, 1]).toContain(p[4]);
    }
    for (const p of h.of('human', 'PAW_PRINTS')) expect(Object.keys(p)).toEqual(['prints']);
    const places = new Set([...h.match.objects.values()].map((o) => JSON.stringify(o.def.pos)));
    for (const e of h.of('human', 'WORLD_EVENT')) if (e.e === 'witness') { expect(Object.keys(e).sort()).toEqual(['e', 'pos']); expect(places).toContain(JSON.stringify(e.pos)); }
    for (const c of catIds) expect(h.of(c, 'WORLD_EVENT').some((e) => e.e === 'witness')).toBe(false);
    expect(h.of('human', 'TASK_UPDATED')).toEqual([]);
    for (const { self } of h.of('human', 'GAME_STATE')) { expect(self.task).toBeNull(); expect(self).not.toHaveProperty('pawsDirtyUntil'); }
  });
  it('a player never gets a new id alone', () => {
    let known: Set<number> | null = null;
    let respawns = 0;
    const seen = new Set<number>();
    for (const { ents } of h.of('human', 'GAME_STATE')) {
      const cats = ents.filter((e) => e[1] === 1).map((e) => e[0]);
      if (!cats.length) continue;
      if (known) {
        const fresh = cats.filter((id) => !seen.has(id) && !boxedAtStart.has(id));
        if (fresh.length) { respawns++; expect(fresh.length).toBeGreaterThanOrEqual(2); }
      }
      known = new Set(cats);
      for (const id of cats) seen.add(id);
    }
    expect(respawns).toBeGreaterThan(2);
  });
  it('a skin never changes alone unless the human could see it', () => {
    const shown = h.sent.filter((s) => s.to === 'human' && s.t === 'PLAYER_TRANSFORMED').map((s) => s.at);
    const last = new Map<number, number>();
    let unseen = 0;
    for (const s of h.sent) {
      if (s.to !== 'human' || s.t !== 'GAME_STATE') continue;
      const changed = (s.p as ServerPayloads['GAME_STATE']).ents.filter((e) => e[1] === 1 && last.has(e[0]) && last.get(e[0]) !== e[2]);
      for (const e of (s.p as ServerPayloads['GAME_STATE']).ents) last.set(e[0], e[2]);
      if (!changed.length || shown.some((at) => Math.abs(at - s.at) < 80)) continue;
      unseen++;
      expect(changed.length).toBeGreaterThanOrEqual(2);
    }
    expect(unseen).toBeGreaterThan(0);
  });
  it('allocates ids and start positions without a pattern', () => {
    // Rank of a player's id among all cats, over many matches: must average to the middle.
    let rank = 0, n = 0;
    for (let i = 0; i < 300; i++) {
      const g = new Harness(2);
      const ids = [...g.match.catBodies()].map((b) => b.id).sort((a, b) => a - b);
      for (const c of g.match.cats()) { rank += ids.indexOf(c.id) / (ids.length - 1); n++; }
    }
    expect(rank / n).toBeGreaterThan(0.44);
    expect(rank / n).toBeLessThan(0.56);
  });
  it('NPC motion stalls like jittery players do', () => {
    const g = new Harness(2, { rng: seededRng(1), createNpcs: createWanderNpcs, map: fixtureMap({ npcCount: 14, colliders: [] }) }).play();
    const last = new Map<number, number>();
    const stalls = { player: 0, npc: 0 }, moving = { player: 0, npc: 0 };
    let t = 0;
    g.tick(NET.TICK_HZ * 60, () => {
      t++;
      // Every fifth packet is one tick late and arrives with the next.
      const late = t % 5;
      for (const id of ['cat0', 'cat1']) {
        const dir = { mx: Math.sin(t / 60), mz: Math.cos(t / 60) };
        if (late === 1) g.move(id, dir, 2); else if (late !== 0) g.move(id, dir);
      }
      for (const b of g.match.catBodies()) {
        const x = b.move.x + b.move.z * 100, key = b.id;
        const kind = g.match.playerOf(b) ? 'player' : 'npc';
        if (last.has(key) && Math.hypot(b.move.vx, b.move.vz) > 0.8 && t > 900) { moving[kind]++; if (last.get(key) === x) stalls[kind]++; }
        last.set(key, x);
      }
    });
    const player = stalls.player / moving.player, npc = stalls.npc / moving.npc;
    expect(player).toBeGreaterThan(0.1);
    expect(Math.abs(player - npc)).toBeLessThan(0.08);
  });
  it('decoys are as untouchable as the respawned player', () => {
    const g = new Harness(2).play();
    const c = g.put('cat0', 0, 1.2); g.put('human', 0, 0);
    for (const b of g.match.npcs.getEntities()) { b.move.x = -8; b.move.z = -5; }
    const before = new Set(g.match.npcs.getEntities().map((b) => b.id));
    g.req('human', 'CATCH_ATTEMPT', { yaw: 0, targetId: c.id });
    g.ms(RESPAWN.CAUGHT_MS + 400);
    const fresh = g.match.npcs.getEntities().filter((b) => !before.has(b.id));
    expect(fresh).toHaveLength(2);
    for (const b of fresh) expect(b.invulnUntil).toBe(c.invulnUntil);
  });
});
