// Usage: node client/dev/shoot-maps.mjs <outDir> [map] [view...]   (needs `CLIENT_PORT=5202 npm run dev:client`)
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const VIEWS = {
  living_room: { overview: [[0.5, 11.5, 11.5], [0, 0, 0.6], 50], lounge: [[-0.2, 1.7, -0.2], [-5, 0.5, -5.5]], dining: [[1.6, 1.6, 1.4], [8, 0.8, 5]], study: [[1.8, 1.5, -2.2], [8, 0.9, -6]], play: [[-1.6, 1.5, 2.2], [-8, 0.4, 5.6]], cat: [[-4.4, 0.75, -6.6], [-2.6, 0.45, -1.5]] },
  cat_cafe: { overview: [[0.5, 12.5, 12.5], [0, 0, 0.6], 50], bar: [[-1.4, 1.65, -0.8], [-6, 0.9, -6]], lounge: [[4.2, 1.7, -1.6], [8.6, 0.8, -6.8]], centre: [[4.6, 1.6, 4.8], [0, 0.9, 0]], street: [[0.4, 1.6, 2.8], [-7, 0.7, 6.8]], cat: [[-6.6, 0.75, 1.9], [-3, 0.6, -2]] },
  pet_store: { overview: [[0.5, 14.5, 15], [0, 0, 0.8], 50], entrance: [[0.6, 1.8, 8.2], [-1, 0.8, 0]], aisle: [[-7.3, 1.6, 1.8], [-7.2, 0.9, -5]], podium: [[5.2, 1.7, 3.6], [11, 0.8, -0.6]], storage: [[11.6, 1.8, -5.4], [7.4, 0.8, -9]], checkout: [[-5.2, 1.6, 4.4], [-11, 0.8, 7]], cat: [[-3.5, 0.75, -6.6], [-3.4, 0.5, 0]] },
};
const [out = 'tests/artifacts/maps', only, ...names] = process.argv.slice(2);
const state = process.env.STATE;
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.type(), m.text().slice(0, 900)); });
page.on('pageerror', (e) => console.log('pageerror', e.message));
const q = process.env.Q ?? 'high';
for (const [map, views] of Object.entries(VIEWS)) {
  if (only && only !== 'all' && only !== map) continue;
  await page.goto(`http://localhost:5202/dev/maps.html?map=${map}&q=${q}`);
  await page.evaluate(() => { document.getElementById('ui').classList.add('off'); return window.maps.ready; });
  if (state) { await page.evaluate((s) => window.maps.all(s), state); await page.waitForTimeout(1800); }
  for (const [name, v] of Object.entries(views)) {
    if (names.length && !names.includes(name)) continue;
    await page.evaluate((a) => window.maps.look(...a), v);
    await page.waitForTimeout(350);
    await page.screenshot({ path: `${out}/${map}-${name}${state ? `-${state}` : ''}${q === 'high' ? '' : `-${q}`}.jpg`, type: 'jpeg', quality: 86 });
    console.log(map, name, JSON.stringify(await page.evaluate(() => window.maps.stats())));
  }
}
await browser.close();
