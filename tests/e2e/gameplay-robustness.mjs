// Catch and respawn, focus loss, menus, WebGL context loss, and seat takeover. Leaks are measured by client-memory.mjs.
//   npm run e2e:build && npx tsx tests/e2e/gameplay-robustness.mjs [rttMs] [map]
import assert from 'node:assert/strict';
import { MAPS } from '../../shared/maps/index.ts';
import { call, setup, sleep } from './gameplay-harness.mjs';
import { walk as walkTo } from './lib/browser.mjs';

const h = await setup({ rtt: Number(process.argv[2] ?? 100), map: process.argv[3] ?? 'living_room', seconds: 110 });
const self = (page) => page.evaluate(() => window.__cat.self());
const speed = async (page) => { const s = await self(page); return Math.hypot(s.state.vx, s.state.vz); };
const playing = (page) => page.waitForFunction(() => window.__cat.store().room?.phase === 'PLAYING', null, { timeout: 15000 });

try {
  const pages = await h.join();
  const { human, cat1, cat2 } = await h.start(pages);
  await playing(human); await playing(cat1);

  // Blur while running: the cat must stop although no keyup arrives.
  await cat1.keyboard.down('KeyW'); await sleep(500);
  await cat1.evaluate(() => window.dispatchEvent(new Event('blur')));
  await sleep(500);
  assert.ok(await speed(cat1) < 0.05, 'blur releases keys');
  await cat1.keyboard.up('KeyW');
  // A menu stops movement and frees the pointer; closing it by its key restores control.
  await cat1.keyboard.down('KeyW'); await sleep(200);
  await cat1.keyboard.press('KeyR'); await sleep(500);
  assert.deepEqual(await cat1.evaluate(() => [window.__cat.store().menu, document.pointerLockElement === null]), ['skills', true]);
  assert.ok(await speed(cat1) < 0.05, 'a menu stops movement');
  await cat1.keyboard.up('KeyW');
  await cat1.keyboard.press('KeyR');
  await cat1.keyboard.press('Escape'); assert.equal(await cat1.evaluate(() => window.__cat.store().menu), 'pause');
  await call(cat1, 'resume');

  // Closing a menu before the browser confirms the pointer release must not open the pause menu.
  await sleep(1500);
  await cat1.evaluate(() => { const s = window.__cat.store(); s.set({ menu: 'skills' }); s.set({ menu: 'none' }); });
  await sleep(800);
  assert.equal(await cat1.evaluate(() => window.__cat.store().menu), 'none', 'a quick menu does not end in pause');

  // Hiding: walk the other cat to a box, climb in with E, vanish for the human, climb out again.
  const boxes = MAPS[process.argv[3] ?? 'living_room'].interactables.filter((o) => o.kind === 'box').map((o) => ({ id: o.id, ...o.pos }));
  const walk = cat2.evaluate((boxes) => new Promise((done) => {
    const w = window.__cat, end = performance.now() + 14000; let old = null, stuck = 0, turn = 0;
    const iv = setInterval(() => {
      const s = w.self().state, box = boxes.sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[0];
      if (w.store().prompt?.objectId === box.id || performance.now() > end) { clearInterval(iv); return done(w.store().prompt?.objectId ?? null); }
      stuck = old && Math.hypot(s.x - old.x, s.z - old.z) < 0.05 ? stuck + 1 : 0; old = { x: s.x, z: s.z };
      if (stuck > 2) { turn = turn > 0 ? -1.3 : 1.3; setTimeout(() => { turn = 0; }, 900); stuck = 0; }
      w.look(Math.atan2(box.x - s.x, box.z - s.z) + turn, 0.35);
    }, 100);
  }), boxes);
  await cat2.keyboard.down('KeyW');
  const box = await walk;
  await cat2.keyboard.up('KeyW');
  const hider = (await self(cat2)).entityId;
  const boxState = () => cat2.evaluate(() => { const s = window.__cat.store(); return JSON.stringify({ own: s.own, prompt: s.prompt, menu: s.menu, toasts: s.toasts, at: window.__cat.self().state }); });
  const waitHidden = (want) => cat2.waitForFunction((w) => window.__cat.store().own?.hidden === w, want, { timeout: 3000 })
    .catch(async () => { throw new Error(`hidden never became ${want} at ${box}: ${await boxState()}`); });
  if (box) {
    await cat2.keyboard.press('KeyE');
    await waitHidden(true);
    await sleep(500);
    assert.ok(!(await human.evaluate((id) => window.__cat.entities().some((e) => e.id === id), hider)), 'the human does not receive a hidden cat');
    await cat2.screenshot({ path: `${h.shots}/hidden.png` });
    await cat2.keyboard.press('KeyE');
    await waitHidden(false);
  }
  console.log('hid in', box);

  // Looking around on the spot: the human turns on its own screen, and a swing shows everyone the right way.
  const bodyYaw = (page) => page.evaluate(() => { const w = window.__cat; return w.entities().find((e) => e.kind === 'human').yaw; });
  const off = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  const aim = (await human.evaluate(() => window.__cat.camera().yaw)) + 2;
  await human.evaluate((y) => window.__cat.look(y, 0.4), aim);
  await sleep(1200);
  assert.ok(off(await bodyYaw(human), aim) < 0.7, 'the body follows the view');
  console.log('idle facing seen by a cat is off by', off(await bodyYaw(cat1), aim).toFixed(2), 'rad');
  await human.evaluate(() => document.getElementById('game').dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true })));
  await sleep(700);
  const lockYaw = await bodyYaw(human);
  assert.ok(off(await bodyYaw(cat1), lockYaw) < 0.25, 'cats see the swing in the direction the human sees');

  // The human hunts one particular player cat (the test knows the id, the human client does not).
  const target = (await self(cat1)).entityId;
  const jumps = cat1.evaluate(() => new Promise((done) => {
    const from = window.__cat.self().entityId; let frames = 0, last = null; const after = [];
    const tick = () => {
      const s = window.__cat.self();
      if (s && s.entityId !== from && s.shown) { if (last) after.push(Math.hypot(s.shown.x - last.x, s.shown.z - last.z)); last = { x: s.shown.x, z: s.shown.z }; if (++frames > 40) return done(after); }
      if (window.__cat.store().results) return done(null);
      requestAnimationFrame(tick);
    }; tick();
  }));
  jumps.catch(() => {}); // a failure below closes the page first
  const map = process.argv[3] ?? 'living_room', deadline = Date.now() + 40000;
  let caught = false;
  while (!caught && Date.now() < deadline) {
    const at = await human.evaluate((id) => window.__cat.entities().find((e) => e.id === id), target);
    if (!at) break;
    await walkTo(human, map, at, { near: 1.1, ms: 9000, run: true });
    await human.evaluate((id) => { const w = window.__cat, s = w.self().shown, t = w.entities().find((e) => e.id === id); if (t) w.look(Math.atan2(t.x - s.x, t.z - s.z), 0.45); }, target);
    await sleep(200);
    await human.evaluate(() => document.getElementById('game').dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true })));
    caught = await human.waitForFunction(() => window.__cat.store().self?.catches > 0, null, { timeout: 2700 }).then(() => true, () => false);
  }
  assert.ok(caught, 'the human reaches and catches the cat');
  const after = await jumps;
  console.log('caught', caught, 'largest frame step after respawn', after && Math.max(...after).toFixed(3));
  assert.ok(after && Math.max(...after) < 0.15, 'respawn snaps once, then nothing slides');
  assert.notEqual((await self(cat1)).entityId, target, 'new entity id after respawn');

  // Context loss and recovery.
  const lostPage = pages.indexOf(cat2);
  const drawn = await cat2.evaluate(async () => {
    const gl = document.getElementById('game').getContext('webgl2'), ext = gl.getExtension('WEBGL_lose_context');
    ext.loseContext(); await new Promise((r) => setTimeout(r, 500));
    ext.restoreContext(); await new Promise((r) => setTimeout(r, 1200));
    return { lost: gl.isContextLost(), ...window.__cat.render() };
  });
  const png = await cat2.screenshot({ path: `${h.shots}/context-restored.png` });
  console.log('after context loss', drawn, `screenshot ${png.length} bytes`);
  // A blank canvas compresses to a few kB; a drawn room does not.
  assert.ok(!drawn.lost && drawn.triangles > 5000 && png.length > 150_000, 'rendering resumes after context loss');

  // A second tab takes the seat: the first must let go instead of fighting for it.
  const copy = await pages[1].context().newPage();
  const seat = await pages[1].evaluate(() => sessionStorage.getItem('cat-act-normal.seat'));
  await copy.addInitScript((s) => sessionStorage.setItem('cat-act-normal.seat', s), seat);
  await copy.goto(h.url);
  await copy.waitForFunction(() => window.__cat?.store().room);
  await sleep(2500);
  assert.deepEqual(await pages[1].evaluate(() => [window.__cat.store().net, window.__cat.store().room]), ['closed', null]);
  assert.ok(await copy.evaluate(() => window.__cat.store().room !== null), 'the new tab keeps the seat');

  // Expected on the page with the forced loss only: three.js later frees handles of the old context.
  const real = h.problems.filter((p) => !(p.startsWith(`${lostPage} `) && /WebGL/i.test(p)));
  assert.deepEqual(real, []);
  console.log('ROBUSTNESS OK');
} finally {
  await h.dispose();
}
