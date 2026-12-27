import type { MapId } from '@shared/types/index.ts';

export interface Opening { side: 'N' | 'S' | 'E' | 'W'; /** centre along the wall */ c: number; w: number; y0: number; y1: number; kind: 'window' | 'door'; panes?: number; curtain?: boolean }
export interface WallArt { side: Opening['side']; c: number; y: number; w: number; h: number; key: string; frame?: number }
export interface Pendant { x: number; z: number; y: number; kind: 'dome' | 'globe' | 'panel' | 'sign' | 'plant' | 'balloons'; key?: string; glow?: boolean }
/** Sagging line between two points: warm bulbs or fabric flags. */
export interface Garland { from: readonly [number, number, number]; to: readonly [number, number, number]; kind: 'bulbs' | 'flags'; sag?: number }
export interface FloorZone { x: number; z: number; w: number; d: number; c: number; pattern: 'tiles' | 'speckle' | 'plush' }

/** Palette, architecture and light of one map. */
export interface MapTheme {
  wood: number; woodDark: number; woodLight: number;
  accent: number; accent2: number; accent3: number; cream: number; metal: number; trim: number;
  sofa: number; sofa2: number; cushion: number;
  plush: number; plushAlt: number;
  rugLounge: string; rugRound: string;
  wall: { upper: number; upperPattern: 'paws' | 'stripes' | 'speckle'; lower: number; lowerH: number; lowerPattern: 'panel' | 'tiles' | 'fluted'; rail: number };
  ceiling: number; beams: 'wood' | 'coffer' | 'truss';
  floor: 'oak' | 'checker' | 'vinyl';
  view: string;
  openings: Opening[]; art: WallArt[]; pendants: Pendant[]; zones: FloorZone[]; garlands: Garland[];
  /** Direction toward the sun, sun/sky/ground colours and strengths. */
  light: { sun: readonly [number, number, number]; sunColor: number; sunPower: number; sky: number; ground: number; fill: number; env: number };
}

export const THEMES: Record<MapId, MapTheme> = {
  living_room: {
    wood: 0xc98b4f, woodDark: 0x7e4c2c, woodLight: 0xe5b87c,
    accent: 0xe0674a, accent2: 0x2f8a84, accent3: 0xf2b544, cream: 0xfdf1dc, metal: 0xd9b36a, trim: 0xfff6e6,
    sofa: 0xe86f52, sofa2: 0x2f8a84, cushion: 0xf6c65b, plush: 0xf3e2c4, plushAlt: 0xe59866,
    rugLounge: 'lounge', rugRound: 'round',
    wall: { upper: 0xffe3ab, upperPattern: 'paws', lower: 0x74b8a4, lowerH: 1.0, lowerPattern: 'panel', rail: 0xfff8ea },
    ceiling: 0xffe6bd, beams: 'wood', floor: 'oak', view: 'garden',
    openings: [
      { side: 'N', c: 6.2, w: 2.4, y0: 1.05, y1: 2.85, kind: 'window', panes: 3, curtain: true },
      { side: 'E', c: -3.4, w: 3.2, y0: 0.75, y1: 2.9, kind: 'window', panes: 4, curtain: true },
      { side: 'E', c: 4.0, w: 2.2, y0: 1.1, y1: 2.85, kind: 'window', panes: 2, curtain: true },
      { side: 'S', c: -0.6, w: 1.15, y0: 0, y1: 2.35, kind: 'door' },
      { side: 'S', c: 7.1, w: 1.9, y0: 1.75, y1: 2.8, kind: 'window', panes: 2 },
    ],
    art: [
      { side: 'W', c: -3.4, y: 2.25, w: 1.0, h: 1.28, key: 'art:0' }, { side: 'W', c: 1.0, y: 1.75, w: 0.72, h: 0.93, key: 'art:3' },
      { side: 'W', c: 2.0, y: 1.95, w: 0.55, h: 0.7, key: 'art:1' }, { side: 'N', c: -5.3, y: 2.1, w: 0.62, h: 0.8, key: 'art:4' },
      { side: 'N', c: -0.95, y: 2.75, w: 0.5, h: 0.64, key: 'art:2' }, { side: 'N', c: 3.6, y: 1.9, w: 0.75, h: 0.96, key: 'art:2' },
      { side: 'S', c: 2.6, y: 2.0, w: 0.6, h: 0.77, key: 'art:1' }, { side: 'S', c: -9.0, y: 2.2, w: 0.62, h: 0.8, key: 'art:5' },
      { side: 'E', c: 0.6, y: 2.0, w: 0.66, h: 0.85, key: 'art:4' },
    ],
    pendants: [{ x: 7.1, z: 4.1, y: 2.35, kind: 'dome', glow: true }, { x: -3, z: -4.1, y: 2.9, kind: 'globe' }, { x: 1.1, z: 2.6, y: 2.9, kind: 'globe' }, { x: 9.3, z: 0.4, y: 2.5, kind: 'plant' }, { x: -9.2, z: -0.8, y: 2.6, kind: 'plant' }, { x: 3.4, z: -6.9, y: 2.6, kind: 'plant' }],
    zones: [],
    garlands: [
      { from: [-9.94, 3.1, 0.2], to: [-9.94, 3.1, 7.3], kind: 'flags' }, { from: [-9.6, 3.0, 7.42], to: [-1.6, 3.0, 7.42], kind: 'bulbs' }, { from: [4.6, 3.2, 1.4], to: [9.9, 3.2, 1.4], kind: 'bulbs' }, { from: [0.6, 3.05, 7.42], to: [5.8, 3.05, 7.42], kind: 'flags' },
    ],
    light: { sun: [0.72, 0.62, -0.3], sunColor: 0xffe1b0, sunPower: 3.6, sky: 0xffe9cf, ground: 0xc98f62, fill: 1.1, env: 0.42 },
  },
  cat_cafe: {
    wood: 0x9c5f38, woodDark: 0x5b3523, woodLight: 0xd3a06a,
    accent: 0xe79aa6, accent2: 0x2f5d4c, accent3: 0xdcae5e, cream: 0xf8ecd8, metal: 0xe0b45c, trim: 0xf6ead3,
    sofa: 0xe48a9c, sofa2: 0x2f6a56, cushion: 0xf5d6a4, plush: 0xf2e1cd, plushAlt: 0xd98a94,
    rugLounge: 'velvet', rugRound: 'roundcafe',
    wall: { upper: 0xf9c9b4, upperPattern: 'stripes', lower: 0x2f6150, lowerH: 1.35, lowerPattern: 'panel', rail: 0xdcae5e },
    ceiling: 0xffe4c6, beams: 'coffer', floor: 'checker', view: 'street',
    openings: [
      { side: 'S', c: -5.6, w: 4.6, y0: 0.75, y1: 3.0, kind: 'window', panes: 4 },
      { side: 'S', c: 1.2, w: 3.8, y0: 0.75, y1: 3.0, kind: 'window', panes: 3 },
      { side: 'S', c: 6.9, w: 1.7, y0: 0, y1: 2.6, kind: 'door' },
      { side: 'E', c: -4.6, w: 2.4, y0: 1.2, y1: 3.0, kind: 'window', panes: 2, curtain: true },
      { side: 'E', c: 3.0, w: 2.6, y0: 1.1, y1: 3.0, kind: 'window', panes: 3 },
    ],
    art: [
      { side: 'N', c: -6.6, y: 2.45, w: 3.6, h: 1.4, key: 'board', frame: 0x5b3523 }, { side: 'W', c: 0.4, y: 2.45, w: 0.8, h: 1.03, key: 'art:5', frame: 0xe0b45c },
      { side: 'W', c: 1.6, y: 2.45, w: 0.8, h: 1.03, key: 'art:4', frame: 0xe0b45c }, { side: 'W', c: 2.8, y: 2.45, w: 0.8, h: 1.03, key: 'art:0', frame: 0xe0b45c },
      { side: 'N', c: 8.1, y: 2.35, w: 0.95, h: 1.22, key: 'art:2', frame: 0xe0b45c }, { side: 'N', c: 9.5, y: 2.2, w: 0.6, h: 0.77, key: 'art:3', frame: 0xe0b45c },
      { side: 'N', c: 5.0, y: 2.6, w: 0.55, h: 0.7, key: 'art:1', frame: 0xe0b45c }, { side: 'W', c: -5.6, y: 2.2, w: 0.7, h: 0.9, key: 'art:1', frame: 0xe0b45c },
      { side: 'E', c: 6.0, y: 2.5, w: 0.7, h: 0.9, key: 'art:5', frame: 0xe0b45c },
    ],
    pendants: [
      { x: -7.0, z: -5.0, y: 2.45, kind: 'dome', glow: true }, { x: -4.8, z: -5.0, y: 2.45, kind: 'dome' }, { x: -2.6, z: -5.0, y: 2.45, kind: 'dome', glow: true },
      { x: 8.1, z: -5.2, y: 2.75, kind: 'globe', glow: true }, { x: -4.6, z: -0.6, y: 2.6, kind: 'globe' }, { x: -9.4, z: 0.1, y: 2.5, kind: 'globe' },
      { x: -4.2, z: 3.4, y: 2.6, kind: 'globe' }, { x: 6.6, z: 2.2, y: 2.6, kind: 'globe' }, { x: 2.3, z: -5.2, y: 2.6, kind: 'globe' },
      { x: -3.0, z: 6.9, y: 2.6, kind: 'plant' }, { x: 3.7, z: 6.6, y: 2.9, kind: 'plant' }, { x: -9.9, z: -6.9, y: 2.5, kind: 'plant' }, { x: 10.2, z: 5.0, y: 2.6, kind: 'plant' }, { x: -8.4, z: 6.9, y: 2.6, kind: 'plant' }, { x: 0.8, z: -6.9, y: 2.9, kind: 'plant' },
    ],
    garlands: [
      { from: [-11, 3.55, 4.4], to: [0, 3.55, 1.6], kind: 'bulbs', sag: 0.5 }, { from: [0, 3.55, 1.6], to: [11, 3.55, 4.4], kind: 'bulbs', sag: 0.5 }, { from: [-11, 3.55, -2.6], to: [0, 3.55, -2.6], kind: 'bulbs', sag: 0.45 }, { from: [0, 3.55, -2.6], to: [11, 3.55, -1.4], kind: 'bulbs', sag: 0.45 },
    ],
    zones: [{ x: -5.6, z: -6.6, w: 10.8, d: 2.8, c: 0xd9a679, pattern: 'tiles' }],
    light: { sun: [0.42, 0.62, 0.72], sunColor: 0xffe3bd, sunPower: 3.5, sky: 0xffe6d2, ground: 0xb07f68, fill: 0.95, env: 0.42 },
  },
  pet_store: {
    wood: 0xe0a866, woodDark: 0x9a6a3e, woodLight: 0xf3cd94,
    accent: 0xff8a3d, accent2: 0x2d9cc4, accent3: 0xffcf4a, cream: 0xfffaf0, metal: 0xcfd8de, trim: 0xffffff,
    sofa: 0x49b3a5, sofa2: 0xff8a3d, cushion: 0xffd45e, plush: 0xfdf0da, plushAlt: 0x6fc3dc,
    rugLounge: 'store', rugRound: 'round',
    wall: { upper: 0xb4e8fa, upperPattern: 'paws', lower: 0x37a4cb, lowerH: 0.9, lowerPattern: 'panel', rail: 0xffcf4a },
    ceiling: 0xf4fbfd, beams: 'truss', floor: 'vinyl', view: 'street',
    openings: [
      { side: 'S', c: -9.4, w: 5.0, y0: 0.6, y1: 3.1, kind: 'window', panes: 3 },
      { side: 'S', c: -3.0, w: 4.4, y0: 0.6, y1: 3.1, kind: 'window', panes: 3 },
      { side: 'S', c: 1.6, w: 2.4, y0: 0, y1: 2.8, kind: 'door' },
      { side: 'S', c: 5.6, w: 3.2, y0: 0.6, y1: 3.1, kind: 'window', panes: 2 },
      { side: 'E', c: 1.2, w: 5.0, y0: 1.3, y1: 3.2, kind: 'window', panes: 4 },
    ],
    art: [
      { side: 'N', c: -9.2, y: 2.75, w: 3.0, h: 0.68, key: 'sign:貓砂專區|2d9cc4|ffffff', frame: 0xffffff }, { side: 'N', c: -4.8, y: 2.75, w: 3.0, h: 0.68, key: 'sign:美味主食|ff8a3d|ffffff', frame: 0xffffff },
      { side: 'N', c: 1.6, y: 2.4, w: 1.9, h: 0.44, key: 'sign:水族|3fa7a0|ffffff', frame: 0xffffff }, { side: 'N', c: 4.4, y: 1.9, w: 1.0, h: 1.4, key: 'poster:0', frame: 0xffffff },
      { side: 'W', c: 7.0, y: 2.5, w: 2.6, h: 0.6, key: 'sign:結帳櫃台|e4572e|ffffff', frame: 0xffffff }, { side: 'W', c: -1.5, y: 2.0, w: 1.15, h: 1.6, key: 'poster:1', frame: 0xffffff },
      { side: 'W', c: -8.6, y: 2.2, w: 1.0, h: 1.29, key: 'art:4', frame: 0xffcf4a }, { side: 'N', c: 9.4, y: 2.6, w: 1.3, h: 0.3, key: 'sign:小心搬運|e4572e|ffffff', frame: 0xffffff }, { side: 'W', c: 3.2, y: 2.1, w: 1.0, h: 1.4, key: 'poster:0', frame: 0xffffff }, { side: 'E', c: 7.6, y: 2.1, w: 0.9, h: 1.16, key: 'art:0', frame: 0xffcf4a },
      { side: 'E', c: 6.2, y: 2.1, w: 0.9, h: 1.16, key: 'art:3', frame: 0xff8a3d }, { side: 'S', c: 10.2, y: 2.2, w: 2.6, h: 0.6, key: 'sign:休息區|49b3a5|ffffff', frame: 0xffffff },
    ],
    pendants: [
      { x: -7.3, z: -3.3, y: 3.6, kind: 'panel', glow: true }, { x: -3.5, z: -3.3, y: 3.6, kind: 'panel', glow: true }, { x: 2.0, z: -3.3, y: 3.6, kind: 'panel' }, { x: -7.3, z: 3.6, y: 3.6, kind: 'panel' },
      { x: 0.2, z: 3.6, y: 3.6, kind: 'panel' }, { x: 10.1, z: 0.6, y: 3.6, kind: 'panel', glow: true }, { x: 9.4, z: -7.2, y: 3.6, kind: 'panel', glow: true },
      { x: 10.1, z: -2.0, y: 3.0, kind: 'sign', key: 'sign:貓跳台|b56edb|ffffff' }, { x: -1.6, z: 0.1, y: 2.65, kind: 'sign', key: 'sign:玩具天地|f25f5c|ffffff' },
      { x: -5.4, z: 0.1, y: 2.65, kind: 'sign', key: 'sign:飼料罐頭|ff8a3d|ffffff' }, { x: -9.2, z: 0.1, y: 2.65, kind: 'sign', key: 'sign:零食貓砂|2d9cc4|ffffff' },
      { x: -9.4, z: 8.0, y: 1.9, kind: 'balloons' }, { x: 3.4, z: 9.3, y: 1.9, kind: 'balloons' }, { x: 7.0, z: 8.9, y: 1.8, kind: 'balloons' }, { x: 7.7, z: -1.9, y: 2.0, kind: 'balloons' },
    ],
    garlands: [
      { from: [-12.9, 3.6, 5.6], to: [-4, 3.6, 5.6], kind: 'flags', sag: 0.4 }, { from: [-4, 3.6, 5.6], to: [5, 3.6, 5.6], kind: 'flags', sag: 0.4 }, { from: [5, 3.6, 5.6], to: [12.9, 3.6, 5.6], kind: 'flags', sag: 0.4 }, { from: [7.4, 3.3, -1.9], to: [12.8, 3.3, -1.9], kind: 'bulbs' },
    ],
    zones: [
      { x: 9.4, z: -7.2, w: 7.2, d: 5.6, c: 0xc4c1bb, pattern: 'speckle' }, { x: -7.3, z: -3.3, w: 1.1, d: 8.2, c: 0xffd978, pattern: 'speckle' }, { x: -3.5, z: -3.3, w: 1.1, d: 8.2, c: 0xffb59a, pattern: 'speckle' },
      { x: 0.8, z: 6.2, w: 1.5, d: 7.0, c: 0x9fdcea, pattern: 'speckle' },
    ],
    light: { sun: [0.4, 0.66, 0.68], sunColor: 0xfff0d4, sunPower: 3.0, sky: 0xeaf6ff, ground: 0xd0b898, fill: 1.15, env: 0.38 },
  },
};
