import { CAT_SKIN_IDS, type CatSkinId } from '@shared/types/index.ts';
import type { SfxName } from '../../contracts.ts';
import { midi, type Kit } from './kit.ts';
import { meow, MEOWS } from './meow.ts';

export interface SfxDef {
  seconds: number;
  /** Target loudness of the loudest 100 ms, in LUFS. */
  level: number;
  variants: number;
  build(k: Kit, variant: number): void;
}
const def = (seconds: number, level: number, variants: number, build: SfxDef['build']): SfxDef => ({ seconds, level, variants, build });

type Voice = `meow_${CatSkinId}`;
const meows = Object.fromEntries(CAT_SKIN_IDS.map((skin) => [
  `meow_${skin}`, def(MEOWS[skin].dur + 0.03, skin === 'gray' ? -21 : skin === 'black' || skin === 'persian' ? -19 : -17, 2, (k, i) => meow(k, MEOWS[skin], 0.01, i ? 1.05 : 0.98)),
])) as Record<Voice, SfxDef>;

const brass = (k: Kit, t: number, note: number, d: number, g: number): void => {
  for (const detune of [-5, 5]) k.tone({ t, d, f: midi(note + detune / 100), type: 'sawtooth', g: g * 0.5, a: 0.025, hold: true, lp: 1900, vib: { hz: 5.5, cents: 14 } });
};
const thump = (k: Kit, t: number, from: number, to: number, d: number, g: number): void => k.tone({ t, d, f: [[0, from], [0.3, (from + to) / 2.2], [1, to]], g, a: 0.002 });

const others: Record<Exclude<SfxName, Voice>, SfxDef> = {
  purr: def(1.9, -24, 1, (k) => {
    // Vocal folds snapping open ~25 times a second, on the way in and out of a breath.
    for (let t = 0.02; t < 1.75; t += 1 / (t < 0.9 ? 25 : 22)) {
      const phase = t < 0.9 ? t / 0.9 : (t - 0.9) / 0.85, g = Math.sin(Math.PI * Math.min(1, phase)) * (t < 0.9 ? 0.55 : 0.8) + 0.05;
      k.hiss({ t, d: 0.036, f: k.range(240, 330), q: 1.6, g: g * 1.4, type: 'bandpass', a: 0.003 }); k.tone({ t, d: 0.034, f: 92, g: g * 0.6, type: 'triangle' });
    }
  }),
  paw_step: def(0.09, -31, 3, (k) => { thump(k, 0, k.range(200, 240), 100, 0.05, 0.5); k.hiss({ d: 0.045, f: k.range(900, 1400), q: 0.7, g: 0.35 }); }),
  human_step: def(0.17, -26, 3, (k) => { thump(k, 0, k.range(120, 140), 58, 0.12, 0.8); k.hiss({ d: 0.07, f: k.range(480, 700), q: 0.7, g: 0.4 }); k.hiss({ t: 0.05, d: 0.09, f: 2100, q: 0.8, g: 0.08 }); }),
  jump: def(0.24, -23, 2, (k, i) => { k.tone({ d: 0.19, f: [[0, 270 + i * 25], [0.6, 560], [1, 760 + i * 40]], type: 'triangle', g: 0.4, a: 0.01 }); k.hiss({ d: 0.16, f: [[0, 700], [1, 2400]], g: 0.22, a: 0.02 }); }),
  land: def(0.26, -22, 2, (k) => { thump(k, 0, 170, 62, 0.16, 0.8); k.hiss({ d: 0.18, type: 'lowpass', f: [[0, 1500], [1, 280]], g: 0.4, a: 0.006 }); }),
  eat: def(0.95, -23, 2, (k) => {
    for (let n = 0; n < 5; n++) {
      const t = n * 0.17 + k.range(0, 0.025);
      for (let c = 0; c < 4; c++) k.hiss({ t: t + c * k.range(0.008, 0.017), d: 0.022, f: k.range(1500, 3800), q: 2, g: k.range(0.4, 0.9), a: 0.001 });
      k.tone({ t: t + 0.045, d: 0.08, f: [[0, 300], [0.5, 390], [1, 260]], type: 'triangle', g: 0.18, lp: 900, a: 0.015 });
    }
  }),
  scratch: def(0.72, -21, 2, (k) => {
    for (let n = 0; n < 4; n++) {
      const t = n * 0.165;
      for (let c = 0; c < 15; c++) k.hiss({ t: t + c * 0.0085, d: 0.012, f: 1500 + c * 190 + k.range(-200, 200), q: 1.4, g: 0.25 + Math.sin((c / 15) * Math.PI) * 0.6, a: 0.001 });
      k.hiss({ t, d: 0.13, f: [[0, 900], [1, 2600]], q: 0.8, g: 0.16, a: 0.02 });
    }
  }),
  caught: def(1.35, -14, 1, (k) => {
    k.hiss({ d: 0.09, f: 1400, q: 0.5, g: 0.45, a: 0.002 }); k.bell(0, 880, 0.16, 0.45, [1, 1.52, 2.4]); thump(k, 0.004, 260, 75, 0.2, 0.5);
    k.tone({ t: 0.09, d: 0.5, f: [[0, 720], [0.18, 330], [0.36, 600], [0.54, 280], [0.72, 470], [1, 210]], type: 'triangle', g: 0.5, a: 0.01 });
    [88, 91, 95, 91, 88, 95].forEach((n, i) => k.bell(0.5 + i * 0.1, midi(n), 0.28, 0.2));
  }),
  transform: def(1.35, -15, 1, (k) => {
    k.hiss({ d: 0.32, type: 'lowpass', f: [[0, 4200], [0.4, 1200], [1, 300]], g: 0.9, a: 0.003 }); thump(k, 0, 210, 70, 0.2, 0.6);
    k.hiss({ t: 0.05, d: 0.75, f: [[0, 700], [0.6, 4800], [1, 7500]], q: 1.4, g: 0.24, a: 0.25 });
    [72, 76, 79, 81, 84, 88, 91, 96].forEach((n, i) => { k.bell(0.05 + i * 0.058, midi(n), 0.5 + i * 0.03, 0.26); if (i % 2) k.bell(0.09 + i * 0.058, midi(n + 12), 0.4, 0.09); });
    k.tone({ t: 0.03, d: 0.5, f: [[0, 260], [1, 1050]], g: 0.18, a: 0.06, vib: { hz: 11, cents: 60 } });
  }),
  mischief_ok: def(0.55, -19, 1, (k) => { ([[0, 76], [0.075, 80], [0.15, 83], [0.24, 88]] as const).forEach(([t, n], i) => { k.bell(t, midi(n), 0.26, 0.5, [1, 4]); if (i === 3) k.bell(t + 0.02, midi(n + 7), 0.28, 0.2); }); }),
  catch_ok: def(0.8, -16, 1, (k) => {
    k.hiss({ d: 0.17, f: [[0, 600], [0.6, 2800], [1, 900]], q: 1.1, g: 0.6, a: 0.04 }); thump(k, 0.12, 190, 70, 0.14, 0.8);
    brass(k, 0.17, 67, 0.12, 0.42); brass(k, 0.3, 72, 0.4, 0.46); brass(k, 0.3, 76, 0.4, 0.36); k.bell(0.3, midi(96), 0.4, 0.16);
  }),
  catch_miss: def(0.85, -19, 1, (k) => {
    k.hiss({ d: 0.2, f: [[0, 500], [0.5, 2600], [1, 700]], q: 1.2, g: 0.6, a: 0.05 });
    k.tone({ t: 0.22, d: 0.5, f: [[0, 392], [0.35, 372], [1, 215]], type: 'sawtooth', g: 0.3, a: 0.03, hold: true, lp: 1100, vib: { hz: 6.5, cents: 45 } });
  }),
  clue: def(1.1, -18, 1, (k) => { ([[0, 81, 0.5], [0.11, 88, 0.45], [0.4, 88, 0.14], [0.68, 88, 0.05]] as const).forEach(([t, n, g]) => k.bell(t, midi(n), 0.42, g, [1, 2, 3.9])); k.hiss({ d: 0.3, f: [[0, 2000], [1, 6000]], q: 2, g: 0.07, a: 0.05 }); }),
  surprised: def(0.5, -17, 1, (k) => {
    // A gasp (breath through open vowels) over a pizzicato sting.
    for (const [f, q, g] of [[950, 5, 0.8], [2300, 6, 0.5], [3600, 6, 0.25]] as const) k.hiss({ d: 0.24, f: [[0, f * 0.8], [1, f * 1.2]], q, g, a: 0.05 });
    for (const n of [74, 80, 85]) k.tone({ t: 0.03, d: 0.32, f: midi(n), type: 'triangle', g: 0.22, a: 0.003 });
    k.tone({ t: 0.03, d: 0.18, f: [[0, 620], [1, 1240]], g: 0.22, a: 0.02 });
  }),
  victory: def(2.7, -14, 1, (k) => {
    ([[0, [67, 72]], [0.16, [67, 72]], [0.32, [67, 72, 76]], [0.56, [69, 72, 77]], [0.88, [71, 74, 79]], [1.2, [72, 76, 79, 84]]] as const).forEach(([t, notes], i) => {
      for (const n of notes) brass(k, t, n, i === 5 ? 1.2 : i > 2 ? 0.28 : 0.13, 0.26);
      thump(k, t, 150, 62, 0.22, 0.45);
    });
    [84, 88, 91, 96, 100, 103].forEach((n, i) => k.bell(1.22 + i * 0.075, midi(n), 0.7, 0.15));
    k.hiss({ t: 1.2, d: 1.1, type: 'highpass', f: 5200, g: 0.16, a: 0.002 });
  }),
  defeat: def(2.2, -17, 1, (k) => {
    [62, 61, 60].forEach((n, i) => brass(k, i * 0.36, n, 0.3, 0.5));
    k.tone({ t: 1.08, d: 0.95, f: [[0, midi(59)], [0.5, midi(58.7)], [1, midi(55)]], type: 'sawtooth', g: 0.5, a: 0.03, hold: true, lp: 1100, vib: { hz: 5, cents: 55 } });
    thump(k, 1.98, 120, 50, 0.18, 0.7);
  }),
  glass: def(1.15, -16, 2, (k) => {
    k.hiss({ d: 0.07, type: 'highpass', f: 1800, g: 0.7, a: 0.001 }); thump(k, 0, 420, 130, 0.07, 0.4);
    for (let n = 0; n < 20; n++) { const t = n < 6 ? k.range(0, 0.04) : 0.05 + k.rnd() ** 1.6 * 0.75; k.bell(t, k.range(1700, 5600), k.range(0.07, 0.3), k.range(0.12, 0.4) * (1 - t * 0.7), [1, 1.47, 2.09]); }
  }),
  thud: def(0.55, -18, 2, (k) => {
    thump(k, 0, 175, 46, 0.3, 1); k.hiss({ d: 0.14, type: 'lowpass', f: [[0, 1800], [1, 220]], g: 0.6, a: 0.002 });
    for (const t of [0.17, 0.26, 0.32]) { thump(k, t + k.range(0, 0.02), 210, 95, 0.07, 0.28); k.hiss({ t, d: 0.04, f: 900, g: 0.16, a: 0.001 }); }
  }),
  rustle: def(0.62, -23, 2, (k) => { for (let n = 0; n < 26; n++) k.hiss({ t: k.rnd() * 0.5, d: k.range(0.015, 0.06), f: k.range(1800, 6500), q: 1.2, g: k.range(0.15, 0.6), a: 0.004 }); k.hiss({ d: 0.5, f: [[0, 1600], [0.5, 3200], [1, 1800]], q: 0.6, g: 0.12, a: 0.12 }); }),
  toy: def(0.75, -18, 2, (k, i) => {
    // Rubber squeaker: a reed that chokes as the air runs out, twice.
    ([[0, 0.17], [0.24, 0.24]] as const).forEach(([t, d], n) => {
      const f = [[0, 820 + i * 60], [0.35, 1480 + n * 130], [1, 960]] as const;
      k.tone({ t, d, f, type: 'square', g: 0.2, a: 0.012, lp: 4200, vib: { hz: 34, cents: 70 } }); k.hiss({ t, d, f: [[0, 1800], [1, 3000]], q: 2, g: 0.12, a: 0.02 });
    });
    k.bell(0.42, midi(91), 0.3, 0.16);
  }),
  machine: def(1.9, -21, 1, (k) => {
    for (const [f, g] of [[98, 0.4], [196, 0.18], [294, 0.1]] as const) k.tone({ d: 1.75, f, type: 'triangle', g, a: 0.12, hold: true, vib: { hz: 9, cents: 18 } });
    k.hiss({ t: 0.15, d: 1.5, f: [[0, 2600], [0.3, 4300], [0.8, 3700], [1, 2000]], q: 0.7, g: 0.4, a: 0.2, hold: true });
    for (let n = 0; n < 12; n++) { const f = k.range(320, 720); k.tone({ t: 0.35 + n * 0.1 + k.range(0, 0.05), d: 0.07, f: [[0, f], [1, f * 1.7]], g: 0.2, a: 0.008 }); }
    k.bell(1.62, midi(93), 0.26, 0.2);
  }),
  tv: def(1, -20, 1, (k) => {
    k.tone({ d: 0.09, f: [[0, 1800], [1, 240]], type: 'square', g: 0.2, lp: 3000 }); k.hiss({ t: 0.04, d: 0.34, f: 3200, q: 0.4, g: 0.36, hold: true });
    [79, 84, 83, 88].forEach((n, i) => k.tone({ t: 0.42 + i * 0.1, d: 0.13, f: midi(n), type: 'square', g: 0.17, lp: 2600, a: 0.004 }));
  }),
  ui_click: def(0.08, -25, 1, (k) => { k.tone({ d: 0.05, f: [[0, 1250], [1, 760]], g: 0.6, a: 0.001 }); k.tone({ d: 0.03, f: 2500, g: 0.16, a: 0.001 }); }),
  ui_hover: def(0.06, -33, 1, (k) => k.tone({ d: 0.045, f: [[0, 1500], [1, 1750]], g: 0.4, a: 0.004 })),
  ui_error: def(0.32, -21, 1, (k) => { for (const t of [0, 0.13]) for (const n of [57, 58.2]) k.tone({ t, d: 0.11, f: midi(n), type: 'square', g: 0.25, a: 0.006, hold: true, lp: 1500 }); }),
  countdown: def(0.36, -19, 1, (k) => { k.bell(0, midi(81), 0.3, 0.7, [1, 3.95]); k.hiss({ d: 0.02, f: 2200, g: 0.3, a: 0.001 }); }),
  go: def(0.95, -15, 1, (k) => {
    for (const n of [69, 73, 76, 81]) { k.bell(0, midi(n + 12), 0.7, 0.2, [1, 3.95]); brass(k, 0, n, 0.5, 0.2); }
    k.hiss({ d: 0.8, type: 'highpass', f: 5000, g: 0.16, a: 0.002 }); thump(k, 0, 180, 55, 0.25, 0.7);
  }),
  sleep: def(1.7, -28, 1, (k) => {
    k.hiss({ d: 0.8, f: [[0, 380], [0.8, 620], [1, 480]], q: 2.2, g: 0.6, a: 0.45 });
    for (let t = 0.12; t < 0.7; t += 0.042) k.hiss({ t, d: 0.03, f: 330, q: 2, g: 0.4 * Math.sin((t / 0.75) * Math.PI), a: 0.004 });
    k.tone({ t: 0.88, d: 0.7, f: [[0, 1150], [0.4, 900], [1, 620]], g: 0.16, a: 0.12, vib: { hz: 6, cents: 30 } }); k.hiss({ t: 0.86, d: 0.72, f: 1500, q: 1, g: 0.14, a: 0.15 });
  }),
  dash: def(0.55, -18, 1, (k) => {
    k.hiss({ d: 0.46, f: [[0, 500], [0.3, 3400], [1, 700]], q: 1, g: 0.75, a: 0.06 }); k.tone({ d: 0.2, f: [[0, 360], [1, 1500]], type: 'triangle', g: 0.32, a: 0.01 });
    for (let n = 0; n < 5; n++) k.hiss({ t: 0.05 + n * 0.05, d: 0.03, f: 1100, q: 1, g: 0.3 - n * 0.04, a: 0.001 });
  }),
};

export const SFX: Record<SfxName, SfxDef> = { ...meows, ...others };
export const SFX_NAMES = Object.keys(SFX) as SfxName[];
