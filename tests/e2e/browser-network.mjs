// What players see through bad networks: three browsers, each on its own link. Prediction, smoothness,
// then a lost connection and a server restart with the messages on screen.
import assert from 'node:assert/strict';
import { createRoom, inMatch, joinRoom, launch, openPage, phase, problems, sleep, store, until } from './lib/browser.mjs';
import { startProxy } from './lib/proxy.mjs';
import { phases, startServer } from './lib/server.mjs';

const env = phases(2, 2, 60, 5);
let server = await startServer({ env });
const LINKS = { '100 ms': { rtt: 100, jitter: 10 }, '200 ms': { rtt: 200, jitter: 20 }, 'stalls 100 ms': { rtt: 100, stallEvery: 1500, stallMs: 250 } };
const names = Object.keys(LINKS), proxies = await Promise.all(names.map((n) => startProxy(server.port, LINKS[n]))), browser = await launch();

/** Every rendered frame of one body, or of the own one. */
const record = (page, id, ms) => page.evaluate(({ id, ms }) => new Promise((done) => {
  const out = [], end = performance.now() + ms;
  const tick = (t) => { const e = id === null ? window.__cat.self()?.shown : window.__cat.entities().find((x) => x.id === id); if (e) out.push([t, e.x, e.z]); if (t < end) requestAnimationFrame(tick); else done(out); };
  requestAnimationFrame(tick);
}), { id, ms });
function motion(path) {
  let back = 0, max = 0, length = 0;
  for (let i = 2; i < path.length; i++) {
    const [p, a, b] = [path[i - 2], path[i - 1], path[i]], dx = b[1] - a[1], dz = b[2] - a[2], d = Math.hypot(dx, dz);
    if (dx * (a[1] - p[1]) + dz * (a[2] - p[2]) < -1e-6) back++;
    length += d; if (b[0] > a[0]) max = Math.max(max, (d / (b[0] - a[0])) * 1000);
  }
  return { metres: +length.toFixed(1), 'top m/s': +max.toFixed(1), 'steps back': back };
}
try {
  const pages = await Promise.all(names.map((n, i) => openPage(browser, `http://127.0.0.1:${proxies[i].port}`, n))), code = await createRoom(pages[0], 'living_room');
  for (const p of pages.slice(1)) await joinRoom(p, code);
  await until(pages[0], 'start unlocked', () => !document.querySelector('[data-testid=start]').disabled);
  await pages[0].getByTestId('start').click();
  await Promise.all(pages.map(inMatch)); await Promise.all(pages.map((p) => phase(p, 'PLAYING')));
  await sleep(500);
  const roles = await Promise.all(pages.map((p) => store(p, 'role')));
  const table = {};
  for (const [i, page] of pages.entries()) {
    const id = await page.evaluate(() => window.__cat.self().entityId), watcher = pages[(i + 1) % 3], at = await page.evaluate(() => window.__cat.self().state);
    const before = await page.evaluate(() => window.__cat.self().corrections);
    await page.evaluate((y) => { let t = 0; window.__cat.look(y, 0.3); const iv = setInterval(() => window.__cat.look(y + Math.sin(t += 0.12) * 0.8, 0.3), 50); setTimeout(() => clearInterval(iv), 5000); }, Math.atan2(-at.x, -at.z));
    await page.keyboard.down('KeyW');
    const [own, seen] = await Promise.all([record(page, null, 5000), record(watcher, id, 5200)]);
    await page.keyboard.up('KeyW');
    const s = await page.evaluate(() => { const x = window.__cat.self(); return { corrections: x.corrections, error: +x.lastError.toFixed(3), ...window.__cat.stats() }; });
    const o = motion(own), v = motion(seen);
    table[names[i]] = { role: roles[i], rtt: Math.round(s.rtt), 'interp ms': Math.round(s.interpDelay), corrections: s.corrections - before, 'own m': o.metres, 'own back': o['steps back'], 'own top': o['top m/s'], 'seen m': v.metres, 'seen back': v['steps back'], 'seen top': v['top m/s'] };
  }
  console.table(table);
  for (const [n, r] of Object.entries(table)) assert.ok(r['own back'] <= 2 && r['seen back'] <= 2 && r['own top'] < 8 && r['own m'] > 1, `${n}: smooth`);

  /* the link dies silently, then a hard drop */
  const [page] = pages, seat = await page.evaluate(() => window.__cat.self().entityId);
  proxies[0].drop(); proxies[0].link.blackhole = true;
  await page.getByTestId('offline').waitFor({ timeout: 6000 });
  proxies[0].link.blackhole = false; proxies[0].drop();
  await until(page, 'back in the same body', (id) => window.__cat.store().net === 'open' && window.__cat.self()?.entityId === id, seat, 20000);
  await page.getByTestId('offline').waitFor({ state: 'detached' });
  assert.equal(await page.evaluate(() => window.__cat.store().room.players.length), 3);
  console.log('ok   dropped link: overlay shown, same body afterwards, no duplicate player');
  await page.reload();
  await inMatch(page);
  assert.equal(await page.evaluate(() => window.__cat.self().entityId), seat);
  console.log('ok   page reload: same body');

  const { port } = server;
  problems.length = 0;
  await server.stop();
  await Promise.all(pages.map((p) => p.getByTestId('offline').filter({ hasText: '伺服器正在重新啟動' }).waitFor({ timeout: 6000 })));
  server = await startServer({ env, port });
  await Promise.all(pages.map((p) => p.getByTestId('room-lost').waitFor({ timeout: 30000 })));
  for (const p of pages) await p.getByTestId('room-lost-ok').click();
  const again = await createRoom(pages[0], 'pet_store');
  for (const p of pages.slice(1)) await joinRoom(p, again);
  await until(pages[0], 'new room', () => window.__cat.store().room?.players.length === 3);
  // Refused sockets while the server was away are logged by the browser itself.
  assert.deepEqual(problems.filter((p) => !/WebSocket connection|ERR_/.test(p)), []);
  console.log('ok   server restart: everyone is told, and the three meet in a new room without reloading');
  console.log('BROWSER NETWORK OK');
} finally { await browser.close(); for (const p of proxies) p.close(); await server.stop(); }
// Proxy timers may still run.
process.exit();
