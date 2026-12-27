import { CanvasTexture, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, PlaneGeometry, ShaderMaterial } from 'three';
import { PAWS } from '@shared/constants/index.ts';
import type { PackedPrint } from '@shared/protocols/index.ts';

const MAX = 512;
const SIZE = { W: 0.38, L: 0.52 } as const;

/** Red = the paw, green = its light rim. One stamp is a left and a right paw. */
function stampTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 192;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.globalCompositeOperation = 'lighter';
  const paw = (x: number, y: number, grow: number) => {
    const dot = (dx: number, dy: number, rx: number, ry: number) => { g.beginPath(); g.ellipse(x + dx, y + dy, rx + grow, ry + grow, 0, 0, 7); g.fill(); };
    dot(0, 14, 17, 14); dot(-20, -6, 7, 9); dot(-8, -19, 7.5, 10); dot(8, -19, 7.5, 10); dot(20, -6, 7, 9);
  };
  for (const [fill, grow] of [['#00ff00', 5], ['#ff0000', 0]] as const) { g.fillStyle = fill; paw(34, 140, grow); paw(94, 48, grow); }
  const t = new CanvasTexture(c);
  t.colorSpace = '';
  t.anisotropy = 8;
  return t;
}

/** All paw prints of a match in one draw call. They are flat, lie in the depth buffer's way like anything else, and fade on their own. */
export class PawTrails {
  private readonly texture = stampTexture();
  private readonly material = new ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    uniforms: { map: { value: this.texture }, uTime: { value: 0 }, uShow: { value: PAWS.SHOW_MS / 1000 }, uFade: { value: PAWS.FADE_MS / 1000 } },
    vertexShader: `attribute vec2 aPrint; varying vec2 vUv; varying float vDirt; varying float vAlpha; uniform float uTime, uShow, uFade;
      void main() { vUv = uv; vDirt = aPrint.y; float age = uTime - aPrint.x;
        vAlpha = smoothstep( 0.0, 0.12, age ) * ( 1.0 - clamp( ( age - uShow ) / uFade, 0.0, 1.0 ) );
        gl_Position = vAlpha <= 0.0 ? vec4( 2.0, 2.0, 2.0, 1.0 ) : projectionMatrix * modelViewMatrix * instanceMatrix * vec4( position, 1.0 ); }`,
    fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying float vDirt; varying float vAlpha;
      void main() { vec4 t = texture2D( map, vUv ); float a = max( t.r, t.g * 0.85 ) * vAlpha; if ( a < 0.01 ) discard;
        vec3 ink = mix( vec3( 0.01, 0.12, 0.4 ), vec3( 0.13, 0.045, 0.015 ), vDirt ), rim = mix( vec3( 0.62, 0.88, 1.0 ), vec3( 1.0, 0.82, 0.56 ), vDirt );
        gl_FragColor = vec4( mix( rim, ink, t.r ), a );
        #include <colorspace_fragment>
      }`,
  });
  /** [time of birth, dirt] */
  private readonly data = new InstancedBufferAttribute(new Float32Array(MAX * 2).fill(-1e6), 2);
  readonly mesh = new InstancedMesh(new PlaneGeometry(SIZE.W, SIZE.L).rotateX(-Math.PI / 2).rotateY(Math.PI), this.material, MAX);
  private next = 0;
  private time = 0;
  private visibleUntil = 0;
  private readonly m = new Matrix4();

  constructor() {
    this.mesh.geometry.setAttribute('aPrint', this.data);
    this.data.setUsage(DynamicDrawUsage);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.name = 'paw-prints';
    // Above the floor's own decals, below every particle.
    this.mesh.renderOrder = 1;
    this.mesh.count = 0;
  }

  /** Prints still on the floor. */
  get count(): number { let n = 0; for (let i = 0; i < this.mesh.count; i++) if (this.time - this.data.getX(i) < LIFE) n++; return n; }

  add(prints: readonly PackedPrint[]): void {
    for (const [x, y, z, yaw, dirt, age] of prints) {
      const i = this.next++ % MAX, born = this.time - age / 1000;
      // Slightly different heights keep overlapping prints from flickering.
      this.mesh.setMatrixAt(i, this.m.makeRotationY(yaw).setPosition(x, y + 0.016 + (i % 8) * 0.0006, z));
      this.data.setXY(i, born, dirt);
      this.mesh.count = Math.max(this.mesh.count, i + 1);
      this.visibleUntil = Math.max(this.visibleUntil, born + LIFE);
    }
    this.mesh.instanceMatrix.needsUpdate = this.data.needsUpdate = true;
  }

  update(dt: number): void {
    this.time += dt;
    this.material.uniforms.uTime!.value = this.time;
    this.mesh.visible = this.time < this.visibleUntil;
  }

  clear(): void { this.next = this.mesh.count = this.visibleUntil = 0; }

  dispose(): void { this.texture.dispose(); this.material.dispose(); this.mesh.geometry.dispose(); this.mesh.dispose(); this.mesh.removeFromParent(); }
}
const LIFE = (PAWS.SHOW_MS + PAWS.FADE_MS) / 1000;
