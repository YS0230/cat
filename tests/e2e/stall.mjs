// A link that freezes for seconds and then delivers everything at once, again and again (train, weak wifi).
// An honest player must be neither scolded nor disconnected for it.
import assert from 'node:assert/strict';
import { inPhase, lobby, sleep, start } from './lib/bot.mjs';
import { phases, startServer } from './lib/server.mjs';

const server = await startServer({ env: phases(1, 1, 120, 5) });
try {
  const bots = await lobby(server.port, 3);
  await start(bots);
  for (const b of bots) b.run();
  await inPhase(bots, 'PLAYING');
  const b = bots.find((x) => x.role === 'cat'), rows = [];
  b.clear();
  for (const ms of [2000, 4000, 6000, 5000, 5000, 5000, 5000, 5000]) {
    b.errors = [];
    b.ws._socket.cork(); await sleep(ms); b.ws._socket?.uncork();
    await sleep(1000);
    rows.push({ 'frozen ms': ms, errors: b.errors.join(), 'close code': b.closeCode });
    if (b.closeCode) break;
  }
  console.table(rows);
  assert.ok(rows.every((r) => !r.errors && !r['close code']), 'an honest player on a freezing link stays in the game');
  console.log('STALL OK');
} finally { await server.stop(); }
// Bots may still hold sockets.
process.exit();
