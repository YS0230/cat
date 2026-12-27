import { BoxGeometry, Mesh, Scene, type PerspectiveCamera } from 'three';
import type { ActionId, CatSkinId, Role } from '@shared/types/index.ts';
import type { UiStage } from '../../store/gameStore.ts';
import { reducedMotion } from '../motion.ts';
import { Actor, type Who } from './actor.ts';
import { applyFraming, approach, type Framing } from './framing.ts';
import { Bin, buildSet, disc, HUE } from './set.ts';

export type PreviewMove = ActionId | 'walk' | 'run';
export type MenuShot =
  | { kind: 'home' }
  | { kind: 'collection'; skin: CatSkinId; move: PreviewMove }
  | { kind: 'lobby'; self: string; cats: { id: string; skin: CatSkinId; ready: boolean }[] }
  | { kind: 'reveal'; role: Role; skin: CatSkinId };

const BASE: Framing = { x: 0, y: 0.3, z: 0, w: 4, h: 1, yaw: 0, pitch: 0.1, fov: 26, cx: 0, cy: 0, fw: 1, fh: 0.5 };
const BENCH = 0.42, ROW = 4;
const NARROW = 1.15;
const LINE_UP: readonly CatSkinId[] = ['tuxedo', 'orange', 'ragdoll', 'black', 'cow'];
const MISCHIEF: readonly ActionId[] = ['play', 'scratch', 'swat', 'meow', 'groom', 'smug', 'push', 'play', 'none'];
/** Seconds: the cats fool around, the human walks past, everyone acts normal. */
const PASS = { every: 15, start: 6, walk: 7.2, alert: 0.9 } as const;

/** Home, collection, lobby and role reveal share one room, so moving between them is only a camera move. */
export class MenuStage implements UiStage {
  readonly scene = new Scene();
  private readonly bin = new Bin();
  private readonly actors = new Map<string, Actor>();
  private readonly rug: Mesh;
  /** Second row of a full lobby. */
  private readonly bench: Mesh;
  private shot: MenuShot = { kind: 'home' };
  private framing: Framing | null = null;
  private time = 0;
  private spin = 0;
  private spinShown = 0;
  private readonly nextAct: number[] = [];

  constructor() {
    buildSet(this.scene, this.bin);
    this.rug = disc(this.bin, 1, HUE.rug);
    this.bench = new Mesh(this.bin.add(new BoxGeometry(2.7, BENCH, 0.55)), this.bin.mat(HUE.milk));
    this.bench.position.set(0, BENCH / 2, -1.1);
    this.bench.castShadow = this.bench.receiveShadow = true;
    this.scene.add(this.rug, this.bench);
  }

  /** Turns the previewed cat; radians. */
  rotate(by: number): void { this.spin += by; }

  show(shot: MenuShot): void {
    if (shot.kind !== this.shot.kind) { this.spin = this.spinShown = 0; this.time = 0; }
    this.shot = shot;
    const wanted = new Map<string, Who>();
    if (shot.kind === 'home') {
      LINE_UP.forEach((s, i) => wanted.set(`home${i}`, s));
      if (!reducedMotion()) wanted.set('patrol', 'human');
    } else if (shot.kind === 'collection') wanted.set('preview', shot.skin);
    else if (shot.kind === 'lobby') for (const c of shot.cats) wanted.set(c.id, c.skin);
    else wanted.set('reveal', shot.role === 'human' ? 'human' : shot.skin);

    for (const [key, a] of this.actors) if (wanted.get(key) !== a.who) { a.dispose(); this.actors.delete(key); }
    for (const [key, who] of wanted) this.stand(key, who);
    this.rug.visible = shot.kind !== 'home';
    this.bench.visible = shot.kind === 'lobby' && shot.cats.length > ROW + 1;
    this.rug.scale.setScalar(shot.kind === 'lobby' ? 1.05 : shot.kind === 'reveal' && shot.role === 'human' ? 0.9 : 0.62);
    this.rug.position.z = shot.kind === 'lobby' ? 0.75 : 0;
  }

  private stand(key: string, who: Who): void {
    const { shot } = this, fresh = !this.actors.has(key), a = this.actors.get(key) ?? new Actor(who);
    if (fresh) { this.actors.set(key, a); this.scene.add(a.view.root); }
    a.treadmill = 0; a.scale = 1; a.action = 'none';
    if (shot.kind === 'home') {
      if (key === 'patrol') { a.place(-9, 0, -1.05, Math.PI / 2, true); return; }
      const i = Number(key.slice(4)), u = i - (LINE_UP.length - 1) / 2;
      a.place(u * 0.7, 0, -Math.abs(u) * 0.05 + (i % 2) * 0.12, -u * 0.07, fresh);
    } else if (shot.kind === 'collection') {
      a.place(0, 0, 0, 0.35, fresh);
      if (shot.move === 'walk') a.treadmill = 1.7; else if (shot.move === 'run') a.treadmill = 4.7; else a.action = shot.move;
    } else if (shot.kind === 'lobby') {
      const me = shot.cats.find((c) => c.id === key);
      a.action = me?.ready ? 'smug' : 'none';
      if (key === shot.self) { a.scale = 1.25; a.place(0, 0, 0.75, 0.15, fresh); return; }
      const others = shot.cats.filter((c) => c.id !== shot.self), i = others.findIndex((c) => c.id === key);
      // From the middle outwards, leaving a gap behind the player's own cat.
      const side = i % 2 === 0 ? -1 : 1, rank = Math.floor(i / 2);
      if (i < ROW) a.place(side * (0.52 + rank * 0.62), 0, -0.2 - rank * 0.12, -side * 0.14, fresh);
      else a.place(side * (0.3 + (rank - 2) * 0.62), BENCH, -1.1, -side * 0.08, fresh);
    } else {
      a.place(0, 0, 0, 0, fresh);
      a.action = shot.role === 'human' ? 'aim' : 'smug';
    }
  }

  private target(aspect: number): Framing {
    const { shot } = this, narrow = aspect < NARROW;
    // Panels sit on the right on wide screens and at the bottom on narrow ones.
    switch (shot.kind) {
      case 'home': return { ...BASE, y: 0.27, w: 3.5, h: 0.62, pitch: 0.06, fov: 24, ...(narrow ? { cy: 0.12, fw: 1, fh: 0.4 } : { cx: -0.36, cy: -0.36, fw: 0.63, fh: 0.45 }) };
      case 'collection': return { ...BASE, y: 0.3, w: 1.1, h: 0.62, pitch: 0.12, ...(narrow ? { cy: 0.35, fw: 0.7, fh: 0.36 } : { cx: -0.34, cy: -0.08, fw: 0.52, fh: 0.5 }) };
      case 'lobby': return { ...BASE, y: 0.36, z: 0.2, w: shot.cats.length > 3 ? 2.75 : 2.1, h: 0.95, pitch: 0.17, ...(narrow ? { cy: 0.42, fw: 1, fh: 0.3 } : { cx: 0, cy: -0.1, fw: 0.46, fh: 0.5 }) };
      case 'reveal': return shot.role === 'human'
        ? { ...BASE, y: 0.95, w: 1.6, h: 1.75, pitch: -0.02, ...(narrow ? { cy: 0.3, fh: 0.5 } : { cx: -0.4, cy: 0, fw: 0.5, fh: 0.84 }) }
        : { ...BASE, y: 0.29, w: 1, h: 0.62, pitch: 0.05, ...(narrow ? { cy: 0.3, fh: 0.4 } : { cx: -0.4, cy: -0.02, fw: 0.5, fh: 0.6 }) };
    }
  }

  private direct(dt: number): void {
    const { shot } = this;
    if (shot.kind === 'collection' || shot.kind === 'reveal') {
      const a = this.actors.values().next().value;
      this.spinShown += (this.spin - this.spinShown) * Math.min(1, dt * 12);
      if (a) a.to.yaw = (shot.kind === 'collection' ? 0.35 : 0.3) + this.spinShown;
      return;
    }
    if (shot.kind !== 'home') return;
    const t = this.time % PASS.every, since = t - PASS.start, patrol = this.actors.get('patrol');
    const x = -5.4 + (since / PASS.walk) * 10.8, passing = since > -PASS.alert && since < PASS.walk;
    if (patrol) {
      const { root } = patrol.view;
      root.position.x = since < 0 || since > PASS.walk ? -9 : x;
      patrol.to.x = root.position.x;
      patrol.treadmill = 1.5;
      root.visible = since >= 0 && since <= PASS.walk;
    }
    for (let i = 0; i < LINE_UP.length; i++) {
      const a = this.actors.get(`home${i}`);
      if (!a) continue;
      if (patrol && passing) { a.action = since < 0 ? 'startled' : 'sit'; this.nextAct[i] = this.time + 0.4 + i * 0.17; continue; }
      if (this.time < (this.nextAct[i] ?? 0)) continue;
      a.action = MISCHIEF[Math.floor(Math.random() * MISCHIEF.length)] ?? 'none';
      this.nextAct[i] = this.time + 2.2 + Math.random() * 3;
    }
  }

  update(dt: number, camera: PerspectiveCamera): void {
    const step = Math.min(dt, 0.1);
    this.time += step;
    this.direct(step);
    for (const a of this.actors.values()) a.update(step);
    const to = this.target(camera.aspect);
    if (!this.framing || reducedMotion()) this.framing = { ...to }; else approach(this.framing, to, 1 - Math.exp(-step * 5.5));
    applyFraming(camera, this.framing);
  }

  dispose(): void {
    for (const a of this.actors.values()) a.dispose();
    this.actors.clear();
    this.bin.empty();
    this.scene.traverse((o) => { if ('shadow' in o) (o as unknown as { dispose(): void }).dispose(); });
    this.scene.clear();
  }
}
