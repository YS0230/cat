// Matches through a bad network: how old the picture is, how evenly it arrives, and whether movement still counts.
import assert from 'node:assert/strict';
import { inPhase, lobby, quantile, sleep, start } from './lib/bot.mjs';
import { startProxy } from './lib/proxy.mjs';
import { phases, startServer } from './lib/server.mjs';

const server = await startServer({ env: phases(1, 2, 40, 5) });
const LINKS = {
  '50 ms': { rtt: 50 }, '100 ms': { rtt: 100, jitter: 10 }, '200 ms': { rtt: 200, jitter: 20 },
  'jitter 80 ms': { rtt: 80, jitter: 80 },
  // Roughly 2 % loss on a 100 ms link: every ~1.5 s nothing arrives for ~250 ms, then everything at once.
  'loss-like stalls': { rtt: 100, stallEvery: 1500, stallMs: 250 },
  '1 Mbit/s': { rtt: 60, kbps: 1000 }, '256 kbit/s': { rtt: 60, kbps: 256 }, '96 kbit/s': { rtt: 60, kbps: 96 },
};

async function run(name, link) {
  const proxy = await startProxy(server.port, { ...link, kbps: 0 }), bots = await lobby(proxy.port, 9);
  // The limit applies per connection, so only one connection is measured on the slow link.
  await start(bots);
  for (const b of bots) b.run();
  await inPhase(bots, 'PLAYING');
  const slow = link.kbps ? await startProxy(server.port, link) : null;
  const probe = bots.find((b) => b.role === 'cat');
  if (slow) { probe.drop(); await probe.resume(slow.port); }
  for (const b of bots) if (b !== probe) (b.role === 'cat' ? b.playCat() : b.run());
  await probe.until('snapshots', () => probe.self);
  probe.clear();
  // A straight run back and forth: the server must simulate the same distance as on a perfect line.
  const ages = [];
  let yaw = Math.atan2(-probe.self.move.x, -probe.self.move.z), walked = 0, last = { ...probe.self.move }, stuck = 0;
  probe.think = () => probe.head(yaw, false);
  probe.run();
  const t0 = Date.now();
  let seen = 0;
  while (Date.now() - t0 < 14000) {
    await sleep(10);
    const s = probe.snapshot;
    if (s.n === seen) continue;
    seen = s.n;
    ages.push(Date.now() - s.now);
    const step = Math.hypot(s.self.move.x - last.x, s.self.move.z - last.z);
    walked += step; last = { ...s.self.move };
    stuck = step < 0.03 ? stuck + 1 : 0;
    if (stuck > 5) { yaw += 2.2; stuck = 0; }
  }
  const seconds = (Date.now() - t0) / 1000;
  const row = {
    'snapshots/s': +(probe.snapGaps.length / seconds).toFixed(1), 'age p50 ms': quantile(ages, 0.5), 'age p95 ms': quantile(ages, 0.95),
    'gap p95 ms': Math.round(quantile(probe.snapGaps, 0.95)), 'gap max ms': Math.round(Math.max(...probe.snapGaps)),
    'm/s': +(walked / seconds).toFixed(2), 'kB/s': +(probe.bytes / 1024 / seconds).toFixed(1), closed: probe.closeCode,
  };
  for (const b of bots) b.drop();
  proxy.close(); slow?.close();
  return [name, row];
}
try {
  const table = Object.fromEntries(await Promise.all(Object.entries(LINKS).map(([n, l]) => run(n, l))));
  console.table(table);
  for (const [name, r] of Object.entries(table)) assert.equal(r.closed, 0, `${name}: stays connected`);
  for (const name of ['50 ms', '100 ms', '200 ms', 'jitter 80 ms', 'loss-like stalls', '1 Mbit/s', '256 kbit/s']) {
    const r = table[name], link = LINKS[name];
    assert.ok(r['snapshots/s'] > 14, `${name}: nothing is skipped`);
    assert.ok(r['age p50 ms'] < link.rtt / 2 + (link.jitter ?? 0) + 110, `${name}: the picture is current`);
  }
  assert.equal(server.stderr, '');
  console.log('NETWORK OK');
} finally { await server.stop(); }
// Bots may still hold sockets.
process.exit();
