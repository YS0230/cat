import { DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat, RepeatWrapping, UnsignedByteType } from 'three';
import { LAYERS, type Layer } from './mats.ts';
import { makeRng } from './rng.ts';

const N = 512;

/** Tileable value noise, 0..1. */
function makeNoise(seed: string): (x: number, y: number, fx: number, fy: number) => number {
  const rng = makeRng(seed), G = 64, g = Float32Array.from({ length: G * G }, rng);
  const s = (t: number) => t * t * (3 - 2 * t);
  return (x, y, fx, fy) => {
    const px = (x / N) * fx, py = (y / N) * fy, ix = Math.floor(px), iy = Math.floor(py), tx = s(px - ix), ty = s(py - iy);
    const v = (a: number, b: number) => g[(((b % fy) + fy) % fy % G) * G + ((((a % fx) + fx) % fx) % G)]!;
    return (v(ix, iy) * (1 - tx) + v(ix + 1, iy) * tx) * (1 - ty) + (v(ix, iy + 1) * (1 - tx) + v(ix + 1, iy + 1) * tx) * ty;
  };
}

type Painter = (x: number, y: number) => number;
const TAU = Math.PI * 2;

function painters(): Record<Layer, Painter> {
  const n = makeNoise('pattern'), fine = makeNoise('fine');
  const line = (v: number, w: number) => Math.max(0, 1 - Math.abs(v) / w);
  const paw = (x: number, y: number, cx: number, cy: number, a: number): number => {
    const dx = x - cx, dy = y - cy, u = dx * Math.cos(a) + dy * Math.sin(a), v = -dx * Math.sin(a) + dy * Math.cos(a);
    const e = (px: number, py: number, rx: number, ry: number) => Math.max(0, Math.min(1, (1 - Math.hypot((u - px) / rx, (v - py) / ry)) * 8));
    return Math.min(1, e(0, 10, 19, 15) + e(-24, -8, 8, 11) + e(-9, -22, 8, 11) + e(9, -22, 8, 11) + e(24, -8, 8, 11));
  };
  return {
    // Grain runs along v.
    wood: (x, y) => {
      const warp = n(x, y, 4, 1) * 2.4 + n(x, y, 9, 2) * 0.7;
      const rings = 0.5 + 0.5 * Math.sin(((x / N) * 9 + warp) * TAU);
      return 0.5 + (rings - 0.5) * 0.07 + (fine(x, y, 64, 5) - 0.5) * 0.15 - Math.max(0, fine(x, y, 60, 3) - 0.8) * 0.4;
    },
    weave: (x, y) => {
      const k = N / 32, cx = Math.floor(x / (k / 2)), cy = Math.floor(y / (k / 2)), over = (cx + cy) % 2 === 0;
      const t = over ? (y % (k / 2)) / (k / 2) : (x % (k / 2)) / (k / 2);
      return 0.44 + 0.1 * Math.sin(t * Math.PI) + (fine(x, y, 60, 60) - 0.5) * 0.12;
    },
    plush: (x, y) => 0.5 + (fine(x, y, 64, 64) - 0.5) * 0.22 + (n(x, y, 14, 14) - 0.5) * 0.16,
    rope: (x, y) => { const t = (y / N) * 16; return 0.36 + 0.2 * Math.sin((t % 1) * Math.PI) + 0.05 * Math.sin(((x / N) * 24 + t) * TAU) + (fine(x, y, 60, 60) - 0.5) * 0.12; },
    marble: (x, y) => {
      const w = n(x, y, 4, 4) * 2.2 + n(x, y, 10, 10) * 0.7, v = Math.abs(Math.sin(((x + y) / N + w) * Math.PI));
      return 0.52 - line(v, 0.09) * 0.13 - line(v, 0.35) * 0.035 + (n(x, y, 6, 6) - 0.5) * 0.04;
    },
    speckle: (x, y) => 0.5 + (fine(x, y, 60, 60) > 0.86 ? -0.07 : 0) + (n(x, y, 40, 40) > 0.85 ? 0.05 : 0) + (n(x, y, 8, 8) - 0.5) * 0.04,
    paws: (x, y) => 0.49 + 0.035 * Math.min(1, paw(x, y, 128, 128, 0.3) + paw(x, y, 384, 384, -0.35)) + (fine(x, y, 60, 60) - 0.5) * 0.02,
    stripes: (x, y) => 0.49 + ((x / N) * 4 % 1 < 0.5 ? 0.022 : 0) - line(((x / N) * 4 % 0.5) - 0.02, 0.02) * 0.02 + (fine(x, y, 60, 60) - 0.5) * 0.02,
    card: (x, y) => 0.5 + Math.sin((y / N) * 48 * TAU) * 0.018 + (n(x, y, 24, 40) - 0.5) * 0.08 + (fine(x, y, 60, 60) - 0.5) * 0.05,
    wicker: (x, y) => { const k = N / 8, row = Math.floor(y / k), t = ((x + (row % 2) * k) % (k * 2)) / (k * 2); return 0.32 + 0.24 * Math.sin(t * Math.PI) * Math.sin(((y % k) / k) * Math.PI) + (fine(x, y, 60, 30) - 0.5) * 0.1; },
    // Offset "subway" tiles, 4 x 8 per repeat.
    tiles: (x, y) => {
      const h = N / 8, w = N / 4, row = Math.floor(y / h), px = (x + (row % 2) * w * 0.5) % w, py = y % h;
      const edge = Math.min(px, w - px, py, h - py);
      return edge < 2.5 ? 0.4 : 0.5 + (edge < 6 ? 0.03 : 0) + (fine(Math.floor((x + (row % 2) * w * 0.5) / w) * 37 + 5, row * 53 + 9, 60, 60) - 0.5) * 0.05;
    },
    // Vertical boards with a groove.
    panel: (x) => { const k = N / 8, t = x % k; return t < 3 ? 0.33 : t < 7 ? 0.55 : 0.5; },
    fluted: (x) => { const t = ((x / N) * 16) % 1; return 0.36 + 0.18 * Math.sin(t * Math.PI); },
  };
}

let shared: { tex: DataArrayTexture; users: number } | null = null;

/** Greyscale tiling details, 0.5 = neutral. Built once and shared by every map. */
export function acquirePatterns(): DataArrayTexture {
  if (!shared) {
    const data = new Uint8Array(N * N * LAYERS.length), p = painters();
    LAYERS.forEach((l, k) => { const f = p[l], o = k * N * N; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) data[o + y * N + x] = Math.max(0, Math.min(255, f(x, y) * 255)); });
    const tex = new DataArrayTexture(data, N, N, LAYERS.length);
    tex.format = RedFormat; tex.type = UnsignedByteType;
    tex.wrapS = tex.wrapT = RepeatWrapping;
    tex.magFilter = LinearFilter; tex.minFilter = LinearMipmapLinearFilter;
    tex.generateMipmaps = true; tex.anisotropy = 4; tex.unpackAlignment = 1; tex.needsUpdate = true;
    shared = { tex, users: 0 };
  }
  shared.users++;
  return shared.tex;
}
export function releasePatterns(): void {
  if (shared && --shared.users <= 0) { shared.tex.dispose(); shared = null; }
}
