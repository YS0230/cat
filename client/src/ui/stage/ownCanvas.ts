import { ACESFilmicToneMapping, PCFShadowMap, PerspectiveCamera, WebGLRenderer } from 'three';
import { commands, useGame } from '../../store/gameStore.ts';

/**
 * Draws `uiStage` when no game layer does: the dev page, and any build whose GameApp does not set
 * `commands.drawsUiStage`. The context exists only while a stage does.
 */
export function watchStage(): () => void {
  let stop: (() => void) | null = null;
  const sync = (): void => {
    const wanted = useGame.getState().uiStage !== null && !commands.drawsUiStage;
    if (wanted && !stop) stop = open(); else if (!wanted && stop) { stop(); stop = null; }
  };
  sync();
  const off = useGame.subscribe((a, b) => { if (a.uiStage !== b.uiStage) sync(); });
  return () => { off(); stop?.(); };
}

function open(): () => void {
  const canvas = document.createElement('canvas');
  canvas.className = 'ui-stage-canvas';
  document.getElementById('ui')?.before(canvas);
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.shadowMap.enabled = useGame.getState().settings.quality !== 'low';
  renderer.shadowMap.type = PCFShadowMap;
  const camera = new PerspectiveCamera(30, 1, 0.06, 80);
  const resize = (): void => {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / Math.max(1, innerHeight);
    camera.updateProjectionMatrix();
  };
  resize();
  addEventListener('resize', resize);
  let last = performance.now();
  renderer.setAnimationLoop((t) => {
    const stage = useGame.getState().uiStage, dt = Math.max(0, (t - last) / 1000);
    last = t;
    if (!stage) return;
    stage.update(dt, camera);
    renderer.render(stage.scene, camera);
  });
  return () => {
    removeEventListener('resize', resize);
    renderer.setAnimationLoop(null);
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  };
}
