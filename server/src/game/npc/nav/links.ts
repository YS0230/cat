import { BODY, TICK_DT } from '@shared/constants/index.ts';
import { createMoveState, stepMovement, type CollisionWorld } from '@shared/sim/movement.ts';
import type { MoveInput, MoveState, Vec3 } from '@shared/types/index.ts';
import { CELL, nodeAt, type NavGrid } from './navGrid.ts';

export const enum LinkKind { Walk = 0, Jump = 1, JumpHold = 2, Drop = 3, /** Exact straight walk through a gap the grid is too coarse for. */ Squeeze = 4 }
export interface Link { from: number; to: number; kind: LinkKind }
export type Steps = Pick<MoveInput, 'mx' | 'mz' | 'sprint' | 'jump' | 'crouch'>;

const { stepHeight } = BODY.cat;
/** Margin below the 1.24 m apex of a jump. */
const MAX_CLIMB = 1.02;
const MAX_DROP = 2.1;
const BLOCK = 3;
const TRIES = 5;

/**
 * The keys a cat presses while crossing a link. The link checker and the live cats share this, so
 * a link that passed the check works in the game. Depends on state only: network stalls may skip ticks.
 */
export function linkInput(kind: LinkKind, s: MoveState, to: Vec3): Steps {
  const dx = to.x - s.x, dz = to.z - s.z, d = Math.hypot(dx, dz);
  const jumping = kind === LinkKind.Jump || kind === LinkKind.JumpHold;
  // Let go early enough to land on small platforms instead of sliding over them.
  const along = d > 1e-4 ? (s.vx * dx + s.vz * dz) / d : 0;
  const brake = !s.grounded && along > 0 && d < (along * along) / (2 * BODY.cat.airAccel) + 0.04;
  const rising = kind === LinkKind.JumpHold && s.y < to.y;
  const go = d > 0.06 && !brake && !rising;
  return { mx: go ? dx / d : 0, mz: go ? dz / d : 0, sprint: false, crouch: false, jump: jumping && s.grounded && to.y - s.y > stepHeight };
}

/** For links without a flight, where landing cannot mark the end. */
export const linkDone = (kind: LinkKind, s: MoveState, to: Vec3): boolean =>
  kind === LinkKind.Squeeze && s.grounded && Math.abs(s.y - to.y) < 0.17 && Math.hypot(s.x - to.x, s.z - to.z) < 0.09;

function crosses(w: CollisionWorld, from: Vec3, to: Vec3, kind: LinkKind, offX: number, offZ: number): boolean {
  const s = createMoveState(from.x + offX, from.y, from.z + offZ);
  let left = false;
  for (let i = 0; i < 45; i++) {
    stepMovement(s, { seq: 0, yaw: 0, ...linkInput(kind, s, to) }, BODY.cat, w, TICK_DT);
    if (kind === LinkKind.Squeeze) { if (linkDone(kind, s, to)) return true; continue; }
    if (!s.grounded) left = true;
    if (left && s.grounded) return Math.abs(s.y - to.y) < 0.05 && Math.hypot(s.x - to.x, s.z - to.z) < 0.4;
  }
  return false;
}

/** Finds jumps up, jumps across and ways down, keeping one checked link per 0.6 m patch and direction. */
export function findLinks(g: NavGrid): Link[] {
  const at = (n: number): Vec3 => ({ x: g.x[n]!, y: g.y[n]!, z: g.z[n]! });
  const groups = new Map<string, { from: number; to: number; cost: number }[]>();
  const levels = new Map<number, number>();
  const levelId = (y: number) => { const k = Math.round(y * 50); let v = levels.get(k); if (v === undefined) { v = levels.size; levels.set(k, v); } return v; };

  for (let iz = 0; iz < g.nz; iz++) for (let ix = 0; ix < g.nx; ix++) {
    const c = iz * g.nx + ix;
    for (let a = g.cellStart[c]!; a < g.cellStart[c + 1]!; a++) {
      const ya = g.y[a]!;
      for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) {
        const jx = ix + dx, jz = iz + dz, dist = Math.hypot(dx, dz) * CELL;
        if (dist < CELL * 0.9 || dist > 0.85 || jx < 0 || jz < 0 || jx >= g.nx || jz >= g.nz) continue;
        const d = jz * g.nx + jx;
        for (let b = g.cellStart[d]!; b < g.cellStart[d + 1]!; b++) {
          const rise = g.y[b]! - ya;
          if (Math.abs(rise) <= stepHeight + 0.01 || rise > MAX_CLIMB || rise < -MAX_DROP) continue;
          if (rise > 0.75 && dist > 0.65) continue;
          const dir = Math.round(Math.atan2(dx, dz) / (Math.PI / 2)) & 3;
          const key = `${Math.floor(ix / BLOCK)},${Math.floor(iz / BLOCK)},${levelId(ya)},${levelId(g.y[b]!)},${dir}`;
          // Prefer roomy ends and a leap of natural length.
          const cost = Math.abs(dist - 0.5) + (g.tight[b]! ? 0.35 : 0) + (rise > 0 && g.tight[a]! ? 0 : 0.05);
          const list = groups.get(key);
          if (list) list.push({ from: a, to: b, cost }); else groups.set(key, [{ from: a, to: b, cost }]);
        }
      }
    }
  }

  const out: Link[] = [];
  const e = 0.07;
  for (const list of groups.values()) {
    list.sort((p, q) => p.cost - q.cost);
    const stride = Math.max(1, Math.floor(list.length / TRIES));
    search: for (let i = 0; i < list.length; i += i < 2 ? 1 : stride) {
      const { from, to } = list[i]!;
      const a = at(from), b = at(to), w = g.worldNear(a.x, a.z);
      const kinds = b.y > a.y ? [LinkKind.Jump, LinkKind.JumpHold] : [LinkKind.Drop];
      for (const kind of kinds) {
        if (!crosses(w, a, b, kind, 0, 0) || !crosses(w, a, b, kind, e, e) || !crosses(w, a, b, kind, -e, e) || !crosses(w, a, b, kind, e, -e) || !crosses(w, a, b, kind, -e, -e)) continue;
        out.push({ from, to, kind });
        break search;
      }
    }
  }
  return out;
}

/** Joins places the grid missed (tunnels at an angle) to their surroundings, wherever a cat really gets through. */
export function findSqueezes(g: NavGrid, main: Uint8Array): Link[] {
  const out: Link[] = [];
  const try1 = (a: number, b: number) => {
    const from = { x: g.x[a]!, y: g.y[a]!, z: g.z[a]! }, to = { x: g.x[b]!, y: g.y[b]!, z: g.z[b]! }, w = g.worldNear(from.x, from.z), e = 0.05;
    if ([[0, 0], [e, e], [-e, e], [e, -e], [-e, -e]].every(([x, z]) => crosses(w, from, to, LinkKind.Squeeze, x!, z!))) out.push({ from: a, to: b, kind: LinkKind.Squeeze });
  };
  for (let a = 0; a < g.x.length; a++) {
    if (main[a] || g.y[a]! > 0.32) continue;
    for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
      if (!dx && !dz) continue;
      const b = nodeAt(g, g.x[a]! + dx * CELL, g.y[a]!, g.z[a]! + dz * CELL, 0.05);
      if (b < 0) continue;
      try1(a, b);
      if (main[b]) try1(b, a);
    }
  }
  return out;
}

/** Walking edges to the eight neighbours. */
export function walkEdges(g: NavGrid, visit: (from: number, to: number) => void): void {
  for (let n = 0; n < g.x.length; n++) {
    const x = g.x[n]!, y = g.y[n]!, z = g.z[n]!;
    const near = (dx: number, dz: number) => nodeAt(g, x + dx * CELL, y, z + dz * CELL, stepHeight);
    const e = near(1, 0), w = near(-1, 0), s = near(0, 1), o = near(0, -1);
    if (e >= 0) visit(n, e);
    if (w >= 0) visit(n, w);
    if (s >= 0) visit(n, s);
    if (o >= 0) visit(n, o);
    // Diagonals only when both corners are open, otherwise a cat would scrape along a corner.
    const diagonal = (dx: number, dz: number) => { const d = near(dx, dz); if (d >= 0) visit(n, d); };
    if (e >= 0 && s >= 0) diagonal(1, 1);
    if (e >= 0 && o >= 0) diagonal(1, -1);
    if (w >= 0 && s >= 0) diagonal(-1, 1);
    if (w >= 0 && o >= 0) diagonal(-1, -1);
  }
}
