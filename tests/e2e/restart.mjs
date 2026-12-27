// SIGTERM and crash in mid-match, then the same address comes back with an empty memory.
import assert from 'node:assert/strict';
import { Bot, inPhase, lobby, sleep, start } from './lib/bot.mjs';
import { phases, startServer } from './lib/server.mjs';

const env = phases(1, 1, 60, 5);
let server = await startServer({ env });
const { port } = server;
const playing = async () => {
  const bots = await lobby(port, 3);
  await start(bots);
  for (const b of bots) b.run();
  await inPhase(bots, 'PLAYING');
  return bots;
};
/** Every client loses its room, is told so, and can play again on the new process. */
const recover = async (bots) => {
  server = await startServer({ env, port });
  for (const b of bots) {
    b.stop();
    assert.equal(await b.resume(port).then(() => 'in', () => b.errors.at(-1)), 'SESSION_EXPIRED');
  }
  await bots[0].create();
  for (const b of bots.slice(1)) await b.join(bots[0].code);
  assert.equal(bots[0].room.players.length, 3);
};
try {
  let bots = await playing();
  const silent = await new Bot('silent').open(port);
  silent.ws.pause(); // never answers the close handshake, like a phone that went to sleep
  const t = Date.now();
  server.child.kill('SIGTERM');
  const end = await server.exited, ms = Date.now() - t;
  assert.deepEqual(end, { code: 0, signal: null });
  assert.ok(ms < 5000, `exit took ${ms} ms`);
  await sleep(50);
  for (const b of bots) assert.ok(b.errors.includes('SERVER_SHUTDOWN') && b.closeCode === 1012, `${b.name}: told about the restart, closed with 1012`);
  console.log(`ok   SIGTERM: everyone told, exit code 0 after ${ms} ms with one unresponsive client`);
  await recover(bots);
  console.log('ok   restart: old seats refused with SESSION_EXPIRED, new room on the same sockets');
  for (const b of bots) b.drop();
  bots = await playing();
  server.child.kill('SIGKILL');
  await server.exited; await sleep(50);
  for (const b of bots) assert.equal(b.closeCode, 1006);
  await recover(bots);
  console.log('ok   crash: same recovery without a goodbye');
  for (const b of bots) b.drop();
  console.log('RESTART OK');
} finally { await server.stop(); }
// Bots may still hold sockets.
process.exit();
