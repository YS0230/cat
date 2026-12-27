// One browser through many matches with eight busy bots at high quality: heap, GPU objects, audio nodes, listeners.
//   tsx tests/e2e/client-memory.mjs [matches=9]
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { Bot, inPhase } from './lib/bot.mjs';
import { createRoom, inMatch, launch, openPage, phase, problems, sleep, until } from './lib/browser.mjs';
import { MAPS } from './lib/route.mjs';
import { phases, startServer } from './lib/server.mjs';

const matches = Number(process.argv[2] ?? 9), maps = Object.keys(MAPS);
const server = await startServer({ env: phases(1, 1, 5, 2) }), browser = await launch();
try {
  const page = await openPage(browser, server.url, '測試', { quality: 'high' }), cdp = await page.context().newCDPSession(page);
  // Only the playing context: Chrome never reports the end of an offline one, although its memory is returned.
  let audio = 0;
  const live = new Set(), system = await browser.newBrowserCDPSession();
  cdp.on('WebAudio.contextCreated', ({ context: c }) => { if (c.contextType === 'realtime') live.add(c.contextId); });
  cdp.on('WebAudio.audioNodeCreated', ({ node }) => { if (live.has(node.contextId)) audio++; });
  cdp.on('WebAudio.audioNodeWillBeDestroyed', ({ contextId }) => { if (live.has(contextId)) audio--; });
  const processMB = async () => {
    const pids = (await system.send('SystemInfo.getProcessInfo')).processInfo.filter((p) => p.type === 'renderer').map((p) => p.id);
    return Math.max(...execFileSync('ps', ['-o', 'rss=', '-p', pids.join(',')]).toString().trim().split('\n').map((kb) => Math.round(Number(kb) / 1024)));
  };
  await cdp.send('WebAudio.enable'); await cdp.send('Performance.enable');
  const code = await createRoom(page, maps[0]), bots = [];
  for (let i = 0; i < 8; i++) { const b = await new Bot(`B${i}`).open(server.port); await b.join(code); bots.push(b); }
  const rows = [];
  for (let m = 0; m < matches; m++) {
    await page.getByTestId(`map-${maps[m % 3]}`).click();
    for (const b of bots) b.send('READY', { ready: true });
    await until(page, 'start unlocked', () => !document.querySelector('[data-testid=start]').disabled);
    await page.getByTestId('start').click();
    await inMatch(page);
    await Promise.all(bots.map((b) => b.until('role', () => b.role)));
    for (const b of bots) if (b.role === 'cat') b.playCat(); else b.playHuman();
    await phase(page, 'PLAYING');
    await page.keyboard.down('KeyW'); await sleep(3500); await page.keyboard.up('KeyW');
    const peak = await page.evaluate(() => window.__cat.render());
    await phase(page, 'WAITING');
    await inPhase(bots, 'WAITING');
    await sleep(1200);
    await page.evaluate(() => { gc(); }); await sleep(150); await page.evaluate(() => { gc(); });
    const metric = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
    const r = await page.evaluate(() => window.__cat.render());
    rows.push({ map: maps[m % 3], heapMB: +(metric.JSHeapUsedSize / 1048576).toFixed(1), geometries: r.geometries, textures: r.textures, programs: r.programs, peakGeometries: peak.geometries, peakTextures: peak.textures, audioNodes: audio, processMB: await processMB(), listeners: metric.JSEventListeners, domNodes: metric.Nodes });
  }
  console.table(rows);
  if (matches >= 6) {
    const a = rows[2], z = rows[Math.floor((matches - 3) / 3) * 3 + 2];
    assert.ok(z.heapMB - a.heapMB < 6, `heap ${a.heapMB} -> ${z.heapMB}`);
    // 13 looks x 3 detail levels stay cached for good.
    assert.ok(z.geometries <= 39 + 10 && z.textures <= a.textures + 2 && z.programs <= a.programs + 2, 'GPU objects are freed');
    assert.ok(z.audioNodes <= a.audioNodes + 25, `audio nodes ${a.audioNodes} -> ${z.audioNodes}`);
    assert.ok(z.listeners <= a.listeners + 10, `listeners ${a.listeners} -> ${z.listeners}`);
  }
  assert.deepEqual(problems, []);
  console.log('CLIENT MEMORY OK');
} finally { await browser.close(); await server.stop(); }
// Bots may still hold sockets.
process.exit();
