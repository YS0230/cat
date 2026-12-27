import type { ActionId } from '@shared/types/index.ts';
import { clamp, ease, type HumanPose, lerp, pop, pulse, ramp, TAU, wave } from './pose.ts';

export interface HumanCtx { t: number; clock: number; now: number; speed: number; vy: number; phase: number }

/** Everything the human does starts from arms down, net carried ready at the side. */
export function humanRest(p: HumanPose): void {
  p.aLz = -0.46; p.aLx = 0.06; p.eL = 0.32;
  p.aRz = -0.40; p.aRx = 0.18; p.eR = 0.95; p.wRx = 0.22; p.netX = -0.12;
  p.lidL = p.lidR = 0.16; p.pupil = 0.45; p.smile = 0.15; p.smirk = 0.35; p.mouthW = 0.85; p.browT = 0.25; p.headS = HUMAN_HEAD; p.fLx = 0.012; p.fRx = -0.012;
}

/** The sculpt is naturalistic; this makes it chibi while keeping BODY.human's height. */
export const HUMAN_SCALE = 0.93;
export const HUMAN_HEAD = 1.16;

function stride(v: number): number {
  return v < 1.8 ? lerp(0.6, 0.95, clamp(v / 1.8)) : lerp(0.95, 1.75, clamp((v - 1.8) / 2.8));
}

/** World metres per gait cycle. */
export const humanStride = (v: number): number => stride(v / HUMAN_SCALE) * HUMAN_SCALE;

function breathe(p: HumanPose, c: HumanCtx): void {
  const b = wave(c.clock, 0.28);
  p.cx -= 0.018 * b; p.hx += 0.015 * b; p.aLz += 0.02 * b; p.aRz += 0.02 * b; p.py += 0.002 * b;
}

export function humanIdle(p: HumanPose, c: HumanCtx): void {
  breathe(p, c);
  const s = Math.tanh(wave(c.clock, 0.08) * 3);
  p.px += 0.018 * s; p.rz -= 0.03 * s; p.sz += 0.03 * s; p.hy += 0.35 * Math.tanh(wave(c.clock, 0.13) * 4); p.lookX += 0.6 * wave(c.clock, 0.21);
  // Every so often: a suspicious squint and a tap of the net on the palm.
  const u = c.now % 8.6, k = pulse(u, 0.1, 0.5, 2.3, 2.7);
  p.lidL += 0.34 * k; p.lidR += 0.10 * k; p.lidLow += 0.38 * k; p.browL -= 0.8 * k; p.browR += 0.9 * k; p.smirk += 0.4 * k; p.hz += 0.10 * k; p.cy += 0.12 * k;
  p.netX -= 0.28 * k * Math.abs(wave(u, 1.1)); p.aLx += 0.75 * k; p.aLy -= 0.5 * k; p.eL += 0.9 * k;
}

function step(ph: number, duty: number): { z: number; y: number; roll: number } {
  const x = ph - Math.floor(ph);
  if (x < duty) return { z: 0.5 - x / duty, y: 0, roll: x > duty * 0.75 ? ((x / duty - 0.75) / 0.25) * 0.5 : x < duty * 0.15 ? -0.3 * (1 - x / (duty * 0.15)) : 0 };
  const u = (x - duty) / (1 - duty);
  return { z: -0.5 + ease(u), y: Math.sin(u * Math.PI), roll: lerp(0.9, -0.35, u) };
}

export function humanMove(p: HumanPose, c: HumanCtx): void {
  const run = clamp((c.speed - 2.7) / 1.5), amp = clamp(c.speed / 0.8), duty = lerp(0.60, 0.36, run), travel = stride(c.speed / HUMAN_SCALE) * duty * amp, ph = c.phase;
  for (const [f, o] of [['fL', 0], ['fR', 0.5]] as const) {
    const s = step(ph + o, duty);
    p[`${f}z`] += s.z * travel; p[`${f}y`] += s.y * lerp(0.075, 0.17, run) * amp + Math.max(0, s.roll) * 0.02 * amp; p[`${f}p`] += s.roll * amp * (s.y > 0 || s.roll !== 0 ? 1 : 0);
  }
  const one = Math.sin((ph + 0.05) * TAU), two = Math.sin((ph * 2 - 0.1) * TAU);
  p.py += (-0.022 + 0.018 * two) * amp + run * (0.025 * two - 0.012); p.px += 0.016 * Math.sin(ph * TAU) * (1 - run) * amp; p.sq += 0.03 * two * run;
  p.rx += lerp(0.05, 0.20, run) * amp; p.ry -= 0.15 * one * amp; p.rz += 0.06 * one * amp; p.cy += 0.26 * one * amp; p.sz -= 0.05 * one * amp;
  p.hx -= lerp(0.03, 0.14, run) * amp; p.hy -= 0.10 * one * amp; p.hz += 0.05 * one * amp;
  p.aLx -= lerp(0.38, 0.95, run) * one * amp; p.eL += lerp(0.15, 1.05, run) * amp; p.aLz += 0.14 * run;
  // The net arm rises over the shoulder at a run.
  p.aRx += lerp(0.14, 0.5, run) * one * amp + 0.95 * run; p.aRz += 0.20 * run; p.eR += 0.42 * run; p.netX += 0.08 * two * amp;
  p.lidL = p.lidR = lerp(0.16, 0.06, run); p.browT = lerp(0.35, 0.9, run); p.open += run * (0.42 + 0.10 * two); p.grit = run; p.smile -= 0.15 * run; p.mouthW = lerp(0.85, 1.05, run);
}

/** Tip-toe stalking with the net held low and forward. */
export function humanSneak(p: HumanPose, c: HumanCtx): void {
  const amp = clamp(c.speed / 0.5), duty = 0.62, travel = stride(c.speed / HUMAN_SCALE) * duty * amp, ph = c.phase;
  p.py -= 0.12; p.rx += 0.26; p.cx += 0.10; p.hx -= 0.30;
  for (const [f, o] of [['fL', 0], ['fR', 0.5]] as const) {
    const s = step(ph + o, duty);
    p[`${f}z`] += s.z * travel; p[`${f}y`] += 0.026 + s.y * 0.15 * amp; p[`${f}p`] = 0.30 + s.y * 0.25 * amp;
  }
  const one = Math.sin(ph * TAU);
  p.py += 0.02 * Math.sin(ph * TAU * 2) * amp; p.rz += 0.07 * one * amp; p.hz -= 0.07 * one * amp;
  p.aLx = 0.95 + 0.15 * one * amp; p.eL = 1.35; p.aLz = -0.12; p.wLx = 0.5; p.aRx = 0.75; p.eR = 0.75; p.aRz = -0.25;
  p.lidL = p.lidR = 0.22; p.lidLow = 0.32; p.browT = 0.7; p.lookX = 0.9 * wave(c.clock, 0.35); p.smile = 0.35; p.smirk = 0.4; p.mouthW = 0.75;
}

export function humanJump(p: HumanPose, c: HumanCtx): void {
  const k = clamp(c.vy / 4.5);
  p.sq += 0.06 * k; p.rx += 0.08; p.aLx += 1.5; p.aLz += 0.6; p.eL += 0.5; p.aRx += 1.3; p.aRz += 0.4; p.hx -= 0.12;
  p.fLs = p.fRs = 1; p.fLy += 0.16; p.fLz += 0.12; p.fRy += 0.05; p.fRz -= 0.10; p.fLp = 0.2; p.fRp = 0.7; p.open = 0.5; p.browL = p.browR = 0.6; p.lidL = p.lidR = 0.02; p.browT = 0; p.hat = 0.012;
}

export function humanFall(p: HumanPose, c: HumanCtx): void {
  const k = clamp(-c.vy / 5), a = wave(c.t, 3.2);
  p.aLz += 1.35 + 0.25 * a * k; p.aRz += 1.1 - 0.25 * a * k; p.eL += 0.2; p.eR -= 0.4; p.fLs = p.fRs = 1; p.fLy += 0.10; p.fRy += 0.06; p.fLz += 0.07 + 0.05 * a; p.fRz -= 0.04 + 0.05 * a; p.fLp = p.fRp = 0.4;
  p.open = 0.8; p.smile = -0.4; p.mouthW = 0.7; p.lidL = p.lidR = 0; p.pupil = 0.2; p.browL = p.browR = 0.9; p.browT = -0.5; p.hat = 0.03 * k; p.lookY = -0.6;
}

export function humanLand(p: HumanPose, c: HumanCtx): void {
  const k = Math.exp(-c.t * 9) * Math.cos(c.t * 16);
  p.py -= 0.14 * k; p.sq -= 0.07 * k; p.rx += 0.22 * k; p.hx += 0.08 * k; p.aLz += 0.6 * k; p.aRz += 0.4 * k; p.fLx += 0.04 * k; p.fRx -= 0.04 * k; p.lidL += 0.6 * k; p.lidR += 0.6 * k;
}

export function humanSkid(p: HumanPose, c: HumanCtx): void {
  const k = 1 - ease(c.t / 0.42);
  p.rx -= 0.34 * k; p.pz -= 0.05 * k; p.py -= 0.08 * k; p.hx += 0.28 * k; p.fLz += 0.26 * k; p.fLp = -0.5 * k; p.fRz += 0.05 * k; p.aLz += 1.1 * k; p.aLx += 0.4 * k; p.aRz += 0.8 * k; p.aRx += 0.5 * k;
  p.open += 0.6 * k; p.grit = 1; p.browL += 0.6 * k; p.browR += 0.6 * k; p.browT = 0.35 - 0.8 * k; p.lidL = p.lidR = 0.05; p.hat += 0.01 * k;
}

export interface HumanAction { base: 'full' | 'loco'; fade: number; run(p: HumanPose, c: HumanCtx): void }
const full = (fade: number, run: HumanAction['run']): HumanAction => ({ base: 'full', fade, run });
const loco = (fade: number, run: HumanAction['run']): HumanAction => ({ base: 'loco', fade, run });

const cheer = (p: HumanPose, c: HumanCtx): void => {
  const h = Math.abs(wave(c.t, 1.15)), a = wave(c.t, 2.3);
  p.py += 0.11 * h - 0.03; p.sq += 0.06 * (h - 0.5); p.fLy += 0.11 * h; p.fRy += 0.11 * h; p.fLp = p.fRp = 0.4 * h; p.rz += 0.07 * wave(c.t, 1.15); p.hz -= 0.10 * wave(c.t, 1.15); p.hx -= 0.12;
  p.aLx = 2.55; p.aLz = 0.05 + 0.18 * a; p.eL = 0.35; p.aRx = 2.45 + 0.12 * a; p.aRz = 0; p.eR = 0.30; p.wRx = 0.5; p.netX = 0.35;
  p.lidL = p.lidR = 0.60; p.lidLow = 1.05; p.browL = p.browR = 0.75 + 0.15 * a; p.browT = -0.1; p.open = 0.95; p.smile = 1; p.mouthW = 1.15; p.hat = 0.022 * h;
};

export const HUMAN_ACTIONS: Partial<Record<ActionId, HumanAction>> = {
  // 0.25 s wind-up, then an overhead slam with the whole body behind it.
  catch: loco(0.05, (p, c) => {
    const w = pulse(c.t, 0, 0.13, 0.16, 0.25), s = ramp(c.t, 0.16, 0.27), r = ramp(c.t, 0.75, 1.15), h = s * (1 - r);
    p.aRx = lerp(p.aRx, 2.75, w); p.aRz = lerp(p.aRz, 0.05, w); p.eR = lerp(p.eR, 1.15, w); p.cx -= 0.26 * w; p.cy -= 0.30 * w; p.hx += 0.12 * w; p.py += 0.02 * w;
    p.aRx = lerp(p.aRx, 1.12, h); p.aRz = lerp(p.aRz, -0.40, h); p.eR = lerp(p.eR, 0.10, h); p.wRx = lerp(p.wRx, 0.34, h); p.netX = lerp(p.netX, 0.10, h);
    p.cx += 0.40 * h; p.rx += 0.22 * h; p.cy += 0.20 * h; p.py -= 0.12 * h; p.hx -= 0.30 * h; p.fLz += 0.16 * h; p.fRz -= 0.12 * h; p.fRp += 0.4 * h; p.aLx += 0.5 * w - 0.7 * h; p.aLz += 0.6 * (w + h); p.sq -= 0.07 * h * Math.exp(-Math.max(0, c.t - 0.33) * 9);
    p.lidL = p.lidR = 0.04; p.pupil = 0.2; p.browT = 1; p.browL = p.browR = -0.3; p.open = 0.5 + 0.45 * h; p.grit = 1 - h; p.smile = 0.2; p.mouthW = 1.1; p.lookY = -0.6 * h;
  }),

  // Overbalances after the swing and windmills on one foot.
  miss: full(0.10, (p, c) => {
    const k = 1 - ramp(c.t, 0.55, 0.95), a = c.t * 9;
    p.rx += 0.42 * k; p.pz += 0.09 * k; p.py -= 0.03 * k; p.rz += 0.12 * wave(c.t, 2) * k; p.hx -= 0.35 * k; p.fRs = 0.7 * k; p.fRz -= 0.26 * k; p.fRy += 0.17 * k; p.fRp = 0.8 * k; p.fLz += 0.05 * k;
    p.aLx = lerp(p.aLx, 1.4 + Math.sin(a) * 1.1, k); p.aLz = lerp(p.aLz, 0.7 + Math.cos(a) * 0.4, k); p.eL = 0.3; p.aRx = lerp(p.aRx, 1.0 + Math.sin(a + 2) * 0.5, k); p.aRz = lerp(p.aRz, 0.5, k); p.eR = 0.35;
    p.lidL = p.lidR = 0; p.pupil = 0.1; p.browL = p.browR = 1; p.browT = -0.7; p.open = 0.7 * k + 0.1; p.smile = -0.8; p.mouthW = 0.85; p.hat = 0.03 * k;
  }),

  // Bends right over, hand to brow, nose nearly on the evidence.
  inspect: loco(0.22, (p, c) => {
    const s = wave(c.t, 0.55);
    p.py -= 0.09; p.rx += 0.32; p.sx += 0.16; p.cx += 0.12; p.hx -= 0.22; p.hy += 0.40 * s; p.hz += 0.10 * s; p.lookX = 0.8 * s; p.lookY = -0.4;
    p.aLx = 1.75; p.aLz = -0.02; p.aLy = -0.5; p.eL = 1.95; p.wLx = 0.3; p.aRx = -0.25; p.aRz = -0.25; p.eR = 0.7;
    p.lidL = 0.0; p.lidR = 0.52; p.lidLow = 0.1; p.browL = 1; p.browR = -0.8; p.browT = 0.2; p.pupil = 0.6; p.smile = -0.1; p.smirk = 0.5; p.mouthW = 0.65; p.open = 0.08 + 0.06 * wave(c.t, 1.7);
  }),

  surprised: full(0.05, (p, c) => {
    const h = Math.sin(clamp(c.t / 0.30) * Math.PI), k = 1 - 0.4 * ramp(c.t, 0.8, 1.6), tr = wave(c.t, 13) * 0.01 * k;
    p.py += 0.10 * h; p.sq += 0.10 * h; p.fLy += 0.10 * h; p.fRy += 0.10 * h; p.rx -= 0.18 * k; p.cx -= 0.12 * k; p.hx += 0.06; p.px += tr; p.fLx += 0.05 * k; p.fRx -= 0.05 * k;
    p.aLx = 1.35; p.aLz = 0.45 * k; p.aLy = -0.4; p.eL = 1.75; p.aRx = 0.9; p.aRz = 0.75 * k; p.eR = 0.9;
    p.lidL = p.lidR = 0; p.pupil = 0; p.browL = p.browR = 1.35; p.browT = -0.7; p.open = 1.15 * k; p.mouthW = 0.62; p.smile = -0.3; p.hat = 0.055 * h + 0.012 * k; p.headS = HUMAN_HEAD * (1 + 0.06 * h);
  }),

  celebrate: full(0.12, cheer),
  victory: full(0.2, (p, c) => {
    cheer(p, c);
    p.ry += 0.45 * wave(c.t, 0.575); p.aLx = lerp(p.aLx, 1.0, 0.5 + 0.5 * wave(c.t, 0.575)); p.eL = lerp(p.eL, 1.8, 0.5 + 0.5 * wave(c.t, 0.575));
  }),

  aim: loco(0.16, (p, c) => {
    p.py -= 0.05; p.cy -= 0.28; p.hy += 0.26; p.rx += 0.10; p.aRx = 1.95; p.aRz = -0.05; p.eR = 1.30; p.wRx = 0.25; p.netX = -0.25 + 0.05 * wave(c.t, 2.4); p.aLx = 1.35; p.aLz = -0.05; p.eL = 0.25; p.wLx = -0.4;
    p.lidL = 0.10; p.lidR = 0.82; p.lidLow = 0.18; p.browL = 0.5; p.browR = -0.7; p.browT = 0.7; p.pupil = 0.35; p.smile = 0.3; p.smirk = 0.8; p.mouthW = 0.8; p.open = 0.14;
  }),

  // Bonk: knees knock, eyes spiral, the colander rattles round.
  stunned: full(0.10, (p, c) => {
    const a = c.t * 5.2, k = 1 - 0.35 * ramp(c.t, 1.2, 2.2);
    p.py -= 0.07; p.rx += 0.06 * Math.cos(a) * k; p.rz += 0.11 * Math.sin(a) * k; p.sz += 0.06 * Math.sin(a) * k; p.hz += 0.24 * Math.sin(a - 0.7) * k; p.hx += 0.20 * Math.cos(a - 0.7) * k; p.fLx += 0.05; p.fRx -= 0.05; p.px += 0.03 * Math.sin(a) * k;
    p.aLx = 0.25 + 0.2 * Math.sin(a); p.aLz = 0; p.eL = 0.3; p.aRx = 0; p.aRz = -0.2; p.eR = 0.2; p.wRx = 0.5; p.netX = 0.35;
    p.lidL = 0.10; p.lidR = 0.42; p.lidTilt = -0.2; p.pupil = 0; p.lookX = Math.cos(c.t * 9); p.lookY = Math.sin(c.t * 9); p.browL = 0.9; p.browR = 0; p.browT = -0.8; p.open = 0.45; p.smile = -0.7 + 0.2 * Math.sin(a); p.smirk = 0.5; p.mouthW = 0.9;
  }),

  // Sinks to a slump, net trailing, tears welling.
  defeat: full(0.35, (p, c) => {
    const s = Math.max(0, wave(c.t, 1.1));
    p.py -= 0.05 + 0.012 * s; p.sx += 0.20; p.cx += 0.26 + 0.03 * s; p.hx += 0.30 + 0.05 * s; p.hz = 0.08; p.aLx = 0.35; p.aLz = -0.55; p.eL = 0.12; p.aRx = 0.30; p.aRz = -0.52; p.eR = 0.10; p.wRx = 0.55; p.netX = 0.30;
    p.fLx -= 0.02; p.fRx += 0.02; p.lidL = p.lidR = 0.30; p.lidTilt = -0.40; p.browT = -1.2; p.browL = p.browR = 0.35; p.pupil = 0.9; p.lookY = -0.3; p.tear = ramp(c.t, 0.4, 1.4); p.open = 0.22 + 0.2 * s; p.smile = -1; p.mouthW = 0.9;
  }),

  respawn: full(0, (p, c) => { const s = pop(c.t, 0.8); p.sq = 0.6 + 0.4 * s; p.py -= 0.12 * (1 - s); p.lidL = p.lidR = 0.05; p.open = 0.3 * (1 - clamp(c.t)); }),
};

/** Cat-only actions never reach the human in play; mapped so an unexpected one still reads sensibly. */
export const HUMAN_FALLBACK: Partial<Record<ActionId, ActionId>> = {
  startled: 'surprised', caught: 'stunned', slip: 'miss', swat: 'catch', scratch: 'catch', push: 'catch', play: 'celebrate', smug: 'aim',
  sit: 'inspect', groom: 'inspect', eat: 'inspect', sleep: 'defeat', hide: 'inspect', meow: 'surprised', transform: 'surprised',
};
