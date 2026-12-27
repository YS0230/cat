import { midi, type Kit } from '../synth/kit.ts';
import type { DrumName } from './songs.ts';

/** (kit, start time, MIDI note, seconds, level, destination) */
type Play = (k: Kit, t: number, note: number, d: number, g: number, out: AudioNode) => void;

export const INSTRUMENTS = {
  marimba: (k, t, n, _d, g, out) => { const f = midi(n); k.tone({ t, d: 0.5, f, g, a: 0.002, out }); k.tone({ t, d: 0.12, f: f * 3.95, g: g * 0.35, a: 0.001, out }); k.hiss({ t, d: 0.018, f: 1800, g: g * 0.2, a: 0.001, out }); },
  glock: (k, t, n, _d, g, out) => k.bell(t, midi(n), 0.95, g, [1, 2.76, 5.4], out),
  pizz: (k, t, n, _d, g, out) => { const f = midi(n); k.tone({ t, d: 0.3, f, type: 'triangle', g, a: 0.003, out }); k.tone({ t, d: 0.13, f, type: 'sawtooth', g: g * 0.35, a: 0.002, lp: 2600, out }); k.hiss({ t, d: 0.014, f: 1300, g: g * 0.3, a: 0.001, out }); },
  uke: (k, t, n, _d, g, out) => { const f = midi(n); k.tone({ t, d: 0.36, f, type: 'triangle', g, a: 0.002, out }); k.tone({ t, d: 0.16, f: f * 2.003, g: g * 0.5, a: 0.001, out }); },
  rhodes: (k, t, n, d, g, out) => { const f = midi(n); k.tone({ t, d: d + 0.5, f, g, a: 0.008, out, vib: { hz: 4.5, cents: 5 } }); k.tone({ t, d: 0.3, f: f * 2, g: g * 0.35, a: 0.003, out }); },
  whistle: (k, t, n, d, g, out) => { const f = midi(n); k.tone({ t, d: d * 0.95 + 0.04, f: [[0, f * 0.97], [Math.min(0.5, 0.05 / d), f], [1, f]], g, a: 0.035, hold: true, out, vib: { hz: 5.6, cents: 22 } }); k.hiss({ t, d, f, q: 9, g: g * 0.35, a: 0.03, hold: true, out }); },
  clarinet: (k, t, n, d, g, out) => k.tone({ t, d: d * 0.93, f: midi(n), type: 'square', g, a: 0.028, hold: true, lp: Math.min(2400, midi(n) * 4.5), out, vib: { hz: 5, cents: 10 } }),
  accordion: (k, t, n, d, g, out) => { for (const cents of [-7, 7]) k.tone({ t, d: d * 0.9, f: midi(n + cents / 100), type: 'sawtooth', g: g * 0.55, a: 0.02, hold: true, lp: 2600, out }); },
  brass: (k, t, n, d, g, out) => { for (const cents of [-4, 4]) k.tone({ t, d: d * 0.88, f: midi(n + cents / 100), type: 'sawtooth', g: g * 0.55, a: 0.028, hold: true, lp: 1500 + g * 2600, out, vib: { hz: 5.2, cents: 9 } }); },
  bass: (k, t, n, d, g, out) => { const f = midi(n); k.tone({ t, d: Math.min(0.55, d + 0.12), f, type: 'triangle', g, a: 0.005, out }); k.tone({ t, d: 0.16, f: f * 2, g: g * 0.4, a: 0.003, out }); k.hiss({ t, d: 0.02, f: 700, g: g * 0.14, a: 0.002, out }); },
} satisfies Record<string, Play>;
export type InstrumentName = keyof typeof INSTRUMENTS;

export const DRUMS: Record<DrumName, (k: Kit, t: number, g: number, out: AudioNode) => void> = {
  kick: (k, t, g, out) => { k.tone({ t, d: 0.2, f: [[0, 135], [0.25, 62], [1, 46]], g: g * 0.75, a: 0.002, out }); k.hiss({ t, d: 0.012, f: 1500, g: g * 0.15, a: 0.001, out }); },
  snare: (k, t, g, out) => { k.hiss({ t, d: 0.13, f: 2600, q: 0.5, g: g * 0.4, a: 0.002, out }); k.tone({ t, d: 0.07, f: 195, type: 'triangle', g: g * 0.25, a: 0.001, out }); },
  hat: (k, t, g, out) => k.hiss({ t, d: 0.045, type: 'highpass', f: 7000, g: g * 0.16, a: 0.001, out }),
  shaker: (k, t, g, out) => k.hiss({ t, d: 0.075, f: 5600, q: 1, g: g * 0.17, a: 0.022, out }),
  clap: (k, t, g, out) => { for (const o of [0, 0.011, 0.023]) k.hiss({ t: t + o, d: o > 0.02 ? 0.13 : 0.02, f: 1500, q: 1.1, g: g * 0.36, a: 0.001, out }); },
  wood: (k, t, g, out) => { k.tone({ t, d: 0.055, f: 1180, g: g * 0.24, a: 0.001, out }); k.tone({ t, d: 0.03, f: 1890, g: g * 0.12, a: 0.001, out }); },
  cymbal: (k, t, g, out) => k.hiss({ t, d: 1.1, type: 'highpass', f: 5200, g: g * 0.13, a: 0.002, out }),
};
