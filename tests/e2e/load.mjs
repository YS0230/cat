// Many busy rooms against one server process: tick time, event loop, bandwidth, memory, isolation.
//   tsx tests/e2e/load.mjs [rooms=10] [seconds=30] [people|computers|solo]
// people: nine connections per room. computers: one connection and eight computers. solo: the default practice match, one and four.
import assert from 'node:assert/strict';
import { Bot, inPhase, lobby, quantile, sleep, start } from './lib/bot.mjs';
import { MAPS } from './lib/route.mjs';
import { phases, startServer } from './lib/server.mjs';

const rooms = Number(process.argv[2] ?? 10), seconds = Number(process.argv[3] ?? 30), maps = Object.keys(MAPS), kind = process.argv[4] ?? 'people';
const [people, computers] = { people: [9, 0], computers: [1, 8], solo: [1, 4] }[kind], size = people + computers;
const server = await startServer({ env: phases(1, 3, seconds + 15, 5) });
try {
  await server.gc();
  const idle = await server.sample();
  const all = await Promise.all(Array.from({ length: rooms }, async (_, i) => {
    let bots;
    if (computers) {
      const b = await new Bot(`R${i}-P0`).open(server.port);
      await b.create(maps[i % 3], false, { role: i % 2 ? 'cat' : 'human', players: size, difficulty: 'hard' });
      await b.until('start', () => b.role);
      bots = [b];
    } else await start(bots = await lobby(server.port, 9, { map: maps[i % 3], tag: `R${i}-` }));
    for (const b of bots) if (b.role === 'cat') b.playCat(); else b.playHuman();
    await inPhase(bots, 'PLAYING');
    for (const b of bots) b.clear();
    return bots;
  }));
  const bots = all.flat();
  // Planning 90 first routes blocks this process for half a second; that is not the server's doing.
  await sleep(1500);
  for (const b of bots) b.clear();
  await server.sample();
  const before = await server.health();
  await sleep(seconds * 1000);
  const busy = await server.sample(), health = await server.health();
  assert.deepEqual([health.rooms, health.players, health.bots], [rooms, rooms * people, rooms * computers]);
  // The server reports averages since it started; the difference of two readings is the part under load.
  const tickAvgMs = +((health.tickAvgMs * health.uptime - before.tickAvgMs * before.uptime) / (health.uptime - before.uptime)).toFixed(2);

  all.forEach((room, i) => {
    const tag = `R${i}-`, map = MAPS[maps[i % 3]];
    for (const b of room) {
      assert.ok(b.room.players.length === size && (computers || b.room.players.every((p) => p.name.startsWith(tag))), 'only its own players');
      assert.ok([...b.events].filter((e) => e.t === 'PLAYER_CAUGHT').every((e) => b.room.players.some((p) => p.name === e.p.name)), 'only its own events');
      assert.ok(b.ents.size <= map.npcCount + size && b.snapshot.p === undefined, 'only its own bodies');
      assert.ok(b.closeCode === 0);
    }
  });
  const kb = (list) => +(list.reduce((n, b) => n + b.bytes, 0) / list.length / 1024 / seconds).toFixed(1), gaps = bots.flatMap((b) => b.snapGaps);
  const events = (t) => bots.reduce((n, b) => n + (b.counts[t] ?? 0), 0);
  const row = {
    kind, rooms, people: rooms * people, computers: rooms * computers, tickAvgMs, tickMaxMs: health.tickMaxMs, cpuPercent: busy.cpuPercent, loopP50: busy.loopP50, loopP99: busy.loopP99, loopMax: busy.loopMax,
    rssMB: busy.rssMB, heapMB: busy.heapMB, idleRssMB: idle.rssMB, gapP99: Math.round(quantile(gaps, 0.99)), gapMax: Math.round(Math.max(...gaps)),
    humanKBs: kb(bots.filter((b) => b.role === 'human')), catKBs: kb(bots.filter((b) => b.role === 'cat')), totalMbps: +((bots.reduce((n, b) => n + b.bytes, 0) * 8) / 1e6 / seconds).toFixed(1),
  };
  console.table([row]);
  console.log(`played: ${events('PLAYER_CAUGHT') / people | 0} catches, ${bots.reduce((n, b) => n + b.of('SCORE_UPDATED').length, 0)} score messages (some reach several players)`);

  // One room falls apart; the others keep their pace.
  const others = all.slice(1).flat();
  for (const b of others) b.clear();
  for (const b of all[0]) b.drop();
  await sleep(3000);
  if (others.length) assert.ok(quantile(others.flatMap((b) => b.snapGaps), 0.99) < 140, 'other rooms do not notice');
  assert.ok(row.tickAvgMs < 15 && row.gapP99 < 140, 'keeps 30 ticks and 15 snapshots per second');
  assert.equal(server.stderr, '');
  console.log(`LOAD OK ${kind}`);
} finally { await server.stop(); }
// Bots may still hold sockets.
process.exit();
