import { randomInt } from 'node:crypto';

/** 0 <= n < 1. Crypto-backed: a client must not be able to predict spawns, skins or ids. */
export type Rng = () => number;
export const secureRng: Rng = () => randomInt(2 ** 32) / 2 ** 32;

export function pick<T>(rng: Rng, list: readonly T[]): T {
  const v = list[Math.floor(rng() * list.length)];
  if (v === undefined) throw new Error('pick from empty list');
  return v;
}

export function shuffled<T>(rng: Rng, list: Iterable<T>): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const t = a[i] as T; a[i] = a[j] as T; a[j] = t;
  }
  return a;
}

/** Entity ids are random, equally long and never reused, so they carry no order or history. */
export class EntityIds {
  private readonly used = new Set<number>();
  constructor(private readonly rng: Rng) {}
  next(): number {
    let id: number;
    do { id = 10_000 + Math.floor(this.rng() * 90_000); } while (this.used.has(id));
    this.used.add(id);
    return id;
  }
}
