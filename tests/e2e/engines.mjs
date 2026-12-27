// Load, join, play and results in another browser engine.
//   npx playwright install firefox webkit && tsx tests/e2e/engines.mjs firefox|webkit|chrome
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { Bot } from './lib/bot.mjs';
import { inMatch, joinRoom, launch, openPage, phase, problems, sleep, store, until, walk } from './lib/browser.mjs';
import { MAPS } from './lib/route.mjs';
import { phases, startServer } from './lib/server.mjs';

const engine = process.argv[2] ?? 'webkit', shots = '/tmp/cat-act-normal-shots/engines';
mkdirSync(shots, { recursive: true });
const server = await startServer({ env: phases(3, 6, 25, 6) }), browser = await launch(engine);
try {
  const host = await new Bot('host').open(server.port), third = await new Bot('third').open(server.port), code = await host.create('living_room');
  await third.join(code); third.send('READY', { ready: true });
  const t = Date.now(), page = await openPage(browser, server.url, engine, { quality: 'medium' });
  await until(page, 'menu scene', () => window.__cat.store().uiStage, null, 30000);
  const loaded = Date.now() - t;
  await page.screenshot({ path: `${shots}/${engine}-home.png` });
  await joinRoom(page, code);
  await host.until('all ready', () => host.room.players.filter((p) => p.ready).length === 2);
  host.send('PLAYER_ACTION', { kind: 'start' });
  await inMatch(page);
  for (const b of [host, third]) b.run();
  const role = await store(page, 'role'), gl = await page.evaluate(() => { const g = document.getElementById('game').getContext('webgl2'), d = g?.getExtension('WEBGL_debug_renderer_info'); return g ? String(g.getParameter(d ? d.UNMASKED_RENDERER_WEBGL : g.RENDERER)) : 'none'; });
  await phase(page, 'PLAYING');
  await until(page, 'bodies', () => window.__cat.entities().length > 10);
  if (role === 'cat') {
    const { skin } = await store(page, 'own');
    await page.keyboard.press('KeyF');
    await until(page, 'new look', (s) => window.__cat.store().own?.skin !== s, skin);
    await sleep(500);
  } else { await page.keyboard.press('Digit5'); await until(page, 'scan', () => window.__cat.store().self.cooldowns.area_scan); }
  await page.evaluate(() => window.__cat.resetStats());
  const from = await page.evaluate(() => window.__cat.self().state), goal = MAPS.living_room.catSpawns.map((s) => ({ s, d: Math.hypot(s.x - from.x, s.z - from.z) })).filter((x) => x.d > 3).sort((a, b) => a.d - b.d)[0].s;
  await walk(page, 'living_room', goal, { near: 0.8 });
  const to = await page.evaluate(() => window.__cat.self().state);
  assert.ok(Math.hypot(to.x - from.x, to.z - from.z) > 1.5, 'walks with the keyboard');
  const stats = await page.evaluate(() => { const s = window.__cat.stats(); return { fps: Math.round(1000 / s.avg), p95ms: Math.round(s.p95), cpuMs: +s.workAvg.toFixed(1) }; });
  await page.screenshot({ path: `${shots}/${engine}-match.png` });
  await page.getByTestId('results').waitFor({ timeout: 40000 });
  await sleep(1500);
  await page.screenshot({ path: `${shots}/${engine}-results.png` });
  await phase(page, 'WAITING');
  // Headless engines may refuse pointer lock or audio; anything else is a fault.
  const real = problems.filter((p) => !/pointer ?lock/i.test(p));
  assert.deepEqual(real, []);
  console.log(`ENGINE OK ${engine} ${browser.version()}: menu scene after ${loaded} ms, played as ${role}`, stats, gl);
} finally { await browser.close(); await server.stop(); }
// Bots may still hold sockets.
process.exit();
