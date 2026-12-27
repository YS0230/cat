import { makeRng } from './rng.ts';

type C = CanvasRenderingContext2D;
type Draw = (c: C, w: number, h: number, arg: string) => void;
const FONT = '"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';
const TAU = Math.PI * 2;

function rr(c: C, x: number, y: number, w: number, h: number, r: number, fill: string): void {
  c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill();
}
function dot(c: C, x: number, y: number, r: number, fill: string, ry = r): void {
  c.fillStyle = fill; c.beginPath(); c.ellipse(x, y, r, ry, 0, 0, TAU); c.fill();
}
function text(c: C, s: string, x: number, y: number, px: number, fill: string, weight = 800, max?: number): void {
  c.fillStyle = fill; c.font = `${weight} ${px}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, x, y, max);
}
function grad(c: C, w: number, h: number, stops: readonly string[]): void {
  const g = c.createLinearGradient(0, 0, 0, h);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  c.fillStyle = g; c.fillRect(0, 0, w, h);
}
/** The game's own cat-face logo. */
function cat(c: C, x: number, y: number, r: number, fur: string, ink = '#3a2b2b', blush = '#ff9d9d'): void {
  c.fillStyle = fur;
  for (const s of [-1, 1]) { c.beginPath(); c.moveTo(x + s * r * 0.92, y - r * 0.15); c.lineTo(x + s * r * 0.82, y - r * 1.12); c.lineTo(x + s * r * 0.15, y - r * 0.72); c.fill(); }
  dot(c, x, y, r, fur, r * 0.84);
  dot(c, x - r * 0.4, y - r * 0.02, r * 0.12, ink, r * 0.17); dot(c, x + r * 0.4, y - r * 0.02, r * 0.12, ink, r * 0.17);
  dot(c, x - r * 0.62, y + r * 0.3, r * 0.15, blush, r * 0.09); dot(c, x + r * 0.62, y + r * 0.3, r * 0.15, blush, r * 0.09);
  c.strokeStyle = ink; c.lineWidth = Math.max(1, r * 0.07); c.lineCap = 'round';
  c.beginPath(); c.arc(x - r * 0.13, y + r * 0.24, r * 0.13, 0, Math.PI); c.stroke();
  c.beginPath(); c.arc(x + r * 0.13, y + r * 0.24, r * 0.13, 0, Math.PI); c.stroke();
}
function paw(c: C, x: number, y: number, r: number, fill: string): void {
  dot(c, x, y + r * 0.25, r * 0.5, fill, r * 0.42);
  for (const [dx, dy] of [[-0.62, -0.15], [-0.24, -0.5], [0.24, -0.5], [0.62, -0.15]] as const) dot(c, x + dx * r, y + dy * r, r * 0.2, fill, r * 0.26);
}
function fish(c: C, x: number, y: number, r: number, fill: string, dir = 1): void {
  c.fillStyle = fill; c.beginPath(); c.ellipse(x, y, r, r * 0.55, 0, 0, TAU); c.fill();
  c.beginPath(); c.moveTo(x - dir * r * 0.8, y); c.lineTo(x - dir * r * 1.5, y - r * 0.5); c.lineTo(x - dir * r * 1.5, y + r * 0.5); c.fill();
  dot(c, x + dir * r * 0.5, y - r * 0.1, r * 0.1, '#26323a');
}
/** Woven look for rugs. */
function threads(c: C, w: number, h: number, seed: string): void {
  const rng = makeRng(seed);
  for (let i = 0; i < (w * h) / 40; i++) { c.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,.055)' : 'rgba(40,20,10,.06)'; c.fillRect(rng() * w, rng() * h, 1 + rng() * 5, 1.4); }
}

const BRAND = [
  ['#ff8a4c', '#fff3dd', '鮭魚'], ['#3fa7a0', '#eafff8', '鮪魚'], ['#f2b632', '#fffbe6', '雞肉'], ['#e2607f', '#fff0f2', '鮮蝦'],
  ['#5b7bd5', '#eef3ff', '海鮮'], ['#79b04a', '#f6ffe8', '田園'],
] as const;
const brand = (arg: string) => BRAND[Number(arg) % BRAND.length]!;

const art: Record<string, Draw> = {
  portrait: (c, w, h) => { grad(c, w, h, ['#2f5d62', '#23454c']); dot(c, w / 2, h * 1.02, w * 0.42, '#c94f4f', h * 0.32); cat(c, w / 2, h * 0.46, w * 0.31, '#f4a259'); c.fillStyle = '#d9853c'; for (const d of [-1, 0, 1]) c.fillRect(w / 2 + d * 18 - 4, h * 0.27, 8, 24); rr(c, w * 0.33, h * 0.72, w * 0.34, 14, 7, '#f6d55c'); dot(c, w / 2, h * 0.76, 10, '#fff3b0'); },
  shapes: (c, w, h) => { grad(c, w, h, ['#f7ead6', '#f3dfc1']); dot(c, w * 0.36, h * 0.34, w * 0.24, '#e76f51'); rr(c, w * 0.42, h * 0.42, w * 0.44, h * 0.34, 60, '#2a9d8f'); dot(c, w * 0.3, h * 0.72, w * 0.17, '#e9c46a'); c.strokeStyle = '#264653'; c.lineWidth = 5; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(w * 0.68, h * 0.24, 14 + i * 13, Math.PI, TAU); c.stroke(); } },
  sea: (c, w, h) => { grad(c, w, h, ['#ffd9a0', '#ff9e80', '#6fb7c4', '#2b7a8c']); dot(c, w * 0.62, h * 0.36, w * 0.14, '#fff6d8'); c.fillStyle = '#3c5a73'; c.beginPath(); c.moveTo(0, h * 0.62); c.lineTo(w * 0.28, h * 0.36); c.lineTo(w * 0.6, h * 0.64); c.fill(); c.fillStyle = '#557a94'; c.beginPath(); c.moveTo(w * 0.3, h * 0.64); c.lineTo(w * 0.72, h * 0.44); c.lineTo(w, h * 0.64); c.fill(); for (let i = 0; i < 5; i++) { c.fillStyle = 'rgba(255,255,255,.3)'; c.fillRect(w * (0.45 + 0.05 * i), h * (0.68 + 0.05 * i), w * 0.3, 4); } },
  fish: (c, w, h) => { grad(c, w, h, ['#d5efe9', '#a9dcd4']); fish(c, w * 0.55, h * 0.3, 52, '#ff8a5c'); fish(c, w * 0.42, h * 0.54, 44, '#f6c445', -1); fish(c, w * 0.56, h * 0.77, 48, '#3d7ea6'); },
  moon: (c, w, h) => { grad(c, w, h, ['#1f2a54', '#473d78', '#c0688a']); dot(c, w * 0.5, h * 0.4, w * 0.3, '#ffeeb8'); for (let i = 0; i < 26; i++) dot(c, (i * 97) % w, (i * 61) % (h * 0.6), 2, '#fff'); c.fillStyle = '#17193a'; c.fillRect(0, h * 0.8, w, h * 0.2); cat(c, w * 0.5, h * 0.66, 38, '#17193a', '#ffe27a', '#17193a'); dot(c, w * 0.5, h * 0.83, 44, '#17193a', 50); },
  latte: (c, w, h) => { grad(c, w, h, ['#f5e3cc', '#ebcfae']); dot(c, w / 2, h * 0.44, w * 0.38, '#fffaf2'); dot(c, w / 2, h * 0.44, w * 0.31, '#a9693c'); cat(c, w / 2, h * 0.45, w * 0.17, '#fbeedd', '#8a4f28', '#e9b48f'); text(c, 'MEOW', w / 2, h * 0.82, 46, '#6b3f22', 900); text(c, 'COFFEE', w / 2, h * 0.91, 22, '#a9693c', 700); },
};
const ART = Object.values(art);

const rugs: Record<string, Draw> = {
  lounge: (c, w, h) => {
    c.fillStyle = '#e9d9bd'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#2f7f7a'; c.lineWidth = 16; c.strokeRect(24, 24, w - 48, h - 48); c.lineWidth = 4; c.strokeStyle = '#d9694a'; c.strokeRect(46, 46, w - 92, h - 92);
    for (let y = 0; y < 5; y++) for (let x = 0; x < 6; x++) { const cx = 90 + (x * (w - 180)) / 5, cy = 88 + (y * (h - 176)) / 4, k = (x + y) % 2; c.fillStyle = k ? '#2f7f7a' : '#d9694a'; c.beginPath(); c.moveTo(cx, cy - 34); c.lineTo(cx + 38, cy); c.lineTo(cx, cy + 34); c.lineTo(cx - 38, cy); c.fill(); dot(c, cx, cy, 13, '#f1c766'); }
    threads(c, w, h, 'a');
  },
  velvet: (c, w, h) => { c.fillStyle = '#7d3b4c'; c.fillRect(0, 0, w, h); c.strokeStyle = '#d8a96a'; c.lineWidth = 7; c.strokeRect(22, 22, w - 44, h - 44); c.lineWidth = 2; c.strokeRect(38, 38, w - 76, h - 76); c.lineWidth = 3; for (let y = 0; y < 6; y++) for (let x = 0; x < 7; x++) { const cx = 74 + (x * (w - 148)) / 6, cy = 72 + (y * (h - 144)) / 5; for (let i = 3; i > 0; i--) { c.strokeStyle = i % 2 ? '#d8a96a' : '#b0647a'; c.beginPath(); c.arc(cx, cy + 20, i * 11, Math.PI, TAU); c.stroke(); } } threads(c, w, h, 'v'); },
  store: (c, w, h) => { c.fillStyle = '#ffcf4a'; c.fillRect(0, 0, w, h); for (let i = -h; i < w + h; i += 74) { c.strokeStyle = '#ffdd7d'; c.lineWidth = 26; c.beginPath(); c.moveTo(i, 0); c.lineTo(i + h, h); c.stroke(); } c.strokeStyle = '#2d88b8'; c.lineWidth = 18; c.strokeRect(20, 20, w - 40, h - 40); paw(c, w / 2, h / 2, 96, '#2d88b8'); threads(c, w, h, 's'); },
  study: (c, w, h) => { c.fillStyle = '#35607a'; c.fillRect(0, 0, w, h); for (let i = 0; i < 9; i++) { c.fillStyle = ['#f3e4c8', '#e8a13d', '#35607a'][i % 3]!; c.fillRect(0, 20 + i * (h / 9), w, i % 3 === 2 ? 4 : 11); } threads(c, w, h, 'b'); },
  play: (c, w, h) => { c.fillStyle = '#8cc6b0'; c.fillRect(0, 0, w, h); for (const [x, y, r, k] of [[0.2, 0.3, 90, '#f7d774'], [0.8, 0.2, 70, '#f29b7f'], [0.72, 0.76, 104, '#5f9fb5'], [0.25, 0.8, 62, '#f3efe0']] as const) dot(c, x * w, y * h, r, k); paw(c, w * 0.5, h * 0.5, 74, '#fffaf0'); paw(c, w * 0.72, h * 0.76, 42, '#8cc6b0'); fish(c, w * 0.22, h * 0.3, 40, '#e07a5f'); threads(c, w, h, 'c'); },
  round: (c, w, h) => { const k = ['#d9694a', '#f3e4c8', '#efb556', '#f3e4c8', '#2f7f7a', '#f3e4c8', '#d9694a', '#f7eedb']; c.fillStyle = k[0]!; c.fillRect(0, 0, w, h); k.forEach((f, i) => dot(c, w / 2, h / 2, (w / 2) * (1 - i * 0.12), f)); cat(c, w / 2, h / 2 + 4, 34, '#d9694a', '#4a2a22', '#f7b59f'); threads(c, w, h, 'd'); },
  roundcafe: (c, w, h) => { const k = ['#2c4a3e', '#d8b46c', '#2c4a3e', '#efe2cc', '#d99a9a', '#efe2cc']; c.fillStyle = k[0]!; c.fillRect(0, 0, w, h); k.forEach((f, i) => dot(c, w / 2, h / 2, (w / 2) * (1 - [0, 0.1, 0.13, 0.32, 0.38, 0.62][i]!), f)); for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; paw(c, w / 2 + Math.cos(a) * w * 0.39, h / 2 + Math.sin(a) * w * 0.39, 17, '#d8b46c'); } threads(c, w, h, 'e'); },
  mat: (c, w, h) => { c.fillStyle = '#ef6f4d'; c.fillRect(0, 0, w, h); c.strokeStyle = '#ffe9b8'; c.lineWidth = 10; c.strokeRect(18, 18, w - 36, h - 36); text(c, '免費試吃', w / 2, h / 2, 96, '#fff6dc', 900); threads(c, w, h, 'f'); },
};

/** name -> [width, height, draw] */
export const PAINTERS: Record<string, readonly [number, number, Draw]> = {
  art: [224, 288, (c, w, h, a) => ART[Number(a) % ART.length]!(c, w, h, '')],
  rug: [448, 384, (c, w, h, a) => rugs[a]!(c, w, h, '')],
  spine: [32, 144, (c, w, h, a) => {
    const k = ['#c8553d', '#2a6f77', '#e0a43a', '#475a8c', '#7a9e59', '#8c4a6b', '#e8dcc3', '#3e3a4f', '#d97b93', '#5aa7b0'], i = Number(a), f = k[i % k.length]!;
    c.fillStyle = f; c.fillRect(0, 0, w, h);
    const ink = i % 10 === 6 ? '#7b4a34' : '#fdeec9';
    c.fillStyle = ink; c.fillRect(0, 12, w, 4); c.fillRect(0, h - 18, w, 4);
    if (i % 3 === 0) paw(c, w / 2, h - 34, 9, ink);
    [...'貓的一百種日常好奇夜行魚罐物語'].slice(i % 9, (i % 9) + 4).forEach((ch, n) => text(c, ch, w / 2, 32 + n * 18, 16, ink, 700));
  }],
  can: [224, 72, (c, w, h, a) => { const [k, l, t] = brand(a); c.fillStyle = k; c.fillRect(0, 0, w, h); c.fillStyle = l; c.fillRect(0, h * 0.72, w, h * 0.12); for (const x of [w * 0.25, w * 0.75]) { dot(c, x, h * 0.42, 29, l); cat(c, x, h * 0.46, 17, k); } text(c, t, w * 0.5, h * 0.4, 24, l, 900); }],
  bag: [160, 224, (c, w, h, a) => {
    const [k, l, t] = brand(a); grad(c, w, h, [l, k, k]); c.fillStyle = k; c.fillRect(0, 0, w, 26); c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(0, 26, w, 3);
    dot(c, w / 2, 88, 50, '#fff'); cat(c, w / 2, 94, 33, k); text(c, '喵喵糧', w / 2, 156, 34, '#fff', 900); rr(c, 24, 178, w - 48, 28, 14, l); text(c, `${t}口味`, w / 2, 193, 19, '#5a3a2c', 800);
  }],
  litter: [160, 160, (c, w, h, a) => { const k = ['#4aa3c7', '#6fb98f', '#b18ad0'][Number(a) % 3]!; c.fillStyle = '#f7fbfd'; c.fillRect(0, 0, w, h); c.fillStyle = k; c.fillRect(0, 0, w, 52); c.beginPath(); c.moveTo(0, h); c.quadraticCurveTo(w * 0.3, h * 0.62, w * 0.6, h * 0.82); c.quadraticCurveTo(w * 0.8, h * 0.95, w, h * 0.74); c.lineTo(w, h); c.fill(); text(c, '貓砂', w / 2, 28, 36, '#fff', 900); cat(c, w / 2, 92, 28, k); }],
  toybox: [112, 144, (c, w, h, a) => { const k = ['#f25f5c', '#ffb703', '#219ebc', '#8ac926', '#b56edb'][Number(a) % 5]!; c.fillStyle = k; c.fillRect(0, 0, w, h); rr(c, 12, 42, w - 24, 62, 12, '#fffdf4'); if (Number(a) % 2) fish(c, w / 2 + 5, 73, 24, k); else paw(c, w / 2, 74, 27, k); text(c, '玩具', w / 2, 23, 25, '#fffdf4', 900); text(c, 'PLAY!', w / 2, 122, 19, '#fffdf4', 900); }],
  snack: [80, 112, (c, w, h, a) => { const [k, l, t] = brand(a); c.fillStyle = k; c.fillRect(0, 0, w, h); dot(c, w / 2, 0, 13, '#7a5a48'); dot(c, w / 2, 60, 28, l); fish(c, w / 2 + 4, 60, 17, k); text(c, t, w / 2, 97, 18, l, 900); }],
  tv: [320, 192, (c, w, h) => { grad(c, w, h, ['#4cc9f0', '#2a86c9', '#1b4f91']); for (let i = 0; i < 9; i++) dot(c, 30 + ((i * 71) % 270), 20 + ((i * 47) % 130), 4 + (i % 3) * 3, 'rgba(255,255,255,.55)'); fish(c, 190, 84, 46, '#ff9f1c'); c.fillStyle = '#fff'; c.fillRect(196, 60, 11, 48); fish(c, 80, 130, 26, '#f94f7c'); fish(c, 262, 146, 20, '#ffe066', -1); c.fillStyle = '#e9c46a'; c.fillRect(0, h - 18, w, 18); }],
  laptop: [160, 104, (c, w, h) => { grad(c, w, h, ['#fdf6e8', '#f0e0c6']); c.fillStyle = '#35607a'; c.fillRect(0, 0, w, 14); cat(c, 40, 62, 22, '#f4a259'); for (let i = 0; i < 5; i++) { c.fillStyle = i ? '#b9a78a' : '#d9694a'; c.fillRect(78, 32 + i * 12, 66 - i * 7, 6); } }],
  clock: [128, 128, (c, w) => { c.fillStyle = '#fff8e8'; c.fillRect(0, 0, w, w); const m = w / 2; for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; dot(c, m + Math.sin(a) * 50, m - Math.cos(a) * 50, i % 3 ? 3 : 6, '#6b4630'); } c.strokeStyle = '#3a2a22'; c.lineCap = 'round'; c.lineWidth = 7; c.beginPath(); c.moveTo(m, m); c.lineTo(m + 24, m - 15); c.stroke(); c.lineWidth = 5; c.beginPath(); c.moveTo(m, m); c.lineTo(m - 9, m - 40); c.stroke(); dot(c, m, m, 7, '#d9694a'); }],
  menu: [224, 320, (c, w, h) => { c.fillStyle = '#2b3a35'; c.fillRect(0, 0, w, h); text(c, '今日推薦', w / 2, 44, 40, '#ffe3a6', 900); cat(c, w / 2, 116, 34, '#f7efe2', '#2b3a35', '#e59a9a'); ['貓掌拿鐵 150', '草莓蛋糕 120', '魚形鬆餅 160'].forEach((t, i) => text(c, t, w / 2, 190 + i * 36, 25, ['#fff7ea', '#ffc4bd', '#cfead8'][i]!, 700)); }],
  board: [512, 200, (c, w, h) => {
    c.fillStyle = '#26352f'; c.fillRect(0, 0, w, h); text(c, '貓 咪 咖 啡 廳', w / 2, 34, 36, '#ffe0a3', 900); c.fillStyle = '#d8b46c'; c.fillRect(40, 60, w - 80, 3);
    const rows = [['義式濃縮', '90'], ['貓掌拿鐵', '150'], ['抹茶歐蕾', '160'], ['草莓蛋糕', '120'], ['馬卡龍', '80'], ['鮮魚鬆餅', '170']];
    rows.forEach(([a, b], i) => { const x = i < 3 ? 130 : 370, y = 90 + (i % 3) * 38; text(c, a!, x - 24, y, 26, '#f8f1e4', 700); text(c, b!, x + 72, y, 26, '#ffc08a', 800); });
  }],
  sign: [352, 80, (c, w, h, a) => { const [t, bg, fg] = a.split('|'); c.fillStyle = `#${bg ?? '2d88b8'}`; c.fillRect(0, 0, w, h); paw(c, 44, h / 2, 23, `#${fg ?? 'ffffff'}`); text(c, t ?? '', w / 2 + 24, h / 2 + 3, 50, `#${fg ?? 'ffffff'}`, 900, w - 100); }],
  view: [512, 288, (c, w, h, a) => {
    const rng = makeRng(a);
    grad(c, w, h, ['#8fd0f5', '#c9ebfb', '#fff4d9']);
    for (let i = 0; i < 6; i++) { const x = rng() * w, y = 26 + rng() * 80; for (let k = 0; k < 4; k++) dot(c, x + k * 17, y + (k % 2) * -8, 17, 'rgba(255,255,255,.9)', 12); }
    if (a === 'garden') {
      dot(c, w * 0.25, h * 1.05, w * 0.5, '#a9d49a', h * 0.42); dot(c, w * 0.85, h * 1.1, w * 0.5, '#8cc285', h * 0.46);
      for (let i = 0; i < 9; i++) { const x = (i + 0.4 + rng() * 0.4) * (w / 9), y = h * (0.62 + rng() * 0.1); c.fillStyle = '#9b7355'; c.fillRect(x - 4, y, 8, 60); for (const [dx, dy] of [[-15, 4], [15, 4], [0, -14], [0, 4]] as const) dot(c, x + dx, y + dy, 23, ['#6fae6b', '#84c077', '#5f9f66'][i % 3]!); }
      c.fillStyle = '#fbf6ea'; for (let x = 6; x < w; x += 24) { rr(c, x, h * 0.84, 13, h * 0.16, 5, '#fbf6ea'); } c.fillRect(0, h * 0.89, w, 7);
    } else {
      for (let i = 0; i < 9; i++) { const bw = 62, x = i * 58 - 6, bh = 100 + rng() * 85, k = ['#f3b89a', '#f6d9a0', '#a9cfd0', '#e9a3a0', '#cfc1e0'][i % 5]!; rr(c, x, h - bh, bw, bh + 10, 4, k); c.fillStyle = 'rgba(255,255,255,.75)'; for (let y = 0; y < 4; y++) for (let q = 0; q < 3; q++) c.fillRect(x + 9 + q * 17, h - bh + 14 + y * 25, 10, 14); }
      c.fillStyle = '#8f98a3'; c.fillRect(0, h - 26, w, 26); c.fillStyle = '#e8e4da'; c.fillRect(0, h - 34, w, 9);
      for (const x of [110, 300, 460]) { dot(c, x, h - 66, 27, '#7dbb78'); dot(c, x + 17, h - 54, 20, '#8fca86'); c.fillStyle = '#8a6549'; c.fillRect(x - 3, h - 48, 7, 24); }
    }
  }],
  boxprint: [144, 112, (c, w, h, a) => { c.fillStyle = a === 'label' ? '#d3a26c' : '#d8aa74'; c.fillRect(0, 0, w, h); if (a === 'label') { rr(c, 14, 20, w - 28, h - 40, 6, '#fff9ea'); text(c, '勿碰！', w / 2, h / 2 + 2, 40, '#c8442f', 900); } else { cat(c, w * 0.32, h * 0.56, 25, '#9a6a3a', '#d8aa74', '#d8aa74'); c.strokeStyle = '#9a6a3a'; c.lineWidth = 5; for (const x of [94, 118]) { c.beginPath(); c.moveTo(x, 80); c.lineTo(x, 36); c.moveTo(x - 9, 48); c.lineTo(x, 34); c.lineTo(x + 9, 48); c.stroke(); } } }],
  price: [72, 40, (c, w, h, a) => { c.fillStyle = '#fff4c9'; c.fillRect(0, 0, w, h); c.fillStyle = '#e4572e'; c.fillRect(0, 0, w, 11); text(c, `$${[99, 149, 59, 280][Number(a) % 4]}`, w / 2, 26, 22, '#c8361d', 900); }],
  sale: [224, 160, (c, w, h) => { c.fillStyle = '#e4483b'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffd23f'; c.beginPath(); for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU, r = i % 2 ? 62 : 76; c.lineTo(w / 2 + Math.cos(a) * r * 1.32, h / 2 + Math.sin(a) * r); } c.fill(); text(c, '特價', w / 2, h / 2 - 10, 62, '#c42b20', 900); text(c, '買一送一', w / 2, h / 2 + 36, 25, '#7a1c14', 900); }],
  tank: [288, 176, (c, w, h) => { grad(c, w, h, ['#7fe3ee', '#3bb1cf', '#2587b3']); for (const x of [34, 70, 214, 250]) { c.strokeStyle = '#4fb06d'; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, h); c.quadraticCurveTo(x - 20, h - 44, x + 6, h - 90); c.stroke(); } fish(c, 122, 58, 21, '#ff8a3d'); fish(c, 190, 92, 17, '#ffd84a', -1); fish(c, 86, 116, 15, '#ff6b8a'); for (let i = 0; i < 8; i++) dot(c, 150 + (i % 3) * 8, 20 + i * 17, 4, 'rgba(255,255,255,.7)'); c.fillStyle = '#f0d9a6'; c.fillRect(0, h - 18, w, 18); }],
  cookies: [96, 96, (c, w) => { c.fillStyle = '#d99a54'; c.fillRect(0, 0, w, w); for (const [x, y] of [[30, 30], [62, 26], [44, 54], [70, 62], [26, 68]] as const) dot(c, x, y, 8, '#5b3320'); }],
  latte: [96, 96, (c, w) => { c.fillStyle = '#b87a48'; c.fillRect(0, 0, w, w); cat(c, w / 2, w / 2 + 4, 25, '#fff3e2', '#b87a48', '#e9b48f'); }],
  poster: [160, 224, (c, w, h, a) => { const k = a === '1' ? ['#ffe08a', '#e4572e'] : ['#bfe8ef', '#2d88b8']; c.fillStyle = k[0]!; c.fillRect(0, 0, w, h); cat(c, w / 2, 112, 48, k[1]!, '#fff8e4', '#ffb3a0'); text(c, a === '1' ? '會員日' : '領養代替購買', w / 2, 32, a === '1' ? 38 : 24, k[1]!, 900); text(c, a === '1' ? '全店 88 折' : '給牠一個家', w / 2, 194, 26, k[1]!, 900); }],
  register: [96, 72, (c, w, h) => { grad(c, w, h, ['#1f6f8b', '#174a63']); text(c, '$ 888', w / 2, h / 2, 30, '#d6fff1', 900); }],
  lcd: [96, 32, (c, w, h) => { c.fillStyle = '#23352f'; c.fillRect(0, 0, w, h); text(c, 'READY', w / 2, h / 2 + 1, 20, '#9ff5b0', 900); }],
};
