import {
  Color, ConeGeometry, CylinderGeometry, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, DoubleSide, PlaneGeometry, Quaternion,
  Scene, Vector3, type PerspectiveCamera,
} from 'three';
import type { GameResults, PlayerResult } from '@shared/types/index.ts';
import type { UiStage } from '../../store/gameStore.ts';
import { reducedMotion } from '../motion.ts';
import { Actor } from './actor.ts';
import { applyFraming, approach, type Framing } from './framing.ts';
import { Bin, buildSet, drum, HUE } from './set.ts';

export interface PodiumLabel { id: string; rank: 'star' | 'extra' }
const CONFETTI = 150;
const COLORS = [HUE.mango, HUE.bean, HUE.blue, HUE.milk, HUE.wall];
const HUMAN_H = 1.72, CAT_H = 0.62;

/** Floor places around the podium for everybody else, best first. */
const SLOTS_CATS = [[-0.85, 0.3], [-1.38, 0.05], [0.5, 0.6], [-0.42, 0.85], [1.7, 0.15], [-1.7, 0.7], [0.98, 0.85]] as const;
const SLOTS_HUMAN = [[1, 0.1], [1.55, 0], [0.75, 0.75], [-0.6, 0.75], [1.35, 0.7], [-1.2, 0.8], [0.08, 0.95]] as const;

/** The winner in the middle, the other side's best beside it, everybody else around the front. */
export class PodiumStage implements UiStage {
  readonly scene = new Scene();
  /** Receives the screen position of each name tag, in CSS percent. */
  onLabel: (id: string, x: number, y: number) => void = () => {};
  readonly labels: PodiumLabel[] = [];
  private readonly bin = new Bin();
  private readonly actors: { actor: Actor; id: string; head: number; reach: number }[] = [];
  private readonly crown = new Group();
  private crownOver: Actor | null = null;
  private crownHead = 0;
  private readonly bits: InstancedMesh | null;
  private readonly seeds: { x: number; z: number; y: number; v: number; r: number; w: number }[] = [];
  private framing: Framing;
  private time = 0;
  private readonly tmp = { m: new Matrix4(), q: new Quaternion(), p: new Vector3(), s: new Vector3(1, 1, 1), axis: new Vector3(0.6, 0.7, 0.4).normalize() };

  constructor(results: GameResults) {
    buildSet(this.scene, this.bin);
    const human = results.players.find((p) => p.role === 'human'), cats = results.players.filter((p) => p.role === 'cat').sort((a, b) => b.score - a.score);
    const [top, ...rest] = cats, humanWon = results.winner === 'human';
    if (humanWon) {
      if (human) this.add(human, results, 0, 0.34, -0.35, 0, 0.62, HUE.blue);
      if (top) this.add(top, results, -1.15, 0.5, -0.2, 0.15, 0.42, HUE.mango);
    } else {
      if (top) this.add(top, results, 0, 0.95, -0.3, 0, 0.46, HUE.mango);
      if (human) this.add(human, results, 1.2, 0.12, -0.45, -0.15, 0.5, HUE.blue);
    }
    rest.forEach((p, i) => {
      const [x, z] = (humanWon ? SLOTS_HUMAN : SLOTS_CATS)[i] ?? [0, 0.9];
      this.add(p, results, x, 0, z, -x * 0.12, 0, 0);
    });
    this.buildCrown();
    this.bits = reducedMotion() ? null : this.buildConfetti();
    this.framing = this.target(16 / 9);
    this.framing.pitch = 0.3; this.framing.h *= 0.7;
  }

  private add(p: PlayerResult, r: GameResults, x: number, y: number, z: number, yaw: number, drumRadius: number, color: number): void {
    const actor = new Actor(p.role === 'human' ? 'human' : p.skin), head = p.role === 'human' ? HUMAN_H : CAT_H;
    actor.place(x, y, z, yaw, true);
    actor.action = r.winner === 'draw' || r.winner === p.role ? 'victory' : 'defeat';
    this.scene.add(actor.view.root);
    this.actors.push({ actor, id: p.id, head, reach: drumRadius ? 0.3 : 0.12 });
    this.labels.push({ id: p.id, rank: drumRadius ? 'star' : 'extra' });
    if (drumRadius) {
      const d = drum(this.bin, drumRadius, y, color);
      d.position.set(x, 0, z);
      this.scene.add(d);
    }
    if (p.id === r.mvpId) { this.crownOver = actor; this.crownHead = head; }
  }

  private buildCrown(): void {
    const gold = this.bin.mat(0xffb400, 0.25);
    gold.metalness = 0.35; gold.emissive.set(0x9a5200);
    const band = new Mesh(this.bin.add(new CylinderGeometry(0.12, 0.105, 0.07, 28, 1, true)), gold);
    gold.side = DoubleSide;
    this.crown.add(band);
    // Two of the points are ears.
    const ear = this.bin.add(new ConeGeometry(0.05, 0.12, 4)), dot = this.bin.add(new ConeGeometry(0.03, 0.07, 4));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2, big = i % 3 === 0, m = new Mesh(big ? ear : dot, gold);
      m.position.set(Math.cos(a) * 0.112, big ? 0.085 : 0.06, Math.sin(a) * 0.112);
      this.crown.add(m);
    }
    this.crown.visible = this.crownOver !== null;
    this.scene.add(this.crown);
  }

  private buildConfetti(): InstancedMesh {
    const m = new InstancedMesh(this.bin.add(new PlaneGeometry(0.045, 0.075)), this.bin.add(new MeshBasicMaterial({ side: DoubleSide })), CONFETTI);
    m.instanceMatrix.setUsage(DynamicDrawUsage);
    m.frustumCulled = false;
    for (let i = 0; i < CONFETTI; i++) {
      m.setColorAt(i, new Color(COLORS[i % COLORS.length]));
      this.seeds.push({ x: (Math.random() - 0.5) * 6.4, z: -1.5 + Math.random() * 3, y: Math.random() * 3.4, v: 0.45 + Math.random() * 0.5, r: Math.random() * 6, w: 2 + Math.random() * 4 });
    }
    this.scene.add(m);
    return m;
  }

  private target(aspect: number): Framing {
    const narrow = aspect < 1.15;
    return { x: 0, y: 0.86, z: 0, w: 4.4, h: 2.1, yaw: 0, pitch: 0.09, fov: 28, ...(narrow ? { cx: 0, cy: 0.5, fw: 1, fh: 0.42 } : { cx: -0.38, cy: -0.16, fw: 0.62, fh: 0.72 }) };
  }

  update(dt: number, camera: PerspectiveCamera): void {
    const step = Math.min(dt, 0.1), { m, q, p, s, axis } = this.tmp;
    this.time += step;
    for (const a of this.actors) a.actor.update(step);
    const to = this.target(camera.aspect);
    if (reducedMotion()) this.framing = to; else approach(this.framing, to, 1 - Math.exp(-step * 2.4));
    applyFraming(camera, this.framing);
    camera.updateMatrixWorld();
    if (this.crownOver) {
      const { root } = this.crownOver.view;
      this.crown.position.set(root.position.x, root.position.y + this.crownHead + 0.17 + Math.sin(this.time * 2.4) * 0.025, root.position.z);
      this.crown.rotation.y = this.time * 0.9;
    }
    for (const a of this.actors) {
      const { root } = a.actor.view;
      // Tags go under the feet, where they cover no face.
      p.set(root.position.x, root.position.y - 0.03, root.position.z + a.reach).project(camera);
      this.onLabel(a.id, (p.x + 1) * 50, (1 - p.y) * 50);
    }
    if (!this.bits) return;
    this.seeds.forEach((c, i) => {
      const y = 3.4 - ((this.time * c.v + c.y) % 3.4);
      p.set(c.x + Math.sin(this.time * 1.3 + c.r) * 0.16, y, c.z);
      q.setFromAxisAngle(axis, c.r + this.time * c.w);
      this.bits?.setMatrixAt(i, m.compose(p, q, s));
    });
    this.bits.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    for (const a of this.actors) a.actor.dispose();
    this.actors.length = 0;
    this.bits?.dispose();
    this.bin.empty();
    this.scene.traverse((o) => { if ('shadow' in o) (o as unknown as { dispose(): void }).dispose(); });
    this.scene.clear();
  }
}
