import type { EntityState, Role } from '@shared/types/index.ts';
import type { AudioSystem } from '../contracts.ts';
import type { EntityVisual } from '../npcs/entityManager.ts';

/** Switches search/chase music from what the player can see, and holds a chase so it does not flap. */
export class ChaseMusic {
  private hold = 0;
  private current: 'search' | 'chase' | null = null;

  constructor(private readonly audio: AudioSystem) {}

  excite(seconds = 6): void { this.hold = Math.max(this.hold, seconds); }

  update(dt: number, role: Role, selfId: number, self: { x: number; z: number }, all: Iterable<EntityVisual>): void {
    this.hold -= dt;
    let own: EntityVisual | undefined;
    const others: EntityVisual[] = [];
    for (const v of all) if (v.id === selfId) own = v; else others.push(v);
    const near = (e: EntityState, r: number) => Math.hypot(e.x - self.x, e.z - self.z) < r;
    // Cats: the human closes in at speed. Human: running after something that runs.
    const chase = role === 'cat'
      ? others.some((v) => v.shown.kind === 'human' && near(v.shown, 5) && (v.motion.speed > 3 || (own?.motion.speed ?? 0) > 3))
      : (own?.motion.speed ?? 0) > 3 && others.some((v) => v.shown.kind === 'cat' && v.motion.speed > 3 && near(v.shown, 5));
    if (chase) this.excite();
    const want = this.hold > 0 ? 'chase' : 'search';
    if (want !== this.current) { this.current = want; this.audio.music(want); }
  }
}
