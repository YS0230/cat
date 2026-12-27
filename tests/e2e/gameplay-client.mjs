// Gameplay client in one real match: three isolated browsers behind a proxy that adds latency.
//   npm run e2e:build && npx tsx tests/e2e/gameplay-client.mjs [rttMs] [map]
import assert from 'node:assert/strict';
import { call, setup, sleep } from './gameplay-harness.mjs';

const rtt = Number(process.argv[2] ?? 100), map = process.argv[3] ?? 'living_room';
const h = await setup({ rtt, map, seconds: 55 }), { shots, problems } = h;

/** Records one body on every rendered frame. */
const record = (page, id, ms) => page.evaluate(({ id, ms }) => new Promise((done) => {
  const out = [], end = performance.now() + ms;
  const tick = (t) => {
    const e = id === null ? window.__cat.self()?.shown : window.__cat.entities().find((x) => x.id === id);
    if (e) out.push({ t, x: e.x, y: e.y, z: e.z });
    if (t < end) requestAnimationFrame(tick); else done(out);
  };
  requestAnimationFrame(tick);
}), { id, ms });
/** Frame-to-frame smoothness: speeds, backward steps and speed ripple. */
function motion(path) {
  const v = [];
  let back = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], dt = (b.t - a.t) / 1000;
    if (dt <= 0) continue;
    v.push(Math.hypot(b.x - a.x, b.z - a.z) / dt);
    const p = path[i - 2];
    if (p && (b.x - a.x) * (a.x - p.x) + (b.z - a.z) * (a.z - p.z) < -1e-6) back++;
  }
  const moving = v.filter((s) => s > 0.3), mean = moving.reduce((a, b) => a + b, 0) / Math.max(1, moving.length);
  const sd = Math.sqrt(moving.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, moving.length));
  return { frames: v.length, mean: +mean.toFixed(2), sd: +sd.toFixed(2), max: +Math.max(0, ...v).toFixed(2), back };
}

try {
  const pages = await h.join(), { human, cat1, cat2 } = await h.start(pages);
  await cat1.waitForFunction(() => window.__cat.store().room.phase === 'PREPARATION');
  const early = await human.evaluate(() => window.__cat.entities().length);
  assert.equal(early, 1, 'the human knows only itself during PREPARATION');
  await cat1.waitForFunction(() => window.__cat.store().room.phase === 'PLAYING', null, { timeout: 15000 });
  await human.waitForFunction(() => window.__cat.entities().length > 5);

  // Mouse look through real pointer lock.
  await cat1.mouse.click(480, 300);
  await cat1.waitForFunction(() => document.pointerLockElement !== null, null, { timeout: 4000 });
  const yaw0 = await cat1.evaluate(() => window.__cat.camera().yaw);
  await cat1.mouse.move(600, 300, { steps: 4 });
  assert.notEqual(await cat1.evaluate(() => window.__cat.camera().yaw), yaw0, 'mouse turns the camera');

  // Run around in cat1 and watch the same body from the other two clients.
  const id = await cat1.evaluate(() => window.__cat.self().entityId);
  const start = await cat1.evaluate(() => window.__cat.self().state);
  const centre = Math.atan2(-start.x, -start.z);
  await cat1.evaluate((y) => window.__cat.look(y, 0.3), centre);
  await Promise.all(pages.map((p) => p.evaluate(() => window.__cat.resetStats())));
  await cat1.keyboard.down('KeyW');
  const drive = (async () => {
    for (let i = 0; i < 30; i++) { await cat1.evaluate((y) => window.__cat.look(y, 0.3), centre + Math.sin(i / 4) * 0.9); await sleep(100); if (i === 12) await cat1.keyboard.down('Shift'); if (i === 20) await cat1.keyboard.press('Space'); }
    await cat1.screenshot({ path: `${shots}/cat-run.png` });
    await cat1.keyboard.up('Shift'); await cat1.keyboard.up('KeyW');
  })();
  const [own, seenByCat, seenByHuman] = await Promise.all([record(cat1, null, 3000), record(cat2, id, 3300), record(human, id, 3300)]);
  await drive;
  const travelled = (p) => p.slice(1).reduce((s, q, i) => s + Math.hypot(q.x - p[i].x, q.z - p[i].z), 0);
  console.log('own   ', motion(own), 'path', travelled(own).toFixed(2));
  console.log('by cat', motion(seenByCat), 'path', travelled(seenByCat).toFixed(2));
  console.log('by hum', motion(seenByHuman), 'path', travelled(seenByHuman).toFixed(2));
  for (const p of [own, seenByCat, seenByHuman]) assert.ok(motion(p).back === 0 && motion(p).max < 7, 'smooth, without steps backwards');
  assert.ok(travelled(own) > 2, 'the cat moved'); assert.ok(travelled(seenByCat) > 2 && travelled(seenByHuman) > 2, 'the others saw it move');

  await sleep(900);
  const at = await cat1.evaluate(() => window.__cat.self().shown);
  for (const [who, page] of [['cat', cat2], ['human', human]]) {
    const e = await page.evaluate((id) => window.__cat.entities().find((x) => x.id === id), id);
    const d = Math.hypot(e.x - at.x, e.y - at.y, e.z - at.z);
    console.log(`position agreement (${who}): ${d.toFixed(3)} m`);
    assert.ok(d < 0.05, `positions agree for ${who}: ${d}`);
  }
  console.log(`prediction at ${rtt} ms on ${map}`, await cat1.evaluate(() => { const s = window.__cat.self(); return { corrections: s.corrections, lastError: s.lastError, pending: s.pending }; }));

  // Poses, menus, mischief, detection, catching.
  await cat1.keyboard.press('Digit1');
  await human.waitForFunction((id) => window.__cat.entities().find((e) => e.id === id)?.action === 'sit', id, { timeout: 3000 });
  const worn = await cat1.evaluate(() => window.__cat.self().shown.skin);
  await cat1.keyboard.press('KeyF');
  await cat1.waitForFunction((s) => window.__cat.self().shown.skin !== s, worn, { timeout: 4000 });
  assert.equal(await cat1.evaluate(() => window.__cat.store().menu), 'none', 'F opens nothing');
  console.log('transform', worn, '->', await cat1.evaluate(() => window.__cat.self().shown.skin));
  await cat1.screenshot({ path: `${shots}/cat.png` });

  // Dash changes speed mid-run and act_npc hands the body to the server: both must look smooth to the player.
  await sleep(1200);
  const steer = () => cat1.evaluate(() => { const s = window.__cat.self().state; window.__cat.look(Math.atan2(-s.x, -s.z), 0.3); });
  await cat1.evaluate(() => document.activeElement?.blur());
  await steer();
  await cat1.keyboard.down('KeyW'); await cat1.keyboard.down('Shift');
  await sleep(300);
  const [dash] = await Promise.all([record(cat1, null, 1500), call(cat1, 'useSkill', { skill: 'dash' })]);
  if (motion(dash).mean < 0.3) console.log('did not move:', await cat1.evaluate(() => ({ self: window.__cat.self().state, menu: window.__cat.store().menu, locked: window.__cat.store().self.locked, action: window.__cat.self().shown.action, toasts: window.__cat.store().toasts.map((t) => t.text) })));
  await cat1.keyboard.up('Shift'); await cat1.keyboard.up('KeyW');
  await sleep(600);
  assert.ok(motion(dash).back <= 1, 'no rubber-banding while dashing');
  const [acted] = await Promise.all([record(cat1, null, 4000), call(cat1, 'useSkill', { skill: 'act_npc' })]);
  console.log('dash   ', motion(dash), '\nact_npc', motion(acted), await cat1.evaluate(() => { const s = window.__cat.self(); return { corrections: s.corrections, lastError: +s.lastError.toFixed(3) }; }));

  assert.ok(motion(acted).back <= 4, 'no rubber-banding while the server steers');

  // The human walks up to the nearest cat and swings.
  if (!await human.evaluate(() => document.pointerLockElement !== null)) await human.mouse.click(480, 300);
  await human.keyboard.down('KeyW');
  const chased = await human.evaluate(() => new Promise((done) => {
    const until = performance.now() + 9000, h = window.__cat;
    const iv = setInterval(() => {
      const s = h.self().shown, near = h.entities().filter((e) => e.kind === 'cat').sort((p, q) => Math.hypot(p.x - s.x, p.z - s.z) - Math.hypot(q.x - s.x, q.z - s.z))[0];
      h.look(Math.atan2(near.x - s.x, near.z - s.z), 0.45);
      const l = h.lock();
      if (l?.inRange || performance.now() > until) { clearInterval(iv); done(l); }
    }, 50);
  }));
  await human.keyboard.up('KeyW');
  await human.screenshot({ path: `${shots}/human.png` });
  await human.keyboard.press('KeyQ');
  const swung = await human.waitForFunction(() => (window.__cat.store().self?.cooldowns.catch ?? 0) > 0, null, { timeout: 2500 }).then(() => true, () => false);
  console.log('lock-on', chased, 'swing accepted', swung);
  assert.ok(chased === null || swung, 'left click swings');

  for (const [who, page] of [['cat', cat1], ['human', human]]) console.log(who, await page.evaluate(() => ({ stats: window.__cat.stats(), render: window.__cat.render() })));

  // Lost socket: the seat comes back with the same body.
  const before = await cat2.evaluate(() => window.__cat.self().entityId);
  await cat2.reload();
  await cat2.waitForFunction(() => window.__cat?.loaded() && window.__cat.self(), null, { timeout: 15000 });
  assert.equal(await cat2.evaluate(() => window.__cat.self().entityId), before, 'reload resumes the same seat');
  h.dropSockets();
  await cat2.waitForFunction(() => window.__cat.store().net === 'reconnecting', null, { timeout: 3000 });
  await cat2.waitForFunction(() => window.__cat.store().net === 'open' && window.__cat.self() && window.__cat.store().room, null, { timeout: 8000 });
  await sleep(1000);
  assert.ok((await cat2.evaluate(() => window.__cat.entities().length)) > 5, 'snapshots flow again');

  // Results, then back to the lobby with everything released.
  await cat1.waitForFunction(() => window.__cat.store().results !== null, null, { timeout: 60000 });
  await sleep(700);
  await cat1.screenshot({ path: `${shots}/results.png` });
  const inMatch = await cat1.evaluate(() => window.__cat.render());
  await cat1.waitForFunction(() => window.__cat.store().room.phase === 'WAITING' && !window.__cat.self(), null, { timeout: 15000 });
  await sleep(2000);
  console.log('gpu objects in match / back in lobby', inMatch, await cat1.evaluate(() => window.__cat.render()));

  // Server restart: the room is gone and the player is told so.
  const noise = problems.length;
  h.stopServer();
  await sleep(1200);
  await h.restartServer();
  await cat1.waitForFunction(() => window.__cat.store().net === 'open' && window.__cat.store().room === null, null, { timeout: 20000 });
  await cat1.waitForFunction(() => window.__cat.store().notice === 'room_lost', null, { timeout: 5000 });
  await cat1.screenshot({ path: `${shots}/room-lost.png` });
  problems.length = noise; // refused sockets while the server is down are expected

  const real = problems.filter((p) => !/WebSocket connection|ERR_CONNECTION|net::ERR/.test(p));
  console.log('console problems', real);
  assert.deepEqual(real, []);
  console.log('GAMEPLAY CLIENT OK');
} finally {
  if (problems.length) console.log(problems.slice(0, 10));
  await h.dispose();
}
