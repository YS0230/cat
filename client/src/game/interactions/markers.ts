import {
  CanvasTexture, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, RingGeometry, CircleGeometry, Shape, ShapeGeometry, Sprite, SpriteMaterial, SRGBColorSpace,
} from 'three';
import type { Clue, DetectSkillId, EntityState, Vec3 } from '@shared/types/index.ts';
import type { LockOn } from './targeting.ts';

const CLUE_COLOR: Record<DetectSkillId, number> = {
  sound_trace: 0x54b6ff, inspect_objects: 0xffb347, focus: 0xc78bff, food_check: 0xff7f6e, area_scan: 0x5fe0a8,
};

function pawTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const dot = (x: number, y: number, r: number, grow: number) => { g.beginPath(); g.ellipse(x, y, r + grow, r * 0.9 + grow, 0, 0, 7); g.fill(); };
  for (const [fill, grow] of [['#24506b', 3], ['#8fe3ff', 0]] as const) {
    g.fillStyle = fill;
    dot(32, 41, 12, grow); dot(15, 27, 5.5, grow); dot(26, 17, 6, grow); dot(39, 17, 6, grow); dot(50, 27, 5.5, grow);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** A round badge with a tail, holding a sign. */
function badgeTexture(color: string, draw: (g: CanvasRenderingContext2D) => void): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const shape = (grow: number) => { g.beginPath(); g.moveTo(64 - 16 - grow, 88); g.lineTo(64, 116 + grow * 1.4); g.lineTo(64 + 16 + grow, 88); g.closePath(); g.fill(); g.beginPath(); g.arc(64, 54, 40 + grow, 0, 7); g.fill(); };
  g.fillStyle = '#1c2a30'; shape(8);
  g.fillStyle = color; shape(0);
  g.strokeStyle = g.fillStyle = '#fffaf0'; g.lineWidth = 10; g.lineCap = g.lineJoin = 'round';
  draw(g);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}
const question = (g: CanvasRenderingContext2D): void => {
  g.beginPath(); g.arc(64, 44, 15, Math.PI * 0.95, Math.PI * 2.25); g.quadraticCurveTo(64, 62, 64, 68); g.stroke();
  g.beginPath(); g.arc(64, 83, 6, 0, 7); g.fill();
};
const eye = (g: CanvasRenderingContext2D): void => {
  g.lineWidth = 7; g.beginPath(); g.moveTo(34, 54); g.quadraticCurveTo(64, 22, 94, 54); g.quadraticCurveTo(64, 86, 34, 54); g.stroke();
  g.beginPath(); g.arc(64, 54, 10, 0, 7); g.fill();
};
const flag = (g: CanvasRenderingContext2D): void => {
  g.beginPath(); g.moveTo(50, 80); g.lineTo(50, 30); g.stroke();
  g.beginPath(); g.moveTo(50, 28); g.lineTo(86, 42); g.lineTo(50, 58); g.closePath(); g.fill();
};
function arrowGeometry(): ShapeGeometry {
  const s = new Shape();
  s.moveTo(0, 0.24); s.lineTo(0.2, -0.1); s.lineTo(0, -0.02); s.lineTo(-0.2, -0.1); s.closePath();
  // Lies flat and points along +z.
  return new ShapeGeometry(s).rotateX(Math.PI / 2);
}
const WITNESS_S = 2.6;

/** World-space hints: ally paws (cats only), and for the human the soft lock-on ring, clue areas, suspect marks and seen pranks. */
export class Markers {
  readonly root = new Group();
  private readonly paw = pawTexture();
  private readonly pawMat = new SpriteMaterial({ map: this.paw, transparent: true, opacity: 0.85, depthWrite: false });
  private readonly allies = new Map<number, Sprite>();
  private readonly ring: Mesh<RingGeometry, MeshBasicMaterial>;
  private readonly clues: { group: Group; until: number; mats: MeshBasicMaterial[] }[] = [];
  private readonly disc = new CircleGeometry(1, 40).rotateX(-Math.PI / 2);
  private readonly edge = new RingGeometry(0.93, 1, 48).rotateX(-Math.PI / 2);
  private readonly beam = new CylinderGeometry(0.05, 0.12, 2.4, 10, 1, true).translate(0, 1.2, 0);
  private readonly suspectTex = badgeTexture('#d9482f', question);
  private readonly witnessTex = badgeTexture('#1f7fb8', eye);
  private readonly suspects = new Map<number, Sprite>();
  private readonly seen: { group: Group; at: number; mats: (MeshBasicMaterial | SpriteMaterial)[]; ring: Mesh; badge: Sprite }[] = [];
  private readonly goalTex = badgeTexture('#e8890c', flag);
  private readonly goal = new Sprite(new SpriteMaterial({ map: this.goalTex, transparent: true, depthWrite: false, depthTest: false, toneMapped: false }));
  private readonly arrow = new Group();
  private readonly arrowGeo = arrowGeometry();
  private readonly arrowMats = [0x1c2a30, 0xffb02e].map((color) => new MeshBasicMaterial({ color, transparent: true, depthWrite: false, depthTest: false, side: DoubleSide, toneMapped: false }));
  private time = 0;

  constructor() {
    this.ring = new Mesh(new RingGeometry(0.34, 0.4, 40, 1).rotateX(-Math.PI / 2), new MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }));
    this.ring.visible = false;
    this.root.add(this.ring, this.goal, this.arrow);
    this.goal.center.set(0.5, 0.1); this.goal.renderOrder = 7;
    this.arrowMats.forEach((m, i) => { const a = new Mesh(this.arrowGeo, m); a.scale.setScalar(i ? 1 : 1.35); a.position.z = i ? 0 : -0.02; a.renderOrder = 6 + i; this.arrow.add(a); });
    this.goal.visible = this.arrow.visible = false;
  }

  setAllies(ids: Iterable<number>): void {
    for (const s of this.allies.values()) s.removeFromParent();
    this.allies.clear();
    for (const id of ids) {
      const s = new Sprite(this.pawMat);
      s.scale.setScalar(0.2); s.visible = false;
      this.allies.set(id, s); this.root.add(s);
    }
  }

  /** The place of the cat's task, also through walls, and an arrow at its feet that points there. */
  setGuide(at: Vec3 | null, self: Vec3 | null, eye: Vec3): void {
    const d = at && self ? Math.hypot(at.x - self.x, at.z - self.z) : 0;
    this.goal.visible = at !== null;
    this.arrow.visible = at !== null && self !== null && d > 1.6;
    if (at) {
      this.goal.position.set(at.x, at.y + 0.05 + Math.abs(Math.sin(this.time * 2.6)) * 0.12, at.z);
      // About the same size on screen from anywhere in the room, and gone when it would hang in front of the lens.
      const far = Math.hypot(at.x - eye.x, at.y - eye.y, at.z - eye.z);
      this.goal.scale.setScalar(Math.min(1.5, far * 0.095));
      this.goal.material.opacity = Math.min(1, Math.max(0, far - 0.8));
    }
    if (at && self) {
      const x = (at.x - self.x) / (d || 1), z = (at.z - self.z) / (d || 1), r = 0.72 + Math.sin(this.time * 5) * 0.05;
      this.arrow.position.set(self.x + x * r, self.y + 0.05, self.z + z * r);
      this.arrow.rotation.y = Math.atan2(x, z);
    }
  }
  get guided(): boolean { return this.goal.visible; }

  /** Shows marks over exactly these cats. The caller has checked that each one is in plain sight. */
  setSuspects(cats: readonly EntityState[], dt: number): void {
    for (const e of cats) {
      let s = this.suspects.get(e.id);
      if (!s) {
        s = new Sprite(new SpriteMaterial({ map: this.suspectTex, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
        s.center.set(0.5, 0.1); s.scale.setScalar(0.42); s.renderOrder = 5;
        this.suspects.set(e.id, s); this.root.add(s);
      }
      s.position.set(e.x, e.y + 0.68 + Math.sin(this.time * 3 + e.id) * 0.015, e.z);
      s.material.opacity = Math.min(1, s.material.opacity + dt * 9);
    }
    for (const [id, s] of this.suspects) if (!cats.some((e) => e.id === id)) { s.material.dispose(); s.removeFromParent(); this.suspects.delete(id); }
  }
  get suspectIds(): number[] { return [...this.suspects.keys()]; }

  /** "It happened here": points at the place and says nothing about who did it. */
  addWitness(at: Vec3): void {
    const basic = new MeshBasicMaterial({ color: 0x6fd0ff, transparent: true, depthWrite: false, depthTest: false, side: DoubleSide, toneMapped: false });
    const sign = new SpriteMaterial({ map: this.witnessTex, transparent: true, depthWrite: false, depthTest: false, toneMapped: false });
    const group = new Group(), ring = new Mesh(this.edge, basic), badge = new Sprite(sign);
    group.position.set(at.x, at.y + 0.05, at.z);
    badge.center.set(0.5, 0.1); badge.renderOrder = ring.renderOrder = 6;
    group.add(ring, badge); this.root.add(group);
    this.seen.push({ group, at: this.time, mats: [basic, sign], ring, badge });
  }
  get witnessed(): number { return this.seen.length; }

  addClue(clue: Clue): void {
    const group = new Group(), color = CLUE_COLOR[clue.kind], mats: MeshBasicMaterial[] = [];
    const mat = (opacity: number, through: boolean) => {
      const m = new MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, depthTest: !through, side: DoubleSide, toneMapped: false });
      m.userData.base = opacity; mats.push(m);
      return m;
    };
    for (const k of clue.markers) {
      const r = Math.max(0.35, k.radius), a = 0.3 + 0.7 * Math.min(1, Math.max(0, k.strength));
      const fill = new Mesh(this.disc, mat(0.16 * a, false)), rim = new Mesh(this.edge, mat(0.7 * a, true)), beam = new Mesh(this.beam, mat(0.35 * a, true));
      for (const m of [fill, rim]) { m.position.set(k.pos.x, k.pos.y + 0.04, k.pos.z); m.scale.set(r, 1, r); }
      beam.position.set(k.pos.x, k.pos.y, k.pos.z);
      group.add(fill, rim);
      // A beam says "here"; a scan only knows the area.
      if (clue.kind !== 'area_scan') group.add(beam);
    }
    this.root.add(group);
    this.clues.push({ group, until: clue.expiresAt, mats });
  }

  update(dt: number, serverNow: number, entity: (id: number) => EntityState | undefined, lock: LockOn | null): void {
    this.time += dt;
    for (const [id, s] of this.allies) {
      const e = entity(id);
      s.visible = e !== undefined && !e.hidden;
      if (e) s.position.set(e.x, e.y + 0.85 + Math.sin(this.time * 2.5 + id) * 0.02, e.z);
    }
    const t = lock ? entity(lock.id) : undefined;
    this.ring.visible = t !== undefined;
    if (t && lock) {
      this.ring.position.set(t.x, t.y + 0.03, t.z);
      this.ring.scale.setScalar(lock.inRange ? 1 + Math.sin(this.time * 9) * 0.06 : 1.25);
      this.ring.material.color.set(lock.inRange ? 0xff6b4a : 0xfff4dc);
      this.ring.material.opacity = lock.inRange ? 0.95 : 0.45;
    }
    for (let i = this.seen.length - 1; i >= 0; i--) {
      const s = this.seen[i]!, age = this.time - s.at;
      if (age > WITNESS_S) { this.dropWitness(i); continue; }
      const pop = Math.min(1, age / 0.18), fade = Math.min(1, (WITNESS_S - age) / 0.6);
      s.ring.scale.setScalar(0.35 + 0.75 * ((age * 1.2) % 1));
      s.badge.scale.setScalar(0.62 * pop * (1 + 0.12 * Math.max(0, 1 - age * 4)));
      s.badge.position.y = 0.45 + Math.abs(Math.sin(age * 5)) * 0.08 * fade;
      s.mats[0]!.opacity = fade * (1 - ((age * 1.2) % 1)); s.mats[1]!.opacity = fade;
    }
    for (let i = this.clues.length - 1; i >= 0; i--) {
      const c = this.clues[i];
      if (!c) continue;
      const left = c.until - serverNow;
      if (left <= 0) { this.dropClue(i); continue; }
      const k = Math.min(1, left / 700) * (0.8 + 0.2 * Math.sin(this.time * 5));
      for (const m of c.mats) m.opacity = (m.userData.base as number) * k;
    }
  }

  private dropWitness(i: number): void {
    const [s] = this.seen.splice(i, 1);
    s?.group.removeFromParent();
    s?.mats.forEach((m) => m.dispose());
  }

  private dropClue(i: number): void {
    const [c] = this.clues.splice(i, 1);
    c?.group.removeFromParent();
    c?.mats.forEach((m) => m.dispose());
  }

  dispose(): void {
    while (this.clues.length) this.dropClue(0);
    while (this.seen.length) this.dropWitness(0);
    this.setAllies([]); this.setSuspects([], 0);
    this.goalTex.dispose(); this.goal.material.dispose(); this.arrowGeo.dispose(); this.arrowMats.forEach((m) => m.dispose());
    this.suspectTex.dispose(); this.witnessTex.dispose();
    this.paw.dispose(); this.pawMat.dispose(); this.ring.geometry.dispose(); this.ring.material.dispose();
    this.disc.dispose(); this.edge.dispose(); this.beam.dispose();
    this.root.removeFromParent();
  }
}
