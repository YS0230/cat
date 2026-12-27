import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace } from 'three';

/**
 * All sprites, painted once into one canvas so every particle shares a draw call.
 * Grey encodes shading: 0.5 is the pure tint, darker is shade or outline, brighter goes to white.
 */
export const COLS = 8, ROWS = 4;
const CELL = 256, MID = CELL / 2;

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const TINT = '#808080', SHADE = '#5c5c5c', LINE = '#3d3d3d', LIGHT = '#c4c4c4', WHITE = '#fff';

function starPath(c: Ctx, points: number, outer: number, inner: number, turn = -Math.PI / 2, jitter: (i: number) => number = () => 1): void {
  c.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = (i % 2 ? inner : outer) * jitter(i), a = turn + (i * Math.PI) / points;
    c.lineTo(MID + Math.cos(a) * r, MID + Math.sin(a) * r);
  }
  c.closePath();
}
function disc(c: Ctx, x: number, y: number, r: number, fill: string): void {
  c.fillStyle = fill; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
}
function radial(c: Ctx, stops: [number, string][], r = 124): void {
  const g = c.createRadialGradient(MID, MID, 0, MID, MID, r);
  for (const [at, col] of stops) g.addColorStop(at, col);
  c.fillStyle = g; c.fillRect(0, 0, CELL, CELL);
}
/** Fill with a rounded dark outline, then a highlight clipped to the shape. */
function sticker(c: Ctx, path: () => void, highlight: () => void, line = 20): void {
  c.lineJoin = c.lineCap = 'round';
  path(); c.strokeStyle = LINE; c.lineWidth = line; c.stroke();
  c.strokeStyle = TINT; c.lineWidth = line * 0.3; c.stroke(); c.fillStyle = TINT; c.fill();
  c.save(); path(); c.clip(); highlight(); c.restore();
}

function puff(c: Ctx, blobs: readonly (readonly [number, number, number])[]): void {
  for (const [x, y, r] of blobs) disc(c, x, y, r, '#5a5a5a');
  c.globalCompositeOperation = 'source-atop';
  for (const [x, y, r] of blobs) disc(c, x - r * 0.1, y - r * 0.16, r * 0.88, '#6e6e6e');
  for (const [x, y, r] of blobs) {
    const g = c.createRadialGradient(x - r * 0.3, y - r * 0.4, 0, x - r * 0.3, y - r * 0.4, r * 0.95);
    g.addColorStop(0, 'rgba(168,168,168,0.9)'); g.addColorStop(1, 'rgba(120,120,120,0)');
    c.fillStyle = g; c.fillRect(0, 0, CELL, CELL);
  }
  c.globalCompositeOperation = 'source-over';
}

function noteHead(c: Ctx, x: number, y: number): void {
  c.save(); c.translate(x, y); c.rotate(-0.4); c.beginPath(); c.ellipse(0, 0, 34, 25, 0, 0, TAU); c.restore();
}
function twoTone(c: Ctx, draw: (w: number) => void): void {
  c.lineJoin = c.lineCap = 'round';
  c.strokeStyle = c.fillStyle = LINE; draw(1);
  c.strokeStyle = c.fillStyle = '#949494'; draw(0);
}

const PAINT = {
  puff: (c) => puff(c, [[128, 138, 74], [74, 150, 48], [184, 148, 50], [100, 92, 50], [158, 88, 52], [128, 190, 46]]),
  puffSoft: (c) => radial(c, [[0, 'rgba(170,170,170,0.95)'], [0.35, 'rgba(150,150,150,0.75)'], [0.7, 'rgba(120,120,120,0.25)'], [1, 'rgba(110,110,110,0)']]),
  glow: (c) => radial(c, [[0, 'rgba(255,255,255,1)'], [0.16, 'rgba(190,190,190,0.8)'], [0.5, 'rgba(130,130,130,0.3)'], [1, 'rgba(128,128,128,0)']]),
  star: (c) => sticker(c, () => starPath(c, 5, 88, 46), () => {
    disc(c, 104, 92, 40, 'rgba(255,255,255,0.45)'); disc(c, 150, 190, 60, 'rgba(70,70,70,0.25)');
  }, 34),
  sparkle: (c) => {
    c.beginPath(); c.moveTo(MID, 8);
    for (const [x, y] of [[248, MID], [MID, 248], [8, MID], [MID, 8]] as const) c.quadraticCurveTo(MID, MID, x, y);
    const g = c.createRadialGradient(MID, MID, 0, MID, MID, 110);
    g.addColorStop(0, WHITE); g.addColorStop(0.16, '#d0d0d0'); g.addColorStop(0.42, '#8a8a8a'); g.addColorStop(1, '#707070');
    c.fillStyle = g; c.fill();
  },
  ring: (c) => { for (let i = 0; i < 6; i++) { c.strokeStyle = `rgba(${120 + i * 12},${120 + i * 12},${120 + i * 12},${0.12 + i * 0.16})`; c.lineWidth = 22 - i * 3.6; c.beginPath(); c.arc(MID, MID, 108, 0, TAU); c.stroke(); } },
  shock: (c) => radial(c, [[0, 'rgba(128,128,128,0)'], [0.45, 'rgba(128,128,128,0)'], [0.8, 'rgba(120,120,120,0.45)'], [0.9, 'rgba(172,172,172,0.98)'], [0.96, 'rgba(128,128,128,0.85)'], [1, 'rgba(128,128,128,0)']]),
  feather: (c) => {
    c.save(); c.translate(MID, MID); c.rotate(0.35);
    c.beginPath(); c.moveTo(0, -112); c.bezierCurveTo(58, -70, 50, 40, 6, 84); c.bezierCurveTo(-46, 44, -52, -60, 0, -112);
    c.fillStyle = '#8c8c8c'; c.fill(); c.strokeStyle = SHADE; c.lineWidth = 5; c.stroke();
    c.beginPath(); c.moveTo(0, -112); c.bezierCurveTo(-44, -60, -46, 30, 0, 80); c.lineTo(0, -112); c.fillStyle = 'rgba(255,255,255,0.45)'; c.fill();
    c.lineWidth = 4; for (let y = -60; y < 60; y += 24) { c.beginPath(); c.moveTo(0, y + 14); c.lineTo(30, y - 6); c.moveTo(0, y + 14); c.lineTo(-28, y - 6); c.stroke(); }
    c.lineWidth = 7; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, -84); c.quadraticCurveTo(8, 40, 0, 116); c.stroke(); c.restore();
  },
  crumb: (c) => sticker(c, () => starPath(c, 5, 86, 74, 0.3, (i) => 0.85 + ((i * 37) % 10) / 45), () => {
    disc(c, 100, 92, 44, 'rgba(255,255,255,0.4)'); for (const [x, y] of [[150, 150], [104, 160], [160, 104]] as const) disc(c, x, y, 9, SHADE);
  }, 16),
  note: (c) => twoTone(c, (w) => {
    noteHead(c, 98, 184); c.lineWidth = w ? 26 : 1; c.fill(); if (w) c.stroke();
    c.lineWidth = w ? 34 : 14; c.beginPath(); c.moveTo(126, 176); c.lineTo(126, 52); c.quadraticCurveTo(140, 92, 186, 116); c.stroke();
  }),
  notes: (c) => twoTone(c, (w) => {
    for (const [x, y] of [[74, 192], [176, 172]] as const) { noteHead(c, x, y); c.lineWidth = w ? 26 : 1; c.fill(); if (w) c.stroke(); }
    c.lineWidth = w ? 34 : 14; c.beginPath(); c.moveTo(102, 184); c.lineTo(102, 76); c.lineTo(204, 56); c.lineTo(204, 164); c.stroke();
    c.lineWidth = w ? 44 : 24; c.beginPath(); c.moveTo(104, 84); c.lineTo(202, 64); c.stroke();
  }),
  zed: (c) => twoTone(c, (w) => { c.lineWidth = w ? 62 : 34; c.beginPath(); c.moveTo(66, 66); c.lineTo(190, 66); c.lineTo(66, 190); c.lineTo(190, 190); c.stroke(); }),
  bang: (c) => twoTone(c, (w) => {
    const g = w ? 14 : 0;
    c.beginPath(); c.moveTo(92 - g, 34 - g); c.lineTo(164 + g, 34 - g); c.lineTo(146 + g, 162 + g); c.lineTo(110 - g, 162 + g); c.closePath(); c.fill();
    c.lineWidth = 12; c.stroke(); c.beginPath(); c.arc(MID, 210, 22 + g, 0, TAU); c.fill();
  }),
  paper: (c) => { c.fillStyle = '#8c8c8c'; c.fillRect(66, 40, 124, 176); c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.moveTo(66, 40); c.lineTo(190, 40); c.lineTo(66, 170); c.fill(); },
  streak: (c) => {
    const g = c.createLinearGradient(6, 0, 250, 0);
    g.addColorStop(0, 'rgba(128,128,128,0)'); g.addColorStop(0.6, 'rgba(160,160,160,0.75)'); g.addColorStop(0.92, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0.9)');
    c.fillStyle = g; c.beginPath(); c.moveTo(4, MID); c.quadraticCurveTo(170, 74, 238, 92); c.quadraticCurveTo(262, MID, 238, 164); c.quadraticCurveTo(170, 182, 4, MID); c.fill();
  },
  claws: (c) => {
    for (const [i, x] of [62, 106, 150, 194].entries()) {
      const top = 34 + Math.abs(i - 1.5) * 14, bottom = 222 - Math.abs(i - 1.5) * 16;
      const slash = (w: number, col: string) => { c.fillStyle = col; c.beginPath(); c.moveTo(x + 22, top); c.quadraticCurveTo(x + 14 + w, MID, x - 22, bottom); c.quadraticCurveTo(x + 6 - w, MID, x + 22, top); c.fill(); };
      slash(20, LINE); slash(11, '#a0a0a0'); slash(5, WHITE);
    }
  },
  arc: (c) => {
    const g = c.createConicGradient(Math.PI * 0.9, MID, MID);
    g.addColorStop(0, 'rgba(128,128,128,0)'); g.addColorStop(0.1, 'rgba(128,128,128,0)'); g.addColorStop(0.55, 'rgba(210,210,210,0.8)'); g.addColorStop(0.62, 'rgba(255,255,255,1)'); g.addColorStop(0.63, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.beginPath(); c.arc(MID, MID, 118, 0, TAU); c.arc(MID, MID + 16, 78, 0, TAU, true); c.fill('evenodd');
  },
  drop: (c) => sticker(c, () => { c.beginPath(); c.moveTo(MID, 34); c.bezierCurveTo(150, 90, 192, 124, 192, 160); c.arc(MID, 160, 64, 0, Math.PI); c.bezierCurveTo(64, 124, 106, 90, MID, 34); }, () => disc(c, 104, 146, 22, 'rgba(255,255,255,0.8)'), 12),
  paw: (c) => {
    const pads = (g: number, col: string) => {
      c.fillStyle = col; c.beginPath(); c.ellipse(MID, 170, 58 + g, 46 + g, 0, 0, TAU); c.fill();
      for (const [x, y, r] of [[56, 108, -0.4], [100, 66, -0.12], [156, 66, 0.12], [200, 108, 0.4]] as const) { c.beginPath(); c.ellipse(x, y, 22 + g, 30 + g, r, 0, TAU); c.fill(); }
    };
    pads(9, LINE); pads(0, '#8e8e8e'); disc(c, 110, 156, 16, 'rgba(255,255,255,0.4)');
  },
  heart: (c) => sticker(c, () => { c.beginPath(); c.moveTo(MID, 210); c.bezierCurveTo(10, 130, 40, 34, MID, 84); c.bezierCurveTo(216, 34, 246, 130, MID, 210); }, () => disc(c, 88, 96, 26, 'rgba(255,255,255,0.7)'), 16),
  rays: (c) => {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU, w = i % 2 ? 0.07 : 0.12, r = i % 2 ? 100 : 124;
      const g = c.createRadialGradient(MID, MID, 10, MID, MID, r);
      g.addColorStop(0, 'rgba(230,230,230,0.9)'); g.addColorStop(0.45, 'rgba(140,140,140,0.6)'); g.addColorStop(1, 'rgba(128,128,128,0)');
      c.fillStyle = g; c.beginPath(); c.moveTo(MID, MID); c.arc(MID, MID, r, a - w, a + w); c.fill();
    }
  },
  splat: (c) => {
    for (const [col, k] of [[SHADE, 1], [TINT, 0.88]] as const) {
      disc(c, MID, MID, 62 * k, col);
      for (let i = 0; i < 9; i++) { const a = i * 0.7 + (i % 3) * 0.2, r = 58 + ((i * 53) % 34); disc(c, MID + Math.cos(a) * r, MID + Math.sin(a) * r, (12 + ((i * 29) % 15)) * k, col); }
    }
    disc(c, 108, 104, 14, 'rgba(255,255,255,0.55)');
  },
  /** A pinch of cushion stuffing. */
  tuft: (c) => {
    for (const [r, n, size, col] of [[66, 17, 24, '#626262'], [52, 13, 27, '#787878'], [26, 7, 32, '#8e8e8e']] as const) {
      for (let i = 0; i < n; i++) { const a = (i / n) * TAU, k = r * (0.8 + ((i * 37) % 11) / 26); disc(c, MID + Math.cos(a) * k * 1.15, MID + Math.sin(a) * k * 0.85, size * (0.6 + ((i * 23) % 7) / 12), col); }
    }
    disc(c, 110, 108, 26, '#a8a8a8');
  },
  spikes: (c) => {
    const j = (i: number) => (i % 2 ? 1 : 0.78 + ((i * 47) % 23) / 100);
    c.lineJoin = 'round';
    starPath(c, 13, 122, 78, 0, j); c.fillStyle = SHADE; c.fill();
    starPath(c, 13, 108, 70, 0, j); c.fillStyle = TINT; c.fill();
    starPath(c, 13, 66, 42, 0, j); c.fillStyle = '#e8e8e8'; c.fill();
  },
  dashes: (c) => { for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU, r = i % 2 ? 78 : 58; c.save(); c.translate(MID, MID); c.rotate(a); c.fillStyle = '#a0a0a0'; c.beginPath(); c.moveTo(r, 0); c.quadraticCurveTo(108, -5, 122, 0); c.quadraticCurveTo(108, 5, r, 0); c.fill(); c.restore(); } },
  swirl: (c) => {
    c.lineCap = 'round';
    for (let arm = 0; arm < 3; arm++) for (let i = 0; i < 46; i++) {
      const t = i / 46, a = (arm / 3) * TAU + t * 3.6, r = 16 + t * 100;
      disc(c, MID + Math.cos(a) * r, MID + Math.sin(a) * r, 3 + Math.sin(t * Math.PI) * 10, `rgba(${165 - t * 35},${165 - t * 35},${165 - t * 35},${(1 - t * 0.6).toFixed(2)})`);
    }
  },
  shard: (c) => sticker(c, () => { c.beginPath(); c.moveTo(60, 200); c.lineTo(108, 48); c.lineTo(206, 158); c.closePath(); }, () => { c.fillStyle = 'rgba(255,255,255,0.7)'; c.beginPath(); c.moveTo(60, 200); c.lineTo(108, 48); c.lineTo(128, 120); c.fill(); }, 12),
  bubble: (c) => { radial(c, [[0, 'rgba(160,160,160,0.05)'], [0.75, 'rgba(160,160,160,0.18)'], [0.93, 'rgba(220,220,220,0.9)'], [1, 'rgba(200,200,200,0)']], 104); disc(c, 96, 92, 16, 'rgba(255,255,255,0.95)'); },
  ribbon: (c) => {
    c.lineJoin = c.lineCap = 'round';
    for (const [col, w] of [[SHADE, 34], ['#9a9a9a', 24]] as const) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(80, 28); c.bezierCurveTo(230, 70, 20, 110, 128, 132); c.bezierCurveTo(230, 160, 40, 190, 172, 230); c.stroke(); }
  },
  catFace: (c) => sticker(c, () => {
    c.beginPath(); c.moveTo(46, 140); c.lineTo(52, 40); c.lineTo(104, 78); c.quadraticCurveTo(MID, 72, 152, 78); c.lineTo(204, 40); c.lineTo(210, 140);
    c.bezierCurveTo(214, 226, 42, 226, 46, 140);
  }, () => {
    disc(c, 96, 104, 46, 'rgba(255,255,255,0.28)');
    c.strokeStyle = '#1e1e1e'; c.lineWidth = 10; c.lineCap = 'round';
    for (const x of [88, 168]) { c.beginPath(); c.arc(x, 146, 15, Math.PI, 0); c.stroke(); }
    c.beginPath(); c.arc(118, 172, 10, 0, Math.PI); c.stroke(); c.beginPath(); c.arc(138, 172, 10, 0, Math.PI); c.stroke();
  }, 22),
  steam: (c) => { c.lineCap = 'round'; for (let i = 0; i < 7; i++) { c.strokeStyle = 'rgba(200,200,200,0.16)'; c.lineWidth = 58 - i * 8; c.beginPath(); c.moveTo(112, 214); c.bezierCurveTo(60, 150, 200, 120, 140, 42); c.stroke(); } },
  pin: (c) => sticker(c, () => { c.beginPath(); c.arc(MID, 96, 62, Math.PI * 0.86, Math.PI * 0.14); c.lineTo(MID, 222); c.closePath(); }, () => { disc(c, MID, 98, 30, WHITE); disc(c, MID, 98, 15, LINE); }, 18),
} satisfies Record<string, (c: Ctx) => void>;

export type SpriteName = keyof typeof PAINT;
export const SPRITES = Object.keys(PAINT) as SpriteName[];
export const SPRITE = Object.fromEntries(SPRITES.map((n, i) => [n, i])) as Record<SpriteName, number>;

/** Painted once per page; each match uploads it again because textures die with their scene. */
let sheet: HTMLCanvasElement | null = null;

function paintSheet(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = COLS * CELL; canvas.height = ROWS * CELL;
  const c = canvas.getContext('2d');
  if (!c) return canvas;
  SPRITES.forEach((name, i) => {
    c.save();
    c.translate((i % COLS) * CELL, Math.floor(i / COLS) * CELL);
    c.beginPath(); c.rect(2, 2, CELL - 4, CELL - 4); c.clip();
    (PAINT[name] as (c: Ctx) => void)(c);
    c.restore();
  });
  return canvas;
}

export function createAtlas(): CanvasTexture {
  sheet ??= paintSheet();
  const t = new CanvasTexture(sheet);
  t.colorSpace = NoColorSpace;
  // Premultiplied, so mip levels do not pull dark fringes from the empty background.
  t.premultiplyAlpha = true;
  t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter;
  t.anisotropy = 4;
  return t;
}
