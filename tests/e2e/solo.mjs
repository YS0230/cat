// Solo practice and computer players through the interface: one browser as human and as cat to the results and
// again, then two browsers with computers, including the human's lost connection.
//   E2E_BUILD=<dir> tsx tests/e2e/solo.mjs [shots dir=/tmp/cat-act-normal-shots/solo]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { createRoom, inMatch, joinRoom, launch, openPage, phase, problems, sleep, store, until, walk } from './lib/browser.mjs';
import { MAPS, spotFor } from './lib/route.mjs';
import { phases, startServer } from './lib/server.mjs';

const shots = process.argv[2] ?? '/tmp/cat-act-normal-shots/solo';
mkdirSync(shots, { recursive: true });
const server = await startServer({ env: phases(2, 5, 35, 25) }), browser = await launch(), did = [];
const shot = (p, n) => p.screenshot({ path: `${shots}/${n}.png`, timeout: 60000 });
const room = (p) => store(p, 'room');
const labels = (r) => r.players.filter((p) => p.isBot).length;
const start = async (p) => { await until(p, 'start unlocked', () => !document.querySelector('[data-testid=start]').disabled); await p.getByTestId('start').click(); };

/** Plays one match in the wanted role up to the results. */
async function round(page, role, players, name) {
  await inMatch(page);
  assert.equal(await store(page, 'role'), role);
  assert.equal((await room(page)).players.length, players);
  await phase(page, 'PLAYING');
  assert.equal(labels(await room(page)), 0, 'nobody is labelled during the match');
  // The human is shown no cats until the match begins.
  await until(page, 'cats in sight', () => window.__cat.entities().length > 1);
  const before = await page.evaluate(() => window.__cat.entities().map((e) => [e.id, e.x, e.z]));
  const { map } = await room(page);
  if (role === 'cat') {
    const at = await page.evaluate(() => window.__cat.self().state);
    const near = MAPS[map].interactables.filter((o) => o.kind !== 'box' && spotFor(map, o)).sort((a, b) => Math.hypot(a.pos.x - at.x, a.pos.z - at.z) - Math.hypot(b.pos.x - at.x, b.pos.z - at.z));
    for (const o of near.slice(0, 4)) {
      if (!(await walk(page, map, spotFor(map, o), { ms: 9000 }))) continue;
      await sleep(250); await page.keyboard.press('KeyE'); await sleep(600);
      if ((await store(page, 'self'))?.score > 0) break;
    }
  } else {
    assert.equal(await page.getByTestId('task').count(), 0, 'the human has no tasks');
    await page.getByTestId('slot-catch').waitFor();
    const goal = await page.evaluate(() => { const s = window.__cat.self().state; return window.__cat.entities().filter((e) => e.id !== window.__cat.self().entityId).sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[0]; });
    if (goal) await walk(page, map, goal, { ms: 5000, near: 1.2 });
    await page.mouse.click(640, 360); await sleep(300);
    await page.keyboard.press('KeyQ');
  }
  await shot(page, `match-${name}`);
  await until(page, 'the others move', (old) => {
    const now = new Map(window.__cat.entities().map((e) => [e.id, e]));
    return old.some(([id, x, z]) => now.has(id) && Math.hypot(now.get(id).x - x, now.get(id).z - z) > 0.5);
  }, before, 15000);
  await page.getByTestId('results').waitFor({ timeout: 70000 });
  const results = await store(page, 'results');
  assert.equal(results.players.length, players);
  assert.ok(results.players.some((p) => p.id !== undefined && p.score > 0));
  await until(page, 'labels in the results', (n) => document.querySelectorAll('[data-testid=results] .rows .bot').length === n, players - 1);
  await sleep(2500);
  await shot(page, `results-${name}`);
  return results;
}

try {
  const page = await openPage(browser, server.url, '小橘');
  await sleep(1500);
  await shot(page, 'home');
  await page.getByTestId('solo-setup').click();
  await page.getByTestId('players-4').click();
  await page.getByTestId('difficulty-easy').click();
  await shot(page, 'home-setup');
  await page.getByTestId('solo-done').click();
  await page.getByTestId('role-human').click();
  await page.getByTestId('solo').click();
  await round(page, 'human', 4, 'human');
  did.push('solo as human');
  await page.getByTestId('play-again').click();
  await page.getByTestId('players').waitFor();
  assert.equal(labels(await room(page)), 3);
  await shot(page, 'lobby-after-solo');

  // The same room again, now as a cat, with one more computer.
  await page.getByTestId('role-cat').click();
  await page.getByTestId('difficulty-hard').click();
  await page.getByTestId('add-bot').click();
  await until(page, 'five seats', () => window.__cat.store().room.players.length === 5 && window.__cat.store().room.botDifficulty === 'hard');
  await start(page);
  await round(page, 'cat', 5, 'cat');
  did.push('again as cat');
  await page.getByTestId('play-again').click();
  await page.getByTestId('players').waitFor();
  await start(page);
  await inMatch(page);
  did.push('third match');
  await page.context().close();

  /* ---------- two people and computers ---------- */
  const [a, b] = await Promise.all(['小橘', '阿白'].map((n) => openPage(browser, server.url, n)));
  const code = await createRoom(a, 'cat_cafe');
  for (let i = 0; i < 8; i++) await a.getByTestId('add-bot').click();
  await until(a, 'nine seats', () => window.__cat.store().room.players.length === 9);
  assert.equal(await a.getByTestId('add-bot').count(), 0, 'nothing to add in a full room');
  await joinRoom(b, code);
  await until(a, 'a computer made room', () => { const r = window.__cat.store().room; return r.players.length === 9 && r.players.filter((p) => p.isBot).length === 7; });
  assert.equal(await b.getByTestId('remove-bot').count() + await b.getByTestId('difficulty-hard').count(), 0, 'guests have no controls');
  assert.equal(await a.getByTestId('role-human').count() + await b.getByTestId('role-human').count(), 2, 'both choose their role');
  await shot(a, 'lobby-host'); await shot(b, 'lobby-guest');
  // Fewer computers make it likelier that a person is the human, who is needed below.
  for (let n = 6; n >= 1; n--) { await a.getByTestId('remove-bot').last().click(); await until(a, 'one fewer', (k) => window.__cat.store().room.players.filter((p) => p.isBot).length === k, n); }
  did.push('mixed lobby');

  let human = null;
  for (let i = 0; i < 8 && !human; i++) {
    await start(a);
    await Promise.all([a, b].map(inMatch));
    const roles = await Promise.all([a, b].map((p) => store(p, 'role')));
    human = [a, b][roles.indexOf('human')] ?? null;
    await Promise.all([a, b].map((p) => phase(p, 'PLAYING')));
    if (!human) {
      await a.getByTestId('results').waitFor({ timeout: 70000 });
      await a.getByTestId('play-again').click();
      await Promise.all([a, b].map((p) => p.getByTestId('players').waitFor()));
      await b.getByTestId('ready').click();
    }
  }
  assert.ok(human, 'a person was the human within eight matches');
  const cat = human === a ? b : a, where = () => cat.evaluate(() => JSON.stringify(window.__cat.entities().filter((e) => e.id !== window.__cat.self().entityId).map((e) => [e.id, +e.x.toFixed(2), +e.z.toFixed(2)])));
  await sleep(2000);
  // Chrome asks for this only on a page without its own icon.
  await human.route('**/favicon.ico', (r) => r.fulfill({ status: 204 }));
  await human.goto(`${server.url}/health`); // leaves the game, same origin
  await cat.getByTestId('paused').waitFor({ timeout: 10000 });
  await sleep(1200);
  const still = await where();
  await shot(cat, 'paused-away');
  await sleep(2500);
  assert.equal(await where(), still, 'everybody stands still');
  await human.goto(`${server.url}/?debug=1`);
  await until(cat, 'the human is back', () => window.__cat.store().room.pause?.state === 'back', null, 30000);
  await shot(cat, 'paused-back');
  await until(cat, 'the match goes on', () => !window.__cat.store().room.pause, null, 15000);
  await sleep(3000);
  assert.notEqual(await where(), still, 'computers move again');
  did.push('pause and resume');
  await cat.getByTestId('results').waitFor({ timeout: 70000 });
  const results = await Promise.all([a, b].map((p) => store(p, 'results')));
  assert.deepEqual(results[0], results[1]);
  await sleep(2500);
  await shot(cat, 'results-mixed');
  await Promise.all([a, b].map((p) => p.context().close()));
  did.push('mixed match');
  assert.deepEqual(problems, []);
  assert.equal(server.stderr, '');
  console.log(`SOLO OK: ${did.join(', ')}`);
} catch (e) {
  console.log(`got as far as: ${did.join(', ')}`, problems.slice(0, 5), server.stderr.slice(0, 1500));
  for (const [i, c] of browser.contexts().entries()) await c.pages()[0]?.screenshot({ path: `${shots}/fail-${i}.png` }).catch(() => {});
  throw e;
} finally { await browser.close(); await server.stop(); }
process.exit();
