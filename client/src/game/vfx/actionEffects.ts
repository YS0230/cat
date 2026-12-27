import { Facing } from './particlePool.ts';
import { TAU, type Recipe } from './stage.ts';

const CREAM = 0xfff0d2, GOLD = 0xffcf4a, WHITE = 0xffffff, CORAL = 0xff6b57, DUST = 0xf0dcbc;

/** "!" snaps up with overshoot, holds, then drops away. */
export const surprise: Recipe = (s) => {
  const main = s.main(CORAL);
  s.add({ sprite: 'dashes', y: 0.1, life: 0.35, s0: 0.3, s1: 0.75, c0: GOLD, fadeOut: 0.5 });
  s.add({ sprite: 'bang', y: 0.02, vy: 0.9, drag: 7, life: 1, s0: 0.34, s1: 0.36, pop: 0.22, shrink: 0.15, rot: 0.1, c0: main, fadeOut: 0.12 });
  s.many(4, (_, a) => ({ sprite: 'drop', y: 0.02, vx: Math.cos(a) * 0.9, vz: Math.sin(a) * 0.9, vy: 1.1, gravity: 4, drag: 1, life: 0.55, s0: 0.065, shrink: 0.4, c0: 0x9bdcf5 }));
};

export const stars: Recipe = (s) => {
  const main = s.main(GOLD);
  s.add({ sprite: 'spikes', life: 0.22, s0: 0.42, s1: 0.56, pop: 0.4, c0: main, fadeOut: 0.4 });
  s.many(9, (i, a) => {
    const v = s.range(1.4, 2.5);
    return { sprite: i % 3 === 2 ? 'sparkle' : 'star', vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: s.range(0.6, 2.4), gravity: 5, drag: 2, life: s.range(0.6, 1), s0: s.range(0.12, 0.19), pop: 0.14, shrink: 0.4, spin: s.range(-6, 6), c0: i % 2 ? main : 0xffe58a };
  });
};

export const smokePuff: Recipe = (s) => {
  const main = s.main(CREAM);
  s.many(8, (i, a) => {
    const v = s.range(0.7, 1.7);
    return { sprite: 'puff', x: Math.cos(a) * 0.1, z: Math.sin(a) * 0.1, y: 0.1, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: s.range(0.3, 1.2), drag: 4, delay: i % 2 ? 0.04 : 0, life: s.range(0.6, 0.95), s0: 0.2, s1: s.range(0.3, 0.42), pop: 0.14, shrink: 0.45, rot: s.range(0, TAU), spin: s.range(-1.2, 1.2), c0: main, fadeOut: 0.4 };
  });
  s.add({ sprite: 'puffSoft', y: 0.12, life: 0.7, s0: 0.4, s1: 0.95, c0: main, alpha: 0.45, fadeOut: 0.8 });
};

/** Kicked back from the feet; tiny, because it repeats at every stride. */
export const runDust: Recipe = (s) => {
  const yaw = s.yaw ?? s.range(0, TAU), main = s.main(DUST);
  for (let i = 0; i < 3; i++) {
    const a = yaw + Math.PI + s.range(-0.6, 0.6), v = s.range(0.5, 1.2);
    s.add({ sprite: 'puff', x: s.range(-0.07, 0.07), y: 0.04, z: s.range(-0.07, 0.07), vx: Math.sin(a) * v, vz: Math.cos(a) * v, vy: s.range(0.2, 0.6), drag: 4, delay: i * 0.03, life: s.range(0.35, 0.55), s0: 0.1, s1: s.range(0.17, 0.26), pop: 0.2, shrink: 0.5, rot: s.range(0, TAU), c0: main, fadeOut: 0.5, alpha: 0.9 });
  }
};

export const landDust: Recipe = (s) => {
  const main = s.main(DUST);
  s.add({ sprite: 'ring', facing: Facing.Ground, life: 0.4, s0: 0.25, s1: 1.15, c0: main, fadeOut: 0.7 });
  s.many(9, (_, a) => ({ sprite: 'puff', x: Math.cos(a) * 0.14, z: Math.sin(a) * 0.14, y: 0.03, vx: Math.cos(a) * s.range(1.2, 1.9), vz: Math.sin(a) * s.range(1.2, 1.9), vy: s.range(0.1, 0.4), drag: 5.5, life: s.range(0.35, 0.55), s0: 0.09, s1: 0.21, pop: 0.18, shrink: 0.5, rot: a, c0: main, fadeOut: 0.5 }));
};

/** Speed lines left behind along the dash; without a yaw it becomes a radial kick. */
export const dashTrail: Recipe = (s) => {
  const main = s.main(0x6cc8f2), yaw = s.yaw;
  s.add({ sprite: 'shock', facing: Facing.Ground, life: 0.4, s0: 0.2, s1: 1.5, c0: main, fadeOut: 0.6 });
  s.many(14, (i, spread) => {
    const a = yaw === null ? Math.PI / 2 - spread : yaw + s.range(-0.1, 0.1), v = s.range(3.2, 5), side = s.range(-0.2, 0.2);
    return { sprite: 'streak', facing: Facing.Velocity, x: Math.cos(a) * side, z: -Math.sin(a) * side, y: s.range(0.06, 0.45), vx: Math.sin(a) * v, vz: Math.cos(a) * v, drag: 3.2, delay: (i % 5) * 0.035, life: s.range(0.3, 0.5), s0: s.range(0.5, 0.95), s1: 0.3, aspect: s.range(0.1, 0.2), c0: s.pick([main, WHITE, 0xb7e6ff]), fadeIn: 0.1, fadeOut: 0.6, glow: 0.1 };
  });
  if (yaw !== null) for (let i = 0; i < 4; i++) {
    const d = i * 0.34;
    s.add({ sprite: 'catFace', x: Math.sin(yaw) * d, z: Math.cos(yaw) * d, y: 0.3, delay: i * 0.055, life: 0.34, s0: 0.34, s1: 0.28, c0: main, alpha: 0.5, fadeOut: 0.8 });
  }
  s.many(7, (_, spread) => {
    const a = yaw === null ? spread : yaw + Math.PI + s.range(-0.7, 0.7), v = s.range(1, 2.2);
    return { sprite: 'puff', y: 0.07, vx: Math.sin(a) * v, vz: Math.cos(a) * v, vy: s.range(0.2, 0.9), drag: 4, life: s.range(0.4, 0.7), s0: 0.14, s1: 0.32, pop: 0.16, shrink: 0.5, rot: a, c0: CREAM, fadeOut: 0.4 };
  });
};

export const musicNotes: Recipe = (s) => {
  const colors = s.color === null ? [0xff8fb0, 0x6cc8f2, GOLD] : [s.color];
  for (let i = 0; i < 3; i++) s.add({ sprite: i % 2 ? 'notes' : 'note', x: (i - 1) * 0.11, delay: i * 0.13, vx: (i - 1) * 0.25, vy: s.range(0.6, 0.8), drag: 0.7, life: s.range(1.1, 1.4), s0: 0.17, s1: 0.22, pop: 0.18, shrink: 0.18, wobble: 0.06, wobbleHz: 1.2, rot: (i - 1) * -0.18, spin: (i - 1) * 0.2, c0: colors[i % colors.length] ?? GOLD, fadeOut: 0.25 });
};

export const zzz: Recipe = (s) => {
  const main = s.main(0x8fa8f2);
  for (let i = 0; i < 3; i++) s.add({ sprite: 'zed', x: 0.05, delay: i * 0.45, vx: 0.2, vy: 0.36, drag: 0.35, life: 1.6, s0: 0.06, s1: 0.16 + i * 0.04, pop: 0.12, shrink: 0.12, wobble: 0.035, wobbleHz: 0.7, rot: -0.15, spin: 0.15, c0: main, c1: 0xc3b1f7, fadeOut: 0.35 });
};

export const sparkle: Recipe = (s) => {
  const main = s.main(GOLD);
  s.add({ sprite: 'glow', y: 0.1, life: 0.45, s0: 0.3, s1: 0.8, c0: main, alpha: 0.6, fadeOut: 0.8, glow: 0.4 });
  s.many(11, (i, a) => ({ sprite: 'sparkle', x: Math.cos(a) * s.range(0.08, 0.34), y: s.range(-0.05, 0.35), z: Math.sin(a) * s.range(0.08, 0.34), vy: 0.3, delay: i * 0.035, life: s.range(0.4, 0.7), s0: s.range(0.1, 0.23), pop: 0.4, shrink: 0.5, spin: 2.5, c0: i % 3 === 0 ? WHITE : main, glow: 0.1 }));
};

/** An empty grab: two quick arcs, a gust and a sheepish drop of sweat. */
export const missSwipe: Recipe = (s) => {
  const flip = s.rnd() < 0.5 ? 1 : -1;
  s.add({ sprite: 'arc', life: 0.32, s0: 1.05, s1: 1.45, rot: flip * 0.9, spin: -flip * 9, c0: s.main(0xbfe6fa), fadeOut: 0.6 });
  s.add({ sprite: 'arc', delay: 0.05, life: 0.28, s0: 0.75, s1: 1.1, rot: flip * 0.6, spin: -flip * 8, c0: WHITE, fadeOut: 0.6, alpha: 0.8 });
  s.many(5, (_, a) => ({ sprite: 'puff', y: -0.4, vx: Math.cos(a) * 1.2, vz: Math.sin(a) * 1.2, vy: 0.3, drag: 5, delay: 0.08, life: 0.5, s0: 0.12, s1: 0.24, pop: 0.2, shrink: 0.5, rot: a, c0: CREAM, fadeOut: 0.5 }));
  s.add({ sprite: 'drop', delay: 0.25, x: 0.16, y: 0.32, vy: -0.12, life: 0.7, s0: 0.15, pop: 0.3, shrink: 0.2, rot: 0.3, c0: 0x8fd4f2 });
};

/** `scale` is the clue radius in metres, so only the rings use it; the pin keeps a readable size. */
export const cluePing: Recipe = (s) => {
  const r = s.scale, main = s.main(0x5b8def);
  s.scale = 1;
  s.add({ sprite: 'puffSoft', facing: Facing.Ground, life: 2.4, s0: r * 1.9, c0: main, alpha: 0.3, fadeIn: 0.1, fadeOut: 0.4 });
  for (let i = 0; i < 3; i++) s.add({ sprite: 'shock', facing: Facing.Ground, delay: i * 0.55, life: 1.2, s0: r * 0.2, s1: r * 2.1, c0: main, c1: 0x9bdcf5, fadeOut: 0.6, alpha: 0.95 });
  s.add({ sprite: 'pin', y: 0.95, vy: -2.2, drag: 7, life: 2.4, s0: 0.42, pop: 0.12, shrink: 0.1, wobble: 0, c0: main });
  s.many(5, (i, a) => ({ sprite: 'sparkle', x: Math.cos(a) * r * 0.6, z: Math.sin(a) * r * 0.6, y: 0.1, vy: 0.5, delay: 0.2 + i * 0.12, life: 0.8, s0: 0.15, pop: 0.3, shrink: 0.4, spin: 2, c0: 0xb7d4ff }));
};
