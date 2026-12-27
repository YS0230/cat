// Shared set-up for the gameplay client scripts: server, latency proxy, browsers, and a started 3-player match.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { startProxy } from './lib/proxy.mjs';
import { phases, startServer } from './lib/server.mjs';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const call = (page, name, arg) => page.evaluate(([n, x]) => window.__cat.commands[n](x), [name, arg]);

export async function setup({ rtt, map, seconds }) {
  assert.ok(Number.isFinite(rtt) && rtt >= 0 && ['living_room', 'cat_cafe', 'pet_store'].includes(map), 'usage: <script> [rttMs] [map]');
  const shots = `/tmp/gameplay-shots/${map}`;
  mkdirSync(shots, { recursive: true });
  const env = phases(2, 6, seconds, 4), problems = [];
  let server = await startServer({ env });
  const { port } = server, proxy = await startProxy(port, { rtt, jitter: rtt * 0.1 }), url = `http://127.0.0.1:${proxy.port}/?debug=1`;
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] });
  return {
    shots, problems, url,
    dropSockets() { proxy.drop(); },
    stopServer() { void server.stop(); },
    async restartServer() { await server.exited; server = await startServer({ env, port }); },
    async dispose() { await browser.close(); await server.stop(); proxy.close(); },
    /** Three players in one room, not started yet. */
    async join() {
      const pages = await Promise.all([0, 1, 2].map(async (i) => {
        const page = await (await browser.newContext({ viewport: { width: 960, height: 600 } })).newPage();
        page.on('pageerror', (e) => problems.push(`${i} pageerror ${e.message}`));
        page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(`${i} ${m.type()} ${m.text()}`); });
        await page.goto(url);
        await page.waitForFunction(() => window.__cat?.store().net === 'open');
        return page;
      }));
      const [a, b, c] = pages;
      await sleep(1500);
      await a.screenshot({ path: `${shots}/lobby.png` });
      await call(a, 'createRoom', { name: '小橘', skin: 'orange', isPublic: false, map });
      await a.waitForFunction(() => window.__cat.store().room);
      const code = await a.evaluate(() => window.__cat.store().room.code);
      await call(b, 'joinRoom', { code, name: '阿白', skin: 'white' });
      await call(c, 'joinRoom', { code, name: '小黑', skin: 'black' });
      await a.waitForFunction(() => window.__cat.store().room.players.length === 3);
      return pages;
    },
    /** Starts a match and says who is who. */
    async start(pages) {
      await Promise.all(pages.map((p) => call(p, 'ready', true)));
      await pages[0].waitForFunction(() => window.__cat.store().room.players.every((p) => p.ready));
      await call(pages[0], 'start');
      await Promise.all(pages.map((p) => p.waitForFunction(() => window.__cat.loaded() && window.__cat.self(), null, { timeout: 30000 })));
      const roles = await Promise.all(pages.map((p) => p.evaluate(() => window.__cat.store().role)));
      assert.equal(roles.filter((r) => r === 'human').length, 1);
      const [cat1, cat2] = pages.filter((_, i) => roles[i] === 'cat');
      return { human: pages[roles.indexOf('human')], cat1, cat2 };
    },
  };
}
