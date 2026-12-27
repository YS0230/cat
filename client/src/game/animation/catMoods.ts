import type { CatSkinId } from '@shared/types/index.ts';
import { type CatPose, ease, pulse, wave } from './pose.ts';

/** Resting expression, carriage and one signature idle per coat. Keyed by skin only, never by who plays it. */
export interface CatMood {
  lid: number; lidLow: number; tilt: number; pupil: number; smile: number; smirk: number; open: number;
  /** Head pitch, ear splay, tail base pitch and curl. */
  head: number; earOut: number; tail: number; curl: number;
  /** Gait bounce multiplier. */
  bounce: number;
  /** Signature idle: fires every `every` seconds and lasts `dur`. */
  every: number; dur: number;
  idle(p: CatPose, k: number, t: number, body: CatBody): void;
}

/** Proportions animations need, measured from the rig. */
export interface CatBody {
  hipsY: number; radius: number;
  /** Elevation of the tail at rest, in radians. */
  tailUp: number;
}

/** Blend weight that eases a one-shot in and out. */
export const gate = (t: number, dur: number, edge = 0.35): number => pulse(t, 0, edge, dur - edge, dur);

const mood = (m: Partial<CatMood> & Pick<CatMood, 'every' | 'dur' | 'idle'>): CatMood => ({
  lid: 0.08, lidLow: 0, tilt: 0, pupil: 0.55, smile: 0.25, smirk: 0, open: 0, head: 0, earOut: 0, tail: 0.05, curl: 0.12, bounce: 1, ...m,
});

export const CAT_MOODS: Record<CatSkinId, CatMood> = {
  // Smells food, licks its chops and jiggles its belly.
  orange: mood({
    smile: 0.75, pupil: 0.8, lid: 0.04, lidLow: 0.18, bounce: 1.15, every: 9.1, dur: 3,
    idle(p, k, t) {
      const lick = Math.max(0, wave(t, 1.6)) * k;
      p.hx -= 0.28 * k; p.hy += 0.35 * k * wave(t, 0.45); p.hz += 0.12 * k * wave(t, 0.9);
      p.open += lick * 0.55; p.smile += 0.5 * k; p.pupil += 0.3 * k; p.lidLow += 0.25 * k;
      p.belly += 0.09 * k * wave(t, 3.2); p.py += 0.008 * k * Math.abs(wave(t, 1.6));
    },
  }),
  // Turns its nose up at you.
  white: mood({
    lid: 0.14, tilt: 0.05, smile: 0.2, smirk: 0.15, pupil: 0.4, head: -0.10, tail: 0.35, curl: 0.10, bounce: 0.8, every: 10.3, dur: 3.2,
    idle(p, k, t) {
      p.hy += 0.75 * k; p.hx -= 0.30 * k; p.hz -= 0.10 * k;
      p.lidL += 0.7 * k; p.lidR += 0.7 * k; p.smile -= 0.3 * k;
      p.ty += 0.5 * k * wave(t, 0.8); p.tcy += 0.15 * k * wave(t, 0.8, -0.15);
    },
  }),
  // Sinks into the shadows and scans the room.
  black: mood({
    lid: 0.14, tilt: 0.12, pupil: 0.25, smile: 0.1, tail: -0.35, curl: 0.22, bounce: 0.75, every: 8.7, dur: 3.2,
    idle(p, k, t) {
      p.py -= 0.045 * k; p.hpy -= 0.03 * k; p.hx += 0.10 * k;
      p.hy += 0.55 * k * wave(t, 0.32); p.lookX += 0.9 * k * wave(t, 0.32, 0.06);
      p.lidL += 0.18 * k; p.lidR += 0.18 * k; p.lidLow += 0.25 * k; p.tcy += 0.22 * k * wave(t, 0.5);
    },
  }),
  // Tilts its head at something fascinating.
  calico: mood({
    lid: 0, pupil: 0.75, smile: 0.4, open: 0, tail: 0.25, curl: 0.05, bounce: 1.25, every: 7.9, dur: 2.8,
    idle(p, k, t) {
      const s = Math.tanh(wave(t, 0.5) * 4);
      p.hz += 0.42 * k * s; p.hy += 0.14 * k * s; p.pupil += 0.3 * k;
      p.earL -= 0.25 * k; p.earR -= 0.25 * k; p.hpz += 0.012 * k; p.tx += 0.25 * k * wave(t, 2.4);
      p.fLy += 0.05 * k * Math.max(0, s); p.fLz += 0.02 * k * Math.max(0, s);
    },
  }),
  // Bum-wiggle before an imaginary pounce.
  tabby: mood({
    lid: 0.05, tilt: 0.06, pupil: 0.45, smile: 0.35, smirk: 0.3, tail: -0.1, curl: 0.2, bounce: 1.1, every: 8.3, dur: 2.6,
    idle(p, k, t) {
      p.rx += 0.30 * k; p.py += 0.004 * k; p.hpy -= 0.03 * k; p.hx -= 0.18 * k;
      p.px += 0.016 * k * wave(t, 3.2); p.ry += 0.13 * k * wave(t, 3.2); p.hy -= 0.13 * k * wave(t, 3.2);
      p.pupil += 0.55 * k; p.tx += 0.3 * k; p.tcy += 0.28 * k * wave(t, 1.6); p.fLz += 0.03 * k; p.fRz += 0.03 * k;
    },
  }),
  // An enormous yawn that nearly tips it over.
  ragdoll: mood({
    lid: 0.17, tilt: -0.12, pupil: 0.7, smile: 0.35, tail: -0.25, curl: 0.12, earOut: 0.12, bounce: 0.75, every: 11.1, dur: 3.6,
    idle(p, k, t) {
      const y = pulse(t, 0.4, 1.4, 2.1, 2.8);
      p.open += 1.05 * y; p.hx -= 0.40 * y; p.lidL += 0.7 * y; p.lidR += 0.7 * y; p.lidLow += 0.3 * y;
      p.earL += 0.6 * y; p.earR += 0.6 * y; p.py -= 0.03 * k; p.rz += 0.09 * k * wave(t, 0.28); p.hz += 0.18 * k * wave(t, 0.28);
    },
  }),
  // Settles its weight with a dignified plop and a slow blink.
  british: mood({
    lid: 0.07, pupil: 0.6, smile: 0.2, tail: -0.3, curl: 0.05, bounce: 0.7, every: 9.7, dur: 3,
    idle(p, k, t, b) {
      const d = pulse(t, 0.1, 0.35, 2.3, 2.8);
      p.py -= (b.hipsY - b.radius) * 0.75 * d; p.sq -= 0.10 * Math.exp(-Math.max(0, t - 0.3) * 5) * Math.sin(Math.max(0, t - 0.3) * 18) * k;
      p.lidL += 0.8 * pulse(t, 0.9, 1.3, 1.8, 2.2); p.lidR += 0.8 * pulse(t, 0.9, 1.3, 1.8, 2.2); p.hx += 0.10 * d;
    },
  }),
  // Checks for witnesses, then flicks a paw.
  tuxedo: mood({
    lid: 0.11, tilt: 0.09, pupil: 0.45, smile: 0.45, smirk: 0.6, tail: 0.1, curl: 0.24, bounce: 1.05, every: 8.9, dur: 2.9,
    idle(p, k, t) {
      const look = Math.tanh(wave(t, 0.62) * 4) * (1 - ease((t - 1.5) / 0.3)) * k;
      const flick = pulse(t, 1.6, 1.8, 2.4, 2.7);
      p.hy += 0.4 * look; p.lookX += look; p.smirk += 0.5 * k; p.lidL += 0.12 * k; p.lidR += 0.12 * k;
      p.fLy += 0.10 * flick; p.fLz += (0.06 + 0.035 * wave(t, 5)) * flick; p.fLp -= 0.6 * flick; p.rz -= 0.05 * flick;
    },
  }),
  // Stretches tall and gives a long speech.
  siamese: mood({
    lid: 0.07, tilt: 0.08, pupil: 0.4, smile: 0.2, smirk: 0.25, tail: 0.2, curl: 0.26, head: -0.05, every: 8.1, dur: 3,
    idle(p, k, t) {
      const talk = Math.max(0, wave(t, 2.6)) * (0.6 + 0.4 * wave(t, 0.7));
      p.hpy += 0.022 * k; p.hx -= 0.18 * k; p.open += 0.6 * k * talk; p.hy += 0.3 * k * wave(t, 0.6); p.hz += 0.14 * k * wave(t, 1.3);
      p.tcx += 0.2 * k * wave(t, 0.7); p.lidL += 0.15 * k; p.lidR += 0.15 * k;
    },
  }),
  // Puffs up, sighs, disapproves.
  persian: mood({
    lid: 0.36, tilt: 0.24, pupil: 0.5, smile: -0.45, head: -0.05, tail: -0.2, curl: 0.1, bounce: 0.6, every: 10.7, dur: 3.2,
    idle(p, k, t) {
      const inhale = pulse(t, 0.2, 1.0, 1.3, 1.6), sigh = pulse(t, 1.4, 1.7, 2.3, 3.0);
      p.belly += 0.14 * inhale; p.puff += 0.6 * inhale; p.hpy += 0.015 * inhale - 0.025 * sigh; p.open += 0.18 * sigh; p.smile -= 0.4 * k;
      p.hy -= 0.5 * k; p.lookX += 0.9 * k; p.lidL += 0.12 * k; p.lidR += 0.12 * k;
    },
  }),
  // Shimmies with its tongue out and one eye wandering.
  cow: mood({
    lid: 0, pupil: 0.3, smile: 0.7, smirk: 0.4, open: 0.22, tail: 0.15, curl: 0.18, earOut: 0.18, bounce: 1.35, every: 7.3, dur: 2.7,
    idle(p, k, t) {
      const s = wave(t, 2.2);
      p.px += 0.018 * k * s; p.rz += 0.12 * k * s; p.hz -= 0.30 * k * s; p.py += 0.012 * k * Math.abs(s);
      p.lidL += 0.42 * k; p.pupil += 0.4 * k * s; p.open += 0.45 * k; p.ty += 0.5 * k * wave(t, 2.2, 0.2);
    },
  }),
  // Freezes, glances about, makes itself small.
  gray: mood({
    lid: 0.05, tilt: -0.05, pupil: 0.7, smile: 0.25, tail: -0.45, curl: 0.12, bounce: 0.85, every: 9.4, dur: 3,
    idle(p, k, t) {
      p.py -= 0.03 * k; p.hpy -= 0.03 * k; p.sq -= 0.05 * k; p.lookX += 1.0 * k * Math.tanh(wave(t, 0.55) * 5);
      p.hy += 0.12 * k * wave(t, 0.55, -0.05); p.lidLow += 0.12 * k; p.tcy += 0.3 * k; p.pupil += 0.25 * k;
    },
  }),
};
