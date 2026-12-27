// Solo practice with the real phase lengths, one browser against eight computers, played to the end: about eight minutes.
//   tsx tests/e2e/solo-full.mjs [cat|human] [map] [difficulty=normal] [shots dir]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { PHASE_SECONDS } from '../../shared/constants/index.ts';
import { inMatch, launch, openPage, phase, problems, sleep, startSolo, store, until, walk } from './lib/browser.mjs';
import { MAPS, spotFor } from './lib/route.mjs';
import { startServer } from './lib/server.mjs';

const role = process.argv[2] ?? 'cat', map = process.argv[3] ?? (role === 'cat' ? 'living_room' : 'pet_store'), difficulty = process.argv[4] ?? 'normal';
const shots = process.argv[5] ?? `/tmp/cat-act-normal-shots/solo-full-${role}`;
mkdirSync(shots, { recursive: true });
// No overrides: exactly what players get.
const server = await startServer(), browser = await launch(), rows = [];
try {
  const page = await openPage(browser, server.url, '小橘', { quality: 'medium' });
  const events = [], objects = {}, entered = {}, cdp = await page.context().newCDPSession(page);
  cdp.on('Network.webSocketFrameReceived', ({ response }) => { const t = /^\{"t":"([A-Z_]+)"/.exec(response.payloadData)?.[1]; if (t && t !== 'GAME_STATE' && t !== 'PONG') { const m = JSON.parse(response.payloadData); events.push(m); if (t === 'ROOM_STATE') entered[m.p.room.phase] ??= m.p.now; if (t === 'GAME_STARTED') Object.assign(objects, m.p.objects); if (t === 'OBJECT_UPDATED') objects[m.p.id] = m.p.state; } });
  await cdp.send('Network.enable');
  await startSolo(page, { map, role, players: 9, difficulty });
  await inMatch(page);
  assert.equal(await store(page, 'role'), role);
  await phase(page, 'PLAYING');
  const t0 = Date.now(), playing = PHASE_SECONDS.PLAYING * 1000;
  let next = 60_000, used = 0;
  await page.evaluate(() => window.__cat.resetStats());
  while ((await store(page, 'room')).phase === 'PLAYING') {
    if (Date.now() - t0 > playing + 20_000) throw new Error('the match does not end');
    const at = await page.evaluate(() => window.__cat.self()?.state);
    if (at && role === 'cat') {
      const list = MAPS[map].interactables.filter((o) => o.kind !== 'box' && (objects[o.id] ?? 'intact') === 'intact' && spotFor(map, o)).sort((a, b) => Math.hypot(a.pos.x - at.x, a.pos.z - at.z) - Math.hypot(b.pos.x - at.x, b.pos.z - at.z));
      const o = list[Math.floor(Math.random() * Math.min(5, list.length))];
      if (o && await walk(page, map, spotFor(map, o), { ms: 7000 })) { await page.keyboard.press('KeyE'); used++; }
      await page.keyboard.press('Digit1'); await sleep(2500);
    } else if (at) {
      const target = await page.evaluate(() => { const w = window.__cat, s = w.self().state, me = w.self().entityId; const l = w.entities().filter((e) => e.id !== me && !e.hidden).sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z)); return l[Math.floor(Math.random() * Math.min(6, l.length))]; });
      if (target) {
        await walk(page, map, target, { near: 1.2, ms: 6000, run: true });
        await page.evaluate((id) => { const w = window.__cat, s = w.self()?.state, t = w.entities().find((e) => e.id === id); if (s && t) w.look(Math.atan2(t.x - s.x, t.z - s.z), 0.45); }, target.id);
        await sleep(150); await page.keyboard.press('KeyQ'); used++;
      }
      await sleep(2000);
    } else await sleep(300);
    if (Date.now() - t0 >= next) {
      const s = await page.evaluate(() => { const s = window.__cat.stats(), r = window.__cat.render(); window.__cat.resetStats(); return { fps: Math.round(1000 / s.avg), p95ms: +s.p95.toFixed(1), geometries: r.geometries, textures: r.textures, heapMB: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) }; });
      const self = await store(page, 'self'), health = await server.health();
      rows.push({ minute: next / 60_000, ...s, score: self?.score, catches: self?.catches, tickAvgMs: health.tickAvgMs, tickMaxMs: health.tickMaxMs });
      await page.screenshot({ path: `${shots}/minute-${next / 60_000}.png`, timeout: 60000 });
      next += 60_000;
    }
  }
  await page.getByTestId('results').waitFor({ timeout: 10000 });
  // The loop above only looks between two errands; the server's clock is exact.
  const length = (entered.RESULTS - entered.PLAYING) / 1000;
  const results = await store(page, 'results'), own = (await store(page, 'room')).players.find((p) => !p.isBot);
  await sleep(2500);
  await page.screenshot({ path: `${shots}/results.png`, timeout: 60000 });
  console.table(rows);
  console.table(results.players.map((p) => ({ who: p.id === own.id ? 'browser' : 'computer', role: p.role, score: p.score, caught: p.timesCaught })));
  assert.ok(Math.abs(length - PHASE_SECONDS.PLAYING) < 1, `play lasted ${length.toFixed(1)} s`);
  const computers = results.players.filter((p) => p.id !== own.id);
  assert.equal(computers.length, 8);
  assert.ok(computers.every((p) => p.score > 0), 'every computer scored');
  assert.ok(results.players.find((p) => p.id === own.id).score > 0, 'the browser scored');
  assert.ok(!events.some((m) => m.t === 'ERROR' && !['OUT_OF_RANGE', 'ON_COOLDOWN', 'NOT_ALLOWED'].includes(m.p.code)), 'no unexpected errors');
  await page.getByTestId('play-again').click();
  await page.getByTestId('players').waitFor();
  await sleep(1500);
  const left = await page.evaluate(() => { const { geometries, textures } = window.__cat.render(); return { geometries, textures }; });
  // 39 cached characters and the lobby itself, as in client-memory.mjs.
  assert.ok(left.geometries <= 39 + 10, `a long match is cleaned up: ${JSON.stringify(left)}`);
  assert.deepEqual(problems, []);
  assert.equal(server.stderr, '');
  console.log(`SOLO FULL OK as ${role} on ${map} (${difficulty}): ${length.toFixed(0)} s of play, ${used} actions, winner ${results.winner} (human ${results.humanTeamScore}, cats ${results.catTeamScore}); back in the lobby ${left.geometries} geometries, ${left.textures} textures`);
} catch (e) {
  console.table(rows); console.log(problems.slice(0, 5), server.stderr.slice(0, 1500));
  for (const c of browser.contexts()) await c.pages()[0]?.screenshot({ path: `${shots}/fail.png` }).catch(() => {});
  throw e;
} finally { await browser.close(); await server.stop(); }
process.exit();
