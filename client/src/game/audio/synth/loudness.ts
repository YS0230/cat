/** BS.1770-style measurement, small enough to run on every rendered sound. */

function biquad(x: Float32Array, b0: number, b1: number, b2: number, a1: number, a2: number): Float32Array<ArrayBuffer> {
  const y = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i] ?? 0, o = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = v; y2 = y1; y1 = o; y[i] = o;
  }
  return y;
}

/** K-weighting: a high shelf for the head, then a high-pass for the ear's bass roll-off. */
export function kWeight(x: Float32Array, rate: number): Float32Array {
  let k = Math.tan((Math.PI * 1681.97) / rate), q = 0.7071752, n = 1 + k / q + k * k;
  const vh = 10 ** (3.99984 / 20), vb = vh ** 0.4996667;
  const shelf = biquad(x, (vh + (vb * k) / q + k * k) / n, (2 * (k * k - vh)) / n, (vh - (vb * k) / q + k * k) / n, (2 * (k * k - 1)) / n, (1 - k / q + k * k) / n);
  k = Math.tan((Math.PI * 38.13547) / rate); q = 0.5003270; n = 1 + k / q + k * k;
  return biquad(shelf, 1, -2, 1, (2 * (k * k - 1)) / n, (1 - k / q + k * k) / n);
}

export const toDb = (v: number): number => 20 * Math.log10(Math.max(1e-9, v));

export function peakOf(channels: readonly Float32Array[]): number {
  let p = 0;
  for (const c of channels) for (let i = 0; i < c.length; i++) p = Math.max(p, Math.abs(c[i] ?? 0));
  return p;
}

/** Block loudness in LUFS. `max` is the loudest block, `gated` the integrated value. */
export function loudness(channels: readonly Float32Array[], rate: number, block = 0.1): { max: number; gated: number } {
  const size = Math.max(1, Math.round(block * rate)), hop = Math.max(1, size >> 2), length = channels[0]?.length ?? 0;
  const count = Math.max(1, Math.floor((length - size) / hop) + 1), power = new Float64Array(count);
  for (const c of channels) {
    const w = kWeight(c, rate);
    for (let b = 0; b < count; b++) {
      let sum = 0;
      for (let i = b * hop, end = Math.min(length, i + size); i < end; i++) sum += (w[i] ?? 0) ** 2;
      power[b] = (power[b] ?? 0) + sum / size;
    }
  }
  const db = (p: number) => -0.691 + 10 * Math.log10(Math.max(1e-12, p));
  const mean = (floor: number) => { let s = 0, n = 0; for (const p of power) if (db(p) > floor) { s += p; n++; } return n ? s / n : 0; };
  return { max: db(Math.max(...power)), gated: db(mean(db(mean(-70)) - 10)) };
}

/** Straight below the knee, then bends so that no input can leave ±0.97. */
export function softClip(x: number, knee = 0.8, ceiling = 0.97): number {
  const a = Math.abs(x);
  if (a <= knee) return x;
  const room = ceiling - knee;
  return Math.sign(x) * (knee + room * Math.tanh((a - knee) / room));
}

/** How far a sharp transient may be pushed into the soft clipper to reach its loudness target. */
const MAX_DRIVE = 1.8;

/** Scales in place to a loudest-block target; peaks above the ceiling are rounded off, never cut. */
export function normalise(channels: readonly Float32Array[], rate: number, target: number, ceiling = 0.84): number {
  const peak = peakOf(channels);
  if (peak < 1e-6) return 0;
  const gain = Math.min(10 ** ((target - loudness(channels, rate).max) / 20), (ceiling * MAX_DRIVE) / peak), hot = gain * peak > ceiling;
  for (const c of channels) for (let i = 0; i < c.length; i++) { const v = (c[i] ?? 0) * gain; c[i] = hot ? softClip(v, ceiling * 0.6, ceiling) : v; }
  return gain;
}
