/** Dev-only viewer for every screen and HUD state. #<scenario> picks one, ?shot hides the picker. */
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { ACESFilmicToneMapping, PCFShadowMap, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { CAT_SKIN_IDS } from '@shared/types/index.ts';
import { MAPS } from '@shared/maps/index.ts';
import { characterFactory } from '../src/game/characters/index.ts';
import { createMapView } from '../src/game/maps/index.ts';
import { commands, useGame } from '../src/store/gameStore.ts';
import { App } from '../src/ui/App.tsx';
import '../src/ui/styles.css';
import { useUi } from '../src/ui/uiStore.ts';
import { SCENARIOS } from './uiMocks.ts';
import { portrait } from './uiPortraits.ts';

const log = (name: string) => (...a: unknown[]): void => { console.info('[command]', name, ...a); };
Object.assign(commands, {
  ...Object.fromEntries(['createRoom', 'joinRoom', 'leaveRoom', 'ready', 'setSkin', 'setMap', 'addBot', 'removeBot', 'setDifficulty', 'setSoloRole', 'start', 'playAgain', 'useSkill', 'transform', 'mimic', 'previewMeow'].map((n) => [n, log(n)])),
  resume: () => useGame.getState().set({ menu: 'none' }),
  uiSound: () => {},
});

const clean = { ...useGame.getState() }, cleanUi = { ...useUi.getState() };

/** One real frame of the living room, to judge HUD contrast against the game. */
async function backdrop(role: 'cat' | 'human'): Promise<void> {
  await characterFactory.preload();
  const canvas = document.getElementById('game') as HTMLCanvasElement, renderer = new WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.toneMapping = ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene(), map = await createMapView('living_room', 'medium'), camera = new PerspectiveCamera(62, innerWidth / innerHeight, 0.06, 80);
  scene.add(map.root);
  const own = role === 'human' ? characterFactory.createHuman() : characterFactory.createCat('tabby'), h = MAPS.living_room.humanSpawn;
  const views = [own, ...MAPS.living_room.catSpawns.slice(0, 8).map((p, i) => { const v = characterFactory.createCat(CAT_SKIN_IDS[i] ?? 'orange'); v.root.position.set(p.x, p.y, p.z); return v; })];
  // From the human's spawn towards the middle of the room, own character ahead of the camera.
  const yaw = Math.atan2(-h.x, -h.z), dx = Math.sin(yaw), dz = Math.cos(yaw), tall = role === 'human';
  own.root.position.set(h.x + dx * 1.6, 0, h.z + dz * 1.6);
  own.root.rotation.y = yaw;
  for (const v of views) { v.update(0.016, { speed: 0, vy: 0, grounded: true, crouch: false, turnRate: 0, action: 'none' }); scene.add(v.root); }
  camera.position.set(h.x - dx * 0.9, tall ? 2.1 : 1.3, h.z - dz * 0.9);
  camera.lookAt(h.x + dx * 2.6, tall ? 1 : 0.35, h.z + dz * 2.6);
  map.update(0.016, new Vector3(h.x, 0, h.z));
  renderer.render(scene, camera);
}

function show(name: string): void {
  const make = SCENARIOS[name];
  if (!make) return;
  const s = make();
  useGame.setState({ ...clean, net: 'open', settings: useGame.getState().settings, uiStage: useGame.getState().uiStage, ...s.game });
  useUi.setState({ ...cleanUi, name: '小橘', skin: 'orange', invite: '', ...s.ui });
  const toasts = (s.toasts ?? []).map(([text, tone], i) => ({ id: -1 - i, text, tone }));
  useGame.setState({ toasts });
}

const pick = document.getElementById('dev') as HTMLSelectElement, first = location.hash.slice(1);
for (const n of Object.keys(SCENARIOS)) pick.add(new Option(n, n));
pick.onchange = () => { location.hash = pick.value; location.reload(); };
if (new URLSearchParams(location.search).has('shot')) document.body.classList.add('shot');
const start = first in SCENARIOS ? first : 'home';
pick.value = start;
show(start);
if (/^(cat|human|prep|pause|scoreboard|countdown|reconnecting|server)/.test(start)) void backdrop(useGame.getState().role ?? 'cat').then(() => { document.body.dataset.backdrop = 'ready'; });
else document.body.dataset.backdrop = 'ready';
createRoot(document.getElementById('ui') as HTMLElement).render(createElement(App));
Object.assign(window, { uiDev: { show, portrait, store: useGame, ui: useUi, names: Object.keys(SCENARIOS) } });
