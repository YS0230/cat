import { BackSide, BatchedMesh, BufferGeometry, Color, Group, Matrix4, Mesh, ShaderMaterial, type Material } from 'three';
import type { ObjectState } from '@shared/types/index.ts';
import { BlobLayer, contactBlobs, type Blob } from './kit/contact.ts';
import { poseMatrix } from './kit/mesher.ts';
import type { PartDef, V3 } from './kit/propBuild.ts';

interface Live { p: [number, number, number]; r: [number, number, number]; s: number }
interface Node {
  def: PartDef; batch: BatchedMesh | null; inst: number; base: Matrix4;
  now: Live; from: Live; to: Live;
  /** Seconds into the transition, or -1 when at rest. */
  t: number; delay: number; dur: number; arc: number;
  ease: 'fall' | 'pop' | 'settle';
  spin: number;
}
/** Blob instances `from`..`to`, shown while the object is standing or while it lies about. */
interface Shade { from: number; to: number; fallen: boolean; k: number }
interface Entry { nodes: Node[]; state: ObjectState; shades: Shade[]; outline: { geo: BufferGeometry; node: Node | null; base: Matrix4 }[] }

const HIDDEN = 0.0001;
const ZERO: V3 = [0, 0, 0];
const live = (p: V3, r: V3, s: number): Live => ({ p: [p[0], p[1], p[2]], r: [r[0], r[1], r[2]], s });

function target(d: PartDef, state: ObjectState): Live {
  if (d.role === 'debris') return live(ZERO, ZERO, state === 'disturbed' ? 1 : HIDDEN);
  const pose = state === 'intact' ? {} : d.to;
  return live(pose.p ?? ZERO, pose.r ?? ZERO, pose.s ?? 1);
}
function ease(kind: Node['ease'], t: number): number {
  if (kind === 'pop') { const c = 1.9, u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u; }
  if (kind === 'settle') return 1 - (1 - t) ** 3;
  // Accelerates like a fall, then rocks once before resting.
  if (t < 0.72) return (t / 0.72) ** 2;
  const u = (t - 0.72) / 0.28; return 1 - Math.sin(u * Math.PI) * 0.09 * (1 - u * 0.4);
}

/** Everything that moves when an object changes state, drawn as one batch. */
export class ObjectStates {
  readonly root = new Group();
  private readonly batches: BatchedMesh[] = [];
  private readonly blobs: Blob[] = [];
  private blobLayer: BlobLayer | null = null;
  private readonly shading = new Set<Shade>();
  private readonly entries = new Map<string, Entry>();
  private readonly active = new Set<Node>();
  private readonly pending: { node: Node; geo: BufferGeometry }[] = [];
  private readonly outlineGroup = new Group();
  private readonly outlineMat = new ShaderMaterial({
    side: BackSide, uniforms: { uColor: { value: new Color(1, 0.72, 0.12) }, uWidth: { value: 1 } }, toneMapped: false,
    // Constant width on screen, limited so it never swamps small things.
    vertexShader: 'uniform float uWidth; void main() { vec4 p = modelViewMatrix * vec4( position, 1.0 ); vec3 n = normalize( normalMatrix * normal ); p.xyz += n * clamp( -p.z * 0.0042, 0.005, 0.03 ) * uWidth; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'uniform vec3 uColor; void main() { gl_FragColor = vec4( uColor, 1.0 ); }',
  });
  private highlighted: string | null = null;
  private time = 0;
  private readonly m = new Matrix4();

  constructor(private readonly deckY: number) { this.root.add(this.outlineGroup); this.outlineGroup.visible = false; }

  add(id: string, base: Matrix4, body: BufferGeometry | null, parts: readonly PartDef[]): void {
    const e: Entry = { nodes: [], state: 'intact', shades: [], outline: [] };
    if (body) e.outline.push({ geo: body, node: null, base });
    for (const fallen of [false, true]) {
      const from = this.blobs.length;
      for (const d of parts) {
        const t = target(d, fallen ? 'disturbed' : 'intact');
        if (t.s > 0.01) this.blobs.push(...contactBlobs(d.mesh, this.m.copy(base).multiply(pose([d.pivot[0] + t.p[0], d.pivot[1] + t.p[1], d.pivot[2] + t.p[2]], t.r, t.s)), this.deckY));
      }
      if (this.blobs.length > from) e.shades.push({ from, to: this.blobs.length, fallen, k: fallen ? 0 : 1 });
    }
    for (const def of parts) {
      const at = target(def, 'intact'), geo = def.mesh.geometry();
      const node: Node = { def, batch: null, inst: -1, base, now: live(at.p, at.r, at.s), from: at, to: at, t: -1, delay: 0, dur: 0, arc: 0, ease: 'settle', spin: 0 };
      e.nodes.push(node); this.pending.push({ node, geo });
      if (def.role === 'part') e.outline.push({ geo, node, base });
    }
    this.entries.set(id, e);
  }

  /** Uploads all parts. Call once after the last add(). */
  finish(material: Material, shadows: boolean): void {
    if (!this.pending.length) return;
    // Crumbs are too small for the shadow map; blobs ground them instead.
    for (const caster of [true, false]) {
      const list = this.pending.filter(({ node }) => (node.def.role === 'part') === caster);
      if (!list.length) continue;
      let v = 0, i = 0;
      for (const { geo } of list) { v += geo.getAttribute('position').count; i += geo.getIndex()!.count; }
      const b = new BatchedMesh(list.length, v, i, material);
      b.sortObjects = false; b.castShadow = caster && shadows; b.receiveShadow = true; b.frustumCulled = false; b.name = caster ? 'map-objects' : 'map-debris';
      for (const { node, geo } of list) { node.batch = b; node.inst = b.addInstance(b.addGeometry(geo)); }
      this.batches.push(b); this.root.add(b);
    }
    this.blobLayer = new BlobLayer(this.blobs); this.root.add(this.blobLayer.mesh);
    for (const e of this.entries.values()) for (const s of e.shades) this.shade(s);
    for (const { node } of this.pending) this.write(node);
    this.pending.length = 0;
  }

  setShadows(on: boolean): void { for (const b of this.batches) if (b.name === 'map-objects') b.castShadow = on; }
  private shade(s: Shade): void { for (let i = s.from; i < s.to; i++) this.blobLayer?.set(i, s.k); }
  states(): [string, ObjectState][] { return [...this.entries].map(([id, e]) => [id, e.state]); }

  setState(id: string, state: ObjectState, animate: boolean): void {
    const e = this.entries.get(id);
    if (!e) return;
    const same = e.state === state; e.state = state;
    if (same && animate) return;
    for (const s of e.shades) { const on = s.fallen === (state === 'disturbed'); if (!on) { s.k = 0; this.shading.delete(s); } else if (!animate) s.k = 1; else if (s.k < 1) { s.k = -0.6; this.shading.add(s); } this.shade(s); }
    for (const n of e.nodes) {
      n.to = target(n.def, state);
      n.spin = state === 'disturbed' ? n.def.spin : 0;
      if (!animate) { n.now = live(n.to.p, n.to.r, n.to.s); n.t = -1; if (n.spin) this.active.add(n); this.write(n); continue; }
      n.from = live(n.now.p, n.now.r, n.now.s);
      const breaking = state === 'disturbed', fades = n.to.s < 0.01;
      n.t = 0;
      n.ease = n.def.role !== 'part' ? (fades ? 'settle' : 'pop') : breaking ? 'fall' : 'settle';
      n.delay = breaking ? n.def.delay : 0;
      n.dur = breaking ? n.def.time : 0.32;
      n.arc = breaking ? n.def.arc : n.def.arc * 0.4;
      this.active.add(n);
    }
  }

  highlight(id: string | null): void {
    if (id === this.highlighted) return;
    this.highlighted = id;
    this.outlineGroup.clear();
    const e = id ? this.entries.get(id) : undefined;
    this.outlineGroup.visible = e !== undefined;
    for (const o of e?.outline ?? []) {
      const mesh = new Mesh(o.geo, this.outlineMat);
      mesh.matrixAutoUpdate = false; mesh.userData.node = o.node; mesh.matrix.copy(o.node ? this.matrixOf(o.node) : o.base);
      mesh.matrixWorldNeedsUpdate = true; mesh.visible = !o.node || o.node.now.s > 0.05;
      this.outlineGroup.add(mesh);
    }
  }

  update(dt: number): void {
    this.time += dt;
    this.outlineMat.uniforms.uWidth!.value = 1 + 0.35 * Math.sin(this.time * 6);
    // Fades in once things have landed.
    for (const s of this.shading) { s.k = Math.min(1, s.k + dt * 2.5); this.shade(s); if (s.k >= 1) this.shading.delete(s); }
    if (!this.active.size) return;
    for (const n of this.active) {
      if (n.t >= 0) {
        n.t += dt;
        const k = Math.max(0, Math.min(1, (n.t - n.delay) / n.dur)), e = ease(n.ease, k), sk = Math.max(0, Math.min(1, e));
        for (const i of [0, 1, 2] as const) { n.now.p[i] = n.from.p[i] + (n.to.p[i] - n.from.p[i]) * e; n.now.r[i] = n.from.r[i] + (n.to.r[i] - n.from.r[i]) * e; }
        n.now.p[1] += n.arc * 4 * k * (1 - k);
        // Parts that vanish (a vase about to shatter) keep their size until they land.
        const shrink = n.def.role === 'part' && n.to.s < 0.01 && n.def.arc > 0 ? Math.max(0, (k - 0.85) / 0.15) : n.ease === 'pop' ? Math.max(0, e) : sk;
        n.now.s = Math.max(HIDDEN, n.from.s + (n.to.s - n.from.s) * shrink);
        if (k >= 1) { n.now.s = n.to.s; n.now.p = [...n.to.p]; if (!n.spin) n.now.r = [...n.to.r]; n.t = -1; }
      }
      if (n.spin) n.now.r[1] = (n.now.r[1] + n.spin * dt) % (Math.PI * 2);
      this.write(n);
      if (n.t < 0 && !n.spin) this.active.delete(n);
    }
    for (const o of this.outlineGroup.children) { const n = o.userData.node as Node | null; if (n) { o.matrix.copy(this.matrixOf(n)); o.matrixWorldNeedsUpdate = true; o.visible = n.now.s > 0.05; } }
  }

  private matrixOf(n: Node): Matrix4 {
    const v = n.def.pivot, c = n.now;
    return this.m.copy(n.base).multiply(pose([v[0] + c.p[0], v[1] + c.p[1], v[2] + c.p[2]], c.r, Math.max(HIDDEN, c.s)));
  }
  private write(n: Node): void {
    if (!n.batch || n.inst < 0) return;
    n.batch.setVisibleAt(n.inst, n.now.s > 0.002);
    n.batch.setMatrixAt(n.inst, this.matrixOf(n));
  }

  dispose(): void {
    for (const b of this.batches) b.dispose();
    this.batches.length = 0; this.blobLayer?.dispose();
    for (const e of this.entries.values()) for (const o of e.outline) o.geo.dispose();
    this.entries.clear(); this.active.clear(); this.outlineMat.dispose(); this.root.removeFromParent();
  }
}

const scratch = new Matrix4();
function pose(p: V3, r: V3, s: number): Matrix4 { return poseMatrix(p, r, s, scratch); }
