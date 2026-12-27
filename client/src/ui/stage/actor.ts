import type { ActionId, CatSkinId } from '@shared/types/index.ts';
import { characterFactory } from '../../game/characters/index.ts';
import type { CharacterAnimInput, CharacterView } from '../../game/contracts.ts';

export type Who = CatSkinId | 'human';

/** One character on a UI stage: walks to where it should stand and pops in. */
export class Actor {
  readonly view: CharacterView;
  readonly to = { x: 0, y: 0, z: 0, yaw: 0 };
  action: ActionId = 'none';
  /** Walks on the spot, for previews. */
  treadmill = 0;
  scale = 1;
  private pop = 0;
  private readonly input: CharacterAnimInput = { speed: 0, vy: 0, grounded: true, crouch: false, turnRate: 0, action: 'none' };

  constructor(readonly who: Who) {
    this.view = who === 'human' ? characterFactory.createHuman() : characterFactory.createCat(who);
    this.view.root.scale.setScalar(0.001);
  }

  place(x: number, y: number, z: number, yaw: number, snap = false): void {
    Object.assign(this.to, { x, y, z, yaw });
    if (snap) { this.view.root.position.set(x, y, z); this.view.root.rotation.y = yaw; }
  }

  update(dt: number): void {
    const { root } = this.view, { to, input } = this;
    this.pop = Math.min(1, this.pop + dt / 0.42);
    // Overshoot once, then settle.
    const p = this.pop, s = p >= 1 ? 1 : 1 + 2.4 * (p - 1) ** 3 + 1.4 * (p - 1) ** 2;
    root.scale.setScalar(Math.max(0.001, s) * this.scale);
    const dx = to.x - root.position.x, dz = to.z - root.position.z, d = Math.hypot(dx, dz);
    const step = Math.min(d, 1.7 * dt);
    if (d > 0.001) { root.position.x += (dx / d) * step; root.position.z += (dz / d) * step; }
    root.position.y += (to.y - root.position.y) * Math.min(1, dt * 10);
    const moving = d > 0.04;
    const yaw = moving ? Math.atan2(dx, dz) : to.yaw;
    const turn = Math.atan2(Math.sin(yaw - root.rotation.y), Math.cos(yaw - root.rotation.y));
    root.rotation.y += turn * Math.min(1, dt * 9);
    input.speed = moving ? 1.7 : this.treadmill;
    input.action = moving ? 'none' : this.action;
    this.view.update(dt, input);
  }

  dispose(): void { this.view.dispose(); }
}
