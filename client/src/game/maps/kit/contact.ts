import { CircleGeometry, Color, DataTexture, InstancedMesh, LinearFilter, Matrix4, RGFormat, ShaderMaterial, UnsignedByteType, Vector3 } from 'three';
import type { MapDef } from '@shared/types/index.ts';
import type { Mesher } from './mesher.ts';

const CELL = 0.035;
/** How high above the ground a face may sit and still press a shadow into it. */
const TOUCH = 0.045;
const v = [new Vector3(), new Vector3(), new Vector3()] as const;

/** Soft contact shading of the static scene. R: on the floor, G: on raised decks. */
export class ContactMap {
  readonly texture: DataTexture;
  private readonly nx: number;
  private readonly nz: number;
  private readonly masks: readonly [Float32Array, Float32Array];
  private done = false;

  constructor(private readonly def: MapDef, private readonly deckY: number) {
    const b = def.bounds;
    this.nx = Math.ceil((b.maxX - b.minX) / CELL); this.nz = Math.ceil((b.maxZ - b.minZ) / CELL);
    this.masks = [new Float32Array(this.nx * this.nz), new Float32Array(this.nx * this.nz)];
    this.texture = new DataTexture(new Uint8Array(this.nx * this.nz * 2).fill(255), this.nx, this.nz, RGFormat, UnsignedByteType);
    this.texture.magFilter = this.texture.minFilter = LinearFilter; this.texture.unpackAlignment = 1;
  }

  /** Marks where the real geometry touches the ground, so thin legs count as much as whole cabinets. */
  stamp(m: Mesher, at: Matrix4): void {
    if (this.done) return;
    const b = this.def.bounds;
    for (let i = 0; i < m.idx.length; i += 3) {
      for (const k of [0, 1, 2] as const) v[k].fromArray(m.pos, m.idx[i + k]! * 3).applyMatrix4(at);
      const lo = Math.min(v[0].y, v[1].y, v[2].y), hi = Math.max(v[0].y, v[1].y, v[2].y);
      if (Math.abs(lo - this.deckY) >= TOUCH && lo >= TOUCH) continue;
      const ch = lo < TOUCH ? 0 : 1;
      if (hi > (ch ? this.deckY : 0) + TOUCH) continue;
      const mask = this.masks[ch]!, X = v.map((p) => (p.x - b.minX) / CELL - 0.5), Z = v.map((p) => (p.z - b.minZ) / CELL - 0.5);
      const put = (x: number, z: number): void => { if (x >= 0 && z >= 0 && x < this.nx && z < this.nz) mask[z * this.nx + x] = 1; };
      for (const k of [0, 1, 2] as const) put(Math.round(X[k]!), Math.round(Z[k]!));
      const area = (X[1]! - X[0]!) * (Z[2]! - Z[0]!) - (X[2]! - X[0]!) * (Z[1]! - Z[0]!);
      if (Math.abs(area) < 0.5) continue;
      for (let z = Math.ceil(Math.min(...Z)); z <= Math.max(...Z); z++) for (let x = Math.ceil(Math.min(...X)); x <= Math.max(...X); x++) {
        const w1 = ((x - X[0]!) * (Z[2]! - Z[0]!) - (X[2]! - X[0]!) * (z - Z[0]!)) / area, w2 = ((X[1]! - X[0]!) * (z - Z[0]!) - (x - X[0]!) * (Z[1]! - Z[0]!)) / area;
        if (w1 >= 0 && w2 >= 0 && w1 + w2 <= 1) put(x, z);
      }
    }
  }

  private blur(src: Float32Array, r: number, passes: number): Float32Array {
    let a = Float32Array.from(src), t = new Float32Array(src.length);
    const { nx, nz } = this, run = (n: number, lines: number, step: number, stride: number): void => {
      for (let l = 0; l < lines; l++) {
        const o = l * stride; let sum = 0;
        for (let i = 0; i < r; i++) sum += a[o + i * step]!;
        for (let i = 0; i < n; i++) { if (i + r < n) sum += a[o + (i + r) * step]!; if (i - r - 1 >= 0) sum -= a[o + (i - r - 1) * step]!; t[o + i * step] = sum / (2 * r + 1); }
      }
      [a, t] = [t, a];
    };
    for (let p = 0; p < passes; p++) { run(nx, nz, 1, nx); run(nz, nx, nx, 1); }
    return a;
  }

  /** Combines the stamped contacts with wide falloff from the shared colliders. */
  finish(): void {
    if (this.done) return;
    this.done = true;
    const { nx, nz, def, deckY } = this, b = def.bounds, out = this.texture.image.data as Uint8Array;
    const wide = [new Float32Array(nx * nz).fill(1), new Float32Array(nx * nz).fill(1)] as const;
    const splat = (ch: 0 | 1, bottom: number, c: MapDef['colliders'][number]): void => {
      const power = 0.55 * Math.max(0, 1 - bottom / 1.1), soft = 0.13 + bottom * 0.3, reach = Math.min(0.65, soft * 4), r = Math.hypot(c.hx, c.hz) + reach, s = Math.sin(c.rotY), k = Math.cos(c.rotY), w = wide[ch];
      if (power <= 0) return;
      for (let j = Math.max(0, Math.floor((c.z - r - b.minZ) / CELL)); j < Math.min(nz, (c.z + r - b.minZ) / CELL); j++) for (let i = Math.max(0, Math.floor((c.x - r - b.minX) / CELL)); i < Math.min(nx, (c.x + r - b.minX) / CELL); i++) {
        const px = b.minX + (i + 0.5) * CELL - c.x, pz = b.minZ + (j + 0.5) * CELL - c.z, lx = Math.max(0, Math.abs(px * k - pz * s) - c.hx), lz = Math.max(0, Math.abs(px * s + pz * k) - c.hz), d2 = lx * lx + lz * lz;
        if (d2 < reach * reach) { const at = j * nx + i; w[at] = w[at]! * (1 - power * Math.exp(-Math.sqrt(d2) / soft)); }
      }
    };
    for (const c of def.colliders) { const bottom = c.y - c.hy; if (bottom < 1) splat(0, bottom, c); if (bottom >= deckY - 0.02 && bottom < deckY + 1) splat(1, bottom - deckY, c); }
    const near = this.masks.map((m) => this.blur(m, 1, 2)), far = this.masks.map((m) => this.blur(m, 4, 2));
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const wall = Math.min(i + 0.5, nx - i - 0.5, j + 0.5, nz - j - 0.5) * CELL, edge = 1 - 0.34 * Math.exp(-wall / 0.28);
      for (const ch of [0, 1] as const) {
        const at = j * nx + i, touch = (1 - 0.62 * Math.min(1, near[ch]![at]! * 1.5)) * (1 - 0.42 * Math.min(1, far[ch]![at]! * 2.2));
        out[at * 2 + ch] = Math.round(255 * Math.max(0.2, wide[ch][at]! * edge * touch));
      }
    }
    this.texture.needsUpdate = true;
  }
  dispose(): void { this.texture.dispose(); }
}

export interface Blob { x: number; y: number; z: number; r: number }

/** Blobs under everything of `m` that rests on the floor or a deck once placed by `at`. */
export function contactBlobs(m: Mesher, at: Matrix4, deckY: number): Blob[] {
  const p = v[0], cells = new Map<string, { x: number; z: number; n: number; y: number }>();
  let spread = 0.09;
  for (const size of [0.09, 0.17]) {
    cells.clear(); spread = size;
    for (let i = 0; i < m.pos.length; i += 3) {
      p.fromArray(m.pos, i).applyMatrix4(at);
      const y = Math.abs(p.y - deckY) < TOUCH ? deckY : Math.abs(p.y) < TOUCH ? 0 : -1;
      if (y < 0) continue;
      const key = `${Math.round(p.x / size)},${Math.round(p.z / size)}`, c = cells.get(key) ?? { x: 0, z: 0, n: 0, y };
      c.x += p.x; c.z += p.z; c.n++; cells.set(key, c);
    }
    if (cells.size <= 14) break;
  }
  return [...cells.values()].map((c) => ({ x: c.x / c.n, y: c.y, z: c.z / c.n, r: spread * 1.15 }));
}

/** One draw call of soft dark discs for things that move; `set` scales a disc with its owner. */
export class BlobLayer {
  readonly mesh: InstancedMesh<CircleGeometry, ShaderMaterial>;
  private readonly m = new Matrix4();
  constructor(private readonly blobs: readonly Blob[]) {
    const g = new CircleGeometry(1, 8); g.rotateX(-Math.PI / 2);
    this.mesh = new InstancedMesh(g, new ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, uniforms: { uColor: { value: new Color(0x2a1408) } },
      vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4( position, 1.0 ); }',
      fragmentShader: 'varying vec2 vP; uniform vec3 uColor; void main() { float k = max( 0.0, 1.0 - dot( vP, vP ) * 1.17 ); gl_FragColor = vec4( uColor, 0.2 * k * k ); }',
    }), Math.max(1, blobs.length));
    this.mesh.count = blobs.length; this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.name = 'contact';
    blobs.forEach((_, i) => this.set(i, 0));
  }
  set(i: number, k: number): void {
    const b = this.blobs[i]!, s = Math.max(1e-4, b.r * k);
    this.mesh.setMatrixAt(i, this.m.makeScale(s, 1, s).setPosition(b.x, b.y + 0.0145, b.z)); this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose(): void { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); }
}
