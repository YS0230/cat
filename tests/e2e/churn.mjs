// Rooms are created, played and abandoned in every way for a while; memory must come back to its baseline.
//   tsx tests/e2e/churn.mjs [seconds=45]
import assert from 'node:assert/strict';
import { Bot, inPhase, lobby, sleep, start } from './lib/bot.mjs';
import { MAPS } from './lib/route.mjs';
import { phases, startServer } from './lib/server.mjs';

const seconds = Number(process.argv[2] ?? 45), maps = Object.keys(MAPS);
const server = await startServer({ env: { ...phases(0.3, 0.3, 1.5, 0.5), ROOM_EMPTY_TTL_MS: '300', RECONNECT_GRACE_MS: '700' } });
const count = { rooms: 0, solo: 0, matches: 0, sockets: 0 };

/** One person against computers, given up in the middle or played to the end. Computers must not keep the room. */
async function solo(i) {
  const b = await new Bot(`S${i}`).open(server.port);
  await b.create(maps[i % 3], false, { role: ['cat', 'human', 'random'][i % 3], players: 3 + (i % 7), difficulty: ['easy', 'normal', 'hard'][i % 3] });
  count.rooms++; count.solo++; count.sockets++;
  await b.until('role', () => b.role);
  if (b.role === 'cat') b.playCat(); else b.playHuman();
  if (i % 4 === 0) { await inPhase([b], 'RESULTS'); await inPhase([b], 'WAITING'); count.matches++; }
  else if (i % 4 === 1) await inPhase([b], 'PLAYING');
  b.stop();
  if (i % 2) { b.send('LEAVE_ROOM', {}); b.ws.close(); } else b.drop();
}
async function cycle(i) {
  if (i % 3 === 2) return solo(i);
  const n = 3 + (i % 7), bots = await lobby(server.port, n, { map: maps[i % 3], isPublic: i % 2 === 0, computers: i % 5 === 0 ? 9 - n : 0 });
  count.rooms++; count.sockets += n;
  await start(bots);
  for (const b of bots) if (b.role === 'cat') b.playCat(); else b.playHuman();
  if (i % 4 === 0) { await inPhase(bots, 'RESULTS'); await inPhase(bots, 'WAITING'); count.matches++; }
  else await inPhase(bots, 'PLAYING');
  if (i % 4 === 1) { bots[1].drop(); await bots[1].resume(server.port); count.sockets++; }
  // Leave politely, or vanish.
  for (const b of bots) { b.stop(); if (i % 3 === 0) { b.send('LEAVE_ROOM', {}); b.ws.close(); } else b.drop(); }
}
/** Empty server, collected garbage. */
async function settled() {
  for (let i = 0; i < 100 && (await server.health()).rooms > 0; i++) await sleep(200);
  const { rooms, players, bots } = await server.health();
  assert.deepEqual([rooms, players, bots], [0, 0, 0], 'all rooms are gone, with their computers');
  await server.gc(); await sleep(200); await server.gc();
  return server.sample();
}
try {
  // The first rounds fill caches that stay for good: navigation graphs, compiled code.
  await Promise.all(Array.from({ length: 12 }, (_, i) => cycle(i)));
  const samples = [await settled()], t0 = Date.now();
  let i = 0;
  for (let part = 1; part <= 3; part++) {
    await Promise.all(Array.from({ length: 12 }, async () => { while (Date.now() - t0 < (seconds * 1000 * part) / 3) await cycle(i++); }));
    samples.push(await settled());
  }
  console.table(samples.map(({ rssMB, heapMB }) => ({ rssMB, heapMB })));
  console.log(count);
  const growth = samples[3].heapMB - samples[0].heapMB;
  assert.ok(growth < 3, `heap grew by ${growth.toFixed(1)} MB over ${count.rooms} rooms`);
  assert.equal(server.stderr, '');
  const b = await new Bot('last').open(server.port);
  await b.create();
  console.log('CHURN OK');
} finally { await server.stop(); }
// Bots may still hold sockets.
process.exit();
