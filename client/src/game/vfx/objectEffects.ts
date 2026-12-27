import { Facing, type Particle } from './particlePool.ts';
import { TAU, type Recipe, type Stage } from './stage.ts';

const CREAM = 0xfff0d2, DUST = 0xe9d3b0, WHITE = 0xffffff, GOLD = 0xffcf4a;
const TOY = [0xff6b57, 0x4fb3e8, 0xffcf4a, 0x7ed09a, 0xb58cf0] as const;

function dust(s: Stage, count: number, color: number, size: number, speed: number, up = 0.5, life = 0.7): void {
  s.many(count, (_, a) => {
    const v = speed * s.range(0.5, 1);
    return { sprite: 'puff', x: Math.cos(a) * 0.08, z: Math.sin(a) * 0.08, y: 0.06, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: up * s.range(0.3, 1), drag: 4.5, life: life * s.range(0.75, 1.2), s0: size * 0.55, s1: size * s.range(0.8, 1.15), pop: 0.14, shrink: 0.45, rot: s.range(0, TAU), spin: s.range(-1, 1), c0: color, fadeOut: 0.4, alpha: 0.95 };
  });
}
const lob = (s: Stage, a: number, v: number, up: number, p: Particle): Particle =>
  ({ gravity: 9, drag: 0.6, shrink: 0.2, pop: 0.06, rot: s.range(0, TAU), spin: s.range(-9, 9), ...p, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: up });

export const vaseShards: Recipe = (s) => {
  const main = s.main(0x5fa8d3);
  const solid = s.drop({ kind: 'shardA', count: 5, colors: [main, WHITE], out: 2.1, up: 2.4, spread: 0.08 });
  if (solid) {
    s.drop({ kind: 'shardB', count: 6, colors: [main, WHITE, 0xf2b84b], out: 2.5, up: 2.8, spread: 0.08 });
    s.drop({ kind: 'shardC', count: 6, colors: [main, WHITE], out: 2.9, up: 3, spread: 0.08 });
    s.drop({ kind: 'rim', count: 1, colors: [main], out: 1.2, up: 2.6, spread: 0.02 });
    s.drop({ kind: 'stem', count: 3, colors: [0xff8fb0, 0xffa65c, 0xfff0d2], out: 1.4, up: 2.8, spread: 0.05 });
  }
  s.add({ sprite: 'spikes', y: 0.2, life: 0.22, s0: 0.62, s1: 0.8, pop: 0.4, c0: main, fadeOut: 0.35 });
  s.add({ sprite: 'dashes', y: 0.2, life: 0.32, s0: 0.5, s1: 1.4, c0: 0xffdf80, fadeOut: 0.5 });
  s.many(solid ? 7 : 16, (i, a) => lob(s, a, s.range(1, 2.6), s.range(1.4, 3.4), { sprite: 'shard', y: 0.18, life: s.range(0.9, 1.6), s0: s.range(0.06, 0.15), c0: i % 3 ? main : WHITE }));
  s.many(9, (_, a) => lob(s, a, s.range(0.8, 2), s.range(1.6, 3), { sprite: 'drop', y: 0.2, life: s.range(0.45, 0.8), s0: s.range(0.05, 0.1), spin: 0, rot: 0, c0: 0x9bdcf5 }));
  s.many(7, (i, a) => ({ sprite: 'feather', y: 0.25, vx: Math.cos(a) * 0.9, vz: Math.sin(a) * 0.9, vy: s.range(1.2, 2.2), gravity: 1.6, drag: 2.6, life: s.range(1.4, 2.1), s0: 0.09, aspect: 0.8, wobble: 0.09, wobbleHz: 1.3, spin: s.range(-3, 3), rot: a, c0: i % 2 ? 0xff9dba : 0xffc27a, fadeOut: 0.2 }));
  dust(s, 7, CREAM, 0.34, 1.7);
};

export const feathers: Recipe = (s) => {
  const main = s.main(0xfff3dc);
  dust(s, 4, WHITE, 0.26, 1.1);
  s.many(13, (i, a) => {
    const v = s.range(0.7, 2);
    return { sprite: 'feather', y: 0.2, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: s.range(1.2, 2.8), gravity: 1.3, drag: 2.4, life: s.range(1.8, 2.8), s0: s.range(0.13, 0.22), pop: 0.05, wobble: 0.14, wobbleHz: s.range(0.6, 1.1), spin: s.range(-1.6, 1.6), rot: a, c0: i % 4 === 0 ? 0xffb8c8 : main, fadeOut: 0.2 };
  });
};

export const foodCrumbs: Recipe = (s) => {
  const main = s.main(0xd99a52);
  s.drop({ kind: 'kibble', count: 5, colors: [0xb8743a, 0xd99a52, 0x9c5a35], out: 0.9, up: 1.8, spread: 0.06 });
  s.many(11, (i, a) => lob(s, a, s.range(0.4, 1.2), s.range(0.9, 2.1), { sprite: 'crumb', y: 0.1, delay: (i % 3) * 0.09, life: s.range(0.6, 1), s0: s.range(0.055, 0.11), c0: i % 3 ? main : 0xf0c987 }));
  s.many(3, (i, a) => ({ sprite: 'puff', y: 0.12, vx: Math.cos(a) * 0.5, vz: Math.sin(a) * 0.5, vy: 0.3, drag: 4, life: 0.5, s0: 0.13, s1: 0.24, shrink: 0.5, rot: i, c0: 0xffe3b0 }));
  s.add({ sprite: 'heart', y: 0.35, delay: 0.15, vy: 0.55, drag: 1, life: 0.95, s0: 0.12, s1: 0.15, pop: 0.25, shrink: 0.25, wobble: 0.03, c0: 0xff8fb0 });
};

export const toyBurst: Recipe = (s) => {
  s.drop({ kind: 'ball', count: 5, colors: TOY, out: 2.2, up: 4, spread: 0.12 });
  s.drop({ kind: 'mouse', count: 3, colors: [0x9fb4c7, 0xf2c6a0, 0xffffff], out: 1.8, up: 3.2, spread: 0.12 });
  s.drop({ kind: 'block', count: 4, colors: TOY, out: 1.9, up: 3.4, spread: 0.12 });
  s.add({ sprite: 'spikes', y: 0.25, life: 0.26, s0: 0.75, s1: 0.95, pop: 0.4, c0: GOLD, fadeOut: 0.35 });
  s.add({ sprite: 'shock', facing: Facing.Ground, life: 0.45, s0: 0.3, s1: 1.9, c0: 0x4fb3e8, fadeOut: 0.6 });
  s.many(16, (i, a) => lob(s, a, s.range(1.2, 2.6), s.range(2, 4), { sprite: i % 3 === 0 ? 'star' : i % 3 === 1 ? 'bubble' : 'sparkle', y: 0.25, gravity: i % 3 === 1 ? 1 : 7, drag: i % 3 === 1 ? 2.5 : 1.2, life: s.range(0.8, 1.4), s0: s.range(0.1, 0.18), spin: s.range(-4, 4), c0: s.pick(TOY) }));
  dust(s, 6, CREAM, 0.32, 1.7);
};

export const trashBurst: Recipe = (s) => {
  const solid = s.drop({ kind: 'can', count: 4, colors: [0xe2574c, 0x4f9fd0, 0x6fb567, 0xf2b84b], out: 1.9, up: 2.8, spread: 0.1 });
  if (solid) {
    s.drop({ kind: 'paper', count: 6, colors: [WHITE, 0xfff0d2, 0xcfe3ef], out: 2.1, up: 3, spread: 0.12 });
    s.drop({ kind: 'peel', count: 2, colors: [WHITE], out: 1.4, up: 3, spread: 0.08 });
    s.drop({ kind: 'fishbone', count: 2, colors: [WHITE], out: 1.6, up: 3.2, spread: 0.08 });
    s.drop({ kind: 'carton', count: 3, colors: [0xff9b7a, 0x86c9b0, 0x9db7e8], out: 1.7, up: 2.6, spread: 0.1 });
  }
  s.add({ sprite: 'dashes', y: 0.2, life: 0.32, s0: 0.6, s1: 1.7, c0: 0xffdf80, fadeOut: 0.5 });
  dust(s, 11, DUST, 0.46, 2.3, 0.9, 0.9);
  s.many(4, (_, a) => ({ sprite: 'puff', y: 0.3, vx: Math.cos(a) * 0.7, vz: Math.sin(a) * 0.7, vy: 0.9, drag: 2.6, delay: 0.1, life: 1.15, s0: 0.16, s1: 0.4, pop: 0.2, shrink: 0.4, rot: a, spin: 0.5, c0: 0xb9cf86, fadeOut: 0.4, alpha: 0.85 }));
  s.many(solid ? 8 : 18, (i, a) => lob(s, a, s.range(0.8, 2.3), s.range(1.5, 3.3), { sprite: i % 3 === 0 ? 'paper' : 'crumb', y: 0.2, life: s.range(0.8, 1.4), s0: s.range(0.06, 0.13), c0: s.pick([0xc79a6b, 0xf6e3cb, 0x9fb77a, 0xe2574c]) }));
};

export const scratch: Recipe = (s) => {
  const main = s.main(0xff7a59);
  for (let i = 0; i < 2; i++) s.add({ sprite: 'claws', delay: i * 0.15, x: i ? 0.08 : -0.08, y: 0.32 + i * 0.06, life: 0.5, s0: 0.55, s1: 0.68, pop: 0.18, rot: i ? 0.5 : -0.35, c0: main, fadeOut: 0.45 });
  s.many(12, (i, a) => ({ sprite: i % 3 ? 'tuft' : 'feather', y: 0.3, delay: (i % 4) * 0.07, vx: Math.cos(a) * s.range(0.6, 1.6), vz: Math.sin(a) * s.range(0.6, 1.6), vy: s.range(1, 2.4), gravity: 2.4, drag: 2.4, life: s.range(1, 1.7), s0: s.range(0.09, 0.17), pop: 0.08, shrink: 0.25, wobble: 0.06, wobbleHz: 1.2, spin: s.range(-3, 3), rot: a, c0: i % 3 ? 0xfff6e6 : 0xffd9b0 }));
  s.many(5, (_, a) => lob(s, a, s.range(1.2, 2), s.range(1, 2.2), { sprite: 'streak', facing: Facing.Velocity, y: 0.32, life: 0.4, s0: 0.2, aspect: 0.25, spin: 0, c0: GOLD, fadeOut: 0.4 }));
};

export const coffeeSplash: Recipe = (s) => {
  const main = s.main(0x6e3f24);
  s.drop({ kind: 'cup', count: 1, colors: [0xffffff, 0xff9b7a, 0x86c9b0], out: 1, up: 2.4, spread: 0.03 });
  s.add({ sprite: 'splat', facing: Facing.Ground, delay: 0.12, life: 3.6, s0: 0.3, s1: 0.55, pop: 0.06, rot: s.range(0, TAU), c0: main, fadeOut: 0.3, alpha: 0.92, gravity: 6 });
  s.many(4, (_, a) => ({ sprite: 'splat', facing: Facing.Ground, x: Math.cos(a) * s.range(0.28, 0.5), z: Math.sin(a) * s.range(0.28, 0.5), delay: s.range(0.25, 0.4), life: 2.9, s0: 0.08, s1: s.range(0.1, 0.18), pop: 0.05, rot: a, c0: main, fadeOut: 0.3, gravity: 6 }));
  s.add({ sprite: 'spikes', y: 0.12, life: 0.2, s0: 0.4, s1: 0.55, pop: 0.4, c0: 0xd99a62, fadeOut: 0.4 });
  s.many(17, (i, a) => lob(s, a, s.range(0.5, 1.8), s.range(1.6, 3.3), { sprite: 'drop', y: 0.14, life: s.range(0.5, 0.9), s0: s.range(0.05, 0.13), rot: 0, spin: 0, shrink: 0.3, c0: i % 4 ? main : 0xf3dcc0 }));
  s.many(4, (i) => ({ sprite: 'steam', x: s.range(-0.12, 0.12), y: 0.2, z: s.range(-0.12, 0.12), delay: 0.2 + i * 0.16, vy: 0.5, drag: 0.7, life: 1.5, s0: 0.22, s1: 0.5, aspect: 1.3, wobble: 0.05, wobbleHz: 0.6, c0: WHITE, fadeIn: 0.25, fadeOut: 0.6, alpha: 0.75 }));
};
