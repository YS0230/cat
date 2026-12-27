import type { BodyParams } from '../constants/index.ts';
import type { BoxCollider, MapDef, MoveInput, MoveState, RampCollider } from '../types/index.ts';

/**
 * Deterministic kinematic character controller (vertical cylinder vs. Y-rotated boxes and ramps).
 * The server runs it as the authority for players and NPCs, the client runs it for prediction.
 */
export type CollisionWorld = Pick<MapDef, 'colliders' | 'ramps' | 'bounds'>;

const SKIN = 0.001;
const STAMINA_MIN_TO_SPRINT = 0.02;
const COYOTE = 0.1;
/** A body this little below a ramp it is already over is lifted onto it instead of pushed out sideways. */
const RAMP_CATCH = 0.35;

export function createMoveState(x: number, y: number, z: number, yaw = 0): MoveState {
  return { x, y, z, vx: 0, vy: 0, vz: 0, yaw, grounded: true, stamina: 1, jumpHeld: false, airTime: 0 };
}

function toLocal(c: { x: number; z: number; rotY: number }, x: number, z: number): [number, number] {
  const dx = x - c.x, dz = z - c.z, s = Math.sin(c.rotY), k = Math.cos(c.rotY);
  return [dx * k - dz * s, dx * s + dz * k];
}

function overlapsXZ(c: BoxCollider, x: number, z: number, r: number): boolean {
  const [lx, lz] = toLocal(c, x, z);
  const ex = Math.max(Math.abs(lx) - c.hx, 0), ez = Math.max(Math.abs(lz) - c.hz, 0);
  return ex * ex + ez * ez < r * r;
}

export function rampHeightAt(r: RampCollider, x: number, z: number): number | null {
  const [lx, lz] = toLocal(r, x, z);
  if (Math.abs(lx) > r.hx || Math.abs(lz) > r.hz) return null;
  return r.y0 + (r.y1 - r.y0) * ((lz + r.hz) / (2 * r.hz));
}

/** Ramp surface at the footprint point nearest to (x,z), when that point is within `radius`. */
function rampContact(r: RampCollider, x: number, z: number, radius: number): { h: number; lx: number; lz: number; qx: number; qz: number; d: number } | null {
  const [lx, lz] = toLocal(r, x, z);
  const qx = Math.max(-r.hx, Math.min(r.hx, lx)), qz = Math.max(-r.hz, Math.min(r.hz, lz));
  const d = Math.hypot(lx - qx, lz - qz);
  return d < radius ? { h: r.y0 + (r.y1 - r.y0) * ((qz + r.hz) / (2 * r.hz)), lx, lz, qx, qz, d } : null;
}

/** Highest walkable surface under (x,z) that is not above maxY. The floor is y=0. */
export function groundHeight(w: CollisionWorld, x: number, z: number, radius: number, maxY: number): number {
  let g = 0;
  for (const c of w.colliders) {
    const top = c.y + c.hy;
    if (top > g && top <= maxY && overlapsXZ(c, x, z, radius)) g = top;
  }
  for (const r of w.ramps) {
    const h = rampHeightAt(r, x, z);
    if (h !== null && h > g && h <= maxY) g = h;
  }
  return g;
}

/** True when a body standing at this point touches nothing solid. */
export function isFree(w: CollisionWorld, x: number, y: number, z: number, radius: number, height: number): boolean {
  const b = w.bounds;
  if (x < b.minX + radius || x > b.maxX - radius || z < b.minZ + radius || z > b.maxZ - radius) return false;
  for (const c of w.colliders) {
    if (c.y + c.hy > y + SKIN && c.y - c.hy < y + height && overlapsXZ(c, x, z, radius)) return false;
  }
  for (const r of w.ramps) {
    const hit = rampContact(r, x, z, radius);
    if (hit && hit.h > y + RAMP_CATCH) return false;
  }
  return true;
}

function pushOut(w: CollisionWorld, s: MoveState, p: BodyParams): void {
  const step = s.grounded ? p.stepHeight : 0.05;
  for (let iter = 0; iter < 3; iter++) {
    let moved = false;
    for (const c of w.colliders) {
      if (c.y + c.hy <= s.y + step || c.y - c.hy >= s.y + p.height) continue;
      const [lx, lz] = toLocal(c, s.x, s.z);
      const qx = Math.max(-c.hx, Math.min(c.hx, lx)), qz = Math.max(-c.hz, Math.min(c.hz, lz));
      let nx = lx - qx, nz = lz - qz;
      const d = Math.hypot(nx, nz);
      if (d >= p.radius) continue;
      let depth: number;
      if (d > 1e-6) { nx /= d; nz /= d; depth = p.radius - d; }
      else {
        // Centre is inside: leave through the nearest face.
        const px = c.hx - Math.abs(lx), pz = c.hz - Math.abs(lz);
        if (px < pz) { nx = lx >= 0 ? 1 : -1; nz = 0; depth = px + p.radius; }
        else { nx = 0; nz = lz >= 0 ? 1 : -1; depth = pz + p.radius; }
      }
      const sn = Math.sin(c.rotY), k = Math.cos(c.rotY);
      const wx = nx * k + nz * sn, wz = -nx * sn + nz * k;
      s.x += wx * (depth + SKIN); s.z += wz * (depth + SKIN);
      const into = s.vx * wx + s.vz * wz;
      if (into < 0) { s.vx -= into * wx; s.vz -= into * wz; }
      moved = true;
    }
    // Ramps are solid down to the floor, so they can only be entered where the surface is within a step.
    for (const r of w.ramps) {
      const hit = rampContact(r, s.x, s.z, p.radius);
      if (!hit || hit.h <= s.y + step) continue;
      let nx: number, nz: number, depth: number;
      if (hit.d > 1e-6) {
        nx = (hit.lx - hit.qx) / hit.d; nz = (hit.lz - hit.qz) / hit.d; depth = p.radius - hit.d;
      } else if (hit.h - s.y <= RAMP_CATCH) {
        s.y = hit.h; s.vy = Math.max(0, s.vy);
        continue;
      } else {
        const px = r.hx - Math.abs(hit.lx), pz = r.hz - Math.abs(hit.lz);
        if (px < pz) { nx = hit.lx >= 0 ? 1 : -1; nz = 0; depth = px + p.radius; }
        else { nx = 0; nz = hit.lz >= 0 ? 1 : -1; depth = pz + p.radius; }
      }
      const sn = Math.sin(r.rotY), k = Math.cos(r.rotY);
      const wx = nx * k + nz * sn, wz = -nx * sn + nz * k;
      s.x += wx * (depth + SKIN); s.z += wz * (depth + SKIN);
      const into = s.vx * wx + s.vz * wz;
      if (into < 0) { s.vx -= into * wx; s.vz -= into * wz; }
      moved = true;
    }
    if (!moved) break;
  }
  const b = w.bounds, r = p.radius;
  s.x = Math.max(b.minX + r, Math.min(b.maxX - r, s.x));
  s.z = Math.max(b.minZ + r, Math.min(b.maxZ - r, s.z));
}

export function wrapAngle(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** Advances `s` in place by one fixed tick. */
export function stepMovement(s: MoveState, input: MoveInput, p: BodyParams, w: CollisionWorld, dt: number, speedMul = 1): void {
  let { mx, mz } = input;
  const len = Math.hypot(mx, mz);
  if (len > 1) { mx /= len; mz /= len; }
  const moving = len > 0.05;

  const sprinting = input.sprint && moving && !input.crouch && s.stamina > STAMINA_MIN_TO_SPRINT;
  s.stamina = Math.max(0, Math.min(1, s.stamina + (sprinting ? -p.staminaDrain : p.staminaRegen) * dt));

  const speed = (input.crouch ? p.crouch : sprinting ? p.sprint : p.walk) * speedMul;
  const dvx = mx * speed - s.vx, dvz = mz * speed - s.vz;
  const dv = Math.hypot(dvx, dvz), maxDv = (s.grounded ? p.accel : p.airAccel) * dt;
  const k = dv > maxDv ? maxDv / dv : 1;
  s.vx += dvx * k; s.vz += dvz * k;

  if (moving) s.yaw = wrapAngle(s.yaw + wrapAngle(Math.atan2(mx, mz) - s.yaw) * Math.min(1, 12 * dt));

  if (input.jump && !s.jumpHeld && (s.grounded || s.airTime < COYOTE) && s.vy <= 0) {
    s.vy = p.jumpSpeed; s.grounded = false; s.airTime = COYOTE;
  }
  s.jumpHeld = input.jump;

  s.x += s.vx * dt; s.z += s.vz * dt;
  pushOut(w, s, p);

  const wasGrounded = s.grounded;
  s.vy -= p.gravity * dt;
  let ny = s.y + s.vy * dt;

  if (s.vy > 0) {
    for (const c of w.colliders) {
      const bottom = c.y - c.hy;
      if (bottom >= s.y + p.height - SKIN && bottom < ny + p.height && overlapsXZ(c, s.x, s.z, p.radius * 0.8)) {
        ny = bottom - p.height; s.vy = 0;
      }
    }
  }

  // A narrower footprint for support keeps bodies from hovering beside ledges.
  const ground = groundHeight(w, s.x, s.z, p.radius * 0.6, s.y + (wasGrounded ? p.stepHeight : 0.05) + SKIN);
  const snap = wasGrounded && s.vy <= 0 ? p.stepHeight : 0;
  if (s.vy <= 0 && ny <= ground + snap) {
    s.y = ground; s.vy = 0; s.grounded = true; s.airTime = 0;
  } else {
    s.y = ny; s.grounded = false; s.airTime += dt;
  }
}
