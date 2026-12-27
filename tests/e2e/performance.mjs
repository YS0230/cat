// Frame times with a full room at 1080p, per map and quality. Run it on a quiet machine.
//   tsx tests/e2e/performance.mjs [map|all] [low,medium,high] [device pixel ratio=1] [people|solo|both]
// people: eight protocol players join. solo: practice against eight computers, simulated by the server.
// "fps" is what a 60 Hz screen shows; "free fps" is measured without the limit and shows the reserve.
import assert from 'node:assert/strict';
import { loadavg } from 'node:os';
import { chromium } from 'playwright';
import { Bot } from './lib/bot.mjs';
import { createRoom, inMatch, openPage, phase, problems, sleep, startSolo, until } from './lib/browser.mjs';
import { MAPS } from './lib/route.mjs';
import { phases, startServer } from './lib/server.mjs';

const [mapArg = 'all', qualityArg = 'low,medium,high', dpr = '1', modeArg = 'both'] = process.argv.slice(2);
const server = await startServer({ env: phases(1, 1, 16, 1) }), rows = [];
const flags = ['--enable-gpu', '--use-angle=metal'], browsers = {
  capped: await chromium.launch({ channel: 'chrome', args: flags }),
  free: await chromium.launch({ channel: 'chrome', args: [...flags, '--disable-frame-rate-limit', '--disable-gpu-vsync'] }),
};
/** Frame intervals from requestAnimationFrame while the player runs around and the bots make a mess. */
async function measure(kind, map, quality, mode) {
  const page = await openPage(browsers[kind], server.url, `${kind}`, { quality, width: 1920, height: 1080, context: { deviceScaleFactor: Number(dpr) } }), bots = [];
  if (mode === 'solo') await startSolo(page, { map, players: 9, difficulty: 'hard' });
  else {
    const code = await createRoom(page, map);
    for (let i = 0; i < 8; i++) { const b = await new Bot(`B${i}`).open(server.port); await b.join(code); b.send('READY', { ready: true }); bots.push(b); }
    await until(page, 'start unlocked', () => !document.querySelector('[data-testid=start]').disabled);
    await page.getByTestId('start').click();
  }
  await inMatch(page); await phase(page, 'PLAYING');
  for (const b of bots) if (b.role === 'cat') b.playCat(); else b.playHuman();
  await page.keyboard.down('KeyW');
  const spin = page.evaluate(() => { let y = 0; const iv = setInterval(() => window.__cat.look(y += 0.05, 0.3), 50); setTimeout(() => clearInterval(iv), 11000); });
  await sleep(1500);
  const r = await page.evaluate(() => new Promise((done) => {
    const w = window.__cat, t = [], end = performance.now() + 9000; let calls = 0, triangles = 0, n = 0;
    w.resetStats();
    const tick = (now) => {
      t.push(now); const i = w.render(); calls += i.calls; triangles += i.triangles; n++;
      if (now < end) return requestAnimationFrame(tick);
      const d = t.slice(1).map((x, k) => x - t[k]).sort((a, b) => a - b), at = (q) => +d[Math.floor(d.length * q)].toFixed(1), s = w.stats();
      done({ fps: Math.round((1000 * d.length) / (t.at(-1) - t[0])), p50: at(0.5), p95: at(0.95), p99: at(0.99), max: +d.at(-1).toFixed(1), over33: d.filter((x) => x > 33).length, cpuMs: +s.workAvg.toFixed(2), cpuP95: +s.workP95.toFixed(2), calls: Math.round(calls / n), kTris: Math.round(triangles / n / 1000), canvas: `${document.getElementById('game').width}x${document.getElementById('game').height}` });
    };
    requestAnimationFrame(tick);
  }));
  await spin;
  for (const b of bots) b.drop();
  await page.context().close();
  return r;
}
try {
  console.log(`machine load ${loadavg()[0].toFixed(1)}`);
  for (const mode of modeArg === 'both' ? ['people', 'solo'] : [modeArg]) for (const map of mapArg === 'all' ? Object.keys(MAPS) : [mapArg]) for (const quality of qualityArg.split(',')) {
    const shown = await measure('capped', map, quality, mode), free = await measure('free', map, quality, mode);
    rows.push({ mode, map, quality, ...shown, 'free fps': free.fps, 'free p95': free.p95 });
  }
  console.table(rows);
  assert.deepEqual(problems, []);
  assert.ok(rows.every((r) => r.fps >= 55), 'holds 55 fps');
  console.log(`PERFORMANCE OK (machine load ${loadavg()[0].toFixed(1)})`);
} finally { for (const b of Object.values(browsers)) await b.close(); await server.stop(); }
// Bots may still hold sockets.
process.exit();
