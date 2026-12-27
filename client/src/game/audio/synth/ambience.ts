import type { MapId } from '@shared/types/index.ts';
import { Kit, midi } from './kit.ts';
import { hash, seeded } from './random.ts';

const RATE = 32000, SECONDS = 24, FADE = 1.5;

/** Evens the rooms out to about -34 LUFS. */
const LEVEL: Record<MapId, number> = { living_room: 1.5, cat_cafe: 2.5, pet_store: 2.1 };

/** Continuous beds may run through the seam; single events stay inside [FADE, SECONDS - 1]. */
const SCENES: Record<MapId, (k: Kit, bed: (f: number, q: number, g: number, type?: BiquadFilterType) => void) => void> = {
  /** Fridge hum, a wall clock, and birds beyond the window. */
  living_room: (k, bed) => {
    bed(180, 0.5, 0.05, 'lowpass'); bed(900, 0.3, 0.008);
    for (const [f, g] of [[100, 0.012], [150, 0.006]] as const) k.tone({ d: SECONDS + FADE, f, g, a: 0.01, hold: true });
    for (let s = 2; s < SECONDS - 0.5; s++) { k.hiss({ t: s, d: 0.018, f: s % 2 ? 2300 : 1900, q: 4, g: 0.085, a: 0.001 }); }
    for (const [at, base] of [[3.4, 3300], [8.1, 2800], [13.2, 3500], [18.7, 3000]] as const) {
      const out = k.pan(k.range(-0.7, 0.7)), n = 3 + Math.floor(k.rnd() * 4);
      for (let i = 0; i < n; i++) { const f = base * k.range(0.92, 1.12); k.tone({ t: at + i * 0.14, d: 0.09, f: [[0, f], [0.4, f * 1.18], [1, f * 0.94]], g: 0.02, a: 0.015, out }); }
    }
  },
  /** Low chatter, china, the odd burst of steam. */
  cat_cafe: (k, bed) => {
    bed(260, 0.5, 0.045, 'lowpass');
    for (let i = 0; i < 54; i++) {
      const t = k.range(FADE, SECONDS - 1), out = k.pan(k.range(-0.8, 0.8)), f0 = k.range(110, 230), n = 2 + Math.floor(k.rnd() * 5);
      for (let s = 0; s < n && t + s * 0.17 < SECONDS - 0.5; s++) k.tone({ t: t + s * 0.17, d: 0.15, f: [[0, f0 * k.range(0.95, 1.1)], [1, f0 * k.range(0.85, 1)]], type: 'sawtooth', g: 0.024, a: 0.03, lp: k.range(380, 720), out });
    }
    for (let i = 0; i < 11; i++) k.bell(k.range(FADE, SECONDS - 1), k.range(2300, 3900), 0.16, 0.017, [1, 1.7], k.pan(k.range(-0.8, 0.8)));
    k.hiss({ t: 9, d: 1.6, f: [[0, 3000], [1, 4600]], q: 0.8, g: 0.03, a: 0.4, hold: true, out: k.pan(-0.6) });
    k.bell(16.2, midi(88), 0.6, 0.02, [1, 2.7], k.pan(0.7)); k.bell(16.45, midi(84), 0.7, 0.018, [1, 2.7], k.pan(0.7));
  },
  /** Air conditioning, a bubbling aquarium, budgies, the till. */
  pet_store: (k, bed) => {
    bed(420, 0.4, 0.05, 'lowpass'); bed(1800, 0.4, 0.007);
    const tank = k.pan(0.5);
    for (let i = 0; i < 95; i++) { const f = k.range(380, 1050); k.tone({ t: k.range(FADE, SECONDS - 0.5), d: k.range(0.04, 0.09), f: [[0, f], [1, f * 1.6]], g: k.range(0.01, 0.028), a: 0.008, out: tank }); }
    for (const at of [2.7, 6.4, 11.6, 15.3, 20.2]) { const out = k.pan(k.range(-0.8, -0.2)); for (let i = 0; i < 6; i++) { const f = k.range(3000, 4600); k.tone({ t: at + i * k.range(0.09, 0.13), d: 0.07, f: [[0, f], [0.5, f * 0.8], [1, f * 1.1]], type: 'triangle', g: 0.015, a: 0.01, out }); } }
    for (const t of [13, 13.22]) k.tone({ t, d: 0.1, f: 1890, type: 'square', g: 0.007, a: 0.004, hold: true, lp: 3500, out: k.pan(0.8) });
  },
};

/** A seamless loop: the end is cross-faded into the start with equal power. */
export async function renderAmbience(map: MapId): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, (SECONDS + FADE) * RATE, RATE), out = ctx.createGain(), k = new Kit(ctx, out, seeded(hash(map)));
  out.gain.value = LEVEL[map]; out.connect(ctx.destination);
  SCENES[map](k, (f, q, g, type = 'bandpass') => { for (const side of [-0.7, 0.7]) k.hiss({ d: SECONDS + FADE - 0.02, f, q, g, type, a: 0.005, hold: true, out: k.pan(side) }); });
  const raw = await ctx.startRendering();
  const loop = new AudioBuffer({ numberOfChannels: 2, length: SECONDS * RATE, sampleRate: RATE }), n = FADE * RATE;
  for (let c = 0; c < 2; c++) {
    const src = raw.getChannelData(c), dst = loop.getChannelData(c);
    dst.set(src.subarray(0, dst.length));
    for (let i = 0; i < n; i++) { const u = (i / n) * (Math.PI / 2); dst[i] = (src[i] ?? 0) * Math.sin(u) + (src[dst.length + i] ?? 0) * Math.cos(u); }
  }
  return loop;
}
