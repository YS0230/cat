// The human's clues in a real browser, against cats the test steers: witness hint, paw prints on every map and
// quality level, and F as a cat. About a minute per map.
//   E2E_BUILD=<dir> tsx tests/e2e/clues.mjs [shots dir=/tmp/cat-act-normal-shots/clues] [map]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { MESSY } from '../../shared/constants/index.ts';
import { clearLine } from '../../shared/sim/sight.ts';
import { navGraphFor } from '../../server/src/game/npc/nav/navGraph.ts';
import { Bot, sleep } from './lib/bot.mjs';
import { inMatch, joinRoom, launch, openPage, phase, problems, store, until, walk } from './lib/browser.mjs';
import { MAPS, route, spotFor } from './lib/route.mjs';
import { phases, startServer } from './lib/server.mjs';

const shots = process.argv[2] ?? '/tmp/cat-act-normal-shots/clues', only = process.argv[3];
mkdirSync(shots, { recursive: true });
const server = await startServer({ env: phases(1, 3, 70, 5), port: Number(process.env.E2E_PORT ?? 0) }), browser = await launch(), report = [];
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const clues = (p) => p.evaluate(() => window.__cat.clues());
const shot = (p, n) => p.screenshot({ path: `${shots}/${n}.png`, timeout: 60000 });
const length = (l) => l.slice(1).reduce((n, p, i) => n + flat(p, l[i]), 0);

/** A stage on the map: where the thief strikes, where it walks to in the open, and where the human stands to see both. */
function stage(map) {
  const nav = navGraphFor(MAPS[map]), floor = [...nav.roomy].filter((_, i) => i % 9 === 0).map((n) => ({ x: nav.x[n], y: nav.y[n], z: nav.z[n] })).filter((p) => p.y < 0.3);
  const sees = (from, to) => [1.5, 2.3].every((h) => clearLine(MAPS[map].colliders, { ...from, y: from.y + h }, { ...to, y: to.y + 0.1 }));
  let best = null;
  for (const o of MAPS[map].interactables.filter((i) => MESSY[i.kind])) {
    const s = spotFor(map, o);
    if (!s || s.y > 0.3) continue;
    for (const e of floor) {
      const d = flat(s, e);
      if (d < 3.5 || d > 5.5) continue;
      const mid = { x: (s.x + e.x) / 2, y: s.y, z: (s.z + e.z) / 2 };
      for (const v of floor) {
        const near = Math.min(flat(v, s), flat(v, e), flat(v, mid));
        if (near < 3 || flat(v, mid) > 4.6 || !sees(v, s) || !sees(v, e) || !sees(v, mid)) continue;
        // Room for the camera behind the human.
        const back = { x: v.x + ((v.x - mid.x) / flat(v, mid)) * 2.6, y: 1.6, z: v.z + ((v.z - mid.z) / flat(v, mid)) * 2.6 };
        if (!clearLine(MAPS[map].colliders, { ...v, y: 1.6 }, back)) continue;
        const score = d - flat(v, mid) * 0.5;
        if (best && score <= best.score) continue;
        const way = route(map, s, e);
        if (way && length(way) < d * 1.25) best = { score, o, s, e, mid, v };
      }
    }
  }
  assert.ok(best, `${map}: a place to watch from`);
  return best;
}
/** Turns the real camera until the point is under the crosshair. */
async function aim(page, target) {
  for (let i = 0; i < 6; i++) {
    const c = await page.evaluate(() => window.__cat.camera()), [x, y, z] = c.pos, d = Math.hypot(target.x - x, target.z - z);
    await page.evaluate(([yaw, pitch]) => window.__cat.look(yaw, pitch), [Math.atan2(target.x - x, target.z - z), Math.atan2(y - target.y - 0.28, d)]);
    await sleep(130);
  }
}

/** Joins rooms until the browser is the human. As a cat it shows F instead. */
async function asHuman(page, map, seen) {
  for (let i = 0; i < 25; i++) {
    const host = await new Bot('A').open(server.port), third = await new Bot('B').open(server.port);
    await host.create(map); await third.join(host.code); third.send('READY', { ready: true });
    await joinRoom(page, host.code);
    await host.until('all ready', () => host.room.players.filter((p) => p.ready).length === 2);
    host.send('PLAYER_ACTION', { kind: 'start' });
    await inMatch(page);
    for (const b of [host, third]) b.run();
    if (await store(page, 'role') === 'human') return [host, third];
    if (!seen.cat) {
      seen.cat = true;
      await phase(page, 'PREPARATION');
      await until(page, 'a look to copy', () => window.__cat.store().copySkin && window.__cat.store().own);
      const before = (await store(page, 'own')).skin, promised = await store(page, 'copySkin');
      await shot(page, 'cat-before-F');
      await page.keyboard.press('KeyF');
      await until(page, 'a new look', (s) => window.__cat.store().own.skin !== s, before);
      const { skin } = await store(page, 'own');
      assert.equal(await store(page, 'menu'), 'none', 'no menu');
      await sleep(400); await shot(page, 'cat-after-F');
      report.push(`F: ${before} -> ${skin} (announced ${promised})`);
    }
    await page.evaluate(() => window.__cat.commands.leaveRoom());
    await until(page, 'home', () => window.__cat.store().room === null);
    host.drop(); third.drop();
    await sleep(300);
  }
  throw new Error('never the human');
}

async function play(map, seen) {
  const page = await openPage(browser, server.url, '小橘', { quality: 'medium' }), at = stage(map), cats = await asHuman(page, map, seen), [thief, other] = cats;
  await phase(page, 'PLAYING');
  const { id } = await page.evaluate(() => ({ id: window.__cat.self().entityId }));
  assert.equal(await page.getByTestId('task').count(), 0, 'no tasks for the human');
  await Promise.all([walk(page, map, at.v, { near: 0.4 }), thief.go(at.s, 0.2)]);
  await page.evaluate(([v, m]) => window.__cat.look(Math.atan2(m.x - v.x, m.z - v.z), 0.42), [at.v, at.mid]);
  await sleep(900);
  // A prank on the human's screen.
  thief.send('INTERACT_OBJECT', { objectId: at.o.id });
  await until(page, 'witness hint', () => window.__cat.clues().witnessed > 0, null, 3000);
  await sleep(330); await shot(page, `witness-${map}`);
  await thief.until('free again', () => !thief.self.locked);
  await thief.go(at.e, 0.25);
  await page.evaluate(([v, m]) => window.__cat.look(Math.atan2(m.x - v.x, m.z - v.z), 0.42), [at.v, at.mid]);
  await sleep(350);
  const { prints } = await clues(page);
  assert.ok(prints >= 6, `${map}: ${prints} prints`);
  await shot(page, `prints-${map}-medium`);
  for (const quality of ['low', 'high', 'medium']) {
    await page.evaluate((q) => { const s = window.__cat.store(); s.set({ settings: { ...s.settings, quality: q } }); }, quality);
    await sleep(900);
    if (quality !== 'medium') await shot(page, `prints-${map}-${quality}`);
  }
  assert.equal(thief.of('WORLD_EVENT').concat(other.of('WORLD_EVENT')).filter((e) => e.e === 'witness').length, 0);
  assert.equal((await page.evaluate(() => window.__cat.self())).entityId, id);
  const stats = await page.evaluate(() => { const s = window.__cat.stats(), r = window.__cat.render(); return { fps: Math.round(1000 / s.avg), p95ms: +s.p95.toFixed(1), calls: r.calls }; });
  report.push(`${map}: ${at.o.id} ${MESSY[at.o.kind]}, ${prints} prints, ${JSON.stringify(stats)}`);
  await page.context().close();
  for (const b of cats) b.drop();
}

try {
  const seen = { cat: false };
  for (const m of Object.keys(MAPS)) if (!only || only === m) await play(m, seen);
  assert.deepEqual(problems, []);
  assert.equal(server.stderr, '');
  console.log(report.join('\n')); console.log('CLUES OK');
} catch (e) {
  console.log(report.join('\n'), problems.slice(0, 5), server.stderr.slice(0, 1500));
  for (const c of browser.contexts()) await c.pages()[0]?.screenshot({ path: `${shots}/fail.png` }).catch(() => {});
  throw e;
} finally { await browser.close(); await server.stop(); }
process.exit();
