import { type CatPose, clamp, ease, lerp, pulse, TAU, wave } from './pose.ts';
import type { CatBody, CatMood } from './catMoods.ts';

export interface CatCtx {
  /** Seconds in the current state. */
  t: number;
  /** Free-running clock with a per-view offset: breathing and tail sway. */
  clock: number;
  speed: number; vy: number;
  /** Gait phase in cycles. */
  phase: number;
  body: CatBody; mood: CatMood;
  /** Personality idle progress in seconds, or -1. */
  quirk: number;
}

/** Distance covered per gait cycle, so planted paws travel exactly backwards at ground speed. */
export function strideLength(speed: number): number {
  if (speed < 1.2) return lerp(0.17, 0.25, clamp(speed / 1.2));
  if (speed < 2.4) return lerp(0.25, 0.42, (speed - 1.2) / 1.2);
  return lerp(0.42, 0.98, clamp((speed - 2.4) / 2.6));
}

const FEET = ['hL', 'fL', 'hR', 'fR'] as const;
// Walk is a diagonal trot-walk, gallop gathers hind then front.
const WALK = { hL: 0, fL: 0.42, hR: 0.5, fR: 0.92 } as const;
const GALLOP = { hL: 0, hR: 0.1, fL: 0.46, fR: 0.58 } as const;

export function applyMood(p: CatPose, m: CatMood): void {
  p.lidL = p.lidR = m.lid; p.lidLow = m.lidLow; p.lidTilt = m.tilt; p.pupil = m.pupil; p.smile = m.smile; p.smirk = m.smirk; p.open = m.open;
  p.hx = m.head; p.earOut = m.earOut; p.tx = m.tail; p.tcx = m.curl;
}

export function breathe(p: CatPose, c: CatCtx, amount = 1): void {
  const b = wave(c.clock, 0.45);
  p.belly += 0.022 * b * amount; p.cx -= 0.012 * b * amount; p.hx += 0.012 * b * amount; p.hpy += 0.0025 * b * amount;
  p.ty += 0.20 * wave(c.clock, 0.23); p.tcy += 0.11 * wave(c.clock, 0.23, -0.12);
}

export function idle(p: CatPose, c: CatCtx): void {
  breathe(p, c);
  p.hy += 0.05 * wave(c.clock, 0.11); p.rz += 0.012 * wave(c.clock, 0.19);
  if (c.quirk >= 0) {
    const d = c.mood.dur;
    c.mood.idle(p, pulse(c.quirk, 0, 0.35, d - 0.35, d), c.quirk, c.body);
  }
}

/** Planted for `duty` of the cycle, then swings forward along an arc. */
function step(ph: number, duty: number): { z: number; y: number; roll: number } {
  const x = ph - Math.floor(ph);
  if (x < duty) return { z: 0.5 - x / duty, y: 0, roll: 0 };
  const u = (x - duty) / (1 - duty);
  return { z: -0.5 + ease(u), y: Math.sin(u * Math.PI), roll: Math.cos(u * Math.PI) };
}

export function move(p: CatPose, c: CatCtx): void {
  const v = c.speed;
  const run = clamp((v - 2.2) / 1.6), amp = clamp(v / 0.6);
  const duty = lerp(0.60, 0.30, run);
  const travel = strideLength(v) * duty * amp;
  const b = c.mood.bounce, ph = c.phase;
  for (const f of FEET) {
    const off = lerp(WALK[f], GALLOP[f], run);
    const s = step(ph + off, duty);
    p[`${f}z`] += s.z * travel + (f[0] === 'f' ? 0.012 : -0.004) * run;
    p[`${f}y`] += s.y * lerp(0.038, 0.062, run) * amp * lerp(b, 1, 0.5);
    p[`${f}p`] += (s.y > 0 ? s.roll * 0.65 + 0.2 : 0) * amp;
  }
  const two = Math.sin(ph * TAU * 2), one = Math.sin(ph * TAU);
  // Trot: two small bounces per cycle with hip sway. Gallop: one big rocking wave.
  const g = Math.sin((ph + 0.02) * TAU);
  const w = (1 - run) * amp;
  p.py += (0.008 * two * b - 0.004) * w + run * (0.034 * Math.sin((ph - 0.12) * TAU) + 0.012);
  p.rz += 0.055 * one * w * b; p.ry += 0.05 * one * w; p.hy -= 0.05 * one * w; p.hz -= 0.055 * one * w * b;
  p.rx += -0.17 * g * run + 0.02 * w; p.cx += 0.26 * Math.sin((ph + 0.30) * TAU) * run; p.hx += -0.13 * Math.sin((ph + 0.2) * TAU) * run - 0.03 * run;
  p.hpy += 0.006 * Math.sin(ph * TAU * 2 - 0.9) * w * b; p.sq += 0.05 * Math.sin((ph + 0.1) * TAU) * run;
  p.hpz += 0.018 * run;
  p.earL += 0.55 * run + 0.06 * two * w; p.earR += 0.55 * run + 0.06 * two * w;
  p.tx += lerp(0.14, -0.40 - p.tx * 0.6, run) + 0.05 * two * w; p.tcx = lerp(p.tcx, 0.03, run); p.tcx += 0.10 * Math.sin((ph - 0.2) * TAU) * run;
  p.ty += 0.20 * one * w; p.tcy += 0.10 * Math.sin((ph - 0.15) * TAU) * w;
  p.lidL = lerp(p.lidL, 0.04, run); p.lidR = lerp(p.lidR, 0.04, run); p.pupil += 0.12 * run;
}

export function sneak(p: CatPose, c: CatCtx): void {
  const amp = clamp(c.speed / 0.4), ph = c.phase, down = c.body.hipsY - c.body.radius;
  p.py -= down * 0.62; p.hpy -= 0.045; p.hpz += 0.03; p.hx += 0.02; p.rx += 0.07;
  for (const f of FEET) {
    const s = step(ph + { hL: 0, fL: 0.25, hR: 0.5, fR: 0.75 }[f], 0.68);
    const front = f[0] === 'f';
    p[`${f}z`] += s.z * strideLength(c.speed) * 0.68 * amp + (front ? 0.02 : -0.01);
    p[`${f}y`] += s.y * 0.05 * amp;
    p[`${f}p`] += (s.y > 0 ? s.roll * 0.5 + 0.35 : 0) * amp;
    p[`${f}x`] += f[1] === 'L' ? 0.014 : -0.014;
  }
  // Shoulder blades roll while the head stays level: the stalking read.
  const one = Math.sin(ph * TAU);
  p.cz += 0.12 * one * amp; p.hz -= 0.12 * one * amp; p.rz -= 0.07 * one * amp; p.py += 0.005 * Math.sin(ph * TAU * 2) * amp;
  p.earL += 0.30; p.earR += 0.30; p.lidLow += 0.18; p.lidL += 0.08; p.lidR += 0.08;
  p.tx = -0.72; p.tcx = 0.06; p.tcy += 0.12 * wave(c.clock, 0.6); p.lookX += 0.7 * wave(c.clock, 0.21);
  p.belly += 0.012 * wave(c.clock, 0.45);
}

export function jump(p: CatPose, c: CatCtx): void {
  const k = clamp(c.vy / 6);
  p.sq += 0.16 * k; p.rx -= 0.38 * k + 0.05; p.hx += 0.15 * k; p.cx -= 0.08;
  for (const f of ['fL', 'fR'] as const) { p[`${f}s`] = 1; p[`${f}z`] += 0.055; p[`${f}y`] += 0.045; p[`${f}p`] -= 0.5; }
  for (const f of ['hL', 'hR'] as const) { p[`${f}s`] = 1; p[`${f}z`] -= 0.05 * k; p[`${f}y`] += 0.05 * (1 - k); p[`${f}p`] += 0.9 * k; }
  p.earL += 0.5; p.earR += 0.5; p.tx -= 0.55; p.tcx = 0.02; p.lidL = p.lidR = 0; p.pupil += 0.3; p.lookY += 0.4; p.open += 0.15;
}

export function fall(p: CatPose, c: CatCtx): void {
  const k = clamp(-c.vy / 6);
  p.rx += 0.16 * k; p.hx -= 0.22 * k; p.sq += 0.06 * k;
  for (const [f, x] of [['fL', 1], ['fR', -1], ['hL', 1], ['hR', -1]] as const) {
    const front = f[0] === 'f';
    p[`${f}s`] = 1; p[`${f}x`] += 0.032 * x * k; p[`${f}y`] += front ? 0.03 : 0.05; p[`${f}z`] += front ? 0.05 : -0.035;
    p[`${f}p`] += front ? -0.5 : 0.5;
    p[`${f}y`] += 0.012 * wave(c.t, 4, front ? 0 : 0.4) * k;
  }
  p.earL -= 0.35 * k; p.earR -= 0.35 * k; p.earOut += 0.2 * k; p.tx += 0.75 * k; p.tcx += 0.10; p.tcy += 0.2 * wave(c.t, 3) * k;
  p.lidL = p.lidR = 0; p.pupil += 0.35; p.lookY -= 0.5; p.open += 0.2; p.puff += 0.25 * k;
}

export function land(p: CatPose, c: CatCtx): void {
  const k = Math.exp(-c.t * 11) * Math.cos(c.t * 20);
  p.sq -= 0.26 * k; p.py -= 0.035 * k; p.hpy -= 0.035 * k; p.hx += 0.2 * k; p.lidL += 0.35 * k; p.lidR += 0.35 * k;
  p.earL += 0.5 * k; p.earR += 0.5 * k; p.tx += 0.4 * k;
  for (const [f, x] of [['fL', 1], ['fR', -1], ['hL', 1], ['hR', -1]] as const) p[`${f}x`] += 0.022 * x * k;
}

/** Sudden stop: leans back, front paws braced, bum catches up with the head. */
export function skid(p: CatPose, c: CatCtx): void {
  const k = 1 - ease(c.t / 0.42), w = Math.sin(c.t * 26) * k;
  p.rx -= 0.30 * k; p.pz -= 0.035 * k; p.py -= 0.03 * k; p.hx += 0.35 * k; p.hpz += 0.02 * k;
  p.fLz += 0.075 * k; p.fRz += 0.075 * k; p.fLp -= 0.45 * k; p.fRp -= 0.45 * k; p.fLx += 0.02 * k; p.fRx -= 0.02 * k;
  p.hLz += 0.05 * k; p.hRz += 0.05 * k; p.sq -= 0.10 * w;
  p.lidL = p.lidR = 0; p.pupil -= 0.35 * k; p.open += 0.35 * k; p.smile -= 0.5 * k; p.earL -= 0.4 * k; p.earR -= 0.4 * k; p.tx += 0.5 * k; p.puff += 0.4 * k;
}
