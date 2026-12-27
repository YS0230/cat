// Whole matches over the wire, 3 and 9 players on all maps at once (six rooms, one server):
// catch, respawn, transform, mischief, hide, detection, results, play again.
import assert from 'node:assert/strict';
import { inPhase, lobby, sleep, start } from './lib/bot.mjs';
import { MAPS, spotFor } from './lib/route.mjs';
import { phases, startServer } from './lib/server.mjs';

const server = await startServer({ env: phases(1, 2, 40, 12) });

async function play(map, n) {
  const at = `${map}/${n}`, bots = await lobby(server.port, n, { map, tag: `${map[0]}${n}` });
  const { human, cats } = await start(bots), [bait, hider, ...others] = cats;
  assert.equal(cats.length, n - 1, `${at}: one human`);
  assert.equal(human.allies, null, 'the human gets no list of player cats');
  assert.equal(Object.keys(bait.allies).length, n - 1);
  for (const b of bots) b.run();
  await inPhase(bots, 'PREPARATION');
  await sleep(300);
  assert.equal([...human.ents.values()].filter((e) => e.kind === 'cat').length, 0, 'no cats for the human before the hunt');
  await inPhase(bots, 'PLAYING');
  await human.until('cats in view', () => human.ents.size > MAPS[map].npcCount);
  for (const c of others) c.playCat();

  const mischief = (async () => {
    // Hide first: the box empties for the human, and the cat comes out again.
    const boxes = hider.usable((o) => o.kind === 'box').sort((a, b) => hider.dist(a.pos) - hider.dist(b.pos));
    for (const b of boxes) {
      await hider.go(spotFor(map, b));
      hider.send('USE_SKILL', { skill: 'hide_box', objectId: b.id });
      if (await hider.until('hidden', () => hider.me?.hidden, 1500).catch(() => false)) break;
    }
    assert.ok(hider.me.hidden, `${at}: hidden in a box`);
    await sleep(300);
    assert.ok(!human.ents.has(hider.self.entityId), `${at}: the human does not receive a hidden cat`);
    hider.send('USE_SKILL', { skill: 'hide_box' });
    await hider.until('out of the box', () => hider.me && !hider.me.hidden);
    // Then two different pranks, scored.
    for (let done = 0, tries = 0; done < 2 && tries < 5; tries++) {
      const next = () => hider.usable((o) => o.kind !== 'box' && (hider.self.cooldowns[o.skill] ?? 0) <= hider.snapshot.now).sort((a, b) => hider.dist(a.pos) - hider.dist(b.pos))[0];
      // The others may have left only pranks this cat has just used.
      const prank = await hider.until('something to prank', next, 11000), score = hider.self.score;
      await hider.go(spotFor(map, prank)).catch(() => {});
      hider.send('INTERACT_OBJECT', { objectId: prank.id });
      if (await hider.until('score', () => hider.self.score > score, 1500).catch(() => false)) done++;
    }
  })();

  const hunt = (async () => {
    // The bait changes its look, everyone sees it, then it walks up to the human and is caught.
    const old = bait.me.skin, first = bait.self.entityId;
    bait.send('TRANSFORM', {});
    const look = await bait.until('own new look', () => bait.me.skin !== old && bait.me.skin, 3000);
    await hider.until('new look seen by an ally', () => hider.ents.get(first)?.skin === look, 3000);
    await human.until('new look seen by the human', () => human.ents.get(first)?.skin === look, 3000);
    assert.equal(bait.self.entityId, first, 'a new look keeps the entity');
    // Open floor: the human waits where it can be reached.
    bait.think = () => { const h = [...bait.ents.values()].find((e) => e.kind === 'human'); if (h) bait.walkTo(h, 0.9); };
    human.think = () => { const e = human.ents.get(bait.self.entityId); if (e && human.dist(e) < 1.5 && !bait.of('PLAYER_CAUGHT').length) human.swing(e); };
    await human.until('catch', () => human.self.catches === 1, 25000);
    await bait.until('caught pose', () => bait.me?.action === 'caught' || bait.of('PLAYER_CAUGHT').length);
    bait.think = null; bait.halt(); human.think = null;
    await bait.until('respawn', () => bait.of('PLAYER_MOVED').some((p) => p.reason === 'respawn'), 5000);
    await bait.until('fresh entity', () => bait.self.entityId !== first && bait.me);
    const h = human.self.move;
    assert.ok(Math.hypot(bait.self.move.x - h.x, bait.self.move.z - h.z) >= 5.9, `${at}: respawns away from the human`);
    bait.playCat(); human.playHuman();
  })();
  await Promise.all([mischief, hunt]);
  hider.playCat();

  await inPhase(bots, 'RESULTS');
  await Promise.all(bots.map((b) => b.until('results', () => b.results)));
  const r = human.results;
  assert.equal(r.players.length, n);
  assert.deepEqual(bots.map((b) => b.results), bots.map(() => r), `${at}: everyone sees the same results`);
  assert.equal(r.catTeamScore, r.players.filter((p) => p.role === 'cat').reduce((a, p) => a + p.score, 0));
  const row = (b) => r.players.find((p) => p.id === b.id);
  assert.ok(row(human).catches >= 1 && row(bait).timesCaught >= 1 && row(hider).mischief >= 2, `${at}: statistics`);
  // Points awarded at the bell arrive with the next snapshot.
  for (const b of bots) await b.until(`${at}: score ${row(b).score} as in the results`, () => b.self.score === row(b).score, 1000);
  assert.equal(human.of('TASK_UPDATED').length, 0, 'the human has nothing to do but catch cats');
  // The hunter is told at most who was caught, never which entity a player is.
  assert.equal(human.of('PLAYER_RESPAWNED').filter((p) => Object.keys(p).length).length, 0);

  bots[0].send('PLAYER_ACTION', { kind: 'play_again' });
  await inPhase(bots, 'WAITING');
  for (const b of bots.slice(1)) b.send('READY', { ready: true });
  await bots[0].until('ready again', () => bots[0].room.players.filter((p) => p.ready).length === n - 1);
  const second = await start(bots);
  assert.equal(second.cats.length, n - 1);
  await inPhase(bots, 'PREPARATION');
  assert.ok(bots.every((b) => b.self?.score === 0), `${at}: scores start again`);
  for (const b of bots) b.drop();
  return { room: at, winner: r.winner, cats: r.catTeamScore, human: r.humanTeamScore, catches: row(human).catches, mischief: r.players.reduce((a, p) => a + p.mischief, 0) };
}

try {
  const rows = await Promise.all(Object.keys(MAPS).flatMap((m) => [play(m, 3), play(m, 9)]));
  console.table(rows);
  assert.equal(server.stderr, '');
  console.log('MATCH OK');
} finally { await server.stop(); }
// Bots may still hold sockets.
process.exit();
