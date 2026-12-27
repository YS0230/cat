import type { PerspectiveCamera } from 'three';
import type { CollisionWorld } from '@shared/sim/movement.ts';
import type { Role, Vec3 } from '@shared/types/index.ts';
import { wrapAngle } from '@shared/sim/movement.ts';
import { hopThinProps, sweepCamera } from './cameraCollision.ts';

interface Framing { height: number; crouchDrop: number; distance: number; shoulder: number; fov: number; aimDistance: number; aimShoulder: number; aimFov: number; centre: number;
  radius: number;
  /** Extra height gained as the boom gets shorter, to look over the character instead of into it. */
  lift: number;
  /** Camera distance at which the character is gone / fully visible. */
  fadeNear: number; fadeFar: number }
const FRAMING: Record<Role, Framing> = {
  cat: { height: 0.66, crouchDrop: 0.14, distance: 2.8, shoulder: 0, fov: 62, aimDistance: 1.8, aimShoulder: 0.25, aimFov: 42, centre: 0.3, radius: 0.2, lift: 0.5, fadeNear: 0.75, fadeFar: 1.35 },
  human: { height: 1.85, crouchDrop: 0.45, distance: 4.1, shoulder: 0.6, fov: 62, aimDistance: 2.6, aimShoulder: 0.65, aimFov: 38, centre: 0.9, radius: 0.3, lift: 0.9, fadeNear: 1.9, fadeFar: 3 },
};
export const PITCH_MIN = -0.55, PITCH_MAX = 1.25;

export const SPAWN_PITCH: Record<Role, number> = { cat: 0.3, human: 0.4 };

/**
 * View direction for a fresh spawn: room for the boom behind and open floor ahead.
 * `facing` wins for a cat whenever the camera fits behind it.
 */
export function openYaw(w: CollisionWorld, at: Vec3, role: Role, facing: number): number {
  const f = FRAMING[role], b = w.bounds, pitch = SPAWN_PITCH[role], cp = Math.cos(pitch);
  const middle = Math.atan2((b.minX + b.maxX) / 2 - at.x, (b.minZ + b.maxZ) / 2 - at.z);
  /** Boom length (0..1) and how open the view is from where the camera would really be. */
  const judge = (yaw: number) => {
    const p = { x: at.x, y: at.y + f.height, z: at.z }, right = { x: -Math.cos(yaw), y: 0, z: Math.sin(yaw) };
    const side = sweepCamera(w, p, right, f.shoulder, f.radius);
    p.x += right.x * side; p.z += right.z * side;
    const back = { x: -Math.sin(yaw) * cp, y: Math.sin(pitch), z: -Math.cos(yaw) * cp }, boom = sweepCamera(w, p, back, f.distance, f.radius);
    const eye = { x: p.x + back.x * boom, y: p.y, z: p.z + back.z * boom };
    const rays = [-0.7, -0.35, 0, 0.35, 0.7].map((a) => sweepCamera(w, eye, { x: Math.sin(yaw + a), y: 0, z: Math.cos(yaw + a) }, 7, f.radius) / 7);
    // The worst ray counts double: one wall beside the camera fills a third of the picture.
    return { boom: boom / f.distance, view: (rays.reduce((m, r) => m + r, 0) / rays.length + 2 * Math.min(...rays)) / 3 };
  };
  if (role === 'cat' && judge(facing).boom > 0.85) return facing;
  let best = facing, top = -Infinity;
  for (let i = 0; i < 24; i++) {
    const yaw = wrapAngle(facing + (i * Math.PI) / 12), j = judge(yaw);
    const score = j.boom * 1.5 + j.view * 3 + Math.cos(yaw - middle) * 0.4 + (role === 'cat' ? Math.cos(yaw - facing) * 0.4 : 0);
    if (score > top) { top = score; best = yaw; }
  }
  return best;
}

const damp = (a: number, b: number, rate: number, dt: number) => b + (a - b) * Math.exp(-rate * dt);

export interface CameraTarget extends Vec3 { role: Role; crouch: boolean; sprinting: boolean; aim: boolean; focus: boolean }

/** Boom camera. yaw is the look direction (same convention as bodies), pitch > 0 looks down. */
export class ThirdPersonCamera {
  /** 0..1 opacity the followed character should have. */
  fade = 1;
  distance = 0;
  private y = NaN;
  private aim = 0;
  private boom = 0;
  private lift = 0;
  /** 0 = boom fully out, 1 = pressed in. */
  private squeeze = 0;
  private shake = 0;
  private kick = 0;
  private time = 0;
  private fov = 62;

  constructor(readonly camera: PerspectiveCamera, private readonly world: CollisionWorld) {}

  /** Forget smoothing after a teleport. */
  cut(): void { this.y = NaN; this.boom = 0; this.squeeze = -1; }
  addShake(amount: number): void { this.shake = Math.min(0.6, this.shake + amount); }
  dashKick(): void { this.kick = 1; }

  update(dt: number, target: CameraTarget, yaw: number, pitch: number): void {
    const f = FRAMING[target.role];
    this.time += dt;
    // Steps and landings move the body abruptly; the view follows a little later, never far behind.
    if (Number.isNaN(this.y)) this.y = target.y;
    this.y = Math.max(target.y - 0.3, Math.min(target.y + 0.3, damp(this.y, target.y, 14, dt)));
    this.aim = damp(this.aim, target.aim || target.focus ? 1 : 0, 12, dt);
    const mix = (a: number, b: number) => a + (b - a) * this.aim;

    const cp = Math.cos(pitch), look = { x: Math.sin(yaw) * cp, y: -Math.sin(pitch), z: Math.cos(yaw) * cp };
    const right = { x: -Math.cos(yaw), y: 0, z: Math.sin(yaw) };

    // Each leg starts from a point known to be free: body centre -> head -> shoulder -> boom.
    const p: Vec3 = { x: target.x, y: target.y + f.centre, z: target.z };
    this.lift = damp(this.lift, target.crouch ? f.crouchDrop : 0, 10, dt);
    const back = { x: -look.x, y: -look.y, z: -look.z }, want = mix(f.distance, f.aimDistance);
    const climb = (h: number) => {
      const d = h - p.y;
      p.y += Math.sign(d) * sweepCamera(this.world, p, { x: 0, y: Math.sign(d) || 1, z: 0 }, Math.abs(d), f.radius);
    };
    climb(this.y + f.height - this.lift);
    // Measured from the head, so that raising the view does not feed back into the measurement.
    const tight = Math.max(0, Math.min(1, (1 - sweepCamera(this.world, p, back, want, f.radius) / want) * 1.6));
    this.squeeze = this.squeeze < 0 ? tight : damp(this.squeeze, tight, 7, dt);
    climb(p.y + f.lift * this.squeeze);
    const side = sweepCamera(this.world, p, right, mix(f.shoulder, f.aimShoulder), f.radius);
    p.x += right.x * side; p.z += right.z * side;

    const free = sweepCamera(this.world, p, back, want, f.radius);
    // In at once (never look through a wall), out gently (no pumping past thin legs).
    this.boom = free < this.boom ? free
      : hopThinProps(this.world, p, back, Math.min(free, damp(this.boom || free, free, 5, dt)), free, f.radius);
    this.camera.position.set(p.x + back.x * this.boom, p.y + back.y * this.boom, p.z + back.z * this.boom);

    this.distance = Math.hypot(this.camera.position.x - target.x, this.camera.position.y - (target.y + f.centre), this.camera.position.z - target.z);
    this.fade = damp(this.fade, Math.max(0, Math.min(1, (this.distance - f.fadeNear) / (f.fadeFar - f.fadeNear))), 18, dt);

    this.shake = damp(this.shake, 0, 6, dt);
    this.kick = damp(this.kick, 0, 2.2, dt);
    // Shake only rotates, so it cannot push the camera into geometry.
    const sx = Math.sin(this.time * 43) * this.shake * 0.03, sy = Math.sin(this.time * 37 + 1) * this.shake * 0.03;
    this.camera.rotation.set(-pitch + sx, yaw + Math.PI + sy, Math.sin(this.time * 31 + 2) * this.shake * 0.02, 'YXZ');

    const base = mix(f.fov, target.focus ? (target.aim ? 20 : 30) : f.aimFov) + (target.sprinting ? 5 : 0) + this.kick * 14;
    this.fov = damp(this.fov, base, 9, dt);
    if (Math.abs(this.camera.fov - this.fov) > 0.01) { this.camera.fov = this.fov; this.camera.updateProjectionMatrix(); }
  }
}
