import type { BoxCollider, PropPlacement, RampCollider } from '../types/index.ts';

/**
 * Collision recipe per prop kind, in prop-local space (origin on the floor, front = +Z).
 * Client builders read the same DIM values, so a prop's look and its collision share one source.
 */
export interface LocalBox { x: number; y: number; z: number; w: number; h: number; d: number; noCamera?: boolean }
export interface LocalRamp { x: number; z: number; w: number; d: number; y0: number; y1: number }
export interface Recipe { boxes: LocalBox[]; ramps?: LocalRamp[] }

export const DIM = {
  sofa: { w: 2.5, d: 1.05, h: 0.92, seat: 0.44, arm: 0.28, armH: 0.64, back: 0.3 },
  armchair: { w: 1.15, d: 1.0, h: 0.95, seat: 0.44, arm: 0.22, armH: 0.62, back: 0.28 },
  bench: { d: 0.62, h: 0.46 },
  banquette: { d: 0.72, h: 0.46, back: 0.16, backH: 1.0 },
  coffee_table: { w: 1.35, d: 0.8, h: 0.42 },
  dining_table: { w: 2.3, d: 1.15, h: 0.78, top: 0.07, leg: 0.09 },
  round_table: { r: 0.44, h: 0.74, top: 0.05 },
  chair: { w: 0.46, d: 0.46, seat: 0.46, h: 0.95 },
  stool: { r: 0.19, h: 0.6 },
  desk: { w: 1.6, d: 0.68, h: 0.76, top: 0.05, side: 0.06 },
  console: { w: 1.9, d: 0.36, h: 0.8, top: 0.05, side: 0.06 },
  side_table: { r: 0.25, h: 0.55 },
  plinth: { w: 0.4, h: 0.62 },
  tv_cabinet: { w: 2.3, d: 0.48, h: 0.5 },
  tv: { w: 1.6, d: 0.1, h: 0.98 },
  bookshelf: { w: 1.35, d: 0.38, h: 2.1 },
  cube_shelf: { col: 0.46, d: 0.42, h: [0.44, 0.88, 1.32] as const },
  fireplace: { w: 1.8, d: 0.5, h: 1.15 },
  shoe_cabinet: { w: 1.3, d: 0.42, h: 0.86 },
  kitchen_counter: { w: 2.4, d: 0.64, h: 0.9 },
  fridge: { w: 0.82, d: 0.7, h: 1.85 },
  ottoman: { r: 0.36, h: 0.38 },
  cat_tree: { base: 0.95, plat: 0.5, levels: [[0.33, 0.48, 0.28], [-0.32, 0.94, -0.2], [0.32, 1.4, -0.24]] as const },
  cat_tower: { base: 1.35, plat: 0.58, levels: [[0.46, 0.46, 0.42], [-0.46, 0.92, 0.38], [-0.42, 1.38, -0.42], [0.42, 1.84, -0.42]] as const },
  scratch_post: { base: 0.46, h: 0.8, r: 0.09 },
  box: { w: 0.78, d: 0.62, h: 0.5 },
  tunnel: { w: 0.8, h: 0.68, d: 1.7, t: 0.05 },
  trash: { r: 0.19, h: 0.5 },
  toy_basket: { r: 0.27, h: 0.34 },
  plant: { r: 0.2, h: 0.42 },
  floor_lamp: { r: 0.16, h: 1.65 },
  coat_rack: { r: 0.16, h: 1.7 },
  wall_shelf: { d: 0.38, h: 0.07 },
  counter: { d: 0.68, h: 1.0 },
  dessert_case: { w: 1.6, d: 0.7, h: 1.2 },
  back_bar: { w: 2.4, d: 0.5, h: 0.95 },
  planter: { w: 1.7, d: 0.36, h: 0.48 },
  gondola: { w: 2.4, d: 0.84, h: 1.35 },
  wall_rack: { w: 2.1, d: 0.52, h: 2.1 },
  litter_stack: { w: 1.1, d: 0.8, layer: 0.3 },
  feed_pile: { w: 0.95, d: 0.62, h: 0.36 },
  feed_sack: { w: 0.5, d: 0.3, h: 0.72 },
  checkout: { w: 2.1, d: 0.72, h: 0.9 },
  toy_bin: { w: 0.82, d: 0.82, h: 0.48 },
  display_table: { w: 1.5, d: 1.05, h: 0.6 },
  storage_rack: { w: 1.9, d: 0.6, h: 2.0 },
  carton_stack: { w: 1.3, d: 0.65, h1: 0.55, h2: 1.08 },
  aquarium: { w: 1.4, d: 0.5, h: 1.25 },
  cart: { w: 0.55, d: 0.85, h: 0.9 },
  piano: { w: 1.5, d: 0.6, h: 1.16 },
  teepee: { w: 1.3, h: 1.1, t: 0.06 },
  bean_bag: { r: 0.42, h: 0.4 },
  folding_screen: { w: 1.6, d: 0.16, h: 1.25 },
  standee: { w: 0.7, d: 0.12, h: 1.2 },
  spinner_rack: { r: 0.3, h: 1.4 },
  trellis: { w: 1.5, d: 0.34, h: 1.25 },
  cat_house: { w: 0.9, d: 0.7, h: 0.7, t: 0.05 },
  cushion_stack: { r: 0.36, h: 0.42 },
  foam_blocks: { w: 1.2, d: 0.5, h: 0.46 },
  low_shelf: { w: 1.4, d: 0.36, h: 0.8 },
} as const;

/** "5.8x6.3x0.28" -> numbers. Used by kinds whose size belongs to the layout. */
export function parseSize(variant: string | undefined, fallback: readonly number[]): number[] {
  const v = (variant ?? '').split('x').map(Number);
  return fallback.map((f, i) => { const n = v[i]; return n !== undefined && Number.isFinite(n) && n > 0 ? n : f; });
}

const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0, noCamera = false): LocalBox =>
  ({ x, y: y + h / 2, z, w, h, d, ...(noCamera ? { noCamera: true } : {}) });
const solid = (s: { w: number; h: number; d: number }, noCamera = false): Recipe => ({ boxes: [box(s.w, s.h, s.d, 0, 0, 0, noCamera)] });
const post = (r: number, h: number): Recipe => ({ boxes: [box(r * 1.8, h, r * 1.8, 0, 0, 0, true)] });
const NONE: Recipe = { boxes: [] };

function seat(s: { w: number; d: number; h: number; seat: number; arm: number; armH: number; back: number }): Recipe {
  return { boxes: [
    box(s.w, s.seat, s.d, 0, 0, 0, true),
    box(s.w, s.h - s.seat, s.back, 0, s.seat, -s.d / 2 + s.back / 2),
    box(s.arm, s.armH - s.seat, s.d - s.back, -s.w / 2 + s.arm / 2, s.seat, s.back / 2, true),
    box(s.arm, s.armH - s.seat, s.d - s.back, s.w / 2 - s.arm / 2, s.seat, s.back / 2, true),
  ] };
}

function legged(w: number, h: number, d: number, top: number, leg: number): Recipe {
  const lx = w / 2 - leg, lz = d / 2 - leg, lh = h - top;
  return { boxes: [
    box(w, top, d, 0, lh, 0, true),
    box(leg, lh, leg, -lx, 0, -lz, true), box(leg, lh, leg, lx, 0, -lz, true),
    box(leg, lh, leg, -lx, 0, lz, true), box(leg, lh, leg, lx, 0, lz, true),
  ] };
}

/** Table top on two side panels: a cat can run through underneath. */
function panelled(s: { w: number; d: number; h: number; top: number; side: number }): Recipe {
  const lh = s.h - s.top, sx = s.w / 2 - s.side / 2;
  return { boxes: [box(s.w, s.top, s.d, 0, lh, 0, true), box(s.side, lh, s.d, -sx, 0, 0, true), box(s.side, lh, s.d, sx, 0, 0, true)] };
}

function tower(s: { base: number; plat: number; levels: readonly (readonly [number, number, number])[] }): Recipe {
  return { boxes: [
    box(s.base, 0.08, s.base, 0, 0, 0, true),
    ...s.levels.map(([x, y, z]) => box(s.plat, 0.06, s.plat, x, y - 0.06, z, true)),
    // One central trunk; the platforms are arranged as a spiral around it.
    box(0.14, Math.max(...s.levels.map((l) => l[1])) - 0.14, 0.14, 0, 0.08, 0, true),
  ] };
}

const RECIPES: Record<string, (p: PropPlacement) => Recipe> = {
  sofa: () => seat(DIM.sofa),
  armchair: () => seat(DIM.armchair),
  bench: (p) => { const [w] = parseSize(p.variant, [2]); return { boxes: [box(w!, DIM.bench.h, DIM.bench.d, 0, 0, 0, true)] }; },
  banquette: (p) => {
    const [w] = parseSize(p.variant, [3]); const b = DIM.banquette;
    return { boxes: [box(w!, b.h, b.d, 0, 0, 0, true), box(w!, b.backH - b.h, b.back, 0, b.h, -b.d / 2 + b.back / 2, true)] };
  },
  coffee_table: () => solid(DIM.coffee_table, true),
  dining_table: () => { const t = DIM.dining_table; return legged(t.w, t.h, t.d, t.top, t.leg); },
  round_table: () => {
    const t = DIM.round_table, s = t.r * 1.8;
    return { boxes: [box(s, t.top, s, 0, t.h - t.top, 0, true), box(0.12, t.h - t.top, 0.12, 0, 0, 0, true)] };
  },
  chair: () => {
    const c = DIM.chair;
    return { boxes: [box(c.w, c.seat, c.d, 0, 0, 0, true), box(c.w, c.h - c.seat, 0.07, 0, c.seat, -c.d / 2 + 0.035, true)] };
  },
  stool: () => post(DIM.stool.r, DIM.stool.h),
  desk: () => panelled(DIM.desk),
  console: () => panelled(DIM.console),
  side_table: () => post(DIM.side_table.r, DIM.side_table.h),
  plinth: () => solid({ w: DIM.plinth.w, h: DIM.plinth.h, d: DIM.plinth.w }, true),
  tv_cabinet: () => solid(DIM.tv_cabinet, true),
  tv: () => solid(DIM.tv),
  bookshelf: () => solid(DIM.bookshelf),
  cube_shelf: () => {
    const s = DIM.cube_shelf;
    return { boxes: s.h.map((h, i) => box(s.col, h, s.d, (i - 1) * s.col, 0, 0, true)) };
  },
  fireplace: () => solid(DIM.fireplace),
  shoe_cabinet: () => solid(DIM.shoe_cabinet),
  kitchen_counter: () => solid(DIM.kitchen_counter),
  fridge: () => solid(DIM.fridge),
  ottoman: () => post(DIM.ottoman.r, DIM.ottoman.h),
  cat_tree: () => tower(DIM.cat_tree),
  cat_tower: () => tower(DIM.cat_tower),
  scratch_post: () => {
    const s = DIM.scratch_post;
    return { boxes: [box(s.base, 0.06, s.base, 0, 0, 0, true), box(s.r * 1.8, s.h, s.r * 1.8, 0, 0, 0, true)] };
  },
  box: () => solid(DIM.box, true),
  tunnel: () => {
    const t = DIM.tunnel, side = t.w / 2 - t.t / 2;
    return { boxes: [
      box(t.t, t.h, t.d, -side, 0, 0, true), box(t.t, t.h, t.d, side, 0, 0, true), box(t.w, 0.05, t.d, 0, t.h - 0.05, 0, true),
    ] };
  },
  trash: () => post(DIM.trash.r, DIM.trash.h),
  toy_basket: () => post(DIM.toy_basket.r, DIM.toy_basket.h),
  plant: () => post(DIM.plant.r, DIM.plant.h),
  floor_lamp: () => post(DIM.floor_lamp.r, DIM.floor_lamp.h),
  coat_rack: () => post(DIM.coat_rack.r, DIM.coat_rack.h),
  /** pos.y is the walking surface. */
  wall_shelf: (p) => { const [w] = parseSize(p.variant, [1]); const s = DIM.wall_shelf; return { boxes: [box(w!, s.h, s.d, 0, -s.h, 0, true)] }; },
  platform: (p) => { const [w, d, h] = parseSize(p.variant, [4, 4, 0.28]); return { boxes: [box(w!, h!, d!, 0, 0, 0, true)] }; },
  step: (p) => { const [w, d, h] = parseSize(p.variant, [1.6, 0.4, 0.14]); return { boxes: [box(w!, h!, d!, 0, 0, 0, true)] }; },
  /** Rises toward +Z. */
  ramp: (p) => { const [w, d, h] = parseSize(p.variant, [1, 1.4, 0.28]); return { boxes: [], ramps: [{ x: 0, z: 0, w: w!, d: d!, y0: 0, y1: h! }] }; },
  partition: (p) => { const [w, h, t] = parseSize(p.variant, [3, 3, 0.16]); return { boxes: [box(w!, h!, t!)] }; },
  counter: (p) => { const [w] = parseSize(p.variant, [2.4]); return { boxes: [box(w!, DIM.counter.h, DIM.counter.d)] }; },
  dessert_case: () => solid(DIM.dessert_case),
  back_bar: () => solid(DIM.back_bar),
  planter: () => solid(DIM.planter, true),
  gondola: () => solid(DIM.gondola),
  wall_rack: () => solid(DIM.wall_rack),
  litter_stack: (p) => { const [n] = parseSize(p.variant, [2]); const s = DIM.litter_stack; return { boxes: [box(s.w, s.layer * n!, s.d, 0, 0, 0, true)] }; },
  feed_pile: () => solid(DIM.feed_pile, true),
  checkout: () => solid(DIM.checkout),
  toy_bin: () => solid(DIM.toy_bin, true),
  display_table: () => solid(DIM.display_table, true),
  storage_rack: () => solid(DIM.storage_rack),
  carton_stack: () => {
    const s = DIM.carton_stack;
    return { boxes: [box(s.w / 2, s.h1, s.d, -s.w / 4, 0, 0, true), box(s.w / 2, s.h2, s.d, s.w / 4)] };
  },
  aquarium: () => solid(DIM.aquarium),
  cart: () => solid(DIM.cart),
  piano: () => solid(DIM.piano),
  bean_bag: () => post(DIM.bean_bag.r, DIM.bean_bag.h),
  folding_screen: () => solid(DIM.folding_screen),
  standee: () => solid(DIM.standee, true),
  spinner_rack: () => post(DIM.spinner_rack.r, DIM.spinner_rack.h),
  trellis: () => solid(DIM.trellis),
  /** Open front and back, flat roof to sit on. */
  cat_house: () => {
    const s = DIM.cat_house, side = s.w / 2 - s.t / 2;
    return { boxes: [box(s.t, s.h, s.d, -side, 0, 0, true), box(s.t, s.h, s.d, side, 0, 0, true), box(s.w, 0.05, s.d, 0, s.h - 0.05, 0, true)] };
  },
  cushion_stack: () => post(DIM.cushion_stack.r, DIM.cushion_stack.h),
  foam_blocks: () => solid(DIM.foam_blocks, true),
  low_shelf: () => solid(DIM.low_shelf, true),
  /** Tent open toward +Z: three walls, so a cat can sit inside. */
  teepee: () => {
    const s = DIM.teepee, o = s.w / 2 - s.t / 2;
    return { boxes: [box(s.t, s.h, s.w - 0.1, -o), box(s.t, s.h, s.w - 0.1, o), box(s.w, s.h, s.t, 0, 0, -o)] };
  },
};

/** Kinds without collision: small, breakable or flat things. Listed so a typo cannot pass silently. */
const NO_COLLISION = new Set([
  'rug', 'vase', 'cup', 'food_bowl', 'food_plate', 'item', 'coffee_machine', 'feed_sack', 'auto_toy', 'toy', 'cat_bed',
]);

export function isKnownKind(kind: string): boolean { return kind in RECIPES || NO_COLLISION.has(kind); }

export function recipeFor(p: PropPlacement): Recipe {
  const r = RECIPES[p.kind];
  if (r) return r(p);
  if (!NO_COLLISION.has(p.kind)) throw new Error(`Unknown prop kind: ${p.kind}`);
  return NONE;
}

const round = (n: number): number => Math.round(n * 1e4) / 1e4;

export function collidersFor(p: PropPlacement): { boxes: BoxCollider[]; ramps: RampCollider[] } {
  const r = recipeFor(p), s = Math.sin(p.rotY), k = Math.cos(p.rotY), sc = p.scale ?? 1;
  const at = (x: number, z: number) => ({ x: round(p.pos.x + (x * k + z * s) * sc), z: round(p.pos.z + (-x * s + z * k) * sc) });
  return {
    boxes: r.boxes.map((b) => ({
      ...at(b.x, b.z), y: round(p.pos.y + b.y * sc),
      hx: round((b.w / 2) * sc), hy: round((b.h / 2) * sc), hz: round((b.d / 2) * sc),
      rotY: p.rotY, propId: p.id, ...(b.noCamera ? { noCamera: true } : {}),
    })),
    ramps: (r.ramps ?? []).map((q) => ({
      ...at(q.x, q.z), hx: round((q.w / 2) * sc), hz: round((q.d / 2) * sc), rotY: p.rotY,
      y0: round(p.pos.y + q.y0 * sc), y1: round(p.pos.y + q.y1 * sc),
    })),
  };
}
