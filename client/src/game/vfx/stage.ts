import type { Vec3 } from '@shared/types/index.ts';
import type { DebrisSystem, Drop } from '../physics/index.ts';
import type { Particle, ParticlePool } from './particlePool.ts';

export const TAU = Math.PI * 2;

/** What an effect recipe draws on: an origin, a scale, and quality-aware particle counts. */
export class Stage {
  x = 0; y = 0; z = 0;
  /** Surface below the origin, where particles come to rest. */
  floor = 0;
  scale = 1;
  yaw: number | null = null;
  color: number | null = null;
  density = 1;

  constructor(private readonly pool: ParticlePool, private readonly debris: DebrisSystem) {}

  readonly rnd = (): number => Math.random();
  range(a: number, b: number): number { return a + Math.random() * (b - a); }
  pick(list: readonly number[]): number { return list[Math.floor(Math.random() * list.length)] ?? 0xffffff; }
  /** Main colour of the effect, overridable by the caller. */
  main(fallback: number): number { return this.color ?? fallback; }

  /** Emits one particle; lengths and speeds follow the effect scale. */
  add(p: Particle): void {
    const k = this.scale;
    if (k !== 1) {
      p.s0 *= k; if (p.s1 !== undefined) p.s1 *= k;
      p.x = (p.x ?? 0) * k; p.y = (p.y ?? 0) * k; p.z = (p.z ?? 0) * k;
      p.vx = (p.vx ?? 0) * k; p.vy = (p.vy ?? 0) * k; p.vz = (p.vz ?? 0) * k;
    }
    this.pool.emit(this.x, this.y, this.z, this.floor, p);
  }

  /** Crowd particles, thinned at lower quality. `a` is an evenly spread angle with some jitter. */
  many(count: number, make: (i: number, a: number, n: number) => Particle): void {
    const n = Math.max(2, Math.round(count * this.density)), turn = Math.random() * TAU;
    for (let i = 0; i < n; i++) this.add(make(i, turn + ((i + Math.random() * 0.6) / n) * TAU, n));
  }

  drop(d: Drop): boolean { return this.debris.drop(this as Vec3, d, this.rnd); }
}

export type Recipe = (s: Stage) => void;
