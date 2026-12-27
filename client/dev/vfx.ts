/** Lab page: trigger every effect and sound by hand, or drive it from a script through `window.vfxLab`. */
import { Color, DirectionalLight, HemisphereLight, Mesh, MeshStandardMaterial, PlaneGeometry, Scene, Vector3 } from 'three';
import { MAPS } from '../../shared/maps/index.ts';
import { CAT_SKIN_IDS, MAP_IDS, type MapId } from '../../shared/types/index.ts';
import type { CharacterView, MapView, MusicName, Quality, SfxName, VfxName } from '../src/game/contracts.ts';
import { GameAudio } from '../src/game/audio/index.ts';
import { RenderHost } from '../src/game/core/renderer.ts';
import { characterFactory, createMapView } from '../src/game/core/wiring.ts';
import { SFX_NAMES } from '../src/game/audio/synth/sfxRecipes.ts';
import { Vfx, VFX_NAMES } from '../src/game/vfx/index.ts';
import * as audioLab from './vfxAudioLab.ts';

const canvas = document.getElementById('view') as HTMLCanvasElement;
const host = new RenderHost(canvas), scene = new Scene(), vfx = new Vfx(scene), audio = new GameAudio();
scene.background = new Color(0xffe2bd);
const plain = new Mesh(new PlaneGeometry(24, 24), new MeshStandardMaterial({ color: 0xc99260, roughness: 0.9 }));
plain.rotation.x = -Math.PI / 2; plain.receiveShadow = true;
const wall = new Mesh(new PlaneGeometry(24, 4), new MeshStandardMaterial({ color: 0xf2dcbc, roughness: 1 }));
wall.position.set(0, 2, -4);
const sun = new DirectionalLight(0xfff1d6, 2.4);
sun.position.set(3, 6, 4); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
const sky = new HemisphereLight(0xffffff, 0xc79a6b, 1.3);
scene.add(plain, wall, sun, sky);

const eye = new Vector3(0.95, 1.05, 1.9), look = new Vector3(0, 0.36, 0), origin = { x: 0, y: 0, z: 0 };
let view: MapView | null = null, cat: CharacterView | null = null, paused = false;
void characterFactory.preload().then(() => { cat = characterFactory.createCat('orange'); cat.root.position.x = 0; scene.add(cat.root); });

/** Heights the game itself passes in for each effect. */
const HEIGHT: Partial<Record<VfxName, number>> = { caught: 0.4, surprise: 0.6, stars: 0.5, music_notes: 0.55, zzz: 0.45, sparkle: 0.5, miss_swipe: 0.6, confetti: 1.2 };

function trigger(name: VfxName, opts?: { color?: number; scale?: number; yaw?: number }): void {
  vfx.play(name, { ...origin, y: origin.y + (HEIGHT[name] ?? 0) }, opts ?? (name === 'dash_trail' || name === 'run_dust' ? { yaw: 1.2 } : name === 'confetti' ? { scale: 2 } : undefined));
}
function draw(dt: number): void {
  cat?.update(dt, { speed: 0, vy: 0, grounded: true, crouch: false, turnRate: 0, action: 'none' });
  view?.update(dt, look);
  vfx.update(dt, host.camera);
  host.camera.position.copy(eye); host.camera.lookAt(look);
  audio.setListener(eye, Math.atan2(look.x - eye.x, look.z - eye.z));
  host.render(scene);
}
async function setMap(id: MapId | null): Promise<void> {
  view?.dispose(); view = null;
  vfx.setMap(id ? MAPS[id] : null);
  for (const o of [plain, wall, sun, sky]) o.visible = !id;
  if (id) { view = await createMapView(id, 'medium'); scene.add(view.root); }
}
function setQuality(q: Quality): void { host.setQuality(q); vfx.setQuality(q); view?.setQuality(q); }

let last = 0;
host.renderer.setAnimationLoop((t) => {
  const dt = Math.min(0.1, (t - last) / 1000); last = t;
  if (paused) return;
  draw(dt);
  const s = vfx.stats, a = audio.stats, stats = document.getElementById('stats');
  if (stats) stats.textContent = `粒子 ${s.particles}  碎片 ${s.debris}  物理 ${s.physics ? '開' : '關'}\ndraw calls ${host.renderer.info.render.calls}\n音訊 ${a.state}  聲部 ${a.voices}  音樂 ${a.music ?? '無'}`;
});

const panel = document.getElementById('panel') as HTMLElement;
function section(title: string, items: readonly [string, () => void][]): void {
  const h = document.createElement('h2'); h.textContent = title; panel.append(h);
  for (const [label, run] of items) { const b = document.createElement('button'); b.textContent = label; b.onclick = () => { audio.unlock(); run(); }; panel.append(b); }
}
section('特效', VFX_NAMES.map((n) => [n, () => trigger(n)]));
section('壓力測試', [['最壞情況', () => worstCase()]]);
section('音樂', [...(['lobby', 'search', 'chase', 'results'] as MusicName[]).map((n): [string, () => void] => [n, () => audio.music(n)]), ['停止', () => audio.music(null)]]);
section('環境音', [...MAP_IDS.map((n): [string, () => void] => [n, () => audio.ambience(n)]), ['停止', () => audio.ambience(null)]]);
section('貓叫', CAT_SKIN_IDS.map((n) => [n, () => audio.play(`meow_${n}`)]));
section('音效', SFX_NAMES.filter((n) => !n.startsWith('meow_')).map((n: SfxName) => [n, () => audio.play(n)]));
section('空間音效（左 6 m／右 6 m／後 10 m）', ([[-6, 0], [6, 0], [0, 12]] as const).map(([x, z]) => [`${x}, ${z}`, () => audio.play('meow_orange', { x, y: 0.4, z })]));
(document.getElementById('quality') as HTMLSelectElement).onchange = (e) => setQuality((e.target as HTMLSelectElement).value as Quality);
(document.getElementById('map') as HTMLSelectElement).onchange = (e) => { const v = (e.target as HTMLSelectElement).value; void setMap(v ? (v as MapId) : null); };

/** More than a match can produce at once: everything together, several times over. */
function worstCase(): void { for (let k = 0; k < 4; k++) for (const n of VFX_NAMES) vfx.play(n, { x: (k % 2) * 1.6 - 0.8, y: HEIGHT[n] ?? 0, z: k * 0.5 - 0.8 }, { yaw: k }); }

const lab = {
  names: VFX_NAMES, vfx, audio, host, scene, trigger, worstCase, setMap, setQuality, draw, audioLab,
  pause(v: boolean) { paused = v; },
  camera(e: [number, number, number], l: [number, number, number]) { eye.set(...e); look.set(...l); },
  place(x: number, y: number, z: number, showCat = true) { origin.x = x; origin.y = y; origin.z = z; if (cat) { cat.root.position.set(x, y, z); cat.root.visible = showCat; } },
  /** One row per effect, one column per moment, stepped at a fixed 60 Hz. */
  async sheet(rows: { name: VfxName; at: number[]; opts?: { color?: number; scale?: number; yaw?: number } }[], w = 380, h = 300): Promise<string> {
    paused = true;
    const out = document.createElement('canvas'), cols = Math.max(...rows.map((r) => r.at.length)), c = out.getContext('2d') as CanvasRenderingContext2D;
    out.width = w * cols; out.height = h * rows.length; c.font = '600 15px system-ui';
    for (const [y, row] of rows.entries()) {
      for (let i = 0; i < 480; i++) vfx.update(1 / 60, host.camera);
      trigger(row.name, row.opts);
      let frame = 0;
      for (const [x, t] of row.at.entries()) {
        const target = Math.round(t * 60);
        while (frame < target) { vfx.update(1 / 60, host.camera); frame++; }
        draw(0);
        const sw = canvas.width, sh = canvas.height, k = Math.min(sw / w, sh / h);
        c.drawImage(canvas, (sw - w * k) / 2, (sh - h * k) / 2, w * k, h * k, x * w, y * h, w, h);
        c.fillStyle = '#3a2418'; c.fillText(`${row.name} ${t.toFixed(2)}s`, x * w + 8, y * h + 20);
      }
    }
    paused = false;
    return out.toDataURL('image/png');
  },
};
export type VfxLab = typeof lab;
Object.assign(window, { vfxLab: lab });
