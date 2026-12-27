// Contact sheets of the match camera: rows = human, cat; columns = spawn, open floor, corner, beside tall furniture.
//   npx vite --port 5203 --strictPort &   then   node tools/camera/sheet.mjs http://localhost:5203 /tmp/gameplay-shots
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
const [url, dir] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] });
try {
  const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
  page.on('pageerror', (e) => console.log('ERR', e.message));
  await page.route('**/camera-sheet', (r) => r.fulfill({ contentType: 'text/html', body: '<body style="margin:0"><canvas id="c" style="width:640px;height:400px"></canvas>' }));
  await page.addInitScript((r) => { window.__root = r; }, fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, ''));
  await page.goto(`${url}/camera-sheet`);
  for (const map of ['living_room', 'cat_cafe', 'pet_store']) {
    const out = await page.evaluate(async (map) => {
      const [three, { RenderHost }, { createMapView, characterFactory }, { ThirdPersonCamera, openYaw, SPAWN_PITCH }, { MAPS }, { isFree }, { BODY }] = await Promise.all([
        import('/@id/three'), import('/src/game/core/renderer.ts'), import('/src/game/core/wiring.ts'), import('/src/game/camera/thirdPersonCamera.ts'),
        import('/@fs' + window.__root + '/shared/maps/index.ts'), import('/@fs' + window.__root + '/shared/sim/movement.ts'), import('/@fs' + window.__root + '/shared/constants/index.ts')]);
      const canvas = document.getElementById('c'), host = window.__host ??= new RenderHost(canvas), def = MAPS[map], b = def.bounds;
      await characterFactory.preload();
      const scene = new three.Scene(), view = await createMapView(map, 'medium');
      scene.add(view.root);
      for (const [i, p] of def.catSpawns.slice(0, 14).entries()) { const c = characterFactory.createCat(['orange', 'white', 'black', 'calico', 'tabby', 'gray'][i % 6]); c.root.position.set(p.x, p.y, p.z); c.root.rotation.y = i; c.update(0.1, { speed: 0, vy: 0, grounded: true, crouch: false, turnRate: 0, action: 'none' }); scene.add(c.root); }
      const sheet = document.createElement('canvas'); sheet.width = 640 * 4; sheet.height = 800; const g = sheet.getContext('2d'), log = [];
      const mid = { x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2 };
      for (const [row, role] of ['human', 'cat'].entries()) {
        const body = BODY[role], free = [];
        for (let x = b.minX + 0.4; x < b.maxX; x += 0.2) for (let z = b.minZ + 0.4; z < b.maxZ; z += 0.2) if (isFree(def, x, 0, z, body.radius + 0.02, body.height)) free.push({ x, y: 0, z });
        const near = (p) => free.reduce((m, q) => (Math.hypot(q.x - p.x, q.z - p.z) < Math.hypot(m.x - p.x, m.z - p.z) ? q : m));
        const clear = (p) => Math.min(...def.colliders.map((c) => Math.hypot(p.x - c.x, p.z - c.z) - Math.hypot(c.hx, c.hz)), p.x - b.minX, b.maxX - p.x, p.z - b.minZ, b.maxZ - p.z);
        const open = free.reduce((m, q) => (clear(q) > clear(m) ? q : m)), corner = near({ x: b.maxX, z: b.minZ });
        const tall = def.colliders.filter((c) => c.hy * 2 > 1.5 && Math.min(c.hx, c.hz) > 0.12).sort((p, q) => Math.hypot(p.x - mid.x, p.z - mid.z) - Math.hypot(q.x - mid.x, q.z - mid.z))[0];
        const by = near(tall), spawn = role === 'human' ? def.humanSpawn : def.catSpawns[0];
        // Look so that the boom points straight into the corner or the furniture: the worst case.
        const away = (p, from) => Math.atan2(p.x - from.x, p.z - from.z);
        const spots = [['spawn', spawn, openYaw(def, spawn, role, 0)], ['open', open, away(mid, open)], ['corner', corner, away(mid, corner)], ['tall', by, away(by, tall)]];
        for (const [col, [name, p, yaw]] of spots.entries()) {
          const c = role === 'human' ? characterFactory.createHuman() : characterFactory.createCat('ragdoll');
          c.root.position.set(p.x, p.y, p.z); c.root.rotation.y = yaw; scene.add(c.root);
          const rig = new ThirdPersonCamera(host.camera, def);
          for (let i = 0; i < 90; i++) { rig.update(1 / 60, { ...p, role, crouch: false, sprinting: false, aim: false, focus: false }, yaw, SPAWN_PITCH[role]); if (i % 3 === 0) c.update(1 / 20, { speed: 0, vy: 0, grounded: true, crouch: false, turnRate: 0, action: 'none' }); }
          c.setOpacity(rig.fade); view.update(0.016, c.root.position);
          await host.renderer.compileAsync(scene, host.camera);
          host.render(scene); g.drawImage(canvas, col * 640, row * 400, 640, 400);
          g.font = '20px sans-serif'; g.fillStyle = '#000'; g.fillText(`${role} ${name} d=${rig.distance.toFixed(2)} fade=${rig.fade.toFixed(2)}`, col * 640 + 11, row * 400 + 25);
          g.fillStyle = '#fff'; g.fillText(`${role} ${name} d=${rig.distance.toFixed(2)} fade=${rig.fade.toFixed(2)}`, col * 640 + 10, row * 400 + 24);
          log.push([role, name, +rig.distance.toFixed(2), +rig.fade.toFixed(2)].join(' ')); c.root.removeFromParent();
        }
      }
      view.dispose();
      return { png: sheet.toDataURL('image/jpeg', 0.85).split(',')[1], log };
    }, map).catch((e) => { throw new Error(`${map}: ${e.message}`); });
    writeFileSync(`${dir}/camera-${map}.jpg`, Buffer.from(out.png, 'base64'));
    console.log(map, out.log);
  }
} finally { await browser.close(); }
