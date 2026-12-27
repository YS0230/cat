// Drops and reconnects in every phase for the human, the host and a cat; seat takeover; expired seats.
import assert from 'node:assert/strict';
import { Bot, inPhase, lobby, sleep, start } from './lib/bot.mjs';
import { phases, startServer } from './lib/server.mjs';

const server = await startServer({ env: { ...phases(4, 4, 12, 6), RECONNECT_GRACE_MS: '3500' } }), { port } = server;
const online = (b) => b.room.players.filter((p) => p.connected).length;
const single = (b, n, at) => {
  assert.equal(b.room.players.length, n, `${at}: ${n} seats`);
  assert.equal(new Set(b.room.players.map((p) => p.id)).size, n, `${at}: no duplicates`);
  assert.ok(b.room.players.filter((p) => p.isHost).length <= 1, `${at}: one host at most`);
};

/** The same person drops once in every phase and always gets the same seat, role and score back. */
async function everyPhase(who) {
  const bots = await lobby(port, 4, { tag: who }), watcher = () => bots.find((b) => b !== victim && b.role !== 'human');
  let victim = who === 'host' ? bots[0] : bots[1];
  const bounce = async (phase) => {
    if (phase !== 'WAITING') await victim.until('first snapshot', () => victim.self);
    const at = `${who} in ${phase}`, id = victim.id, role = victim.role, entity = victim.self?.entityId, score = victim.self?.score ?? 0;
    victim.drop();
    await sleep(phase === 'PLAYING' ? 1500 : 400);
    single(watcher(), 4, at);
    assert.equal(online(watcher()), 3, `${at}: shown as offline`);
    await victim.resume(port);
    assert.equal(victim.id, id, `${at}: same seat`);
    assert.equal(victim.phase, phase, `${at}: same phase`);
    if (phase !== 'WAITING') {
      await victim.until(`${at}: snapshot`, () => victim.self && victim.role);
      assert.equal(victim.role, role, `${at}: same role`);
      if (phase !== 'RESULTS') assert.equal(victim.self.entityId, entity, `${at}: same body`);
      assert.ok(victim.self.score >= score, `${at}: keeps the score`);
      const cats = [...watcher().ents.values()].filter((e) => e.kind === 'cat').length, humans = watcher().ents.size - cats;
      assert.deepEqual([humans, cats], [1, 15], `${at}: every body exists once`);
    }
    if (phase === 'RESULTS') await victim.until('results', () => victim.results);
    victim.run();
    await sleep(100);
    single(watcher(), 4, `${at}, back`);
    assert.equal(online(watcher()), 4, `${at}: online again`);
  };
  await bounce('WAITING');
  // A drop costs the ready mark, and the host's seat passes on.
  for (const b of bots) if (!b.room.players.find((p) => p.id === b.id).isHost) b.send('READY', { ready: true });
  await sleep(200);
  const host = bots.find((b) => b.room.players.find((p) => p.id === b.id).isHost);
  assert.equal(host === bots[0], who !== 'host', 'host role moved exactly when the host dropped');
  await start([host, ...bots.filter((b) => b !== host)]);
  for (const b of bots) b.run();
  if (who === 'human') victim = bots.find((b) => b.role === 'human');
  if (who === 'cat') victim = bots.find((b) => b.role === 'cat');
  if (who === 'host') victim = host;
  for (const phase of ['COUNTDOWN', 'PREPARATION', 'PLAYING', 'RESULTS']) { await inPhase(bots, phase); await bounce(phase); }
  await inPhase(bots, 'WAITING');
  single(bots[0], 4, 'after the match');
  for (const b of bots) b.drop();
  return `${who}: five phases`;
}

async function takeover() {
  const bots = await lobby(port, 3, { tag: 'T' });
  await start(bots);
  const b = bots[1], old = b.ws, second = Object.assign(new Bot('copy'), { token: b.token, code: b.code });
  await second.resume(port);
  await b.until('old socket told to stop', () => b.closeCode === 4001);
  assert.equal(second.id, b.id);
  single(bots[0], 3, 'takeover');
  assert.equal(old.readyState, 3);
  // Several sockets racing for one seat leave exactly one winner.
  const racers = await Promise.all(Array.from({ length: 5 }, () => new Bot('racer').open(port)));
  for (const r of racers) r.send('JOIN_ROOM', { code: b.code, token: b.token, name: 'r', skin: 'gray' });
  await sleep(600);
  assert.equal(racers.filter((r) => r.closeCode === 0 && r.room).length, 1, 'one winner');
  single(bots[0], 3, 'race');
  for (const x of [...bots, ...racers]) x.drop();
  return 'takeover and race for one seat';
}

/** Nobody comes back: the seat ends, a lost cat lives on as an NPC, and a lost human ends the round. */
async function expiry() {
  const bots = await lobby(port, 4, { tag: 'X' }), { human, cats } = await start(bots), [gone, stay] = cats;
  for (const b of bots) b.run();
  await inPhase(bots, 'PLAYING');
  gone.drop();
  await sleep(4200);
  assert.equal(stay.room.players.length, 3, 'expired seat is removed');
  assert.equal([...stay.ents.values()].filter((e) => e.kind === 'cat').length, 15, 'its cat stays');
  const late = await gone.resume(port).then(() => 'in', () => gone.errors.at(-1));
  assert.equal(late, 'SESSION_EXPIRED');
  const t = Date.now();
  human.drop();
  await stay.until('early end', () => stay.phase === 'RESULTS', 5000);
  assert.ok(Date.now() - t > 3000, 'only after the grace period');
  assert.ok(stay.results, 'with results');
  for (const b of bots) b.drop();
  return 'expired seats';
}

/** All drop at once and come back, as after a router restart. */
async function everyone() {
  const bots = await lobby(port, 9, { tag: 'A' });
  await start(bots);
  for (const b of bots) b.run();
  await inPhase(bots, 'PLAYING');
  for (const b of bots) b.drop();
  await sleep(1000);
  await Promise.all(bots.map((b) => b.resume(port)));
  await Promise.all(bots.map((b) => b.until('snapshot', () => b.self)));
  single(bots[0], 9, 'all back');
  assert.equal(online(bots.find((b) => b.role === 'cat')), 9);
  for (const b of bots) b.drop();
  return 'nine players at once';
}

try {
  for (const r of await Promise.all([everyPhase('human'), everyPhase('host'), everyPhase('cat'), takeover(), expiry(), everyone()])) console.log('ok  ', r);
  assert.equal(server.stderr, '');
  console.log('RECONNECT OK');
} finally { await server.stop(); }
// Bots may still hold sockets.
process.exit();
