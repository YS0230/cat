import { ACESFilmicToneMapping, Color, DirectionalLight, HemisphereLight, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import type { CatSkinId } from '@shared/types/index.ts';
import { animClock } from '../src/game/animation/clock.ts';
import { characterFactory } from '../src/game/characters/index.ts';

/** Renders one head-and-shoulders picture on the tile colour, as a webp data URL. */
export async function portrait(who: CatSkinId | 'human', size = 256): Promise<string> {
  await characterFactory.preload();
  animClock.now = () => 5; animClock.random = () => 0.37;
  const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(size * 2, size * 2);
  renderer.toneMapping = ACESFilmicToneMapping;
  // The character shader needs an opaque background: it leaves the canvas alpha alone.
  const scene = new Scene(), camera = new PerspectiveCamera(20, 1, 0.05, 20), sun = new DirectionalLight(0xfff2dc, 2.8);
  scene.background = new Color(who === 'human' ? 0xa9c9f5 : 0x7fcabd);
  sun.position.set(-1.6, 2.4, 3);
  const view = who === 'human' ? characterFactory.createHuman() : characterFactory.createCat(who);
  view.root.rotation.y = 0.22;
  for (let i = 0; i < 30; i++) view.update(1 / 60, { speed: 0, vy: 0, grounded: true, crouch: false, turnRate: 0, action: 'none' });
  scene.add(sun, new HemisphereLight(0xffffff, 0xd9b48a, 1.9), view.root);
  const [y, d] = who === 'human' ? [1.4, 2.35] : [0.37, 1.45];
  camera.position.set(0, y + 0.06, d); camera.lookAt(0, y, 0);
  renderer.render(scene, camera);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  (c.getContext('2d') as CanvasRenderingContext2D).drawImage(renderer.domElement, 0, 0, size, size);
  view.dispose(); renderer.dispose(); renderer.forceContextLoss();
  return c.toDataURL('image/webp', 0.88);
}
