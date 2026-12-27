import { DIM } from '@shared/maps/recipes.ts';
import { card, ceramic, fabric, glow, matte, metal, plush, print, satin, shade, wood } from '../kit/mats.ts';
import type { Mesher } from '../kit/mesher.ts';
import type { PropBuild, PropBuilder } from '../kit/propBuild.ts';
import { bookStack, crumbs, fishbone, flower, foliage, GREENS, mug, plate, puddle, tin, yarnBall } from './common.ts';

type Profile = readonly (readonly [number, number])[];
interface VaseLook { profile: Profile; c: number; c2: number; flowers: 'tulip' | 'daisy' | 'dry' | 'fern'; petals: readonly number[] }
const VASES: Record<string, VaseLook> = {
  teal: { c: 0x3fa39a, c2: 0xfff1d6, flowers: 'tulip', petals: [0xff7f6a, 0xffb347, 0xffe08a], profile: [[0, 0], [0.055, 0], [0.095, 0.05], [0.115, 0.12], [0.1, 0.19], [0.05, 0.25], [0.042, 0.29], [0.06, 0.32]] },
  gold: { c: 0xe0a53c, c2: 0x7e4c2c, flowers: 'dry', petals: [0xf0d9a8, 0xd99a5a, 0xf7e7c4], profile: [[0, 0], [0.05, 0], [0.06, 0.03], [0.085, 0.14], [0.08, 0.24], [0.045, 0.3], [0.055, 0.33]] },
  coral: { c: 0xf07f6a, c2: 0xfff1d6, flowers: 'fern', petals: [0xffffff, 0xffd9e0], profile: [[0, 0], [0.075, 0], [0.1, 0.04], [0.082, 0.14], [0.06, 0.26], [0.07, 0.36], [0.095, 0.42]] },
  white: { c: 0xfff8ee, c2: 0x5b8fc2, flowers: 'daisy', petals: [0xffffff, 0xff9fb4, 0xffe28a], profile: [[0, 0], [0.05, 0], [0.09, 0.05], [0.1, 0.11], [0.07, 0.18], [0.05, 0.21], [0.062, 0.24]] },
};

function vaseBody(m: Mesher, v: VaseLook): number {
  const top = v.profile[v.profile.length - 1]!, k = ceramic(v.c);
  m.lathe([...v.profile, [top[0] - 0.008, top[1] + 0.004], [top[0] - 0.016, top[1] - 0.03], [0.02, top[1] - 0.05]], 0, 0, 0, k, 20, { soft: true });
  const at = (y: number): number => { for (let i = 1; i < v.profile.length; i++) { const a = v.profile[i - 1]!, b = v.profile[i]!; if (y <= b[1]) return a[0] + ((b[0] - a[0]) * (y - a[1])) / Math.max(1e-6, b[1] - a[1]); } return top[0]; };
  for (const f of [0.3, 0.38, 0.62]) m.torus(at(top[1] * f) + 0.001, 0.0055, 0, top[1] * f, 0, ceramic(v.c2), 20, 5);
  return top[1];
}
function bouquet(m: Mesher, b: PropBuild, v: VaseLook, y: number): void {
  const stem = satin(v.flowers === 'dry' ? 0xb08a4a : 0x4f9a5a);
  const n = v.flowers === 'fern' ? 5 : 7;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, r = i === 0 ? 0.01 : 0.08 + (i % 3) * 0.025, h = 0.22 - r * 0.6 + (i % 2) * 0.04, x = Math.cos(a) * r, z = Math.sin(a) * r;
    m.tube([[0, y - 0.05, 0], [x * 0.4, y + h * 0.5, z * 0.4], [x, y + h, z]], 0.0055, stem, 0.004, 5);
    const c = v.petals[i % v.petals.length]!;
    if (v.flowers === 'tulip') m.lathe([[0, 0], [0.026, 0.012], [0.034, 0.035], [0.022, 0.066], [0, 0.05]], x, y + h, z, satin(c), 8, { soft: true });
    else if (v.flowers === 'daisy' || v.flowers === 'fern') flower(m, x, y + h, z, c, 0.045);
    else m.lathe([[0, 0], [0.018, 0.02], [0.022, 0.06], [0.01, 0.12], [0, 0.13]], x, y + h - 0.03, z, plush(c), 7, { soft: true });
  }
  m.at(0, y, 0, () => foliage(m, b, 7, v.flowers === 'fern' ? 0.26 : 0.15, 0.05, v.flowers === 'dry' ? [0xc9a765] : GREENS, [0.4, 1.1], 1));
}
const vase: PropBuilder = (b) => {
  const v = VASES[b.variant] ?? VASES.teal!, [dx, dy, dz] = b.drop, a = Math.atan2(dx, dz);
  if (!b.interactive) { bouquet(b.body, b, v, vaseBody(b.body, v)); return; }
  // Tips toward the drop spot, falls, and is replaced by shards where it lands.
  b.part([0, 0, 0], { to: { p: [dx, dy + 0.1, dz], r: [2.2 * Math.cos(a), 0, -2.2 * Math.sin(a)], s: 0.001 }, time: 0.5, arc: 0.12 }, (p) => bouquet(p, b, v, vaseBody(p, v)));
  b.debris([dx, dy, dz], (d) => {
    puddle(d, 0, 0.004, 0, 0.22, 0xa9d8e6);
    for (let i = 0; i < 13; i++) {
      const t = i * 2.4, r = 0.06 + (i % 5) * 0.055, s = 0.055 + (i % 3) * 0.025;
      d.at(Math.cos(t) * r, 0.012 + (i % 3) * 0.008, Math.sin(t) * r, () => d.prism([[0, 0], [s, s * 0.2], [s * 0.7, s], [s * 0.1, s * 0.7]], 0.011, -s / 2, -s / 2, 0, ceramic(i % 4 === 0 ? v.c2 : v.c)), -Math.PI / 2 + (i % 4) * 0.22, i, 0);
    }
    d.at(0.05, 0.03, -0.02, () => d.lathe(v.profile.slice(0, 3).map(([r, y]) => [r, y] as const), 0, 0, 0, ceramic(v.c), 14), 0.5);
    for (let i = 0; i < 4; i++) d.at(Math.cos(i * 1.7) * 0.16, 0.018, Math.sin(i * 1.7) * 0.16, () => { d.tube([[-0.1, 0, 0], [0.08, 0.004, 0]], 0.0055, satin(0x4f9a5a), 0.004, 5); flower(d, 0.1, 0.012, 0, v.petals[i % v.petals.length]!, 0.042); }, 0, i * 1.3);
  }, { delay: 0.42, time: 0.25 });
};

const cup: PropBuilder = (b) => {
  const t = b.theme, drink = b.variant === 'matcha' ? 0x9fc46a : b.variant === 'cocoa' ? 0x6b3a22 : 0xb87a48, c = b.variant === 'matcha' ? t.cream : t.accent;
  plate(b.body, 0, 0, 0, 0.095, 0xfffaf2, t.metal);
  b.part([0, 0.01, 0], { to: { p: [0.13, 0.045, 0.05], r: [0, 0.5, -1.5] }, arc: 0.05 }, (p) => { mug(p, 0, 0, 0, c, drink, 1.35); p.disc(0.049, 0, 0.0985, 0, print(), b.art('latte'), 14); });
  b.debris([0.17, 0, 0.06], (d) => { puddle(d, 0.05, 0.004, 0.03, 0.14, drink); if (b.variant === 'cocoa') for (let i = 0; i < 4; i++) d.box(0.026, 0.02, 0.026, 0.02 + i * 0.035, 0.012, 0.02 + (i % 2) * 0.05, matte(0xfff8f0), 0.008); });
  // The drip trail reaches the floor so it can be spotted from below.
  const [dx, dy, dz] = b.drop; if (dy < -0.05) b.debris([dx, dy, dz], (d) => { puddle(d, 0, 0.004, 0, 0.17, drink); d.box(0.05, 0.004, 0.12, 0.2, 0.004, 0.12, metal(0xe3e6e8), 0.002); });
};

const foodBowl: PropBuilder = (b) => {
  const t = b.theme, m = b.body, can = b.variant === 'can', c = can ? t.accent : t.accent2;
  m.box(0.52, 0.008, 0.38, 0, 0.004, 0, matte(can ? t.accent3 : t.cream), 0.003); m.box(0.48, 0.009, 0.34, 0, 0.005, 0, matte(can ? shade(t.accent3, 1.2) : shade(t.accent3, 1.3)), 0.003);
  m.lathe([[0, 0], [0.13, 0], [0.145, 0.012], [0.125, 0.07], [0.115, 0.076], [0.105, 0.066], [0.09, 0.03], [0, 0.028]], 0, 0.009, 0, ceramic(c), 22);
  for (const x of [-1, 1]) m.at(x * 0.08, 0.075, -0.075, () => m.prism([[-0.032, 0], [0.032, 0], [0, 0.05]], 0.018, 0, 0, 0, ceramic(c)), 0, x * 0.75);
  m.at(0, 0.045, 0.137, () => m.label(0.05, 0.05, 0, 0, 0.002, matte(0xfff8ea)), -0.28);
  m.cyl(0.05, 0.035, 0.2, 0.009, -0.1, ceramic(0xe9f5f8), 14, 0.056); m.disc(0.045, 0.2, 0.042, -0.1, satin(0x9fdcea), undefined, 14);
  b.part([0, 0.04, 0], { to: { s: 0.001 }, time: 0.35 }, (p) => {
    if (can) { p.lathe([[0.1, 0], [0.095, 0.03], [0.06, 0.055], [0, 0.066]], 0, 0, 0, satin(0xf0a08a), 16, { soft: true }); for (let i = 0; i < 9; i++) p.ball(0.022, 0.016, 0.03, Math.cos(i * 2.4) * 0.055, 0.05, Math.sin(i * 2.4) * 0.055, satin(i % 2 ? 0xe98a72 : 0xf6b8a0), 7, 5); p.ball(0.012, 0.01, 0.012, 0.01, 0.075, 0, satin(0x6db36a), 6, 4); }
    else { p.lathe([[0.1, 0], [0.09, 0.025], [0.05, 0.05], [0, 0.058]], 0, 0, 0, matte(0xb5713a), 14, { soft: true }); for (let i = 0; i < 26; i++) { const r = 0.09 * Math.sqrt((i + 0.5) / 26); p.ball(0.014, 0.01, 0.014, Math.cos(i * 2.4) * r, 0.058 - r * 0.42, Math.sin(i * 2.4) * r, matte(i % 3 ? 0xc98445 : 0x9c5a2c), 6, 4); } }
  });
  b.debris([0, 0, 0], (d) => { crumbs(d, b, can ? 14 : 30, 0.3, 0.009, matte(can ? 0xf0a08a : 0xc98445), 0.022, 0.06, 0.12); fishbone(d, -0.12, 0.012, 0.2, 0.9); d.disc(0.07, 0.01, 0.041, 0, matte(can ? 0xd8765e : 0x9c5a2c), undefined, 14, 0.7, 0.25); });
};

const foodPlate: PropBuilder = (b) => {
  const t = b.theme, m = b.body, v = b.variant;
  const gone = { to: { s: 0.001 }, time: 0.35 } as const;
  if (v === 'cookies') { m.cyl(0.03, 0.02, 0, 0, 0, ceramic(t.accent2), 12); plate(m, 0, 0.016, 0, 0.14, t.accent2, t.metal); b.part([0, 0.03, 0], gone, (p) => { for (let i = 0; i < 8; i++) p.at(i < 7 ? Math.cos(i * 0.9) * 0.07 : 0, i < 7 ? 0 : 0.022, i < 7 ? Math.sin(i * 0.9) * 0.07 : 0, () => { p.cyl(0.042, 0.016, 0, 0, 0, matte(0xd99a54), 12, 0.04, 0.005); p.disc(0.038, 0, 0.0165, 0, print(), b.art('cookies'), 10); }, 0.12, i); }); }
  else if (v === 'fish') {
    m.lathe([[0, 0.002], [0.13, 0.002], [0.21, 0.02], [0.207, 0.026], [0.13, 0.01], [0, 0.009]], 0, 0, 0, ceramic(0xfffaf2), 22, { sz: 0.66 });
    b.part([0, 0.025, 0], gone, (p) => { p.ball(0.125, 0.035, 0.05, 0.01, 0.02, 0, satin(0xe08a4a), 14, 8); p.prism([[0, 0], [-0.07, 0.05], [-0.05, 0], [-0.07, -0.05]], 0.014, -0.1, 0.02, 0, satin(0xc56f35)); for (let i = 0; i < 4; i++) p.box(0.008, 0.004, 0.06, -0.05 + i * 0.035, 0.0545 - Math.abs(i - 1.6) * 0.003, 0, matte(0x8a4a22), 0.002); p.ball(0.008, 0.006, 0.008, 0.1, 0.045, 0.02, matte(0x2a2220), 6, 4); for (let i = 0; i < 3; i++) p.cyl(0.028, 0.008, -0.08 + i * 0.05, 0.002, 0.075, satin(0xffe05a), 12); p.at(0.12, 0.01, -0.05, () => foliage(p, b, 7, 0.06, 0.03, GREENS)); });
    b.debris([0, 0.012, 0], (d) => fishbone(d, 0, 0, 0, 1.25));
  } else if (v === 'bread') { m.box(0.36, 0.022, 0.22, 0, 0.011, 0, wood(t.wood), 0.01); b.part([0, 0.022, 0], gone, (p) => { p.pillow(0.2, 0.13, 0.13, -0.05, 0.06, 0, matte(0xd9924a), 0.35, 5); for (let i = 0; i < 2; i++) p.at(0.09 + i * 0.035, 0.012 + i * 0.01, 0, () => { p.box(0.105, 0.016, 0.105, 0, 0, 0, matte(0xc47d3a), 0.006); p.box(0.09, 0.018, 0.09, 0, 0, 0, matte(0xffe9c0), 0.004); }, 0, 0.1, 0.25); }); }
  else if (v === 'macaron') {
    m.cyl(0.07, 0.015, 0, 0, 0, metal(t.metal), 18); m.cyl(0.007, 0.36, 0, 0, 0, metal(t.metal), 8); m.ball(0.016, 0.016, 0.016, 0, 0.37, 0, metal(t.metal), 8, 6); for (const [y, r] of [[0.03, 0.15], [0.15, 0.115], [0.26, 0.08]] as const) plate(m, 0, y, 0, r, 0xfffaf2, t.metal);
    b.part([0, 0.045, 0], gone, (p) => { const cs = [0xf49ab0, 0xb9dd9b, 0xffd97a, 0xc3a6e6, 0x9fd8dd]; for (const [y, r, n] of [[0, 0.105, 9], [0.12, 0.075, 6], [0.23, 0.045, 4]] as const) for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, x = Math.cos(a) * r, z = Math.sin(a) * r, k = satin(cs[i % 5]!); p.cyl(0.027, 0.013, x, y, z, k, 10, 0.027, 0.005); p.cyl(0.024, 0.008, x, y + 0.013, z, matte(0xfffaf0), 8); p.cyl(0.027, 0.013, x, y + 0.02, z, k, 10, 0.027, 0.005); } });
  } else if (v === 'cake') {
    m.cyl(0.08, 0.015, 0, 0, 0, ceramic(0xfffaf2), 18); m.cyl(0.02, 0.09, 0, 0.01, 0, ceramic(0xfffaf2), 10); plate(m, 0, 0.095, 0, 0.17, 0xfffaf2, t.metal);
    const slice = (p: Mesher, arc: number) => { const o = { arc, start: 0.4 }; p.lathe([[0.125, 0], [0.13, 0.01], [0.13, 0.085], [0.12, 0.095], [0, 0.096]], 0, 0, 0, satin(0xfff3ea), 22, o); p.lathe([[0.1305, 0.03], [0.1305, 0.045]], 0, 0, 0, satin(0xf49ab0), 22, o); for (let i = 0; i < Math.round(arc / 0.75); i++) { const a = 0.75 + i * 0.75; p.ball(0.022, 0.02, 0.022, Math.sin(a) * 0.095, 0.105, Math.cos(a) * 0.095, satin(0xfffaf5), 8, 5); p.lathe([[0.017, 0], [0.013, 0.018], [0, 0.03]], Math.sin(a) * 0.095, 0.115, Math.cos(a) * 0.095, satin(0xe2342f), 8, { soft: true }); } for (const a of [0.4, 0.4 + arc]) p.at(0, 0.048, 0, () => { p.box(0.004, 0.09, 0.126, 0, 0, 0.063, matte(0xffe0a8), 0.001); p.box(0.006, 0.014, 0.126, 0, 0, 0.063, satin(0xf27f98), 0.001); }, 0, a); };
    b.part([0, 0.106, 0], gone, (p) => slice(p, 5.4)); b.debris([0, 0.106, 0], (d) => { slice(d, 0.8); crumbs(d, b, 22, 0.13, 0, matte(0xffe0a8)); });
  } else { m.lathe([[0, 0], [0.06, 0], [0.07, 0.02], [0.07, 0.11], [0.064, 0.115], [0.06, 0.1], [0, 0.098]], 0, 0, 0, ceramic(t.accent2), 16); b.part([0, 0.09, 0], gone, (p) => { for (let i = 0; i < 9; i++) p.at(Math.cos(i * 2.4) * 0.03, 0, Math.sin(i * 2.4) * 0.03, () => { p.box(0.02, 0.15, 0.008, 0, 0.05, 0, satin([0xff8a4c, 0xe2607f, 0xf2b632, 0x5b7bd5][i % 4]!), 0.003); p.box(0.02, 0.03, 0.009, 0, 0.11, 0, matte(0xfffaf0), 0.002); }, (i % 3 - 1) * 0.18, i, (i % 2) * 0.2 - 0.1); }); }
  if (v !== 'cake') b.debris([0, 0, 0], (d) => crumbs(d, b, 20, 0.2, 0.004, matte(v === 'macaron' ? 0xf49ab0 : 0xc98445), 0.016, 0.04, 0.1));
  const [dx, dy, dz] = b.drop;
  if (dy < -0.05) b.debris([dx, dy, dz], (d) => { crumbs(d, b, 26, 0.24, 0, matte(v === 'macaron' ? 0xc3a6e6 : 0xd99a54), 0.024); if (v === 'fish' || v === 'treats') fishbone(d, 0, 0, 0, 1.1); });
};

/** Item meshes, origin at the bottom centre. */
const ITEMS: Record<string, (m: Mesher, b: PropBuild) => void> = {
  frame: (m, b) => m.at(0, 0, 0, () => { m.box(0.24, 0.3, 0.022, 0, 0.15, 0, wood(b.theme.woodLight), 0.008); m.label(0.19, 0.245, 0, 0.15, 0.0125, print(0, 0.25), b.art('art:0')); m.box(0.02, 0.2, 0.09, 0, 0.1, -0.05, wood(b.theme.woodDark), 0.004); }, -0.14),
  lucky: (m, b) => {
    const w = ceramic(0xfffaf0), g = ceramic(b.theme.accent3), r = ceramic(0xe4483b);
    m.lathe([[0, 0], [0.075, 0], [0.088, 0.04], [0.075, 0.1], [0.05, 0.14]], 0, 0, 0, w, 16, { soft: true }); m.ball(0.078, 0.066, 0.068, 0, 0.18, 0, w, 14, 10);
    for (const x of [-1, 1]) { m.at(x * 0.046, 0.225, 0, () => { m.lathe([[0.026, 0], [0.012, 0.03], [0, 0.042]], 0, 0, 0, w, 8, { soft: true }); m.lathe([[0.015, 0.004], [0, 0.033]], 0, 0, 0.007, r, 6); }, 0, 0, -x * 0.25); m.ball(0.011, 0.013, 0.006, x * 0.029, 0.188, 0.064, matte(0x2a2220), 8, 6); m.ball(0.01, 0.006, 0.005, x * 0.048, 0.168, 0.057, matte(0xffa3a3), 6, 4); m.ball(0.024, 0.016, 0.03, x * 0.045, 0.014, 0.065, w, 8, 6); }
    m.ball(0.008, 0.006, 0.006, 0, 0.176, 0.068, r, 6, 4); m.torus(0.055, 0.009, 0, 0.132, 0, r, 16, 6); m.ball(0.017, 0.017, 0.017, 0, 0.122, 0.058, g, 10, 8);
    m.tube([[0.07, 0.1, 0.02], [0.1, 0.16, 0.03], [0.095, 0.225, 0.035]], 0.022, w, 0.024, 8); m.ball(0.027, 0.026, 0.027, 0.094, 0.232, 0.036, w, 8, 6); m.cyl(0.034, 0.008, -0.03, 0.055, 0.085, g, 14);
  },
  clock: (m, b) => { const w = wood(b.theme.wood); m.box(0.3, 0.03, 0.12, 0, 0.015, 0, wood(b.theme.woodDark), 0.008); m.prism([[-0.13, 0], [0.13, 0], [0.13, 0.17], [0.08, 0.26], [0, 0.29], [-0.08, 0.26], [-0.13, 0.17]], 0.1, 0, 0.03, 0, w); m.at(0, 0.18, 0.051, () => { m.disc(0.09, 0, 0, 0, print(0, 0.3), b.art('clock'), 24); m.torus(0.092, 0.009, 0, 0, 0, metal(b.theme.metal), 24, 6); }, Math.PI / 2); },
  globe: (m, b) => { m.cyl(0.08, 0.018, 0, 0, 0, wood(b.theme.woodDark), 16); m.cyl(0.012, 0.06, 0, 0.015, 0, metal(b.theme.metal), 8); m.torus(0.125, 0.007, 0, 0.195, 0, metal(b.theme.metal), 20, 6, Math.PI * 2, 0, 0, 1.3); m.ball(0.112, 0.112, 0.112, 0, 0.195, 0, satin(0x4aa3c7), 18, 12); for (const [x, y, z, r] of [[0.05, 0.05, 0.085, 0.04], [-0.06, 0.02, 0.085, 0.045], [0.09, -0.03, 0.05, 0.035], [-0.09, -0.02, -0.05, 0.05], [0.02, -0.06, 0.085, 0.03], [0.03, 0.05, -0.09, 0.045]] as const) m.ball(r, r * 0.8, r * 0.6, x, 0.195 + y, z, satin(0x7cc06a), 8, 6); },
  tipjar: (m, b) => { m.lathe([[0, 0], [0.055, 0], [0.066, 0.02], [0.066, 0.12], [0.052, 0.15], [0.058, 0.165]], 0, 0, 0, satin(0xd9f0ee), 18); m.wrap(0.0675, 0.07, 0, 0.035, 0, matte(0xfffaf0), b.art('latte'), 1.7, -0.85, 8); m.torus(0.056, 0.006, 0, 0.165, 0, metal(b.theme.metal), 18, 5); for (let i = 0; i < 5; i++) m.at(Math.cos(i * 2.4) * 0.025, 0.15 + i * 0.004, Math.sin(i * 2.4) * 0.025, () => m.cyl(0.018, 0.004, 0, 0, 0, metal(0xf2c14e), 12), 0.9, i); m.at(0.01, 0.13, 0, () => m.box(0.05, 0.1, 0.002, 0, 0.04, 0, matte(0x8fc4a0), 0.0008), 0.2, 0.5, 0.2); },
  books: (m, b) => { const y = bookStack(m, b, 0, 0, 0, 4, 1); m.at(0, y, 0, () => { m.lathe([[0, 0], [0.026, 0], [0.03, 0.05], [0.026, 0.052], [0, 0.045]], 0, 0, 0, ceramic(b.theme.accent), 12); }); },
  sandwich: (m, b) => { for (const s of [1, -1]) m.at(0, 0, 0, () => m.at(0, 0, 0.17, () => { m.box(0.52, 0.8, 0.028, 0, 0.4, 0, wood(b.theme.wood), 0.01); m.label(0.45, 0.66, 0, 0.43, 0.0155, print(), b.art('menu')); }, -0.2), 0, s > 0 ? 0 : Math.PI); },
  can: (m, b) => { m.cyl(0.06, 0.16, 0, 0, 0, satin(b.theme.accent), 16); m.wrap(0.0612, 0.1, 0, 0.03, 0, print(), b.art('can:4'), Math.PI * 2, -Math.PI, 14); m.cyl(0.062, 0.02, 0, 0.155, 0, satin(0xfffaf0), 16); },
  cans: (m, b) => { let i = 0; for (const [n, y] of [[4, 0], [3, 1], [2, 2], [1, 3]] as const) for (let k = 0; k < n; k++) for (const z of n > 1 ? [-0.055, 0.055] : [0]) tin(m, b, (k - (n - 1) / 2) * 0.112, y * 0.088, z, i++, 0.053, 0.086); },
  scoop: (m, b) => { m.at(0, 0.03, 0, () => { m.box(0.12, 0.02, 0.14, 0, 0, 0.1, satin(b.theme.accent2), 0.008); for (const x of [-1, 1]) m.box(0.012, 0.05, 0.14, x * 0.055, 0.025, 0.1, satin(b.theme.accent2), 0.004); m.tube([[0, 0.01, 0.03], [0, 0.05, -0.18]], 0.014, satin(b.theme.accent3), 0.016, 8); }, 0, 0.6); },
};
/** Radius of an item once it lies on its side. */
const LIE: Record<string, number> = { lucky: 0.075, clock: 0.055, globe: 0.12, tipjar: 0.065, frame: 0.015, can: 0.062, cans: 0.05, books: 0.05, sandwich: 0.06, scoop: 0 };

const item: PropBuilder = (b) => {
  const v = b.variant, draw = ITEMS[v] ?? ITEMS.books!, [dx, dy, dz] = b.drop, yaw = Math.atan2(dx, dz), lie = LIE[v] ?? 0.05;
  if (v === 'sandwich') {
    b.part([0, 0, 0], { to: { p: [0, 0.05, 0.1], r: [-1.42, 0.3, 0] }, time: 0.5 }, (p) => draw(p, b));
    b.debris([0.45, 0, 0.4], (d) => { [0xffffff, 0xffc4bd, 0xffe3a6].forEach((c, i) => d.at(i * 0.09, 0.008, i * 0.05, () => d.tube([[-0.035, 0, 0], [0.035, 0, 0]], 0.008, matte(c)), 0, i * 1.2)); }); return;
  }
  if (v === 'cans' || v === 'books') {
    b.part([0, 0, 0], { to: { s: 0.001 }, time: 0.2 }, (p) => draw(p, b));
    b.debris([0, 0, 0], (d) => { if (v === 'cans') for (let i = 0; i < 6; i++) { if (i < 3) tin(d, b, i * 0.12 - 0.14, 0, 0, i, 0.053, 0.086); else d.at(i * 0.13 - 0.5, 0.054, 0.13, () => tin(d, b, 0, -0.04, 0, i, 0.053, 0.086), 1.57, i); } else bookStack(d, b, 0.02, 0, 0, 1, 2); });
    b.debris([dx, dy, dz], (d) => { if (v === 'cans') for (let i = 0; i < 7; i++) d.at(Math.cos(i * 2.4) * (0.08 + i * 0.045), 0.054, Math.sin(i * 2.4) * (0.08 + i * 0.045), () => tin(d, b, 0, -0.043, 0, i, 0.053, 0.086), 1.57, i * 1.3); else for (let i = 0; i < 3; i++) d.at(i * 0.18 - 0.16, 0.0, (i % 2) * 0.14, () => { bookStack(d, b, 0, 0, 0, 1, i); }, 0, i * 1.1); });
  } else {
    b.part([0, 0, 0], { to: { p: [dx, dy + lie, dz], r: v === 'frame' ? [1.5, yaw, 0.3] : [1.5, yaw, 0] }, arc: 0.16, time: 0.55 }, (p) => draw(p, b));
    if (v === 'tipjar') b.debris([dx, dy, dz], (d) => { for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 0.1 + i * 0.016; d.cyl(0.018, 0.005, Math.cos(a) * r, 0, Math.sin(a) * r, metal(0xf2c14e), 10); } });
    if (v === 'frame' || v === 'clock') b.debris([dx, dy, dz], (d) => { for (let i = 0; i < 7; i++) d.at(Math.cos(i * 2.4) * (0.14 + i * 0.018), 0.006, Math.sin(i * 2.4) * (0.14 + i * 0.018), () => d.prism([[0, 0], [0.05, 0.01], [0.02, 0.05]], 0.004, 0, 0, 0, { c: 0xdff4f8, r: 0.05, me: 0, e: 0, d: 1 }), -Math.PI / 2, 0, i); });
    if (v === 'can') b.debris([dx, dy, dz], (d) => crumbs(d, b, 40, 0.24, 0, matte(0xe4683b), 0.012));
  }
};

const RUBBISH = (d: Mesher, b: PropBuild): void => {
  for (let i = 0; i < 4; i++) { const a = i * 1.9, r = 0.14 + i * 0.06; d.ball(0.045, 0.036, 0.04, Math.cos(a) * r, 0.034, Math.sin(a) * r, matte([0xfffaf0, 0xffe9b8, 0xe4f3f5][i % 3]!), 7, 5); }
  fishbone(d, 0.26, 0.004, 0.14, 1.1); tin(d, b, -0.24, 0, 0.16, 2, 0.045, 0.07);
  d.at(0.1, 0.05, 0.26, () => tin(d, b, 0, -0.04, 0, 1), 1.57, 0.8);
  // Banana peel, the classic.
  for (let i = 0; i < 4; i++) d.at(-0.08, 0.05, 0.2, () => d.leaf(0.13, 0.05, 1.5, satin(0xffd84a), 0.2, 4), -0.35, i * 1.57 + 0.4);
  d.cyl(0.013, 0.035, -0.08, 0.045, 0.2, matte(0x8a6a2a), 7);
  d.box(0.12, 0.004, 0.09, 0.3, 0.003, -0.05, card(0xe0b57c), 0.001);
};
const trash: PropBuilder = (b) => {
  const s = DIM.trash, t = b.theme, wire = b.variant === 'wire', a = Math.atan2(b.drop[0], b.drop[2]);
  b.part([0, 0, 0], { to: { p: [Math.sin(a) * 0.1, s.r - 0.015, Math.cos(a) * 0.1], r: [1.5, a, 0] }, time: 0.45, arc: 0.06 }, (p) => {
    if (wire) { p.lathe([[0, 0], [s.r * 0.78, 0], [s.r * 0.98, s.h * 0.86], [s.r, s.h * 0.88], [s.r * 0.94, s.h * 0.86], [s.r * 0.74, 0.02], [0, 0.02]], 0, 0, 0, { ...satin(t.accent3), p: 'wicker', d: 7 }, 20); p.torus(s.r * 0.98, 0.012, 0, s.h * 0.88, 0, satin(shade(t.accent3, 0.85)), 20, 6); for (let i = 0; i < 6; i++) p.ball(0.055, 0.045, 0.05, Math.cos(i * 2.4) * 0.08, s.h * 0.84, Math.sin(i * 2.4) * 0.08, matte(i % 2 ? 0xfffaf0 : 0xffe9b8), 7, 5); }
    else {
      p.lathe([[0, 0], [s.r * 0.94, 0], [s.r * 0.96, 0.035], [s.r * 0.9, 0.04], [s.r * 0.95, s.h - 0.09], [s.r * 0.99, s.h - 0.085], [s.r * 0.99, s.h - 0.06]], 0, 0, 0, satin(t.accent2), 22);
      p.lathe([[s.r, 0], [s.r * 0.97, 0.03], [s.r * 0.6, 0.062], [0, 0.07]], 0, s.h - 0.065, 0, metal(0xe9edef), 22, { soft: true }); p.box(0.07, 0.016, 0.06, 0, 0.022, s.r, satin(0x3a3f47), 0.005);
      p.at(0, 0.24, s.r * 0.935, () => p.label(0.11, 0.11, 0, 0, 0.012, matte(0xfffaf0)));
    }
  });
  b.debris([b.drop[0] * 0.95, 0, b.drop[2] * 0.95], (d) => RUBBISH(d, b));
};

const toyBasket: PropBuilder = (b) => {
  const s = DIM.toy_basket, t = b.theme, a = Math.atan2(b.drop[0], b.drop[2]);
  const toys = (p: Mesher, n: number, f: (i: number) => readonly [number, number, number]) => { for (let i = 0; i < n; i++) { const [x, y, z] = f(i); if (i % 3 === 0) yarnBall(p, x, y - 0.06, z, 0.065, [t.accent, t.accent2, t.accent3][(i / 3) % 3]!); else if (i % 3 === 1) p.ball(0.055, 0.055, 0.055, x, y, z, satin([0xffd84a, 0x6fc3dc, 0xf49ab0][i % 3]!), 10, 8); else p.at(x, y - 0.02, z, () => mouse(p, i % 2 ? 0xb9bcc4 : t.accent3), 0, i * 1.4); } };
  b.part([0, 0, 0], { to: { p: [Math.sin(a) * 0.12, s.r - 0.03, Math.cos(a) * 0.12], r: [1.45, a, 0] }, arc: 0.06 }, (p) => {
    p.lathe([[0, 0], [s.r * 0.82, 0], [s.r * 0.95, 0.08], [s.r, s.h - 0.03], [s.r * 0.97, s.h], [s.r * 0.9, s.h - 0.03], [s.r * 0.8, 0.03], [0, 0.03]], 0, 0, 0, { ...matte(t.woodLight), p: 'wicker', d: 5 }, 22); p.torus(s.r * 0.97, 0.018, 0, s.h - 0.01, 0, fabric(t.accent), 22, 6);
    for (const x of [-1, 1]) p.torus(0.055, 0.011, x * s.r, s.h - 0.02, 0, fabric(t.accent), 10, 6, Math.PI, 0, 0, Math.PI / 2 * x);
  });
  b.part([0, 0, 0], { to: { s: 0.001 }, time: 0.2 }, (p) => toys(p, 9, (i) => [Math.cos(i * 2.4) * 0.05 * Math.sqrt(i + 0.5), s.h - 0.02 + (i < 4 ? 0.05 : 0), Math.sin(i * 2.4) * 0.05 * Math.sqrt(i + 0.5)]));
  b.debris([b.drop[0], 0, b.drop[2]], (d) => toys(d, 11, (i) => [Math.cos(i * 2.4) * (0.06 + 0.05 * i) , 0.06, Math.sin(i * 2.4) * (0.06 + 0.045 * i)]));
};

export function mouse(m: Mesher, c: number): void {
  m.lathe([[0, 0], [0.03, 0.01], [0.038, 0.04], [0.028, 0.09], [0.008, 0.125], [0, 0.128]].map(([r, y]) => [r!, y!] as const), 0, 0, 0, fabric(c), 10, { soft: true });
  m.ball(0.007, 0.007, 0.007, 0, 0.13, 0, satin(0xff8fa0), 6, 4);
  for (const x of [-1, 1]) { m.ball(0.018, 0.018, 0.006, x * 0.024, 0.085, 0.028, fabric(0xff9fb0), 8, 5); m.ball(0.005, 0.005, 0.005, x * 0.012, 0.108, 0.014, matte(0x2a2220), 5, 4); }
  m.tube([[0, 0.004, 0], [0.01, -0.05, 0.004], [-0.02, -0.1, 0]], 0.005, fabric(0xff9fb0), 0.003, 5);
}
/** A mouse lying on its belly, nose toward +Z. */
function flatMouse(m: Mesher, c: number, s = 1): void { m.at(0, 0.036 * s, -0.05 * s, () => mouse(m, c), Math.PI / 2, 0, Math.PI, s); }

const toy: PropBuilder = (b) => {
  const m = b.body, t = b.theme;
  if (b.variant === 'yarn') { yarnBall(m, 0, 0, 0, 0.1, t.accent); m.tube([[0.09, 0.01, 0.02], [0.18, 0.006, 0.1], [0.3, 0.006, 0.04], [0.36, 0.006, 0.16], [0.5, 0.006, 0.14]], 0.006, fabric(shade(t.accent, 1.1)), 0.006, 5); }
  else if (b.variant === 'mouse') flatMouse(m, 0xb9bcc4, 1.3);
  else { m.ball(0.085, 0.085, 0.085, 0, 0.085, 0, satin(t.accent3), 16, 10); m.torus(0.0855, 0.006, 0, 0.085, 0, satin(t.accent), 18, 5, Math.PI * 2, 0.6); m.torus(0.0855, 0.006, 0, 0.085, 0, satin(t.accent2), 18, 5, Math.PI * 2, 1.9, 0.5); }
};

const autoToy: PropBuilder = (b) => {
  const m = b.body, t = b.theme;
  if (b.variant === 'mouse') {
    m.cyl(0.3, 0.02, 0, 0, 0, satin(t.accent2), 30); m.torus(0.23, 0.012, 0, 0.022, 0, satin(t.trim), 30, 6); m.cyl(0.06, 0.05, 0, 0.018, 0, satin(t.accent3), 16);
    b.part([0, 0.02, 0], { spin: 4.5 }, (p) => { p.tube([[0, 0.045, 0], [0.22, 0.03, 0]], 0.007, metal(t.metal)); p.at(0.23, 0.004, 0, () => flatMouse(p, 0xb9bcc4, 1.35), 0, Math.PI); });
  } else {
    m.lathe([[0, 0], [0.19, 0], [0.2, 0.02], [0.17, 0.07], [0.09, 0.1], [0, 0.105]], 0, 0, 0, satin(t.accent2), 24, { soft: true }); m.torus(0.19, 0.012, 0, 0.018, 0, satin(t.accent3), 24, 6); m.ball(0.014, 0.008, 0.014, 0.12, 0.09, 0, glow(0xff6a5a, 0.5), 8, 5);
    b.part([0, 0.1, 0], { spin: 3.6 }, (p) => {
      p.cyl(0.035, 0.03, 0, 0, 0, satin(t.trim), 12); p.tube([[0, 0.02, 0], [0.05, 0.28, 0], [0.17, 0.44, 0], [0.3, 0.42, 0]], 0.007, satin(t.trim), 0.004, 6); p.tube([[0.3, 0.42, 0], [0.31, 0.26, 0]], 0.003, fabric(0xffffff), 0.003, 4);
      [t.accent, t.accent3, t.accent2, 0xf49ab0].forEach((c, i) => p.at(0.31, 0.26, 0, () => p.leaf(0.15, 0.05, 0.5, plush(c), 0.2, 4), 1.1, i * 1.57)); p.ball(0.022, 0.022, 0.022, 0.31, 0.26, 0, metal(t.metal), 8, 6);
    });
  }
  b.debris([0, 0, 0], (d) => { for (let i = 0; i < 5; i++) d.at(Math.cos(i * 1.3 + 0.4) * 0.36, 0.01, Math.sin(i * 1.3 + 0.4) * 0.36, () => d.leaf(0.09, 0.035, 0.4, plush([t.accent, t.accent3, 0xf49ab0][i % 3]!), 0.2, 3), 0, i * 1.9); d.ball(0.018, 0.012, 0.018, 0, 0.018, 0.29, glow(0x7bff9a, 0.9), 8, 5); });
};

const coffeeMachine: PropBuilder = (b) => {
  const m = b.body, t = b.theme, red = satin(t.accent), chrome = metal(0xeef1f2);
  for (const x of [-1, 1]) for (const z of [-1, 1]) m.cyl(0.018, 0.04, x * 0.3, 0, z * 0.17, satin(0x2b2e36), 8);
  m.box(0.74, 0.06, 0.44, 0, 0.07, 0, chrome, 0.014); m.box(0.7, 0.28, 0.2, 0, 0.23, -0.12, red, 0.03); m.box(0.76, 0.15, 0.42, 0, 0.43, -0.01, red, 0.045); m.box(0.7, 0.02, 0.36, 0, 0.51, -0.01, chrome, 0.006); m.box(0.72, 0.012, 0.3, 0, 0.102, 0.05, satin(0x3a3f47), 0.003);
  m.label(0.2, 0.066, 0, 0.44, 0.2015, print(0.5), b.art('lcd')); for (const x of [-0.25, 0.25]) { m.at(x, 0.43, 0.2, () => { m.cyl(0.035, 0.012, 0, 0, 0, chrome, 14); m.disc(0.03, 0, 0.0125, 0, matte(0xfffaf0), undefined, 14); }, Math.PI / 2); m.cyl(0.04, 0.05, x * 0.72, 0.31, 0.1, chrome, 14); m.tube([[x * 0.72, 0.32, 0.13], [x * 0.72, 0.31, 0.26]], 0.014, wood(t.woodDark), 0.017, 8); m.cyl(0.03, 0.03, x * 0.72, 0.28, 0.1, satin(0x3a3f47), 10); }
  m.tube([[0.34, 0.4, 0.12], [0.38, 0.3, 0.16], [0.37, 0.18, 0.2]], 0.008, chrome); for (let i = 0; i < 8; i++) mug(m, -0.27 + (i % 4) * 0.14, 0.52, i > 3 ? -0.12 : 0.02, [t.cream, t.accent3][i % 2]!, undefined, 1);
  m.ball(0.05, 0.03, 0.05, 0.29, 0.53, 0, chrome, 12, 6);
  b.part([-0.18, 0.108, 0.1], { to: { p: [0.1, 0.045, 0.02], r: [0, 0.3, -1.5] } }, (p) => mug(p, 0, 0, 0, t.cream, 0x6b3a22, 1.2));
  b.debris([0, 0, 0], (d) => {
    const k = { c: 0x6b3a22, r: 0.08, me: 0, e: 0, d: 1 };
    for (const x of [-0.18, 0.18]) d.tube([[x, 0.28, 0.1], [x, 0.11, 0.1]], 0.012, k, 0.016, 7);
    d.disc(0.26, 0, 0.1095, 0.06, k, undefined, 24, 0.5, 0.12); puddle(d, -0.05, 0.004, 0.27, 0.13, 0x6b3a22); d.box(0.06, 0.006, 0.12, 0.12, 0.005, 0.28, k, 0.003);
    d.ball(0.016, 0.016, 0.008, 0.15, 0.44, 0.203, glow(0xff5a3a, 0.99), 8, 5); d.ball(0.016, 0.016, 0.008, -0.15, 0.44, 0.203, glow(0xffc04a, 0.99), 8, 5);
    for (let i = 0; i < 9; i++) d.ball(0.035 - i * 0.0015, 0.024, 0.03, 0.12 + Math.cos(i * 2.4) * 0.05, 0.115 + (i % 3) * 0.012, 0.1 + Math.sin(i * 2.4) * 0.04, satin(0xfff6ea), 7, 5);
  });
  const [dx, dy, dz] = b.drop; b.debris([dx, dy, dz], (d) => { puddle(d, 0, 0.004, 0, 0.24, 0x6b3a22); mug(d, 0.2, 0.05, 0.05, t.cream); });
};

export const SMALL: Record<string, PropBuilder> = { vase, cup, food_bowl: foodBowl, food_plate: foodPlate, item, trash, toy_basket: toyBasket, toy, auto_toy: autoToy, coffee_machine: coffeeMachine };
