import type { ActionId } from '@shared/types/index.ts';
import { type CatCtx, breathe } from './catLocomotion.ts';
import { type CatPose, clamp, pop, pulse, ramp, wave } from './pose.ts';

export interface CatAction {
  /** 'loco' keeps walking or idling underneath, for things a cat does on the move. */
  base: 'full' | 'loco';
  /** Crossfade in seconds. */
  fade: number;
  run(p: CatPose, c: CatCtx): void;
}

const LEGS = [['fL', 1, true], ['fR', -1, true], ['hL', 1, false], ['hR', -1, false]] as const;
const eyes = (p: CatPose, lid: number, low = p.lidLow): void => { p.lidL = p.lidR = lid; p.lidLow = low; };
const ears = (p: CatPose, back: number, out = 0): void => { p.earL = p.earR = back; p.earOut += out; };

/** Lays the tail on the floor whatever its resting angle; `pitch` is the body pitch to cancel. */
function tailDown(p: CatPose, c: CatCtx, pitch = 0, k = 1): void {
  const drop = -c.body.tailUp - pitch - 0.42;
  p.tx += (drop - p.tx) * k; p.tcx += (0.10 - p.tcx) * k;
}

function sitPose(p: CatPose, c: CatCtx, k = 1): void {
  p.py -= (c.body.hipsY - c.body.radius) * 0.92 * k; p.pz -= 0.012 * k; p.rx -= 0.62 * k; p.cx -= 0.10 * k; p.hx += 0.64 * k; p.hpy -= 0.004 * k; p.hpz += 0.012 * k;
  p.fLz -= 0.050 * k; p.fRz -= 0.050 * k; p.fLx -= 0.010 * k; p.fRx += 0.010 * k;
  p.hLz += 0.055 * k; p.hRz += 0.055 * k; p.hLx += 0.022 * k; p.hRx -= 0.022 * k;
  tailDown(p, c, -0.62 * k, k); p.tcy += 0.62 * k;
}

const full = (fade: number, run: CatAction['run']): CatAction => ({ base: 'full', fade, run });
const loco = (fade: number, run: CatAction['run']): CatAction => ({ base: 'loco', fade, run });

export const CAT_ACTIONS: Partial<Record<ActionId, CatAction>> = {
  sit: full(0.32, (p, c) => {
    sitPose(p, c);
    breathe(p, c);
    p.hy += 0.28 * Math.tanh(wave(c.clock, 0.09) * 3); p.hz += 0.05 * wave(c.clock, 0.07);
    p.tcy += 0.10 * wave(c.clock, 0.4);
  }),

  sleep: full(0.5, (p, c) => {
    const b = 0.5 + 0.5 * wave(c.t, 0.30);
    p.py -= (c.body.hipsY - c.body.radius) * 0.98; p.rz += 0.16; p.cy += 0.24;
    p.hpy -= 0.082; p.hpz += 0.022; p.hx += 0.16; p.hz += 0.16; p.hy += 0.20;
    for (const [f, x, front] of LEGS) { p[`${f}x`] += 0.006 * x; p[`${f}z`] += front ? -0.012 : 0.04; }
    p.belly += 0.15 * b; p.sq += 0.022 * b; p.hpy += 0.006 * b;
    tailDown(p, c); p.ty = -0.55; p.tcy = -0.72;
    eyes(p, 1, 0.1); p.lidTilt *= 0.3; p.smile = 0.5; p.open = 0.10 * ramp(b, 0.7, 1); ears(p, 0.25, 0.1);
    // A dreaming ear twitch.
    p.earL += 0.5 * Math.max(0, wave(c.t, 6)) * pulse(c.t % 4.3, 3.2, 3.3, 3.6, 3.7);
  }),

  eat: full(0.28, (p, c) => {
    const u = c.t % 3.4;
    const up = pulse(u, 1.9, 2.08, 3.0, 3.25), dn = 1 - up;
    const look = Math.tanh(Math.sin((u - 2.0) * 7.2) * 3) * up;
    p.cx += 0.30 * dn; p.hx += 0.52 * dn - 0.12 * up; p.hpy -= 0.075 * dn; p.hpz += 0.035 * dn; p.fLx += 0.012; p.fRx -= 0.012;
    p.hx += 0.09 * wave(c.t, 3.3) * dn; p.open += (0.22 + 0.22 * wave(c.t, 3.3)) * dn; p.smile += 0.4;
    // Caught red-pawed: head snaps up, cheeks full, eyes dart about.
    p.hy += 0.62 * look; p.lookX += 0.9 * look; p.pupil += 0.35 * up; p.open += (0.08 + 0.08 * wave(c.t, 5)) * up;
    eyes(p, 0.45 * dn, 0.25 * dn); ears(p, -0.2 * up + 0.15 * dn);
    p.tx += 0.15 * wave(c.t, 1.6); p.tcy += 0.14 * wave(c.t, 1.1); p.belly += 0.02 * wave(c.t, 3.3);
  }),

  groom: full(0.3, (p, c) => {
    const l = wave(c.t, 1.7), wipe = pulse(c.t % 4.2, 2.2, 2.6, 3.8, 4.2);
    sitPose(p, c);
    p.fLs = 1; p.fLx -= 0.030 - 0.055 * wipe; p.fLy += 0.115 + 0.018 * l * (1 - wipe) + 0.075 * wipe + 0.03 * l * wipe; p.fLz += 0.098; p.fLp = -0.9;
    p.hx += 0.24 + 0.11 * l; p.hy += 0.20 - 0.10 * wipe; p.hz += 0.16 + 0.22 * wipe;
    p.open = 0.38 * Math.max(0, l) * (1 - wipe); eyes(p, 0.72 + 0.2 * wipe, 0.3); p.smile = 0.6; p.earL += 0.5 * wipe;
    p.belly += 0.015 * wave(c.clock, 0.45); p.tcy += 0.08 * wave(c.clock, 0.4);
  }),

  meow: loco(0.1, (p, c) => {
    const k = pulse(c.t % 1.5, 0.02, 0.16, 0.55, 0.85), v = 1 + 0.12 * wave(c.t, 9);
    p.hx -= 0.32 * k; p.hpy += 0.012 * k; p.hpz += 0.012 * k; p.open += 0.95 * k * v; p.smile += 0.35 * k; p.sq += 0.05 * k; p.belly -= 0.05 * k;
    p.lidL += (0.85 - p.lidL) * k; p.lidR += (0.85 - p.lidR) * k; p.lidLow += 0.5 * k; p.earL += 0.25 * k; p.earR += 0.25 * k; p.tx += 0.35 * k;
  }),

  // Reared up, raking both front paws down the upholstery.
  scratch: full(0.16, (p, c) => {
    const a = wave(c.t, 3.4);
    p.rx -= 0.80; p.py += 0.012; p.pz -= 0.01; p.cx -= 0.12; p.hx += 0.52; p.ry += 0.07 * a; p.rz += 0.05 * a;
    p.hLz += 0.012; p.hRz += 0.012; p.hLx += 0.018; p.hRx -= 0.018;
    for (const [f, s] of [['fL', a], ['fR', -a]] as const) { p[`${f}s`] = 1; p[`${f}z`] += 0.085 + 0.010 * s; p[`${f}y`] += 0.075 + 0.045 * s; p[`${f}p`] = -1.0 + 0.4 * s; }
    eyes(p, 0.30, 0.45); p.lidTilt = 0.35; p.smile = 0.9; p.open = 0.45; ears(p, 0.55); p.tx += 0.3 + 0.2 * wave(c.t, 1.7); p.tcy += 0.18 * a; p.puff += 0.15;
  }),

  // Squeezed small with only the eyes busy.
  hide: full(0.18, (p, c) => {
    p.py -= (c.body.hipsY - c.body.radius) * 0.95; p.sq -= 0.10; p.hpy -= 0.070; p.hpz -= 0.012; p.hx += 0.06;
    for (const [f, x, front] of LEGS) { p[`${f}x`] -= 0.012 * x; p[`${f}z`] += front ? -0.02 : 0.04; }
    ears(p, 0.75, 0.15); eyes(p, 0.22, 0.30); p.pupil = 1; p.lookX = Math.tanh(wave(c.t, 0.5) * 4); p.hy += 0.1 * p.lookX;
    tailDown(p, c); p.ty = -0.5; p.tcy = -0.68; p.belly += 0.02 * wave(c.t, 1.4); p.smile = -0.1;
  }),

  // Balloons up, trembles, then pops back with a wobble.
  transform: full(0.05, (p, c) => {
    // The server swaps the coat at 0.9 s, so the balloon peaks there.
    const grow = (0.75 * ramp(c.t, 0, 0.35) + 0.25 * ramp(c.t, 0.35, 0.85)) * (1 - ramp(c.t, 0.92, 1.0));
    const after = c.t > 0.95 ? Math.exp(-(c.t - 0.95) * 8) * Math.sin((c.t - 0.95) * 30) : 0;
    const shake = wave(c.t, 17) * grow;
    p.body = 1 + 0.52 * grow; p.headS = 1 + 0.10 * grow + 0.06 * after; p.py += 0.085 * grow; p.sq += 0.16 * after;
    p.rz += 0.05 * shake; p.px += 0.004 * shake; p.puff += 1.3 * grow; p.hpy += 0.02 * grow;
    for (const [f, x] of LEGS) { p[`${f}s`] = 0.5 * grow; p[`${f}x`] += 0.045 * x * grow; p[`${f}y`] += 0.02 * grow; }
    eyes(p, 0, 0); p.lidTilt = 0; p.pupil = 0.5 - 0.5 * grow; p.open = 0.12 + 0.2 * after; p.mouthW = 1 - 0.45 * grow; p.smile = 0; ears(p, -0.2, 0.55 * grow); p.tS = 1 + 0.6 * grow; p.tx += 0.4 * grow;
  }),

  // Flat on its back, four legs in the air, seeing stars.
  caught: full(0.14, (p, c) => {
    const flop = pop(c.t, 0.8), tw = Math.max(0, 1 - c.t / 2.2);
    p.rz = Math.PI * Math.min(1.06, flop); p.py = c.body.radius * 1.12 - c.body.hipsY + 0.16 * Math.sin(clamp(c.t / 0.32) * Math.PI); p.rx = 0;
    p.hx = 1.05; p.hpy = -0.075; p.hpz = 0.012; p.hz = 0.10 * wave(c.t, 1.1);
    for (const [f, x, front] of LEGS) {
      p[`${f}s`] = 1; p[`${f}x`] += 0.030 * x + 0.008 * wave(c.t, 5, x * 0.2); p[`${f}y`] += 0.012 + (0.006 + 0.012 * tw) * wave(c.t, 6, front ? 0 : 0.5);
      p[`${f}z`] += (front ? 0.022 : -0.022) + 0.014 * wave(c.t, 6, (front ? 0.25 : 0.7) + x * 0.1) * (0.3 + tw); p[`${f}p`] = 0.25;
    }
    eyes(p, 0.10 + 0.06 * wave(c.t, 2), 0.05); p.lidTilt = -0.25; p.pupil = 0; p.lookX = Math.cos(c.t * 8) * 0.9; p.lookY = Math.sin(c.t * 8) * 0.9;
    p.open = 0.65 + 0.12 * wave(c.t, 3); p.smile = -0.6; p.mouthW = 0.9; ears(p, 0.1, 0.45); p.tx = -0.55; p.tcx = -0.05; p.tcy = 0.16 * wave(c.t, 1.3); p.puff = 0.5 * tw; p.belly += 0.03 * wave(c.t, 1.2);
  }),

  // Drops in, squashes, springs up proud.
  respawn: full(0, (p, c) => {
    const s = pop(c.t, 0.75);
    p.sq = 0.35 + 0.65 * s; p.body = 0.55 + 0.45 * Math.min(1.1, s); p.headS = 0.6 + 0.4 * Math.min(1.15, s); p.py += 0.05 * pulse(c.t, 0.05, 0.2, 0.25, 0.4);
    p.hx -= 0.18; eyes(p, 0.05); p.pupil += 0.3; p.smile = 0.8; p.open = 0.25 * pulse(c.t, 0.1, 0.25, 0.9, 1.2); p.tx += 0.4; p.puff += 0.5 * (1 - clamp(c.t));
  }),

  // Upright happy dance.
  victory: full(0.2, (p, c) => {
    const s = wave(c.t, 1.35), h = Math.abs(s), a = wave(c.t, 2.7);
    p.rx -= 1.02; p.py += 0.022 + 0.060 * h; p.pz += 0.030; p.hx += 0.86; p.hz += 0.24 * s; p.rz += 0.17 * s; p.sq += 0.12 * (h - 0.5);
    for (const [f, x] of [['hL', 1], ['hR', -1]] as const) { p[`${f}y`] += 0.055 * h; p[`${f}z`] += 0.075; p[`${f}x`] += 0.014 * x; }
    for (const [f, x] of [['fL', 1], ['fR', -1]] as const) { p[`${f}s`] = 1; p[`${f}x`] += 0.055 * x; p[`${f}y`] += 0.065 + 0.030 * a * x; p[`${f}z`] += 0.080; p[`${f}p`] = -0.8; }
    eyes(p, 0.62, 1.05); p.lidTilt = 0; p.smile = 1; p.open = 0.6; p.tx += 0.25; p.tcy += 0.35 * s; ears(p, -0.15);
  }),

  defeat: full(0.35, (p, c) => {
    const sob = Math.max(0, wave(c.t, 1.4));
    sitPose(p, c, 0.9);
    p.hx += 0.34 + 0.05 * sob; p.hpy -= 0.020 + 0.006 * sob; p.cx += 0.18; p.hz = 0.08; ears(p, 0.8, 0.45);
    eyes(p, 0.34, 0); p.lidTilt = -0.45; p.pupil = 0.95; p.lookY = -0.5; p.tear = ramp(c.t, 0.4, 1.4); p.smile = -0.9; p.open = 0.10 * sob; p.tcy *= 0.4;
  }),

  // On its elbows, batting at something invisible, then a tiny pounce.
  play: full(0.25, (p, c) => {
    const u = c.t % 2.8, wig = pulse(u, 1.3, 1.5, 1.9, 2.0), hop = pulse(u, 1.95, 2.1, 2.2, 2.4), bat = 1 - Math.max(wig, hop);
    const a = wave(c.t, 2.1);
    p.rx += 0.30 * (1 - hop); p.py += 0.075 * hop - 0.012; p.pz += 0.03 * hop; p.hx -= 0.14 - 0.3 * hop; p.hpy -= 0.025;
    p.fLz += 0.045; p.fRz += 0.045;
    p.fLy += 0.065 * Math.max(0, a) * bat + 0.07 * hop; p.fRy += 0.065 * Math.max(0, -a) * bat + 0.07 * hop; p.fLx -= 0.03 * Math.max(0, a) * bat; p.fRx += 0.03 * Math.max(0, -a) * bat;
    p.hLy += 0.04 * hop; p.hRy += 0.04 * hop;
    p.ry += 0.14 * wave(c.t, 3.4) * wig; p.px += 0.014 * wave(c.t, 3.4) * wig; p.hy += 0.16 * a * bat; p.hz += 0.14 * a * bat;
    eyes(p, 0, 0.12); p.pupil = 1; p.lookY = -0.3; p.smile = 0.8; p.open = 0.3 * hop + 0.12; ears(p, -0.25); p.tx += 0.35; p.tcy += 0.25 * wave(c.t, 1.5);
  }),

  // Halloween cat: straight up, arched, every hair on end.
  startled: full(0.05, (p, c) => {
    const hop = Math.sin(clamp(c.t / 0.34) * Math.PI), k = 1 - 0.45 * ramp(c.t, 0.9, 1.8), tr = wave(c.t, 15) * 0.5 * k;
    p.py += 0.14 * hop + 0.035 * k; p.sq += 0.16 * hop; p.rx += 0.20 * k; p.cx -= 0.42 * k; p.hx += 0.18 * k; p.hpz -= 0.02 * k; p.px += 0.0025 * tr;
    for (const [f, x, front] of LEGS) { p[`${f}y`] += 0.13 * hop; p[`${f}x`] += (0.016 + 0.03 * hop) * x; p[`${f}z`] += (front ? -0.028 : 0.032) * k; p[`${f}p`] += 0.35 * k; }
    eyes(p, 0, 0); p.lidTilt = 0; p.pupil = 0; p.open = 0.75 * k; p.smile = -0.5; p.mouthW = 0.8; ears(p, 0.85 * k, 0.25); p.puff = 1.6 * k; p.tS = 1 + 0.55 * k; p.tx = 0.60; p.tcx = 0.03; p.tcy = 0.05 * tr;
  }),

  // One fast, deniable paw.
  swat: full(0.07, (p, c) => {
    const u = c.t % 0.9, wind = pulse(u, 0, 0.12, 0.14, 0.22), hit = pulse(u, 0.14, 0.22, 0.34, 0.6);
    p.fRs = Math.max(wind, hit); p.fRy += 0.095 * wind + 0.075 * hit; p.fRx += -0.05 * wind + 0.075 * hit; p.fRz += 0.01 * wind + 0.115 * hit; p.fRp = -1.1 * hit;
    p.ry += -0.16 * wind + 0.30 * hit; p.rx -= 0.13 * hit; p.rz += 0.09 * (wind + hit); p.hy -= 0.12 * hit; p.pz += 0.015 * hit;
    eyes(p, 0.22, 0.15); p.lidTilt = 0.3; p.pupil = 0.85; p.smile = 0.6; p.smirk = 0.7; ears(p, 0.25); p.tcy += 0.25 * wave(c.t, 2);
  }),

  // Slowly pushes it off the edge while holding eye contact.
  push: full(0.2, (p, c) => {
    const k = ramp(c.t, 0.1, 0.9), n = wave(c.t, 2.2) * 0.5 + 0.5;
    p.fLs = 1; p.fLy += 0.075; p.fLz += 0.055 + 0.065 * k + 0.012 * n; p.fLx -= 0.02; p.fLp = -1.2; p.rz -= 0.07; p.pz += 0.02 * k; p.rx -= 0.10;
    p.hy -= 0.55 * ramp(c.t, 0.15, 0.4); p.hz -= 0.14; p.lookX = 0.7; eyes(p, 0.42, 0.30); p.lidTilt = 0.1; p.smile = 0.7; p.smirk = 1; p.tcy += 0.28 * wave(c.t, 0.9); p.tx += 0.2;
  }),

  // Cartoon running on the spot on a polished table, then the splits.
  slip: full(0.08, (p, c) => {
    const flop = ramp(c.t, 0.55, 0.72), run = 1 - flop, ph = c.t * 4.6;
    for (const [f, x, front] of LEGS) {
      const o = ph + (front ? 0.5 : 0) + (x > 0 ? 0 : 0.5);
      p[`${f}z`] += 0.085 * wave(o, 1) * run + (front ? 0.075 : -0.060) * flop; p[`${f}y`] += 0.045 * Math.max(0, wave(o, 1, 0.25)) * run;
      p[`${f}x`] += (0.012 * run + 0.080 * flop) * x; p[`${f}p`] = 0.5 * wave(o, 1) * run - (front ? 0.3 : -0.5) * flop;
    }
    p.py += -0.01 * run - (c.body.hipsY - c.body.radius) * 0.95 * flop; p.sq -= 0.24 * flop * Math.exp(-Math.max(0, c.t - 0.7) * 7) * Math.cos((c.t - 0.7) * 24);
    p.rz += 0.16 * wave(c.t, 2.3) * run; p.ry += 0.20 * wave(c.t, 1.7) * run; p.hpy -= 0.055 * flop; p.hx += -0.15 * run + 0.05 * flop;
    eyes(p, 0.08 * flop, 0); p.lidTilt = -0.3; p.pupil = 0.1 + 0.4 * flop; p.open = 0.8 * run + 0.15; p.smile = -0.6; ears(p, 0.35, 0.35); p.tx += 0.5 * run - 0.2; p.tcy += 0.35 * wave(c.t, 3) * run; p.puff += 0.7 * run;
  }),

  smug: loco(0.2, (p, c) => {
    p.hx -= 0.20; p.hz += 0.13; p.hy += 0.14 * wave(c.t, 0.35); p.hpy += 0.006 * Math.abs(wave(c.t, 1.4));
    eyes(p, 0.50, 0.42); p.lidTilt = 0.10; p.lookX = 0.5 * wave(c.t, 0.35); p.pupil = 0.5; p.smile = 1; p.smirk = 1; p.open = 0.04; p.earOut += 0.1; p.tx += 0.3; p.tcy += 0.24 * wave(c.t, 0.8);
  }),
};

/** Human-only actions never reach a cat in play; mapped so an unexpected one still reads sensibly. */
export const CAT_FALLBACK: Partial<Record<ActionId, ActionId>> = {
  catch: 'swat', miss: 'slip', inspect: 'eat', surprised: 'startled', celebrate: 'victory', aim: 'smug', stunned: 'caught',
};

