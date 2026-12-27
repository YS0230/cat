import { CanvasTexture, LinearMipmapLinearFilter, SRGBColorSpace } from 'three';
import type { Region } from './mesher.ts';
import { PAINTERS } from './painters.ts';

const SIZE = 2048, PAD = 6;

/** Packs painted artwork (labels, rugs, screens, signs) into one texture, on first use. */
export class Atlas {
  readonly texture: CanvasTexture;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly regions = new Map<string, Region>();
  private rows: { y: number; h: number; x: number }[] = [];
  private bottom = 0;

  constructor() {
    const c = document.createElement('canvas');
    c.width = c.height = SIZE;
    const ctx = c.getContext('2d');
    if (!ctx) throw new Error('2D canvas unavailable');
    ctx.fillStyle = '#b9a58c'; ctx.fillRect(0, 0, SIZE, SIZE);
    this.ctx = ctx;
    this.texture = new CanvasTexture(c);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.minFilter = LinearMipmapLinearFilter;
    this.texture.anisotropy = 8;
  }

  /** Share of the texture height in use. */
  get fill(): number { return this.bottom / SIZE; }

  /** key = painter name, optionally followed by ":argument". */
  get(key: string): Region {
    const hit = this.regions.get(key);
    if (hit) return hit;
    const cut = key.indexOf(':'), name = cut < 0 ? key : key.slice(0, cut), arg = cut < 0 ? '' : key.slice(cut + 1);
    const p = PAINTERS[name];
    if (!p) throw new Error(`Unknown atlas art: ${name}`);
    const [w, h, draw] = p, { x, y } = this.alloc(w + PAD * 2, h + PAD * 2), c = this.ctx;
    // Draw enlarged first so mipmaps bleed similar colours, then the exact image on top.
    for (const grow of [PAD, 0]) {
      c.save();
      c.beginPath(); c.rect(x + PAD - grow, y + PAD - grow, w + grow * 2, h + grow * 2); c.clip();
      c.translate(x + PAD - grow, y + PAD - grow); c.scale((w + grow * 2) / w, (h + grow * 2) / h);
      draw(c, w, h, arg);
      c.restore();
    }
    const r = { u0: (x + PAD + 1) / SIZE, u1: (x + PAD + w - 1) / SIZE, v0: 1 - (y + PAD + h - 1) / SIZE, v1: 1 - (y + PAD + 1) / SIZE };
    this.regions.set(key, r);
    return r;
  }

  private alloc(w: number, h: number): { x: number; y: number } {
    let best: (typeof this.rows)[number] | undefined;
    for (const r of this.rows) if (r.x + w <= SIZE && r.h >= h && r.h <= h * 1.35 + 8 && (!best || r.h < best.h)) best = r;
    if (!best) {
      if (this.bottom + h > SIZE) throw new Error('Map atlas is full');
      best = { y: this.bottom, h, x: 0 }; this.rows.push(best); this.bottom += h;
    }
    const at = { x: best.x, y: best.y };
    best.x += w;
    return at;
  }

  upload(): void { this.texture.needsUpdate = true; }
  dispose(): void { this.texture.dispose(); }
}
