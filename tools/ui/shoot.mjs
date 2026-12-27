// Screenshots of every scenario of client/dev/ui.html, plus contact sheets.
// Usage: node tools/ui/shoot.mjs <out dir> [base url] [width] [name filter regex]
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const [out, base = 'http://localhost:5206', width = '1280', filter = '.'] = process.argv.slice(2);
if (!out) throw new Error('usage: shoot.mjs <out dir> [base url] [width] [filter]');
const w = Number(width), h = w === 800 ? 900 : Math.round((w * 9) / 16), dir = `${out}/${w}x${h}`;
mkdirSync(dir, { recursive: true });
const HUMAN = /^(human|prep-human|scoreboard-human)/, CAT = /^(cat|prep-cat|pause|scoreboard|countdown|reconnecting|server)/;
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] });
let problems = 0;
try {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('pageerror', (e) => { problems++; console.log('pageerror', e.message); });
  page.on('console', (m) => { if (m.type() === 'error' && !m.location().url.endsWith('favicon.ico')) { problems++; console.log(m.text()); } });
  await page.goto(`${base}/dev/ui.html?shot#home`);
  const names = (await page.waitForFunction(() => window.uiDev?.names).then((r) => r.jsonValue())).filter((n) => new RegExp(filter).test(n));
  const group = (n) => (HUMAN.test(n) ? 'human-hud' : CAT.test(n) ? 'cat-hud' : 'home');
  for (const start of ['home', 'cat-hud', 'human-hud']) {
    const list = names.filter((n) => group(n) === start);
    if (!list.length) continue;
    await page.goto('about:blank');
    await page.goto(`${base}/dev/ui.html?shot#${start}`);
    await page.waitForSelector('body[data-backdrop=ready]');
    await page.waitForTimeout(1500);
    for (const n of list) {
      await page.evaluate((x) => window.uiDev.show(x), n);
      await page.waitForTimeout(start === 'home' ? 1900 : /reconnect|restart/.test(n) ? 1000 : 450);
      const spill = await page.evaluate(() => [...document.querySelectorAll('#ui button, #ui p, #ui h1, #ui h2, #ui span')].filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width && !e.closest('.sr, .logo, .podium-tags, .rows') && (e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).display !== 'inline' && getComputedStyle(e).textOverflow !== 'ellipsis' && !e.querySelector('.sweep, .gains') && !e.matches('.sweep') || r.right > innerWidth + 1 || r.left < -1);
      }).slice(0, 4).map((e) => `${e.className || e.tagName}: ${e.textContent.slice(0, 20)}`));
      if (spill.length) console.log('overflow', n, spill);
      await page.screenshot({ path: `${dir}/${n}.png` });
    }
  }
  console.log(`${names.length} screens at ${w}x${h}, ${problems} errors`);
} finally { await browser.close(); }
