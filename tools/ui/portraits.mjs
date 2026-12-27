// Renders the character portraits used across the interface from the real models.
// Usage: node tools/ui/portraits.mjs [base url of a running Vite dev server]. Run again when a character model changes.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const base = process.argv[2] ?? 'http://localhost:5206', out = fileURLToPath(new URL('../../client/src/ui/assets/portraits/', import.meta.url));
const who = ['orange', 'white', 'black', 'calico', 'tabby', 'ragdoll', 'british', 'tuxedo', 'siamese', 'persian', 'cow', 'gray', 'human'];
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] });
try {
  const page = await browser.newPage();
  await page.goto(`${base}/dev/ui.html?shot#loading`);
  await page.waitForFunction(() => window.uiDev);
  // Collected first: writing a file reloads the page through hot reload.
  const urls = await page.evaluate(async (list) => { const r = []; for (const w of list) r.push(await window.uiDev.portrait(w)); return r; }, who);
  urls.forEach((u, i) => writeFileSync(`${out}${who[i]}.webp`, Buffer.from(u.split(',')[1], 'base64')));
  console.log(`${urls.length} portraits written`);
} finally { await browser.close(); }
