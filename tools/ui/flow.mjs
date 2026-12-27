// Plays the real flow through the interface with three browsers: invite link, ready, start, both HUDs, results, play again.
// Usage: node tools/ui/flow.mjs <client url> <shots dir>. The server behind it needs short phases, e.g.
// PORT=10206 PHASE_COUNTDOWN_SECONDS=7 PHASE_PREPARATION_SECONDS=12 PHASE_PLAYING_SECONDS=24 PHASE_RESULTS_SECONDS=30.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const [url, dir] = process.argv.slice(2);
assert.ok(url && dir, 'usage: flow.mjs <client url> <shots dir>');
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] });
const problems = [], log = (s) => console.log('ok  ', s), state = (p, f) => p.evaluate(f);
const open = async (name, link) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, permissions: ['clipboard-read', 'clipboard-write'] }), page = await ctx.newPage();
  // Three clients share one GPU here; low quality keeps the timing honest on a busy machine.
  await ctx.addInitScript(() => localStorage.setItem('cat-act-normal.settings', localStorage.getItem('cat-act-normal.settings') ?? '{"quality":"low"}'));
  // The first look is random; fix it so that choosing another one always means something.
  await ctx.addInitScript(() => localStorage.setItem('cat-act-normal.profile', localStorage.getItem('cat-act-normal.profile') ?? '{"skin":"orange"}'));
  page.on('pageerror', (e) => problems.push(`${name}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`${name}: ${m.text()}`); });
  await page.goto(link);
  await page.getByTestId('net').filter({ hasText: 'open' }).waitFor();
  await page.getByTestId('name').fill(name);
  return page;
};
const shot = (p, n) => p.screenshot({ path: `${dir}/${n}.png`, timeout: 90000 });
try {
  const a = await open('小橘', `${url}/?debug=1`);
  await a.getByTestId('name').fill(' ');
  await a.getByTestId('create').click();
  assert.equal(await a.getByTestId('name').getAttribute('aria-invalid'), 'true');
  await a.getByTestId('name').fill('小橘');
  await a.getByTestId('open-collection').click();
  await a.getByTestId('cat-siamese').click(); await a.getByTestId('move-run').click(); await a.getByTestId('choose-cat').click();
  await a.keyboard.press('Escape');
  await a.getByTestId('map-cat_cafe').click();
  await a.waitForTimeout(1200);
  await shot(a, '01-home');
  await a.getByTestId('create').click();
  const code = await a.getByTestId('room-code').textContent();
  assert.match(code, /^[A-Z0-9]{5}$/);
  log(`empty name refused, cat chosen in the collection, room ${code} created`);

  await a.getByTestId('copy-link').click();
  const link = await a.evaluate(() => navigator.clipboard.readText());
  assert.ok(link.endsWith(`?room=${code}`));
  const guests = [await open('阿白', `${link}&debug=1`), await open('小黑', `${link}&debug=1`)], [b, c] = guests;
  assert.equal(await b.getByTestId('code').inputValue(), code);
  assert.ok(await a.getByTestId('start').isDisabled());
  await b.getByTestId('join-invite').click(); await c.getByTestId('join').click();
  await a.waitForFunction(() => document.querySelectorAll('[data-testid=players] li').length === 3);
  await b.getByTestId('pick-skin').click(); await b.getByTestId('skin-persian').click();
  assert.ok(await b.getByTestId('map-pet_store').isDisabled());
  await a.getByTestId('map-living_room').click();
  assert.ok(await a.getByTestId('start').isDisabled());
  await b.getByTestId('ready').click(); await c.getByTestId('ready').click();
  await a.waitForFunction(() => !document.querySelector('[data-testid=start]').disabled);
  await a.waitForTimeout(1200);
  await shot(a, '02-lobby-host'); await shot(b, '03-lobby-guest');
  log('two guests joined by invite link and by code, start unlocked only when all are ready');

  await a.getByTestId('start').click();
  await Promise.all([a, b, c].map((p) => p.getByTestId('reveal').waitFor()));
  const roles = await Promise.all([a, b, c].map((p) => state(p, () => window.__cat.store().role)));
  assert.equal(roles.filter((r) => r === 'human').length, 1);
  const all = [a, b, c], human = all[roles.indexOf('human')], [cat] = all.filter((_, i) => roles[i] === 'cat');
  await a.waitForTimeout(1200);
  await shot(human, '04-reveal-human'); await shot(cat, '05-reveal-cat');
  await Promise.all(all.map((p) => p.getByTestId('hud').waitFor({ timeout: 30000 })));
  await cat.locator('[data-phase=PREPARATION]').waitFor({ timeout: 60000 });
  await cat.getByTestId('prep-guide').waitFor(); await shot(cat, '06-prep-cat'); await shot(human, '07-prep-human');
  const want = await state(cat, () => window.__cat.store().copySkin);
  await cat.keyboard.press('KeyF');
  await cat.waitForFunction((s) => { const w = window.__cat, id = w.store().self.entityId; return w.entities().find((e) => e.id === id)?.skin === s; }, want);
  await cat.waitForTimeout(400); await shot(cat, '08-transform');
  log(`F turned the cat into ${want}, as announced`);
  await cat.locator('[data-phase=PLAYING]').waitFor({ timeout: 60000 });
  await cat.keyboard.press('Digit1'); await cat.waitForTimeout(500); await shot(cat, '09-disguised');
  if (await state(cat, () => window.__cat.store().own !== null)) assert.match(await cat.getByTestId('cat-status').textContent(), /偽裝中/);
  await cat.keyboard.press('KeyR'); await cat.getByTestId('skill-meow').waitFor(); await shot(cat, '10-skills');
  await cat.keyboard.press('Digit1');
  await cat.waitForFunction(() => window.__cat.store().self.cooldowns.meow);
  await human.keyboard.press('Digit1'); await human.keyboard.press('Digit5');
  await human.waitForFunction(() => window.__cat.store().self.cooldowns.sound_trace);
  await human.waitForTimeout(350); await shot(human, '11-human-hud');
  log('mimic pose, skill from the Q menu by number key, detect skills with cooldowns');
  await cat.keyboard.down('Tab'); await cat.getByTestId('scoreboard').waitFor(); await shot(cat, '12-scoreboard'); await cat.keyboard.up('Tab');
  await cat.getByTestId('scoreboard').waitFor({ state: 'detached' });
  await cat.keyboard.press('Escape'); await cat.getByTestId('pause-settings').click(); await cat.getByTestId('quality-medium').click();
  assert.equal(await state(cat, () => window.__cat.store().settings.quality), 'medium');
  await cat.getByTestId('quality-low').click(); await cat.getByTestId('pause-back').click(); await cat.getByTestId('resume').click();
  assert.equal(await state(cat, () => window.__cat.store().menu), 'none');
  log('scoreboard, pause menu and settings');

  await Promise.all(all.map((p) => p.getByTestId('results').waitFor({ timeout: 90000 })));
  await a.waitForTimeout(3500);
  await shot(a, '13-results-host'); await shot(b, '14-results-guest');
  assert.equal(await b.getByTestId('play-again').count(), 0);
  await a.getByTestId('play-again').click();
  await Promise.all(all.map((p) => p.getByTestId('players').waitFor()));
  await a.waitForTimeout(1000);
  assert.ok(await state(a, () => window.__cat.store().uiStage !== null));
  await shot(a, '15-lobby-again');
  await c.getByTestId('leave').click(); await c.getByTestId('quick').waitFor();
  await a.waitForFunction(() => document.querySelectorAll('[data-testid=players] li').length === 2);
  const memory = await state(a, () => window.__cat.render());
  log(`results, play again and leave; host renderer after one round: ${JSON.stringify(memory)}`);
  assert.deepEqual(problems, []);
  console.log('UI FLOW OK');
} catch (e) {
  for (const [i, ctx] of browser.contexts().entries()) await ctx.pages()[0]?.screenshot({ path: `${dir}/fail-${i}.png` }).catch(() => {});
  console.log(problems.slice(0, 8));
  throw e;
} finally { await browser.close(); }
