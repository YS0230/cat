import type { ActionId, EntityState } from '@shared/types/index.ts';
import type { AudioSystem, VfxSystem } from '../contracts.ts';
import type { MotionEstimator } from '../../multiplayer/interpolation.ts';

const EFFECT_RANGE = 12, PURR_RANGE = 4.5;

export interface EffectSink { vfx: VfxSystem; audio: AudioSystem }

/** Footsteps, dust and action sparkles for one body, triggered only by what is visible on screen. */
export class EntityEffects {
  private stepDist = 0;
  private dustDist = 0;
  private wasGrounded = true;
  private fallSpeed = 0;
  private action: ActionId = 'none';
  private zzz = 0;
  /** Random start, so a pile of cats does not purr in unison. */
  private purr = Math.random() * 2;

  update(dt: number, e: EntityState, m: MotionEstimator, distance: number, out: EffectSink): void {
    const human = e.kind === 'human', near = distance < EFFECT_RANGE;
    if (e.action !== this.action) { this.started(e, near, out); this.action = e.action; }
    if (e.action === 'sleep' && near) {
      this.zzz -= dt;
      if (this.zzz <= 0) { this.zzz = 1.8; out.vfx.play('zzz', { x: e.x, y: e.y + 0.45, z: e.z }); }
    }
    if ((e.action === 'sleep' || e.action === 'groom') && !e.hidden && distance < PURR_RANGE) {
      this.purr -= dt;
      if (this.purr <= 0) { this.purr = 3 + Math.random() * 2; out.audio.play('purr', e, 0.3); }
    }
    if (e.hidden || !near) { this.wasGrounded = e.grounded; this.fallSpeed = 0; return; }
    if (e.grounded) {
      this.stepDist += m.speed * dt;
      if (this.stepDist > (human ? 0.85 : 0.5) * (m.speed > 3 ? 1.5 : 1)) {
        this.stepDist = 0;
        out.audio.play(human ? 'human_step' : 'paw_step', e, (e.crouch ? 0.15 : 0.4) + Math.min(0.5, m.speed * 0.1));
      }
      this.dustDist += m.speed > 3.4 ? m.speed * dt : 0;
      if (this.dustDist > 0.8) { this.dustDist = 0; out.vfx.play('run_dust', e, { yaw: e.yaw, scale: human ? 1.4 : 1 }); }
      if (!this.wasGrounded && this.fallSpeed < -2.5) {
        out.audio.play('land', e, Math.min(1, -this.fallSpeed / 8));
        out.vfx.play('land_dust', e, { scale: human ? 1.4 : 1 });
      }
      this.fallSpeed = 0;
    } else {
      if (this.wasGrounded && m.vy > 1.5) out.audio.play('jump', e, 0.6);
      this.fallSpeed = Math.min(this.fallSpeed, m.vy);
    }
    this.wasGrounded = e.grounded;
  }

  private started(e: EntityState, near: boolean, { vfx, audio }: EffectSink): void {
    if (!near) return;
    const head = { x: e.x, y: e.y + (e.kind === 'human' ? 1.8 : 0.6), z: e.z };
    switch (e.action) {
      case 'transform': vfx.play('transform_charge', e); break;
      case 'startled': vfx.play('surprise', head); break;
      case 'surprised': vfx.play('surprise', head, { scale: 1.6 }); audio.play('surprised', e); break;
      case 'stunned': vfx.play('stars', head); break;
      case 'slip': audio.play('thud', e, 0.6); break;
      case 'eat': vfx.play('food_crumbs', e); audio.play('eat', e, 0.6); break;
      case 'scratch': audio.play('scratch', e, 0.7); break;
      case 'sleep': this.zzz = 0.8; audio.play('sleep', e, 0.4); break;
    }
  }
}
