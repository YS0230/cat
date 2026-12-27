import { BatchedMesh, Color, Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import type { MapDef, Vec3 } from '@shared/types/index.ts';
import type { Quality } from '../contracts.ts';
import { DEBRIS, type DebrisKind } from './debrisShapes.ts';
import { DebrisWorld, loadRapier, type Body } from './debrisWorld.ts';

export type { DebrisKind } from './debrisShapes.ts';
export { clearOfProps, supportHeight } from './placement.ts';

const CAP: Record<Quality, number> = { low: 0, medium: 48, high: 96 };
const MAX = CAP.high;
const LIFE = 6.5, SHRINK = 0.45;

export interface Drop {
  kind: DebrisKind; count: number; colors: readonly number[];
  /** Launch speeds in m/s and spawn spread in metres. */
  out: number; up: number; spread: number; scale?: number;
}
interface Slot { body: Body | null; age: number; life: number; scale: number; resting: boolean; born: number }

/**
 * Cosmetic rigid-body litter in one batched draw call. At low quality it holds no world, no wasm
 * and no work; otherwise simulation stops as soon as every piece sleeps.
 */
export class DebrisSystem {
  private mesh: BatchedMesh | null = null;
  private material: MeshStandardMaterial | null = null;
  private readonly ids = new Map<DebrisKind, number>();
  private readonly slots: Slot[] = Array.from({ length: MAX }, () => ({ body: null, age: 0, life: LIFE, scale: 1, resting: false, born: 0 }));
  private world: DebrisWorld | null = null;
  private map: MapDef | null = null;
  private cap = 0;
  private live = 0;
  /** Frames left to draw an empty batch, which compiles its shaders before the first crash. */
  private warm = 0;
  private births = 0;
  private generation = 0;
  private readonly m = new Matrix4();
  private readonly p = new Vector3();
  private readonly q = new Quaternion();
  private readonly s = new Vector3();
  private readonly tint = new Color();

  constructor(private readonly attach: (mesh: BatchedMesh) => void) {}

  get active(): number { return this.live; }
  get ready(): boolean { return this.world !== null && this.cap > 0; }

  setQuality(q: Quality): void {
    if (CAP[q] === this.cap) return;
    this.cap = CAP[q];
    if (this.cap === 0) { this.teardown(); return; }
    for (let i = this.cap; i < MAX; i++) this.free(i);
    if (!this.world) this.rebuild();
  }

  setMap(map: MapDef | null): void {
    if (map === this.map) return;
    this.map = map;
    if (this.cap > 0) this.rebuild();
  }

  private rebuild(): void {
    this.teardown();
    const mine = this.generation;
    // Deferred a tick: callers create, then set quality and map, and only the final state should load.
    Promise.resolve().then(() => (mine === this.generation ? loadRapier() : null)).then((r) => {
      if (!r || mine !== this.generation) return;
      this.mesh ??= this.buildMesh();
      this.world = new DebrisWorld(r, this.map);
      this.warm = 3; this.mesh.visible = true;
    }).catch((err: unknown) => console.warn('[debris] physics unavailable, using sprites only', err));
  }

  private teardown(): void {
    this.generation++;
    this.slots.forEach((_, i) => this.free(i));
    this.world?.dispose();
    this.world = null;
  }

  private buildMesh(): BatchedMesh {
    const kinds = Object.entries(DEBRIS) as [DebrisKind, (typeof DEBRIS)[DebrisKind]][];
    const built = kinds.map(([kind, d]) => [kind, d.build()] as const);
    const vertices = built.reduce((n, [, g]) => n + g.getAttribute('position').count, 0);
    this.material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0 });
    // Non-indexed geometry: the index size is unused but may not be zero.
    const mesh = new BatchedMesh(MAX, vertices, 1, this.material);
    mesh.sortObjects = false; mesh.perObjectFrustumCulled = false; mesh.frustumCulled = false;
    mesh.castShadow = true; mesh.receiveShadow = true;
    for (const [kind, g] of built) { this.ids.set(kind, mesh.addGeometry(g)); g.dispose(); }
    const first = this.ids.get('ball') ?? 0;
    this.tint.set(0xffffff);
    for (let i = 0; i < MAX; i++) { mesh.addInstance(first); mesh.setVisibleAt(i, false); mesh.setColorAt(i, this.tint); }
    this.attach(mesh);
    return mesh;
  }

  /** False when physics is off or still loading, so the caller can use sprites instead. */
  drop(at: Vec3, d: Drop, rnd: () => number): boolean {
    const { world, mesh } = this;
    if (!world || !mesh || this.cap === 0) return false;
    const spec = DEBRIS[d.kind], count = this.cap < MAX ? Math.ceil(d.count * 0.6) : d.count;
    for (let n = 0; n < count; n++) {
      const i = this.claim(), slot = this.slots[i], a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * d.spread, push = d.out * (0.35 + rnd() * 0.65);
      if (!slot) return true;
      const body = world.spawn(spec.body, spec.bounce);
      body.setTranslation({ x: at.x + Math.cos(a) * r, y: at.y + 0.08 + rnd() * 0.18, z: at.z + Math.sin(a) * r }, true);
      this.q.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize();
      body.setRotation(this.q, true);
      body.setLinvel({ x: Math.cos(a) * push, y: d.up * (0.55 + rnd() * 0.45), z: Math.sin(a) * push }, true);
      body.setAngvel({ x: (rnd() - 0.5) * 22, y: (rnd() - 0.5) * 22, z: (rnd() - 0.5) * 22 }, true);
      slot.body = body; slot.age = 0; slot.life = LIFE * (0.85 + rnd() * 0.3); slot.scale = d.scale ?? 1; slot.resting = false; slot.born = ++this.births;
      this.live++;
      mesh.setGeometryIdAt(i, this.ids.get(d.kind) ?? 0);
      mesh.setColorAt(i, this.tint.set(d.colors[Math.floor(rnd() * d.colors.length)] ?? 0xffffff));
      mesh.setVisibleAt(i, true);
      this.write(i, slot, body);
    }
    mesh.visible = true;
    return true;
  }

  /** A free slot, or the oldest piece. */
  private claim(): number {
    let oldest = 0, born = Infinity;
    for (let i = 0; i < this.cap; i++) {
      const s = this.slots[i];
      if (!s?.body) return i;
      if (s.born < born) { born = s.born; oldest = i; }
    }
    this.free(oldest);
    return oldest;
  }

  private free(i: number): void {
    const s = this.slots[i];
    if (!s?.body) return;
    this.world?.remove(s.body);
    s.body = null;
    this.mesh?.setVisibleAt(i, false);
    if (--this.live === 0 && this.mesh) this.mesh.visible = this.warm > 0;
  }

  private write(i: number, s: Slot, body: Body): void {
    body.translation(this.p); body.rotation(this.q);
    const left = (s.life - s.age) / SHRINK;
    this.s.setScalar(s.scale * Math.max(0.001, Math.min(1, left)));
    this.mesh?.setMatrixAt(i, this.m.compose(this.p, this.q, this.s));
  }

  update(dt: number): void {
    if (this.warm > 0 && --this.warm === 0 && this.live === 0 && this.mesh) this.mesh.visible = false;
    if (this.live === 0 || !this.world) return;
    let awake = false;
    for (let i = 0; i < this.cap; i++) { const s = this.slots[i]; if (s?.body && !s.resting) { awake = true; break; } }
    const moved = awake && this.world.step(dt);
    for (let i = 0; i < this.cap; i++) {
      const s = this.slots[i];
      if (!s?.body) continue;
      s.age += dt;
      if (s.age >= s.life) { this.free(i); continue; }
      if ((moved && !s.resting) || s.age > s.life - SHRINK) this.write(i, s, s.body);
      if (moved) s.resting = s.body.isSleeping();
    }
  }

  dispose(): void {
    this.teardown();
    if (!this.mesh) return;
    this.mesh.removeFromParent();
    this.material?.dispose();
    this.mesh.dispose();
    this.mesh = null;
  }
}
