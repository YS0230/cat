import { describe, expect, it } from 'vitest';
import { BODY, TICK_DT } from '@shared/constants/index.ts';
import { createMoveState, rampHeightAt, stepMovement, type CollisionWorld } from '@shared/sim/movement.ts';
import type { MoveInput } from '@shared/types/index.ts';

const world: CollisionWorld = {
  bounds: { minX: -10, maxX: 10, minZ: -10, maxZ: 10, height: 3 },
  colliders: [{ x: 0, y: 0.4, z: 3, hx: 2, hy: 0.4, hz: 0.5, rotY: 0 }, { x: 5, y: 1.5, z: 0, hx: 0.1, hy: 1.5, hz: 3, rotY: Math.PI / 4 }],
  ramps: [{ x: -5, z: 2, hx: 1, hz: 2, rotY: 0, y0: 0, y1: 1 }],
};
const input = (o: Partial<MoveInput>): MoveInput => ({ seq: 0, mx: 0, mz: 0, yaw: 0, sprint: false, jump: false, crouch: false, ...o });
const run = (s: ReturnType<typeof createMoveState>, i: MoveInput, ticks: number) => { for (let t = 0; t < ticks; t++) stepMovement(s, i, BODY.cat, world, TICK_DT); };

describe('stepMovement', () => {
  it('is stopped by a box', () => {
    const s = createMoveState(0, 0, 0);
    run(s, input({ mz: 1, sprint: true }), 90);
    expect(s.z).toBeLessThanOrEqual(2.5 - BODY.cat.radius + 0.01);
    expect(s.z).toBeGreaterThan(2.2);
  });
  it('slides along but never crosses a rotated wall', () => {
    const s = createMoveState(3, 0, 0);
    run(s, input({ mx: 1, sprint: true }), 25);
    // Wall normal in world space for rotY = 45deg.
    const n = Math.SQRT1_2;
    expect((s.x - 5) * n + s.z * -n).toBeLessThan(0);
  });
  it('jumps onto a table and walks off it', () => {
    const s = createMoveState(0, 0, 1.9);
    let top = 0;
    for (let t = 0; t < 45; t++) { stepMovement(s, input({ mz: s.z < 3 ? 1 : 0, jump: t < 3 }), BODY.cat, world, TICK_DT); top = Math.max(top, s.y); }
    expect(top).toBeGreaterThan(0.8);
    expect(s.y).toBeCloseTo(0.8);
    expect(s.grounded).toBe(true);
    run(s, input({ mz: 1 }), 60);
    expect(s.y).toBeCloseTo(0);
  });
  it('walks up and down a ramp staying grounded', () => {
    const s = createMoveState(-5, 0, 0.01);
    for (let t = 0; t < 60; t++) { stepMovement(s, input({ mz: 1 }), BODY.cat, world, TICK_DT); expect(s.grounded).toBe(true); if (s.z > 3.7) break; }
    expect(s.y).toBeGreaterThan(0.8);
    for (let t = 0; t < 30; t++) { stepMovement(s, input({ mz: -1 }), BODY.cat, world, TICK_DT); expect(s.grounded).toBe(true); }
  });
  it('cannot walk under a ramp from its side or high end, from any height', () => {
    const r = world.ramps[0]!;
    for (const [x, z, mx, mz] of [[-7.5, 3, 1, 0], [-2.5, 3.5, -1, 0], [-5, 5.5, 0, -1], [-7, 1, 0.7, 0.7]] as const) {
      for (const jumpAt of [-1, 0, 8, 14]) {
        const s = createMoveState(x, 0, z);
        for (let t = 0; t < 60; t++) {
          stepMovement(s, input({ mx, mz, sprint: true, jump: t === jumpAt }), BODY.cat, world, TICK_DT);
          expect(s.y).toBeGreaterThan((rampHeightAt(r, s.x, s.z) ?? 0) - 0.02);
        }
      }
    }
  });
  it('never exceeds sprint speed and drains stamina', () => {
    const s = createMoveState(-8, 0, -8);
    run(s, input({ mx: 1, sprint: true }), 60);
    expect(Math.hypot(s.vx, s.vz)).toBeLessThanOrEqual(BODY.cat.sprint + 1e-6);
    expect(s.stamina).toBeLessThan(0.5);
  });
});
