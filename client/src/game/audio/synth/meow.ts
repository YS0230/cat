import type { CatSkinId } from '@shared/types/index.ts';
import { curve, type Key, type Kit } from './kit.ts';

/** Formant targets in Hz for a small feline vocal tract: F1..F3, then how open the mouth is (0..1). */
const VOWELS = {
  m: [380, 1250, 3000, 0.08], i: [620, 3000, 4300, 0.6], e: [900, 2550, 4000, 0.8], a: [1350, 2100, 3900, 1],
  o: [880, 1400, 3500, 0.7], u: [600, 1050, 3200, 0.35],
} as const;
type Vowel = keyof typeof VOWELS;

export interface MeowVoice {
  /** Seconds, and pitch keys in Hz over 0..1. */
  dur: number; pitch: readonly Key[];
  vowels: readonly (readonly [number, Vowel])[];
  /** Loudness keys. */
  amp: readonly Key[];
  /** Formant multiplier: above 1 is a smaller, cuter head. */
  tract: number;
  /** Harmonic roll-off: low is bright and nasal, high is soft. */
  tilt: number;
  breath: number;
  vibrato?: { hz: number; depth: number };
  /** Throat flutter: a trill near 25 Hz, a rasp near 60 Hz. */
  flutter?: { hz: number; depth: readonly Key[] };
}

const swell: readonly Key[] = [[0, 0], [0.12, 0.45], [0.4, 1], [0.72, 0.75], [1, 0]];

export const MEOWS: Record<CatSkinId, MeowVoice> = {
  // Hungry and loud: a wide open "mrrEOOW" that insists.
  orange: { dur: 0.92, pitch: [[0, 400], [0.2, 560], [0.42, 740], [0.65, 700], [1, 390]], vowels: [[0, 'm'], [0.16, 'e'], [0.42, 'a'], [0.75, 'o'], [1, 'u']], amp: [[0, 0], [0.1, 0.4], [0.32, 1], [0.7, 0.85], [1, 0]], tract: 1, tilt: 0.95, breath: 0.1, vibrato: { hz: 6, depth: 0.018 } },
  // Aloof: high, clean, a long falling glide.
  white: { dur: 0.8, pitch: [[0, 800], [0.18, 1010], [0.5, 890], [1, 560]], vowels: [[0, 'm'], [0.12, 'i'], [0.5, 'e'], [0.85, 'u'], [1, 'u']], amp: [[0, 0], [0.12, 0.8], [0.3, 1], [0.7, 0.5], [1, 0]], tract: 1.12, tilt: 1.5, breath: 0.12, vibrato: { hz: 7, depth: 0.012 } },
  // A low secret: half whisper.
  black: { dur: 0.66, pitch: [[0, 290], [0.35, 400], [0.6, 370], [1, 240]], vowels: [[0, 'm'], [0.3, 'o'], [0.6, 'a'], [1, 'u']], amp: swell, tract: 0.86, tilt: 1.2, breath: 0.38 },
  // Curious: ends higher than it starts, like a question.
  calico: { dur: 0.5, pitch: [[0, 560], [0.3, 610], [0.6, 740], [1, 1150]], vowels: [[0, 'm'], [0.2, 'a'], [0.6, 'e'], [1, 'i']], amp: [[0, 0], [0.18, 0.7], [0.7, 1], [0.9, 0.7], [1, 0]], tract: 1.06, tilt: 1.1, breath: 0.12 },
  // A rolled greeting chirp, "brrrp-mip!".
  tabby: { dur: 0.56, pitch: [[0, 430], [0.45, 540], [0.62, 900], [0.78, 1040], [1, 820]], vowels: [[0, 'u'], [0.5, 'u'], [0.68, 'i'], [1, 'e']], amp: [[0, 0], [0.08, 0.7], [0.5, 0.75], [0.72, 1], [1, 0]], tract: 1.05, tilt: 1, breath: 0.15, flutter: { hz: 26, depth: [[0, 0.95], [0.48, 0.9], [0.6, 0], [1, 0]] } },
  // Drowsy and sweet: soft, long, gently wavering.
  ragdoll: { dur: 1.12, pitch: [[0, 520], [0.25, 660], [0.55, 690], [0.8, 600], [1, 470]], vowels: [[0, 'm'], [0.25, 'e'], [0.6, 'o'], [1, 'm']], amp: [[0, 0], [0.25, 0.8], [0.5, 1], [0.8, 0.6], [1, 0]], tract: 1.02, tilt: 2, breath: 0.25, vibrato: { hz: 4.6, depth: 0.03 } },
  // Round and steady: a short, deep "mow".
  british: { dur: 0.48, pitch: [[0, 330], [0.3, 430], [0.6, 410], [1, 310]], vowels: [[0, 'm'], [0.25, 'o'], [0.7, 'o'], [1, 'u']], amp: [[0, 0], [0.15, 0.9], [0.45, 1], [1, 0]], tract: 0.9, tilt: 1.5, breath: 0.08 },
  // Mischief: three clipped, rising giggles.
  tuxedo: { dur: 0.72, pitch: [[0, 610], [0.12, 720], [0.27, 600], [0.34, 680], [0.46, 810], [0.6, 660], [0.68, 780], [0.84, 980], [1, 700]], vowels: [[0, 'e'], [0.3, 'e'], [0.7, 'a'], [1, 'e']], amp: [[0, 0], [0.06, 0.9], [0.2, 0.7], [0.29, 0], [0.34, 0], [0.4, 0.95], [0.53, 0.7], [0.62, 0], [0.67, 0], [0.74, 1], [0.88, 0.8], [1, 0]], tract: 1, tilt: 0.95, breath: 0.12 },
  // The talker: long, nasal and raspy.
  siamese: { dur: 1.35, pitch: [[0, 470], [0.15, 640], [0.4, 610], [0.6, 660], [0.8, 520], [1, 340]], vowels: [[0, 'm'], [0.1, 'e'], [0.35, 'a'], [0.65, 'e'], [0.85, 'a'], [1, 'o']], amp: [[0, 0], [0.08, 0.9], [0.35, 1], [0.75, 0.9], [1, 0]], tract: 0.98, tilt: 0.6, breath: 0.15, vibrato: { hz: 5.5, depth: 0.025 }, flutter: { hz: 58, depth: [[0, 0.1], [0.3, 0.5], [0.8, 0.6], [1, 0.3]] } },
  // A bored aristocrat's sigh.
  persian: { dur: 1.2, pitch: [[0, 430], [0.2, 520], [0.5, 440], [1, 280]], vowels: [[0, 'm'], [0.2, 'e'], [0.5, 'o'], [1, 'u']], amp: [[0, 0], [0.2, 1], [0.45, 0.75], [0.8, 0.4], [1, 0]], tract: 0.92, tilt: 1.7, breath: 0.42 },
  // The clown: the voice cracks up an octave halfway.
  cow: { dur: 0.88, pitch: [[0, 400], [0.36, 440], [0.4, 890], [0.62, 940], [0.66, 470], [1, 380]], vowels: [[0, 'm'], [0.15, 'a'], [0.4, 'i'], [0.62, 'e'], [0.7, 'o'], [1, 'u']], amp: [[0, 0], [0.1, 0.9], [0.35, 0.8], [0.45, 1], [0.8, 0.8], [1, 0]], tract: 0.98, tilt: 0.9, breath: 0.1, vibrato: { hz: 8, depth: 0.03 } },
  // Barely there: one tiny squeak.
  gray: { dur: 0.3, pitch: [[0, 700], [0.35, 860], [1, 640]], vowels: [[0, 'm'], [0.35, 'i'], [1, 'u']], amp: [[0, 0], [0.25, 1], [0.6, 0.6], [1, 0]], tract: 1.18, tilt: 1.8, breath: 0.3 },
};

/** Glottal source and breath noise through three moving formants, closed off by a jaw filter. */
export function meow(k: Kit, v: MeowVoice, t = 0.01, bend = 1): void {
  const { ctx, rnd } = k, n = Math.ceil(v.dur * 300), harmonics = 48;
  const imag = new Float32Array(harmonics), real = new Float32Array(harmonics);
  for (let h = 1; h < harmonics; h++) imag[h] = h ** -v.tilt * (h % 2 ? 1 : 0.85);
  const osc = ctx.createOscillator();
  osc.setPeriodicWave(ctx.createPeriodicWave(real, imag));

  // Slow random drift plus vibrato that only blooms once the note is held.
  const drift = [rnd() * 6, rnd() * 6, rnd() * 6] as const, vib = v.vibrato;
  osc.frequency.setValueCurveAtTime(curve(v.pitch, n, (f, u) => {
    const s = u * v.dur, wander = 0.006 * Math.sin(s * 19 + drift[0]) + 0.004 * Math.sin(s * 47 + drift[1]) + 0.003 * Math.sin(s * 113 + drift[2]);
    return f * bend * (1 + wander + (vib ? vib.depth * Math.min(1, u * 2.5) * Math.sin(2 * Math.PI * vib.hz * s) : 0));
  }), t, v.dur);

  const hiss = ctx.createGain();
  hiss.gain.value = v.breath * 1.1;
  k.noise(t, v.dur).connect(hiss);
  const master = k.gain(0), jaw = k.filter('lowpass', 1000, 0.6, master), throat = k.gain(1, jaw), air = k.gain(1, jaw);
  master.gain.setValueCurveAtTime(curve(v.amp, n), t, v.dur);
  // Two band-passes in series per formant: a single one is too leaky to be heard as a vowel.
  const formant = (i: 0 | 1 | 2 | 3) => v.vowels.map(([at, name]): Key => [at, VOWELS[name][i]]);
  jaw.frequency.setValueCurveAtTime(curve(formant(3), n, (o) => 700 + o * o * 8500), t, v.dur);
  ([[0, 1, 3.2], [1, 0.95, 5], [2, 0.6, 6]] as const).forEach(([i, level, q]) => {
    const f = curve(formant(i), n, (hz) => hz * v.tract), shaped = k.filter('bandpass', 1000, q, k.gain(level * 2.4, throat)), voiced = k.filter('bandpass', 1000, q, shaped), breathy = k.filter('bandpass', 1000, q * 0.6, k.gain(level, air));
    shaped.frequency.setValueCurveAtTime(f, t, v.dur); voiced.frequency.setValueCurveAtTime(f, t, v.dur); breathy.frequency.setValueCurveAtTime(f, t, v.dur);
    osc.connect(voiced); hiss.connect(breathy);
  });
  // A little of the raw voice keeps the fundamental present between formants.
  osc.connect(k.gain(0.14, throat));
  if (v.flutter) {
    const { hz, depth } = v.flutter;
    throat.gain.setValueCurveAtTime(curve(depth, Math.ceil(v.dur * 2000), (d, u) => 1 - d * (0.5 + 0.5 * Math.sin(2 * Math.PI * hz * u * v.dur + 0.8 * Math.sin(u * 23)))), t, v.dur);
  }
  osc.start(t); osc.stop(t + v.dur);
}
