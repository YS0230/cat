import type { ActionId } from '@shared/types/index.ts';
import type { CharacterAnimInput } from '../contracts.ts';

export type LocoState = 'idle' | 'move' | 'sneak' | 'jump' | 'fall' | 'land' | 'skid';
export type AnimState = LocoState | Exclude<ActionId, 'none'>;

export const MOVE_EPS = 0.14;
export const LAND_TIME = 0.24;
export const SKID_TIME = 0.42;

/** Motion facts remembered between frames. */
export interface MotionMemory {
  wasGrounded: boolean;
  /** Largest downward speed of the current fall. */
  fallSpeed: number;
  /** Speed smoothed over ~0.15 s, used to detect a sudden stop. */
  avgSpeed: number;
  /** Remaining time of the landing and skid one-shots. */
  land: number;
  skid: number;
  /** Seconds since leaving the ground, so stairs and ledges don't flash the fall pose. */
  air: number;
}

export const newMemory = (): MotionMemory => ({ wasGrounded: true, fallSpeed: 0, avgSpeed: 0, land: 0, skid: 0, air: 0 });

/** Chooses the state from the animation input alone: it cannot know who controls the character. */
export function selectState(m: MotionMemory, i: CharacterAnimInput, dt: number): AnimState {
  m.land = Math.max(0, m.land - dt);
  m.skid = Math.max(0, m.skid - dt);
  if (i.grounded) {
    if (!m.wasGrounded && m.fallSpeed > 2) m.land = LAND_TIME;
    m.fallSpeed = 0;
    m.air = 0;
  } else {
    m.air += dt;
    m.fallSpeed = Math.max(m.fallSpeed, -i.vy);
    m.skid = 0;
  }
  if (i.grounded && m.wasGrounded && m.avgSpeed > 3 && i.speed < m.avgSpeed * 0.45) { m.skid = SKID_TIME; m.avgSpeed = i.speed; }
  if (i.speed > 1.5 && m.skid < SKID_TIME * 0.7) m.skid = 0;
  m.avgSpeed += (i.speed - m.avgSpeed) * Math.min(1, dt * 7);
  m.wasGrounded = i.grounded;

  if (i.action === 'sneak') return 'sneak';
  if (i.action !== 'none') return i.action;
  if (!i.grounded && (m.air > 0.07 || i.vy > 1)) return i.vy > 0.4 ? 'jump' : 'fall';
  if (i.crouch) return 'sneak';
  if (i.speed > MOVE_EPS) return 'move';
  if (m.skid > 0) return 'skid';
  if (m.land > 0) return 'land';
  return 'idle';
}
