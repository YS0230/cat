// CPU profile of a busy match, by function. Use an unminified client: vite build --minify false --outDir $E2E_BUILD/dist/client
//   tsx tests/e2e/profile.mjs [map] [quality]
import { Bot } from './lib/bot.mjs';
import { createRoom, inMatch, launch, openPage, phase, sleep, until } from './lib/browser.mjs';
import { phases, startServer } from './lib/server.mjs';

const [map = 'pet_store', quality = 'high'] = process.argv.slice(2), server = await startServer({ env: phases(1, 1, 20, 1) }), browser = await launch();
try {
  const page = await openPage(browser, server.url, 'profile', { quality, width: 1920, height: 1080 }), code = await createRoom(page, map), bots = [];
  for (let i = 0; i < 8; i++) { const b = await new Bot(`B${i}`).open(server.port); await b.join(code); b.send('READY', { ready: true }); bots.push(b); }
  await until(page, 'start unlocked', () => !document.querySelector('[data-testid=start]').disabled);
  await page.getByTestId('start').click();
  await inMatch(page); await phase(page, 'PLAYING');
  for (const b of bots) if (b.role === 'cat') b.playCat(); else b.playHuman();
  await page.keyboard.down('KeyW'); await sleep(1500);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 250 }); await cdp.send('Profiler.start');
  await page.evaluate(() => { let y = 0; const iv = setInterval(() => window.__cat.look(y += 0.05, 0.3), 50); setTimeout(() => clearInterval(iv), 9000); });
  await sleep(8000);
  const { profile } = await cdp.send('Profiler.stop'), nodes = new Map(profile.nodes.map((n) => [n.id, n])), self = new Map(), total = new Map(), ms = (profile.endTime - profile.startTime) / 1000;
  const parent = new Map(profile.nodes.flatMap((n) => (n.children ?? []).map((c) => [c, n.id])));
  profile.samples.forEach((id, i) => {
    const dt = (profile.timeDeltas[i] ?? 0) / 1000, name = (n) => `${n.callFrame.functionName || '(anonymous)'}:${n.callFrame.lineNumber + 1}`, seen = new Set();
    self.set(name(nodes.get(id)), (self.get(name(nodes.get(id))) ?? 0) + dt);
    for (let n = id; n !== undefined; n = parent.get(n)) { const k = name(nodes.get(n)); if (!seen.has(k)) { seen.add(k); total.set(k, (total.get(k) ?? 0) + dt); } }
  });
  const top = (m, k) => [...m].sort((a, b) => b[1] - a[1]).slice(0, k).map(([f, v]) => `${((v / ms) * 100).toFixed(1).padStart(5)} %  ${f}`).join('\n');
  console.log(`${map} ${quality}\nself time\n${top(self, 28)}\n\nwith callees\n${top(total, 45)}`);
} finally { await browser.close(); await server.stop(); }
// Bots may still hold sockets.
process.exit();
