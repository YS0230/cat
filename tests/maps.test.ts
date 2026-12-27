import { describe, expect, it } from 'vitest';
import { BODY, SKILLS } from '@shared/constants/index.ts';
import { MAPS } from '@shared/maps/index.ts';
import { isKnownKind } from '@shared/maps/recipes.ts';
import { createMoveState, groundHeight, isFree, rampHeightAt, stepMovement } from '@shared/sim/movement.ts';
import { MAP_IDS, type MapDef, type Role, type Vec3 } from '@shared/types/index.ts';
import { measureCover } from './mapsCover.ts';

const CELL = 0.2;
interface Node { x: number; y: number; z: number; prev: Node | null }
interface Nav { nodes: Node[]; at(p: Vec3, tolXZ?: number): Node | undefined }

/** Every place a body can stand, found by flood fill from `start` using walking, jumping and dropping. */
function flood(map: MapDef, role: Role, start: Vec3): Nav {
  const p = BODY[role], b = map.bounds;
  // Leaves a margin below the theoretical jump apex.
  const climb = role === 'cat' ? 1.0 : p.stepHeight;
  const heights = [0, ...new Set(map.colliders.map((c) => Math.round((c.y + c.hy) * 1000) / 1000))];
  const levels = new Map<string, number[]>();
  const standable = (ix: number, iz: number): number[] => {
    const key = `${ix},${iz}`;
    let r = levels.get(key);
    if (r) return r;
    const x = b.minX + ix * CELL, z = b.minZ + iz * CELL;
    const set = new Set<number>();
    for (const h of [...heights, 9]) set.add(groundHeight(map, x, z, p.radius * 0.6, h + 0.01));
    for (const q of map.ramps) if (Math.hypot(q.x - x, q.z - z) < 2) set.add(groundHeight(map, x, z, p.radius * 0.6, q.y1 - 0.02));
    // The controller steps over anything lower than stepHeight, so test the body above that.
    const slope = Math.max(0, ...map.ramps.map((q) => rampHeightAt(q, x, z) ?? 0));
    r = [...set].filter((y) => y >= slope - 0.01 && y < b.height - 0.5 && isFree(map, x, y + p.stepHeight, z, p.radius, p.height - p.stepHeight));
    levels.set(key, r);
    return r;
  };
  const seen = new Map<string, Node>();
  const byCell = new Map<string, Node[]>();
  const queue: Node[] = [];
  // Jump targets wait until walking is exhausted, so paths only jump where they must.
  const jumps: [number, number, number, Node][] = [];
  const visit = (ix: number, iz: number, y: number, prev: Node | null): void => {
    const key = `${ix},${iz},${y.toFixed(2)}`;
    if (seen.has(key)) return;
    const n: Node = { x: b.minX + ix * CELL, y, z: b.minZ + iz * CELL, prev };
    seen.set(key, n); queue.push(n);
    const cell = `${ix},${iz}`;
    byCell.set(cell, [...(byCell.get(cell) ?? []), n]);
  };
  const sx = Math.round((start.x - b.minX) / CELL), sz = Math.round((start.z - b.minZ) / CELL);
  for (const y of standable(sx, sz)) if (Math.abs(y - start.y) < 0.05) visit(sx, sz, y, null);
  for (let i = 0; i < queue.length || jumps.length; i++) {
    while (i >= queue.length && jumps.length) visit(...jumps.shift()!);
    if (i >= queue.length) break;
    const n = queue[i]!;
    const ix = Math.round((n.x - b.minX) / CELL), iz = Math.round((n.z - b.minZ) / CELL);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      for (const y of standable(ix + dx, iz + dz)) if (y - n.y <= p.stepHeight) visit(ix + dx, iz + dz, y, n);
      if (role !== 'cat') continue;
      // A jump: rises first, then crosses up to 0.6 m (less when high) with a clear arc.
      for (let s = 1; s <= 3; s++) {
        for (const y of standable(ix + dx * s, iz + dz * s)) {
          if (y - n.y <= p.stepHeight || y - n.y > climb || (s > 2 && y - n.y > 0.7)) continue;
          let clear = true;
          for (let k = 0; k <= s && clear; k++) {
            clear = isFree(map, n.x + dx * k * CELL, k === 0 ? n.y + p.stepHeight : y + 0.02, n.z + dz * k * CELL, p.radius, k === 0 ? y - n.y + p.height - p.stepHeight : p.height);
          }
          if (clear) jumps.push([ix + dx * s, iz + dz * s, y, n]);
        }
      }
    }
  }
  return {
    nodes: queue,
    at: (q, tol = CELL * 1.5) => queue.find((n) => Math.hypot(n.x - q.x, n.z - q.z) <= tol && Math.abs(n.y - q.y) < 0.12),
  };
}

/** The server also rejects targets more than 1.6 m above or below. */
const DY = 1.6;
const dist = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** Drives the real controller along a flood-fill path, so the graph above cannot be wishful thinking. */
function drive(map: MapDef, goal: Node, start: Vec3): boolean {
  const path: Node[] = [];
  for (let n: Node | null = goal; n; n = n.prev) path.unshift(n);
  const s = createMoveState(start.x, start.y, start.z);
  let i = 0, stuck = 0;
  for (let tick = 0; tick < 30 * 60; tick++) {
    const t = path[i]!;
    const dx = t.x - s.x, dz = t.z - s.z, d = Math.hypot(dx, dz);
    if (d < 0.12 && Math.abs(t.y - s.y) < 0.2) { if (++i === path.length) return true; stuck = 0; continue; }
    const up = t.y - s.y > BODY.cat.stepHeight;
    // Take the leap from a standstill: gain height first, then move over.
    const hold = up && s.y < t.y;
    const sp = Math.min(1, d * 5);
    stepMovement(s, { seq: 0, mx: hold || d < 1e-4 ? 0 : (dx / d) * sp, mz: hold || d < 1e-4 ? 0 : (dz / d) * sp, yaw: 0, sprint: false, crouch: false, jump: up && s.grounded }, BODY.cat, map, 1 / 30);
    if (++stuck > 150) return false;
  }
  return false;
}

describe.each(MAP_IDS)('map %s', (id) => {
  const map = MAPS[id];
  const cat = flood(map, 'cat', map.catSpawns[0]!);
  const human = flood(map, 'human', map.humanSpawn);

  it('has consistent ids and resolvable props', () => {
    const ids = map.props.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    const iids = map.interactables.map((i) => i.id);
    expect(new Set(iids).size).toBe(iids.length);
    for (const i of map.interactables) {
      expect(ids).toContain(i.propId);
      expect(SKILLS[i.skill].targets, i.id).toContain(i.kind);
      expect(i.label).toMatch(/[\u4e00-\u9fff]/);
    }
    for (const p of map.props) expect(isKnownKind(p.kind), p.kind).toBe(true);
  });

  it('meets the size and content targets', () => {
    expect(map.colliders.length).toBeLessThan(150);
    expect(map.interactables.length).toBeGreaterThanOrEqual(18);
    expect(map.interactables.length).toBeLessThanOrEqual(28);
    expect(map.pois.length).toBeGreaterThanOrEqual(25);
    expect(map.catSpawns.length).toBeGreaterThanOrEqual(10);
    expect(map.npcCount).toBeGreaterThanOrEqual(10);
    expect(map.npcCount).toBeLessThanOrEqual(16);
    for (const k of ['sleep', 'food', 'play', 'groom', 'look', 'perch'] as const) expect(map.pois.some((p) => p.kind === k), k).toBe(true);
    const skills = new Set(map.interactables.map((i) => i.skill));
    for (const s of Object.values(SKILLS)) if (s.targets.length) expect(skills.has(s.id), s.id).toBe(true);
    // Mischief must not pile up in one corner.
    const qx = (map.bounds.minX + map.bounds.maxX) / 2, qz = (map.bounds.minZ + map.bounds.maxZ) / 2;
    const quads = [0, 0, 0, 0];
    for (const i of map.interactables) { const q = (i.pos.x > qx ? 1 : 0) + (i.pos.z > qz ? 2 : 0); quads[q] = quads[q]! + 1; }
    for (const n of quads) expect(n).toBeGreaterThanOrEqual(3);
  });

  it('keeps every prop collider inside the room', () => {
    const b = map.bounds, bad: string[] = [];
    for (const c of map.colliders) {
      const s = Math.abs(Math.sin(c.rotY)), k = Math.abs(Math.cos(c.rotY));
      const ex = c.hx * k + c.hz * s, ez = c.hx * s + c.hz * k;
      if (c.x - ex < b.minX - 0.02 || c.x + ex > b.maxX + 0.02 || c.z - ez < b.minZ - 0.02 || c.z + ez > b.maxZ + 0.02) bad.push(c.propId ?? '?');
    }
    expect(bad).toEqual([]);
  });

  it('has free, supported and connected spawns and POIs', () => {
    const pts: [string, Vec3][] = [...map.catSpawns.map((p, i) => [`spawn${i}`, p] as [string, Vec3]), ...map.pois.map((p, i) => [`poi${i}:${p.kind}@${p.pos.x},${p.pos.z}`, p.pos] as [string, Vec3])];
    const bad: string[] = [];
    const c = BODY.cat;
    for (const [name, p] of pts) {
      if (!isFree(map, p.x, p.y, p.z, c.radius, c.height)) bad.push(`${name} blocked`);
      else if (Math.abs(groundHeight(map, p.x, p.z, c.radius * 0.6, p.y + 0.02) - p.y) > 0.02) bad.push(`${name} floating`);
      else if (!cat.at(p)) bad.push(`${name} unreachable`);
    }
    if (!isFree(map, map.humanSpawn.x, 0, map.humanSpawn.z, BODY.human.radius, BODY.human.height)) bad.push('humanSpawn blocked');
    expect(bad).toEqual([]);
  });

  it('lets a cat use and the human inspect every interactable', () => {
    const bad: string[] = [];
    for (const i of map.interactables) {
      const r = i.radius - 0.1;
      const near = cat.nodes.filter((n) => dist(n, i.pos) <= r);
      if (!near.length) bad.push(`${i.id} cat`);
      if (!human.nodes.some((n) => dist(n, i.pos) <= r && Math.abs(n.y - i.pos.y) <= DY)) bad.push(`${i.id} human`);
    }
    expect(bad).toEqual([]);
  });

  it('is really traversable with the movement controller', () => {
    const start = cat.nodes[0]!;
    const goals: [string, Node[]][] = [];
    for (const i of map.interactables) {
      const near = cat.nodes.filter((n) => dist(n, i.pos) < i.radius - 0.1).sort((a, b) => dist(a, i.pos) - dist(b, i.pos));
      goals.push([i.id, [0, 0.25, 0.5, 0.75].map((f) => near[Math.floor(f * near.length)]!)]);
    }
    for (const p of map.pois) { const n = cat.at(p.pos); if (n) goals.push([`${p.kind}@${p.pos.x},${p.pos.z}`, [n]]); }
    expect(goals.filter(([, ns]) => !ns.some((n) => drive(map, n, start))).map(([k]) => k)).toEqual([]);
  });

  it('has no dead ends: no floor pocket hangs on a single narrow passage', () => {
    // Removing a 0.5 m disc anywhere on the floor must not cut off a sizeable walkable area for a cat.
    const W = Math.ceil((map.bounds.maxX - map.bounds.minX) / CELL) + 3;
    const all = [...new Set(cat.nodes.filter((n) => n.y < 0.3).map((n) => (Math.round((n.z - map.bounds.minZ) / CELL) + 1) * W + Math.round((n.x - map.bounds.minX) / CELL) + 1))];
    const floor = new Uint8Array(W * (Math.max(...all) / W + 3)), stack = new Int32Array(floor.length);
    for (const c of all) floor[c] = 1;
    const cuts: string[] = [];
    for (let i = 0; i < all.length; i += 5) {
      const cx = all[i]! % W, cz = Math.floor(all[i]! / W), open = floor.slice();
      for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) if (Math.hypot(dx, dz) * CELL <= 0.5) open[(cz + dz) * W + cx + dx] = 0;
      let big = 0;
      for (const first of all) {
        if (!open[first]) continue;
        let top = 0, size = 0;
        stack[top++] = first; open[first] = 0;
        while (top) {
          const c = stack[--top]!; size++;
          for (const d of [W, -W, 1, -1]) if (open[c + d]) { open[c + d] = 0; stack[top++] = c + d; }
        }
        // 40 cells = 1.6 m^2
        if (size > 40) big++;
      }
      if (big > 1) cuts.push(`${((cx - 1) * CELL + map.bounds.minX).toFixed(1)},${((cz - 1) * CELL + map.bounds.minZ).toFixed(1)}`);
    }
    expect(cuts).toEqual([]);
  });

  it('gives a chased cat cover within a short run, and still leaves open spots to watch from', () => {
    const r = measureCover(map);
    expect(r.within3).toBeGreaterThan(0.98);
    expect(r.p90Run).toBeLessThan(2.2);
    // Keep furniture from filling the room: at least two spots with a clear radius of 1.8 m.
    const open: { x: number; z: number }[] = [];
    for (const p of [...r.points].sort((a, b) => b.near - a.near)) if (p.near >= 1.8 && open.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > 3)) open.push(p);
    expect(open.length).toBeGreaterThanOrEqual(2);
  });
});
