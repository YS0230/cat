import { Facing } from './particlePool.ts';
import { TAU, type Recipe } from './stage.ts';

const GOLD = 0xffcf4a, PINK = 0xff8fb0, SKY = 0x7fd4f5, MINT = 0x8fe3b4, CREAM = 0xfff0d2, CORAL = 0xff6b57, LILAC = 0xb99bf5;
const CANDY = [GOLD, PINK, SKY, MINT, LILAC] as const;

/** Build-up: magic spirals inward and up while a circle tightens under the cat. Ends as 'transform' begins. */
export const transformCharge: Recipe = (s) => {
  s.add({ sprite: 'swirl', facing: Facing.Ground, life: 0.95, s0: 1.7, s1: 0.75, spin: 9, c0: LILAC, c1: PINK, fadeIn: 0.25, fadeOut: 0.12, alpha: 0.9, glow: 0.15 });
  s.add({ sprite: 'ring', facing: Facing.Ground, life: 0.95, s0: 2.1, s1: 0.8, c0: GOLD, fadeIn: 0.3, fadeOut: 0.1, glow: 0.2 });
  s.add({ sprite: 'glow', y: 0.3, life: 0.95, s0: 0.3, s1: 1.25, c0: LILAC, c1: CREAM, fadeIn: 0.6, fadeOut: 0.08, alpha: 0.36, glow: 0.6 });
  s.many(22, (i, a) => {
    const r = s.range(0.65, 0.95), delay = (i % 11) * 0.045, life = 0.9 - delay * 0.9;
    return {
      sprite: i % 3 === 0 ? 'star' : 'sparkle', delay, life, x: Math.cos(a) * r, z: Math.sin(a) * r, y: s.range(0, 0.15),
      vx: (-Math.cos(a) * r * 0.85) / life, vz: (-Math.sin(a) * r * 0.85) / life, vy: s.range(0.35, 0.75), swirl: 6.5,
      s0: s.range(0.12, 0.2), s1: 0.09, pop: 0.2, spin: 5, c0: s.pick(CANDY), fadeOut: 0.12, glow: 0.12,
    };
  });
};

/** The swap: flash and comic burst hide the model change, then candy clouds and cat faces fly out. */
export const transform: Recipe = (s) => {
  const main = s.main(GOLD), y = 0.3;
  s.add({ sprite: 'rays', y, life: 0.55, s0: 0.9, s1: 2.5, spin: 1.4, c0: main, c1: PINK, alpha: 0.8, fadeOut: 0.7, glow: 0.35 });
  s.add({ sprite: 'shock', y: 0.02, facing: Facing.Ground, life: 0.5, s0: 0.3, s1: 2.9, c0: main, c1: PINK, fadeOut: 0.6, glow: 0.2 });
  s.add({ sprite: 'shock', y: 0.02, facing: Facing.Ground, delay: 0.1, life: 0.55, s0: 0.2, s1: 1.9, c0: SKY, fadeOut: 0.6, glow: 0.2 });
  s.add({ sprite: 'spikes', y, life: 0.26, s0: 1.15, s1: 1.5, pop: 0.35, spin: 1, c0: main, fadeOut: 0.4 });
  s.many(14, (i, a) => {
    const v = s.range(1.6, 2.9), up = i % 2 ? s.range(0.6, 1.6) : s.range(-0.1, 0.4);
    return {
      sprite: 'puff', x: Math.cos(a) * 0.14, z: Math.sin(a) * 0.14, y: s.range(0.15, 0.42), vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: up, drag: 5, life: s.range(0.55, 0.95),
      s0: 0.34, s1: s.range(0.42, 0.62), pop: 0.12, shrink: 0.55, rot: s.range(0, TAU), spin: s.range(-1.5, 1.5), c0: i % 3 === 0 ? s.pick(CANDY) : CREAM, fadeOut: 0.35,
    };
  });
  s.many(6, (i, a) => ({
    sprite: 'catFace', y: 0.4, delay: 0.05, vx: Math.cos(a) * 1.7, vz: Math.sin(a) * 1.7, vy: s.range(1.7, 2.6), gravity: 2.6, drag: 1.8, life: s.range(0.95, 1.2),
    s0: 0.16, s1: 0.3, pop: 0.3, shrink: 0.25, rot: s.range(-0.3, 0.3), spin: s.range(-0.6, 0.6), c0: CANDY[i % 5] ?? PINK, fadeOut: 0.2,
  }));
  s.many(12, (i, a) => {
    const v = s.range(2.2, 4);
    return { sprite: i % 2 ? 'star' : 'sparkle', y, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: s.range(1, 3.4), gravity: 4.5, drag: 2.4, life: s.range(0.7, 1.2), s0: s.range(0.13, 0.22), pop: 0.1, shrink: 0.5, spin: s.range(-6, 6), c0: s.pick(CANDY) };
  });
  s.add({ sprite: 'glow', y, life: 0.2, s0: 1.9, s1: 1.3, c0: 0xffffff, c1: main, fadeOut: 0.8, glow: 0.5 });
};

/** Pow! then stars circle the dizzy cat's head. Origin is at chest height. */
export const caught: Recipe = (s) => {
  s.add({ sprite: 'rays', life: 0.7, s0: 1.2, s1: 2.7, spin: 0.7, c0: CORAL, c1: GOLD, alpha: 0.75, fadeOut: 0.6, glow: 0.2 });
  s.add({ sprite: 'dashes', life: 0.4, delay: 0.03, s0: 0.8, s1: 2.5, c0: 0xffdf80, fadeOut: 0.5 });
  s.add({ sprite: 'shock', y: -0.36, facing: Facing.Ground, life: 0.55, s0: 0.3, s1: 3.2, c0: CORAL, c1: GOLD, fadeOut: 0.6 });
  s.add({ sprite: 'spikes', life: 0.5, s0: 1.25, s1: 1.4, pop: 0.34, shrink: 0.3, rot: 0.2, spin: 0.3, c0: CORAL, fadeOut: 0.2 });
  s.add({ sprite: 'spikes', delay: 0.05, life: 0.42, s0: 0.75, s1: 0.86, pop: 0.4, shrink: 0.35, rot: 0.6, spin: -0.5, c0: GOLD, fadeOut: 0.2 });
  s.many(12, (i, a) => {
    const v = s.range(1.4, 2.6);
    return { sprite: 'puff', y: -0.3, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: s.range(0.1, 0.7), drag: 4.5, delay: 0.08, life: s.range(0.6, 0.9), s0: 0.22, s1: 0.42, pop: 0.15, shrink: 0.5, rot: a, spin: 1, c0: CREAM, fadeOut: 0.35 };
  });
  s.many(9, (i, a) => {
    const v = s.range(2, 3.6);
    return { sprite: i % 3 === 0 ? 'paw' : 'star', delay: 0.06, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: s.range(1.6, 3.6), gravity: 6.5, drag: 1.6, life: s.range(0.8, 1.25), s0: 0.2, pop: 0.15, shrink: 0.35, spin: s.range(-5, 5), c0: i % 3 === 0 ? PINK : GOLD };
  });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU;
    s.add({ sprite: 'star', delay: 0.4 + i * 0.03, x: Math.cos(a) * 0.3, z: Math.sin(a) * 0.3, y: 0.34, swirl: 5.2, life: 1.95, s0: 0.15, pop: 0.1, shrink: 0.12, rot: a, spin: 2.5, c0: i % 2 ? GOLD : 0xffe58a, fadeOut: 0.1 });
  }
  s.add({ sprite: 'ring', facing: Facing.Camera, delay: 0.42, y: 0.34, life: 1.85, s0: 0.62, aspect: 0.3, c0: GOLD, alpha: 0.4, fadeIn: 0.1, fadeOut: 0.15 });
};

/** A gentle beam sets the cat down, then hearts float off. */
export const respawn: Recipe = (s) => {
  const main = s.main(SKY);
  s.add({ sprite: 'glow', y: 0.75, life: 0.9, s0: 0.95, s1: 0.6, aspect: 2.6, c0: main, c1: CREAM, fadeIn: 0.15, fadeOut: 0.6, alpha: 0.75, glow: 0.45 });
  s.many(11, (_, a) => ({
    sprite: 'streak', facing: Facing.Velocity, x: Math.cos(a) * 0.36, z: Math.sin(a) * 0.36, y: s.range(0, 0.3), vy: s.range(1.4, 2.6), drag: 1.2, delay: s.range(0, 0.25), swirl: 1.4,
    life: s.range(0.55, 0.85), s0: s.range(0.35, 0.6), aspect: 0.13, c0: s.pick([main, CREAM, 0xffffff]), fadeIn: 0.15, fadeOut: 0.5, glow: 0.25,
  }));
  s.add({ sprite: 'shock', facing: Facing.Ground, delay: 0.18, life: 0.7, s0: 0.3, s1: 1.9, c0: main, c1: MINT, fadeOut: 0.6, glow: 0.1 });
  s.add({ sprite: 'swirl', facing: Facing.Ground, life: 0.9, s0: 0.5, s1: 1.1, spin: 4, c0: main, fadeIn: 0.15, fadeOut: 0.4, alpha: 0.7 });
  s.many(5, (i, a) => ({
    sprite: 'heart', delay: 0.3 + i * 0.06, x: Math.cos(a) * 0.25, z: Math.sin(a) * 0.25, y: 0.3, vy: s.range(0.7, 1.05), drag: 0.9, life: s.range(1, 1.3), s0: 0.12, s1: 0.17, pop: 0.2, shrink: 0.2, wobble: 0.05, wobbleHz: 1.1, rot: s.range(-0.3, 0.3), c0: PINK,
  }));
  s.many(9, (_, a) => ({ sprite: 'sparkle', delay: s.range(0.15, 0.4), x: Math.cos(a) * s.range(0.2, 0.55), z: Math.sin(a) * s.range(0.2, 0.55), y: s.range(0.05, 0.6), vy: 0.6, drag: 1, life: s.range(0.5, 0.9), s0: s.range(0.1, 0.18), pop: 0.35, shrink: 0.5, spin: 3, c0: s.pick([CREAM, main, GOLD]), glow: 0.15 }));
};

/** Celebration: two waves of paper and ribbon thrown up, then a long flutter down. */
export const confetti: Recipe = (s) => {
  const colors = [CORAL, GOLD, MINT, SKY, LILAC, PINK];
  s.add({ sprite: 'spikes', life: 0.24, s0: 0.35, s1: 0.5, pop: 0.4, c0: GOLD, fadeOut: 0.4 });
  s.many(110, (i, a) => {
    const v = s.range(0.4, 2.2), ribbon = i % 6 === 0;
    return {
      sprite: ribbon ? 'ribbon' : i % 9 === 1 ? 'star' : i % 17 === 2 ? 'paw' : 'paper', delay: i % 2 ? 0 : 0.16, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: s.range(1.2, 3), gravity: 1.3, drag: 2.1,
      life: s.range(2.4, 4), s0: ribbon ? 0.12 : s.range(0.045, 0.075), aspect: ribbon ? 1.4 : 1, pop: 0.04, spin: s.range(-9, 9), rot: s.range(0, TAU), wobble: s.range(0.04, 0.12), wobbleHz: s.range(0.8, 1.8), c0: s.pick(colors), fadeOut: 0.15,
    };
  });
};
