// What a visitor downloads and when: caching and compression headers, first load on real link speeds,
// the physics chunk, and the whole page through a TLS-terminating proxy as on Render.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { tmpdir } from 'node:os';
import { Bot, sleep } from './lib/bot.mjs';
import { createRoom, inMatch, joinRoom, launch, openPage, problems, store } from './lib/browser.mjs';
import { phases, startServer } from './lib/server.mjs';

const server = await startServer({ env: phases(3, 3, 20, 5) }), { url, port } = server, ok = (s) => console.log('ok  ', s);
const get = (path, headers = {}) => new Promise((res, rej) => http.get(`${url}${path}`, { headers }, (r) => { let n = 0; r.on('data', (d) => { n += d.length; }).on('end', () => res({ status: r.statusCode, h: r.headers, n })); }).on('error', rej));
const browser = await launch();
try {
  const html = await (await fetch(url)).text(), js = /src="([^"]+\.js)"/.exec(html)[1], css = /href="([^"]+\.css)"/.exec(html)[1];
  /* headers */
  {
    const br = { 'accept-encoding': 'gzip, deflate, br' };
    for (const [path, type, hashed] of [['/', 'text/html', false], [js, 'text/javascript', true], [css, 'text/css', true], ['/models/characters/cat_orange.glb', 'model/gltf-binary', false]]) {
      const [a, b, c] = [await get(path, br), await get(path, { 'accept-encoding': 'gzip' }), await get(path)];
      assert.deepEqual([a.h['content-encoding'], b.h['content-encoding'], c.h['content-encoding']], ['br', 'gzip', undefined], path);
      for (const r of [a, b, c]) { assert.equal(r.status, 200); assert.ok(r.h['content-type'].startsWith(type), `${path} ${r.h['content-type']}`); assert.match(r.h.vary, /accept-encoding/i); assert.equal(r.h['cache-control'], hashed ? 'public, max-age=31536000, immutable' : 'no-cache'); }
      assert.ok(a.n < b.n && b.n < c.n);
      assert.equal((await get(path, { ...br, 'if-none-match': a.h.etag })).status, 304);
      console.log(`     ${path.padEnd(40)} ${(c.n / 1024).toFixed(0).padStart(5)} kB, gzip ${(b.n / 1024).toFixed(0)}, br ${(a.n / 1024).toFixed(0)}`);
    }
    for (const bad of ['/assets/none.js', '/..%2f..%2fserver/index.js', '/%2e%2e/server/index.js', '/models/characters/', '/%00']) assert.ok((await get(bad, br)).status >= 400, bad);
    ok('headers: brotli and gzip, immutable assets, revalidated pages and models, nothing outside the client');
  }
  /* first load */
  const measure = async (page) => { const cdp = await page.context().newCDPSession(page); await cdp.send('Network.enable'); const list = new Map(); cdp.on('Network.responseReceived', (e) => list.set(e.requestId, { url: e.response.url, at: e.timestamp, n: 0 })); cdp.on('Network.loadingFinished', (e) => { const r = list.get(e.requestId); if (r) r.n = e.encodedDataLength; }); return { cdp, list }; };
  const links = { 'none': null, '20 Mbit/s 40 ms': [20, 40], '4 Mbit/s 100 ms': [4, 100] }, table = {};
  for (const [name, l] of Object.entries(links)) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }), page = await ctx.newPage(), { cdp, list } = await measure(page);
    if (l) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: l[1], downloadThroughput: (l[0] * 1e6) / 8, uploadThroughput: (l[0] * 1e6) / 8 });
    const visit = async () => {
      list.clear();
      const t = Date.now(), took = {};
      await page.goto(`${url}/?debug=1`, { waitUntil: 'commit' });
      await page.getByTestId('quick').waitFor(); took.menu = Date.now() - t;
      await page.waitForFunction(() => !document.querySelector('[data-testid=quick]').disabled); took.playable = Date.now() - t;
      await page.waitForFunction(() => window.__cat.store().uiStage, null, { timeout: 60000 }); took.scene = Date.now() - t;
      await sleep(300);
      const files = [...list.values()];
      assert.ok(!files.some((f) => f.url.includes('rapier')), 'physics is not part of the first load');
      return { ...took, files: files.length, kB: Math.round(files.reduce((n, f) => n + f.n, 0) / 1024) };
    };
    const first = await visit(), again = await visit();
    table[name] = { 'menu ms': first.menu, 'clickable ms': first.playable, '3D scene ms': first.scene, files: first.files, kB: first.kB, 'again scene ms': again.scene, 'again kB': again.kB };
    await ctx.close();
  }
  console.table(table);

  /* physics chunk */
  for (const quality of ['low', 'medium']) {
    const page = await openPage(browser, url, `p-${quality}`, { quality });
    let asked = 0;
    // Never answered: the match must not wait for it.
    await page.route(/rapier/, () => { asked ||= Date.now(); });
    const code = await createRoom(page, 'living_room'), guests = await Promise.all([1, 2].map(async (i) => { const b = await new Bot(`g${i}`).open(port); await b.join(code); b.send('READY', { ready: true }); return b; }));
    await page.waitForFunction(() => !document.querySelector('[data-testid=start]').disabled);
    const t = Date.now();
    assert.equal(asked, 0);
    await page.getByTestId('start').click();
    await inMatch(page);
    const loaded = Date.now() - t;
    await sleep(1500);
    assert.equal(asked > 0, quality !== 'low', `${quality}: physics chunk requested ${asked > 0}`);
    ok(`${quality} quality: match loads in ${loaded} ms ${quality === 'low' ? 'and never asks for the physics chunk' : 'while the physics chunk is still hanging'}`);
    for (const g of guests) g.drop();
    await page.context().close();
  }

  /* TLS in front */
  {
    const dir = mkdtempSync(`${tmpdir()}/cat-tls-`);
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=localhost', '-keyout', `${dir}/k.pem`, '-out', `${dir}/c.pem`], { stdio: 'ignore' });
    const forward = (req) => ({ port, host: '127.0.0.1', method: req.method, path: req.url, headers: { ...req.headers, 'x-forwarded-proto': 'https', 'x-forwarded-for': '203.0.113.7', 'x-forwarded-host': req.headers.host } });
    const edge = https.createServer({ key: readFileSync(`${dir}/k.pem`), cert: readFileSync(`${dir}/c.pem`) }, (req, res) => req.pipe(http.request(forward(req), (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); })));
    edge.on('upgrade', (req, socket) => http.request(forward(req)).on('upgrade', (r, up) => {
      socket.write(`HTTP/1.1 101 Switching Protocols\r\n${Object.entries(r.headers).map(([k, v]) => `${k}: ${v}`).join('\r\n')}\r\n\r\n`);
      up.pipe(socket).pipe(up); up.on('error', () => socket.destroy()); socket.on('error', () => up.destroy());
    }).on('response', () => socket.end('HTTP/1.1 401 Unauthorized\r\n\r\n')).end());
    await new Promise((r) => edge.listen(0, '127.0.0.1', r));
    rmSync(dir, { recursive: true });
    const secure = `https://localhost:${edge.address().port}`, sockets = [];
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true }), page = await ctx.newPage();
    page.on('websocket', (w) => sockets.push(w.url()));
    await page.goto(`${secure}/?debug=1`);
    await page.waitForFunction(() => window.__cat?.store().net === 'open');
    assert.match(sockets[0], /^wss:/);
    const code = await createRoom(page, 'cat_cafe'), other = await (await browser.newContext({ ignoreHTTPSErrors: true })).newPage();
    await other.goto(`${secure}/?debug=1`);
    await joinRoom(other, code);
    await page.waitForFunction(() => window.__cat.store().room.players.length === 2);
    // Another site in the same browser cannot use the player's connection.
    const stranger = await ctx.newPage();
    await stranger.route('https://evil.example/', (r) => r.fulfill({ contentType: 'text/html', body: 'x' }));
    await stranger.goto('https://evil.example/');
    assert.equal(await stranger.evaluate((u) => new Promise((d) => { const w = new WebSocket(u); w.onopen = () => d('open'); w.onerror = () => d('refused'); }), sockets[0]), 'refused');
    assert.equal(await store(page, 'net'), 'open');
    edge.close(); edge.closeAllConnections();
    ok('TLS proxy: page over https, socket over wss, invitation works, a foreign site is refused');
  }
  assert.deepEqual(problems, []);
  assert.equal(server.stderr, '');
  console.log('LOADING OK');
} finally { await browser.close(); await server.stop(); }
// Bots may still hold sockets.
process.exit();
