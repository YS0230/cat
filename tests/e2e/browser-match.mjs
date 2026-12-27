// A real match in three isolated browsers, filled up with protocol bots, played with keyboard and mouse:
// transform, mischief, hide, catch, respawn, results, play again.
//   tsx tests/e2e/browser-match.mjs [map=living_room] [players=3] [shots dir]
//   FULL=1 plays with the real phase lengths, about eight minutes.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { Bot } from './lib/bot.mjs';
import { createRoom, inMatch, joinRoom, launch, openPage, phase, problems, sleep, store, until, walk } from './lib/browser.mjs';
import { MAPS, spotFor } from './lib/route.mjs';
import { phases, startServer } from './lib/server.mjs';

const map = process.argv[2] ?? 'living_room', players = Number(process.argv[3] ?? 3), shots = process.argv[4] ?? `/tmp/cat-act-normal-shots/${map}-${players}`;
assert.ok(MAPS[map] && players >= 3 && players <= 9);
mkdirSync(shots, { recursive: true });
const full = process.env.FULL === '1', server = await startServer({ env: full ? {} : phases(4, 8, 50, 25) }), browser = await launch(), did = [];
const shot = (p, n) => p.screenshot({ path: `${shots}/${n}.png`, timeout: 60000 });
const ownId = (p) => p.evaluate(() => window.__cat.self()?.entityId);

/** Presses E at the nearest object of the wanted sort until the state says it worked. */
async function use(page, filter, worked) {
  const at = await page.evaluate(() => window.__cat.self().state);
  const list = MAPS[map].interactables.filter((o) => filter(o) && spotFor(map, o)).sort((a, b) => Math.hypot(a.pos.x - at.x, a.pos.z - at.z) - Math.hypot(b.pos.x - at.x, b.pos.z - at.z));
  for (const o of list.slice(0, 5)) {
    if (!(await walk(page, map, spotFor(map, o), { ms: 12000 }))) continue;
    await sleep(250);
    if ((await store(page, 'prompt'))?.objectId !== o.id) continue;
    await page.keyboard.press('KeyE');
    if (await page.waitForFunction(worked, null, { timeout: 2500 }).catch(() => null)) return o.id;
  }
  return null;
}
try {
  const pages = await Promise.all(['小橘', '阿白', '小黑'].map((n) => openPage(browser, server.url, n)));
  const code = await createRoom(pages[0], map);
  for (const p of pages.slice(1)) await joinRoom(p, code);
  const bots = [];
  for (let i = 3; i < players; i++) { const b = await new Bot(`機器${i}`).open(server.port); await b.join(code); b.send('READY', { ready: true }); bots.push(b); }
  await until(pages[0], 'start unlocked', () => !document.querySelector('[data-testid=start]').disabled);
  await pages[0].getByTestId('start').click();
  await Promise.all(pages.map(inMatch));
  const roles = await Promise.all(pages.map((p) => store(p, 'role'))), cats = pages.filter((_, i) => roles[i] === 'cat'), human = pages[roles.indexOf('human')] ?? null;
  const botHuman = bots.find((b) => b.role === 'human');
  assert.equal(roles.filter((r) => r === 'human').length + (botHuman ? 1 : 0), 1, 'exactly one human');
  const [bait, thief] = cats;
  for (const b of bots) if (b.role === 'cat') b.playCat(); else b.run();

  await Promise.all(cats.map((p) => phase(p, 'PREPARATION')));
  await until(bait, 'a look to copy', () => window.__cat.store().own && window.__cat.store().copySkin);
  const old = (await store(bait, 'own')).skin;
  await bait.keyboard.press('KeyF');
  await until(bait, 'new look', (s) => window.__cat.store().own?.skin !== s, old);
  const look = (await store(bait, 'own')).skin;
  const id = await ownId(bait);
  await until(thief, 'an ally sees the new look', ([i, s]) => window.__cat.entities().find((e) => e.id === i)?.skin === s, [id, look]);
  did.push('transform');
  await Promise.all(cats.map((p) => phase(p, 'PLAYING')));

  const mischief = (async () => {
    const box = await use(thief, (o) => o.kind === 'box', () => window.__cat.store().own?.hidden === true);
    assert.ok(box, 'climbed into a box with E');
    await sleep(500);
    await shot(thief, 'hidden');
    const hid = await ownId(thief);
    if (human) assert.ok(!(await human.evaluate((i) => window.__cat.entities().some((e) => e.id === i), hid)), 'the human does not see it');
    await thief.keyboard.press('KeyE');
    await until(thief, 'out of the box', () => window.__cat.store().own?.hidden === false);
    did.push('hide');
    const prank = await use(thief, (o) => o.kind !== 'box', () => window.__cat.store().self.score > 0);
    assert.ok(prank, 'a prank scored');
    await shot(thief, 'mischief');
    did.push(`mischief (${prank})`);
  })();
  const hunt = (async () => {
    const hits = () => bait.evaluate(() => window.__cat.self()?.entityId);
    if (human) {
      await human.mouse.click(640, 360); // captures the pointer, no swing yet
      await until(human, 'pointer lock', () => document.pointerLockElement !== null);
      // The bait stays put while the human runs up to it with the keyboard and presses Q.
      for (let i = 0; i < 6 && (await store(human, 'self')).catches === 0; i++) {
        const target = await human.evaluate((x) => window.__cat.entities().find((e) => e.id === x), id);
        if (!target) break;
        await walk(human, map, target, { near: 1.1, ms: 14000, run: true });
        await human.evaluate((x) => { const w = window.__cat, s = w.self().shown, t = w.entities().find((e) => e.id === x); w.look(Math.atan2(t.x - s.x, t.z - s.z), 0.45); }, id);
        await sleep(200);
        if (i === 0) await shot(human, 'human');
        await human.keyboard.press('KeyQ');
        await sleep(2700);
      }
      assert.ok((await store(human, 'self')).catches >= 1, 'the human caught the cat with a click');
    } else {
      botHuman.think = () => { const e = botHuman.ents.get(id); if (e && botHuman.walkTo(e, 1.1, true)) botHuman.swing(e); };
      await botHuman.until('catch', () => botHuman.self.catches >= 1, 30000);
      botHuman.think = null; botHuman.halt();
    }
    did.push(`catch (${human ? 'browser' : 'bot'} human)`);
    await until(bait, 'respawn with a new entity', (old) => window.__cat.self() && window.__cat.self().entityId !== old && window.__cat.store().own?.action !== 'caught', id, 8000);
    assert.notEqual(await hits(), id);
    assert.ok(await walk(bait, map, MAPS[map].catSpawns[0], { ms: 9000, near: 1.2 }) || true);
    await shot(bait, 'respawned');
    did.push('respawn');
  })();
  await Promise.all([mischief, hunt]);
  const stats = await Promise.all(pages.map((p) => p.evaluate(() => { const s = window.__cat.stats(); return { fps: Math.round(1000 / s.avg), p95: Math.round(s.p95) }; })));

  await Promise.all(pages.map((p) => p.getByTestId('results').waitFor({ timeout: full ? 420000 : 70000 })));
  // Read first: on a busy machine a screenshot may take longer than the results stay.
  const results = await Promise.all(pages.map((p) => store(p, 'results')));
  await sleep(2500);
  await shot(pages[0], 'results');
  assert.equal(results[0].players.length, players);
  assert.deepEqual(results[1], results[0]); assert.deepEqual(results[2], results[0]);
  did.push('results');
  await pages[0].getByTestId('play-again').click();
  await Promise.all(pages.map((p) => p.getByTestId('players').waitFor()));
  for (const p of pages.slice(1)) await p.getByTestId('ready').click();
  for (const b of bots) { b.stop(); b.think = null; b.send('READY', { ready: true }); }
  await until(pages[0], 'start unlocked again', () => !document.querySelector('[data-testid=start]').disabled);
  await pages[0].getByTestId('start').click();
  await Promise.all(pages.map(inMatch));
  did.push('second match');
  assert.deepEqual(problems, []);
  assert.equal(server.stderr, '');
  console.log(`BROWSER MATCH OK ${map}, ${players} players: ${did.join(', ')}; fps ${stats.map((s) => s.fps)}, winner ${results[0].winner}`);
} catch (e) {
  console.log(`${map}, ${players} players, got as far as: ${did.join(', ')}`, problems.slice(0, 5));
  for (const [i, c] of browser.contexts().entries()) await c.pages()[0]?.screenshot({ path: `${shots}/fail-${i}.png` }).catch(() => {});
  throw e;
} finally { await browser.close(); await server.stop(); }
// Bots may still hold sockets.
process.exit();
