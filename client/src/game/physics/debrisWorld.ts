import type * as RapierNs from '@dimforge/rapier3d-compat';
import type { MapDef } from '@shared/types/index.ts';
import type { DebrisBody } from './debrisShapes.ts';

type Rapier = typeof RapierNs;
export type Body = RapierNs.RigidBody;

let loading: Promise<Rapier> | null = null;
/** The engine is ~2 MB of inlined wasm, so it is its own chunk and only fetched when debris is enabled. */
export function loadRapier(): Promise<Rapier> {
  loading ??= import('@dimforge/rapier3d-compat').then(async (r) => { await r.init(); return r; });
  loading.catch(() => { loading = null; });
  return loading;
}

const STEP = 1 / 60;

/** Static room plus short-lived bodies. Nothing here is authoritative. */
export class DebrisWorld {
  private readonly world: RapierNs.World;
  private carry = 0;

  constructor(private readonly r: Rapier, map: MapDef | null) {
    this.world = new r.World({ x: 0, y: -13, z: 0 });
    this.world.timestep = STEP;
    this.buildRoom(map);
    this.rehearse();
  }

  /** The first contacts trigger wasm compilation (tens of ms), so have them now, during loading. */
  private rehearse(): void {
    const shapes: DebrisBody[] = [{ ball: 0.05 }, { box: [0.05, 0.05, 0.05] }, { cyl: [0.05, 0.05] }];
    const bodies = shapes.map((s, i) => { const b = this.spawn(s, 0.2); b.setTranslation({ x: 0, y: 0.06 + i * 0.09, z: 0 }, true); return b; });
    for (let i = 0; i < 8; i++) this.world.step();
    for (const b of bodies) this.remove(b);
  }

  private buildRoom(map: MapDef | null): void {
    const { ColliderDesc } = this.r, add = (d: RapierNs.ColliderDesc | null) => { if (d) this.world.createCollider(d.setFriction(0.8).setRestitution(0.2)); };
    const b = map?.bounds ?? { minX: -40, maxX: 40, minZ: -40, maxZ: 40, height: 4 };
    const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2, hx = (b.maxX - b.minX) / 2, hz = (b.maxZ - b.minZ) / 2;
    add(ColliderDesc.cuboid(hx + 1, 0.5, hz + 1).setTranslation(cx, -0.5, cz));
    for (const s of [-1, 1]) {
      add(ColliderDesc.cuboid(0.5, 4, hz + 1).setTranslation(cx + s * (hx + 0.5), 4, cz));
      add(ColliderDesc.cuboid(hx + 1, 4, 0.5).setTranslation(cx, 4, cz + s * (hz + 0.5)));
    }
    if (!map) return;
    const spin = (yaw: number) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });
    for (const c of map.colliders) add(ColliderDesc.cuboid(c.hx, c.hy, c.hz).setTranslation(c.x, c.y, c.z).setRotation(spin(c.rotY)));
    for (const c of map.ramps) {
      const pts: number[] = [];
      for (const x of [-c.hx, c.hx]) pts.push(x, c.y0 - 0.05, -c.hz, x, c.y0, -c.hz, x, c.y0 - 0.05, c.hz, x, c.y1, c.hz);
      add(ColliderDesc.convexHull(new Float32Array(pts))?.setTranslation(c.x, 0, c.z).setRotation(spin(c.rotY)) ?? null);
    }
  }

  spawn(shape: DebrisBody, bounce: number): Body {
    const { ColliderDesc, RigidBodyDesc } = this.r;
    const body = this.world.createRigidBody(RigidBodyDesc.dynamic().setLinearDamping(0.25).setAngularDamping(1.2).setCcdEnabled(true));
    const d = 'box' in shape ? ColliderDesc.cuboid(...shape.box) : 'ball' in shape ? ColliderDesc.ball(shape.ball) : ColliderDesc.cylinder(...shape.cyl);
    this.world.createCollider(d.setRestitution(bounce).setFriction(0.7).setDensity(200), body);
    return body;
  }

  remove(body: Body): void { this.world.removeRigidBody(body); }

  /** Fixed steps; a long frame loses time instead of piling up work. */
  step(dt: number): boolean {
    this.carry = Math.min(this.carry + dt, STEP * 3);
    let moved = false;
    while (this.carry >= STEP) { this.carry -= STEP; this.world.step(); moved = true; }
    return moved;
  }

  dispose(): void { this.world.free(); }
}
