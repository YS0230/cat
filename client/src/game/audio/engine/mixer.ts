import { softClip } from '../synth/loudness.ts';
import { seeded } from '../synth/random.ts';

/** WebAudio's compressor adds make-up gain; undo it so quiet passages keep their level. */
function makeup(threshold: number, ratio: number): number {
  return 10 ** ((threshold * (1 / ratio - 1) * 0.6) / 20);
}

export interface Mixer { music: GainNode; duck: GainNode; ambience: GainNode; world: GainNode; ui: GainNode; master: GainNode; sfx: GainNode; end: AudioNode }

/**
 * world ─┬──────────┐
 *        └ room ────┼ sfx ┐
 * ui, ambience ─────┘     ├ master ─ limiter ─ soft clip ─ out
 * songs ─ duck ─ music ───┘
 */
export function createMixer(ctx: BaseAudioContext): Mixer {
  const gain = (v: number, to: AudioNode) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
  const clip = ctx.createWaveShaper(), limiter = ctx.createDynamicsCompressor();
  const shape = new Float32Array(4097);
  for (let i = 0; i < shape.length; i++) shape[i] = softClip(((i / 2048) - 1) * 2);
  clip.curve = shape; clip.connect(ctx.destination);
  const threshold = -7, ratio = 14;
  limiter.threshold.value = threshold; limiter.ratio.value = ratio; limiter.knee.value = 4; limiter.attack.value = 0.002; limiter.release.value = 0.14;
  // The shaper reads -1..1, so it is fed at half level and its curve covers ±2.
  limiter.connect(gain(0.5 / makeup(threshold, ratio), clip));
  const master = gain(1, limiter), sfx = gain(1, master), music = gain(1, master);
  const world = gain(1, sfx), room = ctx.createConvolver();
  room.buffer = roomImpulse(ctx);
  world.connect(gain(0.22, room)); room.connect(sfx);
  return { master, sfx, music, duck: gain(1, music), ambience: gain(0.9, sfx), world, ui: gain(1, sfx), end: clip };
}

/** A short, furnished-room reverb that glues dry synthetic sounds to the scene. */
function roomImpulse(ctx: BaseAudioContext): AudioBuffer {
  const b = ctx.createBuffer(2, Math.ceil(ctx.sampleRate * 0.45), ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c), rnd = seeded(31 + c);
    let lp = 0;
    for (let i = 0; i < d.length; i++) { const u = i / d.length; lp += (rnd() * 2 - 1 - lp) * (0.6 - u * 0.45); d[i] = lp * (1 - u) ** 4; }
  }
  return b;
}
