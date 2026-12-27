/** Surface presets for the shared "uber" material. Everything is vertex data, so props of any look merge into one draw. */
export const LAYERS = ['wood', 'weave', 'plush', 'rope', 'marble', 'speckle', 'paws', 'stripes', 'card', 'wicker', 'tiles', 'panel', 'fluted'] as const;
export type Layer = (typeof LAYERS)[number];

export interface Mat {
  /** sRGB hex. */
  c: number;
  r: number; me: number;
  /** Pattern layer. */
  p?: Layer;
  /** Emission strength 0..1. */
  e: number;
  /** Pattern repeats per metre. */
  d: number;
}
const mk = (c: number, r: number, me = 0, p?: Layer, d = 1, e = 0): Mat => ({ c, r, me, e, d, ...(p ? { p } : {}) });

export const paint = (c: number): Mat => mk(c, 0.55);
export const satin = (c: number): Mat => mk(c, 0.32);
export const ceramic = (c: number): Mat => mk(c, 0.14);
export const wood = (c: number): Mat => mk(c, 0.5, 0, 'wood', 0.9);
export const fabric = (c: number): Mat => mk(c, 0.92, 0, 'weave', 3.2);
export const plush = (c: number): Mat => mk(c, 0.96, 0, 'plush', 1.7);
export const rope = (c: number): Mat => mk(c, 0.9, 0, 'rope', 3);
export const card = (c: number): Mat => mk(c, 0.85, 0, 'card', 2);
export const wicker = (c: number): Mat => mk(c, 0.8, 0, 'wicker', 4);
export const marble = (c: number): Mat => mk(c, 0.18, 0, 'marble', 0.8);
export const metal = (c: number): Mat => mk(c, 0.3, 0.85);
export const matte = (c: number): Mat => mk(c, 0.9);
export const pattern = (c: number, p: Layer, d: number, r = 0.8): Mat => mk(c, r, 0, p, d);
export const glow = (c: number, e: number): Mat => mk(c, 0.6, 0, undefined, 1, e);
/** Label/art sampled from the atlas; colour multiplies it. */
export const print = (e = 0, r = 0.6): Mat => mk(0xffffff, r, 0, undefined, 1, e);

export function shade(c: number, k: number): number {
  const f = (s: number): number => { const v = (c >> s) & 255; return Math.max(0, Math.min(255, Math.round(k < 1 ? v * k : v + (255 - v) * (k - 1)))) << s; };
  return f(16) | f(8) | f(0);
}
