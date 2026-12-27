import {
  ACESFilmicToneMapping, HalfFloatType, PCFShadowMap, PerspectiveCamera, SRGBColorSpace, Vector2, WebGLRenderer, WebGLRenderTarget, type Scene,
} from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { Quality } from '../contracts.ts';

const PIXEL_RATIO: Record<Quality, number> = { low: 1, medium: 1.5, high: 1.75 };

/** Bloom is blurry anyway: a quarter of the pixels looks the same and costs far less. */
class CheapBloom extends UnrealBloomPass {
  override setSize(w: number, h: number): void { super.setSize(w / 2, h / 2); }
}

/** WebGL renderer, camera projection, optional bloom, and recovery from context loss. */
export class RenderHost {
  readonly renderer: WebGLRenderer;
  readonly camera = new PerspectiveCamera(62, 1, 0.06, 80);
  lost = false;
  onContext: (lost: boolean) => void = () => {};
  private quality: Quality = 'medium';
  private composer: EffectComposer | null = null;
  private pass: RenderPass | null = null;
  /** Automatic resolution scale for machines that cannot keep up. */
  private scale = 1;
  private slow = 0;
  private readonly abort = new AbortController();

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.info.autoReset = false;
    const o = { signal: this.abort.signal };
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; this.onContext(true); }, o);
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.rebuild(); this.onContext(false); }, o);
    addEventListener('resize', () => this.resize(), o);
    this.resize();
  }

  setQuality(q: Quality): void {
    if (q === this.quality && (q === 'high') === (this.composer !== null)) return;
    this.quality = q;
    this.scale = 1;
    this.renderer.shadowMap.enabled = q !== 'low';
    this.rebuild();
  }

  private rebuild(): void {
    this.composer?.passes.forEach((p) => p.dispose());
    this.composer?.dispose();
    this.composer = null; this.pass = null;
    this.resize();
  }

  private ensureComposer(scene: Scene): EffectComposer {
    if (this.composer && this.pass) { this.pass.scene = scene; return this.composer; }
    const size = this.renderer.getDrawingBufferSize(new Vector2());
    const composer = new EffectComposer(this.renderer, new WebGLRenderTarget(size.x, size.y, { type: HalfFloatType, samples: 4 }));
    this.pass = new RenderPass(scene, this.camera);
    composer.addPass(this.pass);
    composer.addPass(new CheapBloom(new Vector2(size.x / 2, size.y / 2), 0.12, 0.35, 2.4));
    composer.addPass(new OutputPass());
    this.composer = composer;
    return composer;
  }

  resize(): void {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    const ratio = Math.min(devicePixelRatio, PIXEL_RATIO[this.quality]) * this.scale;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.composer?.setPixelRatio(ratio);
    this.composer?.setSize(w, h);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  /** Lowers resolution after two seconds below ~40 fps. Never raises it again, to avoid oscillation. */
  adapt(dt: number): void {
    this.slow = dt > 0.026 && dt < 0.2 ? this.slow + dt : Math.max(0, this.slow - dt * 2);
    if (this.slow > 2 && this.scale > 0.6) { this.scale -= 0.15; this.slow = 0; this.resize(); }
  }

  render(scene: Scene): void {
    if (this.lost) return;
    this.renderer.info.reset();
    if (this.quality === 'high') this.ensureComposer(scene).render();
    else this.renderer.render(scene, this.camera);
  }

  /** Nothing to draw yet, e.g. between the lobby and a loaded match. */
  clear(color: number): void {
    if (this.lost) return;
    this.renderer.setClearColor(color);
    this.renderer.clear();
  }

  dispose(): void { this.abort.abort(); this.rebuild(); this.renderer.dispose(); }
}
