import {
  ACESFilmicToneMapping, BoxGeometry, BufferGeometry, Color, ConeGeometry, EdgesGeometry, Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PCFShadowMap, PerspectiveCamera, Scene, SphereGeometry, CapsuleGeometry, Vector3, WebGLRenderer,
} from 'three';
import { MAPS } from '@shared/maps/index.ts';
import { MAP_IDS, type MapId, type ObjectState } from '@shared/types/index.ts';
import type { MapView, Quality } from '../src/game/contracts.ts';
import { createMapView } from '../src/game/maps/index.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const params = new URLSearchParams(location.search);
const canvas = $<HTMLCanvasElement>('c');
const renderer = new WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.toneMapping = ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap; renderer.info.autoReset = false;
const scene = new Scene(), camera = new PerspectiveCamera(62, 1, 0.06, 80);
let view: MapView | null = null, overlay: Group | null = null, id: MapId = (params.get('map') as MapId) ?? 'living_room', quality = (params.get('q') as Quality) ?? 'high';
let yaw = 0, pitch = 0.3, loadMs = 0;
const dummies = new Group(); scene.add(dummies);

function makeOverlay(): Group {
  const g = new Group(), map = MAPS[id], line = (c: number) => new LineBasicMaterial({ color: c });
  const solid = line(0xff3355), soft = line(0xffaa00);
  for (const c of map.colliders) { const l = new LineSegments(new EdgesGeometry(new BoxGeometry(c.hx * 2, c.hy * 2, c.hz * 2)), c.noCamera ? soft : solid); l.position.set(c.x, c.y, c.z); l.rotation.y = c.rotY; g.add(l); }
  for (const r of map.ramps) { const h = r.y1 - r.y0, b = new BufferGeometry().setFromPoints([[-1, r.y0, -1], [1, r.y0, -1], [1, r.y1, 1], [-1, r.y1, 1], [-1, r.y0, -1], [1, r.y1, 1]].map(([x, y, z]) => new Vector3(x! * r.hx, y!, z! * r.hz))); const l = new LineSegments(b, line(0x33ddff)); l.position.set(r.x, 0, r.z); l.rotation.y = r.rotY; g.add(l); void h; }
  const colors: Record<string, number> = { sleep: 0x6677ff, food: 0xff8800, play: 0xff44aa, groom: 0x44ddcc, look: 0xffee33, perch: 0xaa44ff };
  for (const p of map.pois) { const c = new Mesh(new ConeGeometry(0.09, 0.3, 8).rotateX(Math.PI / 2), new MeshBasicMaterial({ color: colors[p.kind] })); c.position.set(p.pos.x, p.pos.y + 0.15, p.pos.z); c.rotation.y = p.yaw; g.add(c); }
  for (const s of map.catSpawns) { const c = new Mesh(new SphereGeometry(0.1), new MeshBasicMaterial({ color: 0x22ff66 })); c.position.set(s.x, s.y + 0.1, s.z); g.add(c); }
  for (const i of map.interactables) { const c = new Mesh(new SphereGeometry(0.07), new MeshBasicMaterial({ color: 0xff0000, depthTest: false })); c.position.set(i.pos.x, i.pos.y + 0.1, i.pos.z); g.add(c); }
  return g;
}

/** Capsules the size of a cat and a human, for judging scale and grounding. */
function makeDummies(): void {
  for (const o of dummies.children) if (o instanceof Mesh) { o.geometry.dispose(); (o.material as MeshStandardMaterial).dispose(); }
  dummies.clear();
  const add = (x: number, y: number, z: number, r: number, h: number, c: number) => { const m = new Mesh(new CapsuleGeometry(r, h - 2 * r, 6, 14), new MeshStandardMaterial({ color: new Color(c), roughness: 0.8 })); m.position.set(x, y + h / 2, z); m.castShadow = m.receiveShadow = true; dummies.add(m); };
  const map = MAPS[id]; map.pois.filter((_, i) => i % 3 === 0).forEach((p, i) => add(p.pos.x, p.pos.y, p.pos.z, 0.16, 0.5, [0xf4a259, 0xfafafa, 0x444450, 0x9a9aa4][i % 4]!)); add(map.humanSpawn.x, 0, map.humanSpawn.z, 0.26, 1.65, 0x3b6fb5);
}

async function load(): Promise<void> {
  view?.dispose(); view = null;
  const t = performance.now(); const v = await createMapView(id, quality); loadMs = performance.now() - t;
  view = v; scene.add(v.root); overlay?.removeFromParent(); overlay = makeOverlay(); overlay.visible = $<HTMLInputElement>('ov').checked; scene.add(overlay); makeDummies();
  const list = $('objects'); list.innerHTML = '';
  for (const i of MAPS[id].interactables) { const l = document.createElement('label'), s = document.createElement('select'); for (const o of ['intact', 'disturbed']) s.add(new Option(o)); s.onchange = () => v.setObjectState(i.id, s.value as ObjectState, true); l.append(i.label, s); l.onmouseenter = () => v.highlight(i.id); l.onmouseleave = () => v.highlight(null); list.append(l); }
}
const all = (s: ObjectState, animate = true) => { for (const i of MAPS[id].interactables) view?.setObjectState(i.id, s, animate); };

for (const m of MAP_IDS) $<HTMLSelectElement>('map').add(new Option(MAPS[m].name.zh, m)); $<HTMLSelectElement>('map').value = id; $<HTMLSelectElement>('q').value = quality;
$('map').onchange = () => { id = $<HTMLSelectElement>('map').value as MapId; void load(); };
$('q').onchange = () => { quality = $<HTMLSelectElement>('q').value as Quality; renderer.shadowMap.enabled = quality !== 'low'; view?.setQuality(quality); };
$('ov').onchange = () => { if (overlay) overlay.visible = $<HTMLInputElement>('ov').checked; };
document.querySelectorAll<HTMLButtonElement>('[data-all]').forEach((b) => { b.onclick = () => all(b.dataset.all as ObjectState); });
const keys = new Set<string>(); addEventListener('keydown', (e) => { keys.add(e.code); if (e.code === 'KeyH') $('ui').classList.toggle('off'); }); addEventListener('keyup', (e) => keys.delete(e.code));
canvas.onpointermove = (e) => { if (e.buttons) { yaw -= e.movementX * 0.004; pitch = Math.max(-1.5, Math.min(1.5, pitch + e.movementY * 0.004)); } };

let last = performance.now(), calls = 0, tris = 0, frames = 0, stamp = last;
function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const w = innerWidth, h = innerHeight; if (canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio())) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  const f = new Vector3(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)), r = new Vector3(-Math.cos(yaw), 0, Math.sin(yaw)), sp = 5 * dt;
  if (keys.has('KeyW')) camera.position.addScaledVector(f, sp); if (keys.has('KeyS')) camera.position.addScaledVector(f, -sp); if (keys.has('KeyD')) camera.position.addScaledVector(r, sp); if (keys.has('KeyA')) camera.position.addScaledVector(r, -sp); if (keys.has('KeyR')) camera.position.y += sp; if (keys.has('KeyF')) camera.position.y -= sp;
  camera.lookAt(camera.position.clone().add(f)); view?.update(dt, camera.position);
  renderer.info.reset(); renderer.render(scene, camera); calls = renderer.info.render.calls; tris = renderer.info.render.triangles; frames++;
  if (now - stamp > 500) { $('stats').textContent = `draw ${calls}  tri ${(tris / 1000).toFixed(0)}k\nfps ${(frames * 1000 / (now - stamp)).toFixed(0)}  load ${loadMs.toFixed(0)}ms\ngeo ${renderer.info.memory.geometries} tex ${renderer.info.memory.textures}`; stamp = now; frames = 0; }
  requestAnimationFrame(frame);
}
camera.position.set(0, 1.6, 5); yaw = Math.PI;
const api = {
  ready: load(), load: (m: MapId, q: Quality) => { id = m; quality = q; renderer.shadowMap.enabled = q !== 'low'; return load(); },
  look: (p: number[], t: number[], fov = 62) => { camera.position.set(p[0]!, p[1]!, p[2]!); const d = new Vector3(t[0]! - p[0]!, t[1]! - p[1]!, t[2]! - p[2]!).normalize(); yaw = Math.atan2(d.x, d.z); pitch = -Math.asin(d.y); camera.fov = fov; camera.updateProjectionMatrix(); },
  all, view: () => view, dummies: (on: boolean) => { dummies.visible = on; }, overlay: (on: boolean) => { if (overlay) overlay.visible = on; }, stats: () => ({ calls, tris, loadMs, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, programs: renderer.info.programs?.length ?? 0 }),
  unload: () => { view?.dispose(); view = null; }, scene,
};
(window as unknown as { maps: typeof api }).maps = api;
requestAnimationFrame(frame);
