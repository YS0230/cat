import { seeded } from './random.ts';

export type Key = readonly [time: number, value: number];

/** Smooth curve through keyframes. Times are 0..1. */
export function curve(keys: readonly Key[], points: number, shape?: (v: number, t: number) => number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(points);
  let k = 0;
  for (let i = 0; i < points; i++) {
    const t = i / (points - 1);
    while (k < keys.length - 2 && t > (keys[k + 1]?.[0] ?? 1)) k++;
    const a = keys[k] ?? [0, 0], b = keys[k + 1] ?? a, span = b[0] - a[0];
    const u = span > 0 ? Math.min(1, Math.max(0, (t - a[0]) / span)) : 1, s = u * u * (3 - 2 * u), v = a[1] + (b[1] - a[1]) * s;
    out[i] = shape ? shape(v, t) : v;
  }
  return out;
}

const noiseCache = new Map<number, Float32Array<ArrayBuffer>>();
function noiseData(rate: number): Float32Array<ArrayBuffer> {
  let d = noiseCache.get(rate);
  if (!d) {
    const rnd = seeded(77);
    d = new Float32Array(rate * 3);
    for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1;
    noiseCache.set(rate, d);
  }
  return d;
}

export interface Tone {
  t?: number; d: number; f: number | readonly Key[]; type?: OscillatorType; g?: number;
  /** Attack seconds; the rest decays exponentially unless `hold` keeps it flat until near the end. */
  a?: number; hold?: boolean;
  lp?: number; out?: AudioNode; vib?: { hz: number; cents: number };
}
export interface Hiss {
  t?: number; d: number; g?: number; a?: number; hold?: boolean; type?: BiquadFilterType; f: number | readonly Key[]; q?: number; out?: AudioNode;
}

/** Shorthand for building one sound inside an offline context. */
export class Kit {
  readonly rate: number;
  private noiseBuffer: AudioBuffer | null = null;

  constructor(readonly ctx: BaseAudioContext, readonly out: AudioNode, readonly rnd: () => number) { this.rate = ctx.sampleRate; }

  range(a: number, b: number): number { return a + this.rnd() * (b - a); }

  gain(v: number, to: AudioNode = this.out): GainNode { const g = this.ctx.createGain(); g.gain.value = v; g.connect(to); return g; }
  filter(type: BiquadFilterType, f: number, q = 0.7, to: AudioNode = this.out): BiquadFilterNode {
    const n = this.ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n;
  }
  pan(p: number, to: AudioNode = this.out): StereoPannerNode { const n = this.ctx.createStereoPanner(); n.pan.value = p; n.connect(to); return n; }

  envelope(p: AudioParam, t: number, d: number, g: number, a = 0.004, hold = false): void {
    p.setValueAtTime(0, t);
    p.linearRampToValueAtTime(g, t + a);
    if (hold) p.setValueAtTime(g, Math.max(t + a, t + d - Math.min(0.08, d * 0.3)));
    p.exponentialRampToValueAtTime(g * 0.001, t + d);
    p.linearRampToValueAtTime(0, t + d + 0.005);
  }

  private glide(p: AudioParam, f: number | readonly Key[], t: number, d: number): void {
    if (typeof f === 'number') p.setValueAtTime(f, t);
    else p.setValueCurveAtTime(curve(f, Math.max(8, Math.ceil(d * 120))), t, d);
  }

  tone(o: Tone): void {
    const t = o.t ?? 0, osc = this.ctx.createOscillator(), g = this.ctx.createGain();
    osc.type = o.type ?? 'sine';
    this.glide(osc.frequency, o.f, t, o.d);
    if (o.vib) {
      const lfo = this.ctx.createOscillator(), depth = this.ctx.createGain();
      lfo.frequency.value = o.vib.hz; depth.gain.setValueAtTime(0, t); depth.gain.linearRampToValueAtTime(o.vib.cents, t + Math.min(0.25, o.d * 0.6));
      lfo.connect(depth).connect(osc.detune); lfo.start(t); lfo.stop(t + o.d + 0.01);
    }
    this.envelope(g.gain, t, o.d, o.g ?? 0.5, o.a, o.hold);
    osc.connect(g).connect(o.lp ? this.filter('lowpass', o.lp, 0.7, o.out) : (o.out ?? this.out));
    osc.start(t); osc.stop(t + o.d + 0.01);
  }

  noise(t: number, d: number): AudioBufferSourceNode {
    if (!this.noiseBuffer) {
      const data = noiseData(this.rate);
      this.noiseBuffer = this.ctx.createBuffer(1, data.length, this.rate);
      this.noiseBuffer.copyToChannel(data, 0);
    }
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuffer; s.loop = true;
    s.start(t, this.rnd() * 2.5); s.stop(t + d + 0.01);
    return s;
  }

  hiss(o: Hiss): void {
    const t = o.t ?? 0, g = this.ctx.createGain(), f = this.filter(o.type ?? 'bandpass', 1000, o.q ?? 0.8, g);
    this.glide(f.frequency, o.f, t, o.d);
    this.envelope(g.gain, t, o.d, o.g ?? 0.5, o.a, o.hold);
    this.noise(t, o.d).connect(f); g.connect(o.out ?? this.out);
  }

  /** Struck bar or bell: inharmonic partials that die faster the higher they are. */
  bell(t: number, f: number, d: number, g: number, ratios: readonly number[] = [1, 2.76, 5.4], out?: AudioNode): void {
    ratios.forEach((r, i) => { if (f * r < this.rate * 0.45) this.tone({ t, d: d / (1 + i * 0.9), f: f * r, g: g / (1 + i * 1.6), a: 0.002, ...(out ? { out } : {}) }); });
  }
}

export const midi = (n: number): number => 440 * 2 ** ((n - 69) / 12);
