// Renders character contact sheets with the dev viewer. Usage: node tools/characters/shoot.mjs [sheet ...]
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const OUT = process.env.OUT ?? 'tests/artifacts/characters';
const PORT = 5201;
const CATS = ['orange', 'white', 'black', 'calico', 'tabby', 'ragdoll', 'british', 'tuxedo', 'siamese', 'persian', 'cow', 'gray'];
const grid = (list, cols, dx, dz, f) => list.map((v, i) => ({ x: ((i % cols) - (cols - 1) / 2) * dx, z: -Math.floor(i / cols) * dz, ...f(v, i) }));
const catCam = { cam: [0, 1.9, 5.6], look: [0, 0.18, -0.4], fov: 24 };
const act = (action, t, o = {}) => ({ input: { action, ...o }, t });
const CAT_ACTS = [['sit', 1], ['sleep', 2], ['eat', 1.2], ['eat', 2.5], ['groom', 0.8], ['meow', 0.35], ['scratch', 0.5], ['hide', 1], ['transform', 0.8], ['caught', 1.2], ['respawn', 0.12],
  ['victory', 0.55], ['defeat', 2], ['play', 0.6], ['startled', 0.5], ['swat', 0.26], ['push', 1.2], ['slip', 0.4], ['slip', 1], ['smug', 1]];
const HUMAN_ACTS = [['none', 1], ['catch', 0.12], ['catch', 0.32], ['miss', 0.5], ['inspect', 1], ['surprised', 0.4], ['celebrate', 0.5], ['aim', 0.6], ['stunned', 1], ['victory', 0.7], ['defeat', 1.5]];
const LOCO = [['idle', {}, 1], ['walk', { speed: 1.9 }, 0.5], ['walk', { speed: 1.9 }, 0.58], ['run', { speed: 3.2 }, 0.5], ['sprint', { speed: 4.9 }, 0.45], ['sprint', { speed: 4.9 }, 0.55],
  ['sneak', { speed: 0.9, crouch: true }, 0.6], ['jump', { grounded: false, vy: 5 }, 0.2], ['fall', { grounded: false, vy: -5 }, 0.3], ['land', {}, 0.05], ['skid', {}, 0.1], ['turn', { speed: 4.5, turnRate: 5 }, 0.5]];
const loco = (who, dx, dz, yaw) => grid(LOCO, 6, dx, dz, ([n, input, t]) => ({
  who, yaw, input, t, ...(n === 'land' ? { lead: { grounded: false, vy: -6 } } : {}), ...(n === 'skid' ? { lead: { speed: 4.9 } } : {}),
}));

const SHEETS = {
  lineup: { actors: grid(CATS, 6, 0.72, 0.95, (who) => ({ who, yaw: 0.45 })), ...catCam, cam: [0, 1.9, 5.6], look: [0, 0.18, -0.4], fov: 24 },
  front: { actors: grid(CATS, 6, 0.62, 0.95, (who) => ({ who })), ...catCam, cam: [0, 1.7, 5.6], look: [0, 0.18, -0.4], fov: 23 },
  side: { actors: grid(CATS, 4, 1.05, 0.95, (who) => ({ who, yaw: Math.PI / 2 })), cam: [0, 2.2, 5.2], look: [0, 0.15, -0.7], fov: 30 },
  back: { actors: grid(CATS, 6, 0.72, 0.95, (who) => ({ who, yaw: Math.PI - 0.5 })), ...catCam },
  faces1: { actors: grid(CATS.slice(0, 6), 3, 0.5, 0, (who, i) => ({ who, yaw: 0 })).map((a, i) => ({ ...a, x: (i % 6 - 2.5) * 0.42 })), cam: [0, 0.42, 3.2], look: [0, 0.31, 0], fov: 25 },
  faces2: { actors: CATS.slice(6).map((who, i) => ({ who, x: (i - 2.5) * 0.42 })), cam: [0, 0.42, 3.2], look: [0, 0.31, 0], fov: 25 },
  locomotion: { actors: loco('tabby', 0.85, 1.1, 1.1), cam: [0, 2.0, 6], look: [0, 0.18, -0.5], fov: 27 },
  lods: { actors: ['orange', 'persian', 'siamese'].flatMap((who, r) => [0, 1, 2].map((lod) => ({ who, lod, x: (lod - 1) * 0.8 + 0, z: -r * 0.9, yaw: 0.5 }))), cam: [0, 1.5, 4.4], look: [0, 0.2, -0.7], fov: 32 },
  human: { actors: [0, 0.8, 1.57, 3.14].map((yaw, i) => ({ who: 'human', yaw, x: (i - 1.5) * 1.35 })), cam: [0, 1.5, 8], look: [0, 0.85, 0], fov: 26 },
  humanface: { actors: [{ who: 'human', x: -0.55, yaw: 0.1, ...act('none', 1) }, { who: 'human', x: 0.55, yaw: -0.5, ...act('surprised', 0.4) }], cam: [0, 1.4, 4.4], look: [0, 1.15, 0], fov: 24 },
  humanloco: { actors: loco('human', 1.35, 2.2, 1.0), cam: [0, 3, 12], look: [0, 0.75, -0.9], fov: 23 },
  humanactions: { actors: grid(HUMAN_ACTS, 6, 1.4, 2.2, ([a, t]) => ({ who: 'human', yaw: 0.45, ...act(a, t) })), cam: [0, 3, 12], look: [0, 0.75, -0.9], fov: 23 },
  quirks1: { actors: CATS.slice(0, 6).map((who, i) => ({ who, x: (i - 2.5) * 0.55, yaw: 0.3, quirk: 1.35 })), cam: [0, 0.8, 4.2], look: [0, 0.27, 0], fov: 24 },
  quirks2: { actors: CATS.slice(6).map((who, i) => ({ who, x: (i - 2.5) * 0.55, yaw: 0.3, quirk: 1.35 })), cam: [0, 0.8, 4.2], look: [0, 0.27, 0], fov: 24 },
  scale: { actors: [{ who: 'human', x: -0.7, yaw: 0.3 }, { who: 'orange', x: 0.2, yaw: 0.2 }, { who: 'siamese', x: 0.85, yaw: -0.3 }, { who: 'persian', x: 1.5, yaw: -0.5 }], cam: [0.3, 1.3, 6], look: [0.3, 0.75, 0], fov: 26 },
  opacity: { actors: [0.25, 0.5, 0.75, 1].map((opacity, i) => ({ who: 'cow', opacity, x: (i - 1.5) * 0.7, yaw: 0.4 })), cam: [0, 1, 3.4], look: [0, 0.25, 0], fov: 32 },
};
for (const who of CATS) {
  for (const [suffix, from] of [['a', 0], ['b', 10]]) {
    SHEETS[`actions_${who}_${suffix}`] = { actors: grid(CAT_ACTS.slice(from, from + 10), 5, 0.80, 1.0, ([a, t]) => ({ who, yaw: 0.5, ...act(a, t) })), cam: [0, 2.6, 5.6], look: [0, 0.16, -0.55], fov: 25 };
  }
}
SHEETS.check = { actors: [["groom", 0.8], ["sleep", 2], ["sit", 1], ["caught", 1.4], ["meow", 0.35], ["victory", 0.55]].map(([a, t], i) => ({ who: "gray", x: (i - 2.5) * 0.62, yaw: i < 2 ? -0.5 : 0.7, ...act(a, t) })), cam: [0, 1.0, 4.2], look: [0, 0.22, 0], fov: 27 };
SHEETS.gameplay = { actors: grid(CATS, 6, 0.75, 0.9, (who, i) => ({ who, yaw: (i % 3 - 1) * 0.6 })), cam: [0, 2.0, 3.6], look: [0, 0.3, -0.4], fov: 55 };
SHEETS.tails = { actors: ['sleep', 'sit', 'hide'].map((a, i) => ({ who: 'siamese', x: (i - 1) * 0.8, yaw: 2.4, ...act(a, 2) })), cam: [0, 2.2, 2.2], look: [0, 0.1, 0], fov: 38 };
for (const who of CATS) SHEETS[`close_${who}`] = { actors: [{ who, x: -0.33, yaw: 0.35 }, { who, x: 0.33, yaw: 1.7 }], cam: [0, 0.65, 2.5], look: [0, 0.27, 0], fov: 24 };

const ask = process.argv.slice(2);
const names = ask.length ? ask : ['lineup', 'front', 'gameplay', 'side', 'back', 'faces1', 'faces2', 'locomotion', 'lods', 'human', 'humanface', 'humanloco', 'humanactions', 'scale', 'opacity', 'quirks1', 'quirks2', 'actions_orange_a', 'actions_orange_b', 'actions_ragdoll_a', 'actions_ragdoll_b', 'actions_siamese_a', 'actions_siamese_b', 'bench'];
mkdirSync(OUT, { recursive: true });
const vite = await createServer({ configFile: 'vite.config.ts', logLevel: 'error', cacheDir: '/tmp/vite-characters', server: { port: PORT, strictPort: true, host: '127.0.0.1', hmr: false } });
await vite.listen();
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] });
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  page.on('pageerror', (e) => { console.error('PAGEERROR', e.message); process.exitCode = 1; });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.error(m.type(), m.text().slice(0, 1500)); });
  await page.goto(`http://127.0.0.1:${PORT}/dev/characters.html#shot`);
  await page.waitForFunction(() => window.viewer, null, { timeout: 30000 });
  for (const n of names) {
    if (n === 'bench') {
      console.log('24 cats, all LOD0', JSON.stringify(await page.evaluate(() => window.viewer.bench(24, 150))));
      console.log('24 cats, mixed LOD', JSON.stringify(await page.evaluate(() => window.viewer.bench(24, 150, true))));
      console.log('memory after bench', JSON.stringify(await page.evaluate(() => { const a = window.viewer.memory(); window.viewer.clear(); return [a, window.viewer.memory()]; })));
      continue;
    }
    const spec = SHEETS[n];
    if (!spec) throw new Error(`Unknown sheet ${n}`);
    const info = await page.evaluate((s) => window.viewer.shot(s), spec);
    await page.screenshot({ path: `${OUT}/${n}.png` });
    console.log(n, JSON.stringify(info));
  }
} finally { await browser.close(); await vite.close(); }
