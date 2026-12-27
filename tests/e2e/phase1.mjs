// Phase 1 acceptance: production server, three isolated browsers, two rooms.
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const port = 10100, url = `http://127.0.0.1:${port}`;
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] });
const server = spawn('node', ['dist/server/index.js'], { env: { ...process.env, PORT: String(port), NODE_ENV: 'production' }, stdio: 'inherit' });
try {
  for (let i = 0; ; i++) { try { await fetch(url + '/health'); break; } catch (e) { if (i > 50) throw e; await new Promise((r) => setTimeout(r, 100)); } }
  assert.equal((await (await fetch(url + '/health')).json()).status, 'ok');
  const pages = await Promise.all([0, 1, 2].map(async () => {
    const page = await (await browser.newContext({ viewport: { width: 1000, height: 650 } })).newPage();
    page.on('pageerror', (e) => { console.error('PAGEERROR', e.message); process.exitCode = 1; });
    await page.goto(url);
    await page.getByTestId('net').filter({ hasText: 'open' }).waitFor();
    return page;
  }));
  const [a, b, c] = pages;
  await a.getByTestId('create').click();
  const code = await a.getByTestId('room-code').textContent();
  await b.getByTestId('code').fill(code.toLowerCase());
  await b.getByTestId('join').click();
  await c.getByTestId('create').click();
  await b.getByTestId('ready').click();
  await a.getByText('✅').waitFor();
  assert.equal(await a.getByTestId('players').locator('li').count(), 2);
  assert.equal(await c.getByTestId('players').locator('li').count(), 1);
  await a.screenshot({ path: 'tests/artifacts/phase1.png' });
  await a.close();
  await b.getByText('👑').waitFor(); // host transfer
  const evil = await new Promise((res) => { const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, { headers: { Origin: 'https://evil.example' } }); ws.onopen = () => res('open'); ws.onerror = () => res('refused'); });
  assert.equal(evil, 'refused');
  console.log('PHASE1 OK');
} finally { await browser.close(); server.kill('SIGTERM'); }
