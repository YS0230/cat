/** Dev-only character viewer. `window.viewer.shot()` renders repeatable frames for screenshots. */
import {
  ACESFilmicToneMapping, Color, DirectionalLight, HemisphereLight, Mesh, MeshStandardMaterial, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Scene, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ACTION_IDS, type ActionId, CAT_SKIN_IDS, type CatSkinId } from '@shared/types/index.ts';
import { CAT_SKINS } from '@shared/constants/index.ts';
import { characterFactory } from '../src/game/characters/index.ts';
import { CAT_MOODS } from '../src/game/animation/catMoods.ts';
import { animClock } from '../src/game/animation/clock.ts';
import type { CharacterAnimInput, CharacterView } from '../src/game/contracts.ts';

type Who = CatSkinId | 'human';
interface Actor {
  who: Who; x?: number; z?: number; yaw?: number; lod?: 0 | 1 | 2; opacity?: number;
  /** Seconds simulated before the shot, and an optional lead-in state played before it. */
  t?: number;
  /** Seconds into the skin's signature idle at the moment of the shot. */
  quirk?: number; lead?: Partial<CharacterAnimInput>; leadT?: number; input?: Partial<CharacterAnimInput>;
}
interface ShotSpec { actors: Actor[]; cam: [number, number, number]; look: [number, number, number]; fov?: number; clock?: number }

const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFShadowMap;
renderer.toneMapping = ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const scene = new Scene();
scene.background = new Color(0xe9d5bb);
const camera = new PerspectiveCamera(30, 1, 0.05, 60);
const controls = new OrbitControls(camera, canvas);
const sun = new DirectionalLight(0xfff0d8, 2.6);
sun.position.set(2.5, 5, 3.5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.normalBias = 0.012;
sun.shadow.bias = -0.0005;
Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
const floor = new Mesh(new PlaneGeometry(40, 40), new MeshStandardMaterial({ color: 0xd9b48a, roughness: 0.9 }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(new HemisphereLight(0xfff6e8, 0xc99f7a, 1.7), sun, floor);

const resize = (): void => {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
};
addEventListener('resize', resize);
resize();

const full = (i: Partial<CharacterAnimInput> = {}): CharacterAnimInput => ({ speed: 0, vy: 0, grounded: true, crouch: false, turnRate: 0, action: 'none', ...i });
const make = (w: Who): CharacterView => (w === 'human' ? characterFactory.createHuman() : characterFactory.createCat(w));

let live: CharacterView[] = [];
const clear = (): void => { for (const v of live) v.dispose(); live = []; };
let manual = false;

function shot(s: ShotSpec): { calls: number; triangles: number; programs: number } {
  manual = true;
  clear();
  let clock = 0;
  animClock.random = () => 0.37;
  for (const a of s.actors) {
    // Clock starts between signature idles unless a shot asks for one.
    const total = (a.leadT ?? 0.6) + (a.t ?? 0.5);
    clock = a.quirk !== undefined && a.who !== 'human' ? CAT_MOODS[a.who].every * 20 + a.quirk - total : s.clock ?? 5;
    animClock.now = () => clock;
    const v = make(a.who);
    v.root.position.set(a.x ?? 0, 0, a.z ?? 0);
    v.root.rotation.y = a.yaw ?? 0;
    v.setLod(a.lod ?? 0);
    v.setOpacity(a.opacity ?? 1);
    const run = (sec: number, i: CharacterAnimInput): void => { for (let k = 0; k < Math.round(sec * 60); k++) { v.update(1 / 60, i); clock += 1 / 60; } };
    run(a.leadT ?? 0.6, full(a.lead));
    run(a.t ?? 0.5, full(a.input));
    scene.add(v.root);
    live.push(v);
  }
  camera.fov = s.fov ?? 30;
  camera.position.set(...s.cam);
  camera.lookAt(...s.look);
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, programs: renderer.info.programs?.length ?? 0 };
}

/** Times a crowd: CPU animation cost and full frame time with the GPU drained. */
function bench(count: number, frames: number, lods = false): { animMs: number; frameMs: number; calls: number; triangles: number } {
  manual = true;
  clear();
  for (let i = 0; i < count; i++) {
    const v = make(CAT_SKIN_IDS[i % 12] as CatSkinId);
    v.root.position.set((i % 6) * 0.8 - 2, 0, Math.floor(i / 6) * 0.8 - 1.2);
    if (lods) v.setLod(i < 6 ? 0 : i < 14 ? 1 : 2);
    scene.add(v.root);
    live.push(v);
  }
  camera.position.set(0, 3, 6);
  camera.lookAt(0, 0.2, 0);
  const gl = renderer.getContext(), px = new Uint8Array(4);
  let anim = 0, t0 = 0;
  const acts: ActionId[] = ['none', 'sit', 'eat', 'none', 'groom', 'none'];
  for (let f = -20; f < frames; f++) {
    if (f === 0) t0 = performance.now();
    const a = performance.now();
    live.forEach((v, i) => { v.update(1 / 60, full({ action: acts[i % 6], speed: i % 6 === 3 ? 1.9 : i % 6 === 5 ? 4.9 : 0 })); });
    if (f >= 0) anim += performance.now() - a;
    renderer.render(scene, camera);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  }
  return { animMs: anim / frames, frameMs: (performance.now() - t0) / frames, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
}

const memory = (): { geometries: number; textures: number; programs: number } => ({ ...renderer.info.memory, programs: renderer.info.programs?.length ?? 0 });

declare global { interface Window { viewer?: { shot: typeof shot; bench: typeof bench; clear: typeof clear; memory: typeof memory } } }

const el = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

function startUi(): void {
  const skin = el<HTMLSelectElement>('skin'), action = el<HTMLSelectElement>('action'), speed = el<HTMLInputElement>('speed'), lod = el<HTMLSelectElement>('lod');
  const opacity = el<HTMLInputElement>('opacity'), crouch = el<HTMLInputElement>('crouch');
  skin.add(new Option('全部貓咪', 'all'));
  for (const s of CAT_SKIN_IDS) skin.add(new Option(CAT_SKINS[s].name, s));
  skin.add(new Option('人類', 'human'));
  for (const a of ACTION_IDS) action.add(new Option(a, a));
  let hop = 0;
  el('hop').onclick = () => { hop = 0.79; };
  const rebuild = (): void => {
    clear();
    const list: Who[] = skin.value === 'all' ? [...CAT_SKIN_IDS] : [skin.value as Who];
    list.forEach((w, i) => {
      const v = make(w);
      if (list.length > 1) v.root.position.set((i % 6) * 0.75 - 1.9, 0, Math.floor(i / 6) * -0.9 + 0.4);
      v.setLod(Number(lod.value) as 0 | 1 | 2);
      v.setOpacity(Number(opacity.value));
      scene.add(v.root);
      live.push(v);
    });
    const h = skin.value === 'human' ? 0.9 : 0.25, d = skin.value === 'human' ? 5 : list.length > 1 ? 6 : 2;
    controls.target.set(0, h, 0);
    camera.position.set(d * 0.4, h + d * 0.25, d);
  };
  skin.onchange = lod.onchange = rebuild;
  opacity.oninput = () => { for (const v of live) v.setOpacity(Number(opacity.value)); };
  rebuild();
  let last = performance.now(), acc = 0, n = 0;
  const frame = (now: number): void => {
    requestAnimationFrame(frame);
    if (manual) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    hop = Math.max(0, hop - dt);
    const vy = hop > 0 ? 6.3 - 16 * (0.79 - hop) : 0;
    const input = full({ speed: Number(speed.value), action: action.value as ActionId, crouch: crouch.checked, grounded: hop <= 0, vy });
    for (const v of live) { v.update(dt, input); v.root.position.y = hop > 0 ? 6.3 * (0.79 - hop) - 8 * (0.79 - hop) ** 2 : 0; }
    controls.update();
    renderer.render(scene, camera);
    acc += dt; n++;
    if (acc > 0.5) {
      el('stats').textContent = `fps ${(n / acc).toFixed(0)}\ncalls ${renderer.info.render.calls}\ntris ${renderer.info.render.triangles}`;
      acc = n = 0;
    }
  };
  requestAnimationFrame(frame);
}

await characterFactory.preload();
if (location.hash === '#shot') { manual = true; document.body.classList.add('shot'); } else startUi();
window.viewer = { shot, bench, clear, memory };
