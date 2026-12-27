import {
  Color, CustomBlending, AddEquation, DynamicDrawUsage, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh,
  OneFactor, OneMinusSrcAlphaFactor, BufferAttribute, ShaderMaterial, type Texture,
} from 'three';
import { SPRITE, type SpriteName } from './atlas.ts';
import { FRAGMENT, VERTEX } from './particleShader.ts';

export const Facing = { Camera: 0, Ground: 1, Velocity: 2 } as const;

/** One particle, evaluated in closed form on the GPU, so the CPU only pays when it is born. */
export interface Particle {
  sprite: SpriteName;
  life: number;
  delay?: number;
  /** Offset from the effect origin and initial velocity. */
  x?: number; y?: number; z?: number; vx?: number; vy?: number; vz?: number;
  drag?: number; gravity?: number;
  /** Radians per second around the origin's vertical axis. */
  swirl?: number;
  /** Start and end size in metres. */
  s0: number; s1?: number;
  /** Height over width. */
  aspect?: number;
  /** Life fraction spent popping in with overshoot / shrinking away. */
  pop?: number; shrink?: number;
  rot?: number; spin?: number; facing?: 0 | 1 | 2;
  c0: number; c1?: number;
  alpha?: number; fadeIn?: number; fadeOut?: number;
  /** 0 = paint, 1 = light. */
  glow?: number;
  wobble?: number; wobbleHz?: number;
}

const STRIDE = 36;
export const MAX_PARTICLES = 1800;
const LAYOUT = ['aCentre', 'aOffset', 'aVelocity', 'aMotion', 'aSize', 'aLook', 'aColor0', 'aColor1', 'aFade'];

/** Ring buffer of instanced quads drawn in a single call; the newest particle replaces the oldest. */
export class ParticlePool {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly data = new Float32Array(MAX_PARTICLES * STRIDE);
  private readonly buffer = new InstancedInterleavedBuffer(this.data, STRIDE);
  private readonly tint = new Color();
  private cap = MAX_PARTICLES;
  private head = 0;
  private used = 0;
  private time = 0;
  private idleAt = 0;
  /** Frames left to draw nothing, so the program and atlas reach the GPU before the first effect. */
  private warm = 3;

  constructor(atlas: Texture) {
    const geo = new InstancedBufferGeometry();
    geo.setAttribute('position', new BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.buffer.setUsage(DynamicDrawUsage);
    LAYOUT.forEach((name, i) => geo.setAttribute(name, new InterleavedBufferAttribute(this.buffer, 4, i * 4)));
    geo.instanceCount = 0;
    this.mesh = new Mesh(geo, new ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT,
      uniforms: { uTime: { value: 0 }, uAtlas: { value: atlas } },
      transparent: true, depthWrite: false,
      // Premultiplied output mixes painted and glowing particles in the same draw call.
      blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
      premultipliedAlpha: true,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 20;
  }

  prewarm(): void { this.warm = 3; this.mesh.visible = true; }

  get active(): number { return this.used; }

  setCap(cap: number): void {
    this.cap = Math.min(MAX_PARTICLES, cap);
    this.clear();
  }

  clear(): void {
    this.head = this.used = 0; this.time = this.idleAt = 0;
    this.mesh.geometry.instanceCount = 0; this.mesh.visible = this.warm > 0;
    this.buffer.clearUpdateRanges();
  }

  emit(ox: number, oy: number, oz: number, floor: number, p: Particle): void {
    const at = this.head * STRIDE, d = this.data, t = this.tint;
    const start = this.time + (p.delay ?? 0);
    this.head = (this.head + 1) % this.cap;
    this.used = Math.min(this.cap, this.used + 1);
    d[at] = ox; d[at + 1] = oy; d[at + 2] = oz; d[at + 3] = start;
    d[at + 4] = p.x ?? 0; d[at + 5] = p.y ?? 0; d[at + 6] = p.z ?? 0; d[at + 7] = p.life;
    d[at + 8] = p.vx ?? 0; d[at + 9] = p.vy ?? 0; d[at + 10] = p.vz ?? 0; d[at + 11] = Math.max(0.001, p.drag ?? 0);
    d[at + 12] = p.gravity ?? 0; d[at + 13] = p.swirl ?? 0; d[at + 14] = floor; d[at + 15] = p.aspect ?? 1;
    d[at + 16] = p.s0; d[at + 17] = p.s1 ?? p.s0; d[at + 18] = p.pop ?? 0; d[at + 19] = p.shrink ?? 0;
    d[at + 20] = p.rot ?? 0; d[at + 21] = p.spin ?? 0; d[at + 22] = SPRITE[p.sprite]; d[at + 23] = p.facing ?? Facing.Camera;
    t.set(p.c0); d[at + 24] = t.r; d[at + 25] = t.g; d[at + 26] = t.b; d[at + 27] = p.fadeIn ?? 0;
    t.set(p.c1 ?? p.c0); d[at + 28] = t.r; d[at + 29] = t.g; d[at + 30] = t.b; d[at + 31] = p.fadeOut ?? 0.3;
    d[at + 32] = p.alpha ?? 1; d[at + 33] = p.glow ?? 0; d[at + 34] = p.wobble ?? 0; d[at + 35] = p.wobbleHz ?? 1;
    this.buffer.addUpdateRange(at, STRIDE);
    this.buffer.needsUpdate = true;
    this.mesh.geometry.instanceCount = this.used;
    this.mesh.visible = true;
    this.idleAt = Math.max(this.idleAt, start + p.life);
  }

  update(dt: number): void {
    if (this.warm > 0) { this.warm--; this.mesh.visible = this.used > 0 || this.warm > 0; }
    if (this.used === 0) return;
    this.time += dt;
    // Restarting the clock whenever nothing is alive keeps shader time small and precise.
    if (this.time > this.idleAt) { this.clear(); return; }
    (this.mesh.material.uniforms.uTime as { value: number }).value = this.time;
  }

  dispose(): void { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
