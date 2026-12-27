// Real browsers playing through the interface. The page's read-only ?debug=1 hook is used for observation and steering the view.
import { chromium, firefox, webkit } from 'playwright';
import { sleep } from './bot.mjs';
import { route } from './route.mjs';

export { sleep };
const ENGINES = {
  chrome: () => chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal', '--enable-precise-memory-info', '--js-flags=--expose-gc', '--autoplay-policy=no-user-gesture-required'] }),
  firefox: () => firefox.launch({ firefoxUserPrefs: { 'webgl.force-enabled': true } }),
  webkit: () => webkit.launch(),
};
export const launch = (engine = 'chrome') => ENGINES[engine]();

/** Errors the test did not cause. */
export const problems = [];

export async function openPage(browser, url, name, { quality = 'low', width = 1280, height = 720, context = {} } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, ...context }), page = await ctx.newPage();
  await ctx.addInitScript(([q, n]) => {
    localStorage.setItem('cat-act-normal.settings', localStorage.getItem('cat-act-normal.settings') ?? JSON.stringify({ quality: q }));
    localStorage.setItem('cat-act-normal.profile', localStorage.getItem('cat-act-normal.profile') ?? JSON.stringify({ name: n, skin: 'orange' }));
  }, [quality, name]);
  page.on('pageerror', (e) => problems.push(`${name}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`${name}: ${m.text()}`); });
  page.on('crash', () => problems.push(`${name}: page crashed`));
  await page.goto(`${url}${url.includes('?') ? '&' : '?'}debug=1`);
  await online(page);
  return page;
}
export const online = (page) => page.waitForFunction(() => window.__cat?.store().net === 'open', null, { timeout: 30000 });
export const store = (page, key) => page.evaluate((k) => window.__cat.store()[k], key);
export const phase = (page, p, timeout = 60000) => page.waitForFunction((x) => window.__cat.store().room?.phase === x, p, { timeout });
export const inMatch = (page) => page.waitForFunction(() => window.__cat.loaded() && window.__cat.self(), null, { timeout: 60000 });

export async function createRoom(page, map) {
  await page.getByTestId(`map-${map}`).click();
  await page.getByTestId('create').click();
  return page.getByTestId('room-code').textContent();
}
export async function joinRoom(page, code) {
  await page.getByTestId('code').fill(code);
  await page.getByTestId('join').click();
  await page.getByTestId('ready').click();
}

/** Solo practice from the home page. */
export async function startSolo(page, { map = 'living_room', role = 'cat', players = 5, difficulty = 'normal' } = {}) {
  await page.getByTestId(`map-${map}`).click();
  await page.getByTestId('solo-setup').click();
  await page.getByTestId(`players-${players}`).click();
  await page.getByTestId(`difficulty-${difficulty}`).click();
  await page.getByTestId('solo-done').click();
  await page.getByTestId(`role-${role}`).click();
  await page.getByTestId('solo').click();
}

/** Turns the view towards a point for as long as `W` is held; resolves when within `near` metres or after `ms`. */
const follow = (page, way, near, ms) => page.evaluate(({ way, near, ms }) => new Promise((done) => {
  const w = window.__cat, end = performance.now() + ms, goal = way[way.length - 1];
  let i = 0, old = null, turn = 0, stuck = 0;
  const iv = setInterval(() => {
    const s = w.self()?.state;
    if (!s) { if (performance.now() > end) { clearInterval(iv); done(false); } return; }
    if (Math.hypot(goal.x - s.x, goal.z - s.z) <= near) { clearInterval(iv); return done(true); }
    if (performance.now() > end) { clearInterval(iv); return done(false); }
    while (i < way.length - 1 && Math.hypot(way[i].x - s.x, way[i].z - s.z) < 0.3) i++;
    if (old && Math.hypot(s.x - old.x, s.z - old.z) < 0.02 && !w.store().self?.locked) { if (++stuck > 5) { turn = turn > 0 ? -1.3 : 1.3; stuck = 0; setTimeout(() => { turn = 0; }, 500); } } else stuck = 0;
    old = { x: s.x, z: s.z };
    w.look(Math.atan2(way[i].x - s.x, way[i].z - s.z) + turn, 0.35);
  }, 60);
}), { way, near, ms });

/** Walks with the keyboard along a real route. */
export async function walk(page, map, to, { near = 0.3, ms = 15000, run = false } = {}) {
  const at = await page.evaluate(() => window.__cat.self().state), way = route(map, at, to) ?? [to];
  // Another element (a button that was clicked) must not swallow the keys.
  await page.evaluate(() => document.activeElement?.blur());
  if (run) await page.keyboard.down('Shift');
  await page.keyboard.down('KeyW');
  const ok = await follow(page, [...way, to], near, ms);
  await page.keyboard.up('KeyW');
  if (run) await page.keyboard.up('Shift');
  return ok;
}
/** Waits for a condition on the page, with a readable error. */
export const until = (page, what, fn, arg, timeout = 8000) => page.waitForFunction(fn, arg, { timeout })
  .catch(async () => { throw new Error(`${what}: ${await page.evaluate(() => { const s = window.__cat.store(); return JSON.stringify({ phase: s.room?.phase, menu: s.menu, own: s.own, prompt: s.prompt, toasts: s.toasts.map((t) => t.text) }); })}`); });
