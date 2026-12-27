import type { Rng } from '../random.ts';

/** Traits in 0..1. Random per match and not tied to the skin: a known habit per look would expose players. */
export interface Personality {
  lazy: number; appetite: number; curious: number; bold: number; social: number;
  playful: number; chatty: number; agile: number; restless: number;
}

/** Two draws averaged: extremes exist but are rare. */
const trait = (rng: Rng): number => (rng() + rng()) / 2;

export function createPersonality(rng: Rng): Personality {
  return {
    lazy: trait(rng), appetite: trait(rng), curious: trait(rng), bold: trait(rng), social: trait(rng),
    playful: trait(rng), chatty: trait(rng), agile: trait(rng), restless: trait(rng),
  };
}

/** Needs in 0..1; they decide what a cat wants next. */
export interface Drives { energy: number; hunger: number; curiosity: number; fear: number; sociability: number }

export const createDrives = (rng: Rng): Drives =>
  ({ energy: 0.35 + rng() * 0.65, hunger: rng() * 0.8, curiosity: rng(), fear: 0, sociability: rng() * 0.8 });

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

export type Effort = 'sleep' | 'rest' | 'eat' | 'move' | 'sprint';
export function tickDrives(d: Drives, effort: Effort, dt: number): void {
  const energy = { sleep: 1 / 32, rest: 1 / 200, eat: 1 / 200, move: -1 / 110, sprint: -1 / 40 }[effort];
  d.energy = clamp01(d.energy + energy * dt);
  d.hunger = clamp01(d.hunger + (effort === 'eat' ? -1 / 10 : 1 / 110) * dt);
  d.curiosity = clamp01(d.curiosity + dt / 70);
  d.sociability = clamp01(d.sociability + dt / 100);
  d.fear = clamp01(d.fear - dt / 7);
}

/** Durations vary widely around a median, as they do for people; uniform ranges would look mechanical. */
export function spread(rng: Rng, median: number, sigma = 0.55): number {
  const gauss = Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
  return median * Math.exp(Math.max(-2, Math.min(2, gauss)) * sigma);
}
