import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { BODY } from '@shared/constants/index.ts';
import { MAPS } from '@shared/maps/index.ts';
import { isFree, type CollisionWorld } from '@shared/sim/movement.ts';
import { MAP_IDS } from '@shared/types/index.ts';
import { boxDistance, rampGap, sweepCamera } from '../../client/src/game/camera/cameraCollision.ts';
import { ThirdPersonCamera } from '../../client/src/game/camera/thirdPersonCamera.ts';

const world: CollisionWorld = {
  bounds: { minX: -5, maxX: 5, minZ: -5, maxZ: 5, height: 3 },
  colliders: [
    { x: 0, y: 1, z: -2, hx: 1, hy: 1, hz: 0.2, rotY: 0 },
    { x: 3, y: 0.8, z: 0, hx: 0.6, hy: 0.04, hz: 0.6, rotY: 0.6 }, // table top
    { x: -3, y: 0.5, z: 0, hx: 0.05, hy: 0.5, hz: 1, rotY: 0, noCamera: true },
  ],
  ramps: [{ x: -3, z: 3, hx: 0.6, hz: 1, rotY: 0, y0: 0, y1: 1 }],
};

describe('sweepCamera', () => {
  it('stops in front of a box, the outer wall and the floor', () => {
    expect(sweepCamera(world, { x: 0, y: 0.6, z: 0 }, { x: 0, y: 0, z: -1 }, 4, 0.2)).toBeCloseTo(1.6);
    expect(sweepCamera(world, { x: 0, y: 0.6, z: 4 }, { x: 0, y: 0, z: 1 }, 4, 0.2)).toBeCloseTo(0.8);
    expect(sweepCamera(world, { x: 0, y: 0.6, z: 1 }, { x: 0, y: -1, z: 0 }, 4, 0.2)).toBeCloseTo(0.4);
  });
  it('passes through thin props but does not stop inside them', () => {
    const from = { x: -2, y: 0.6, z: 0 }, dir = { x: -1, y: 0, z: 0 };
    expect(sweepCamera(world, from, dir, 2, 0.2)).toBeCloseTo(2);
    expect(sweepCamera(world, from, dir, 1, 0.2)).toBeLessThan(0.85);
  });
  it('stops at a ramp', () => {
    expect(sweepCamera(world, { x: -3, y: 0.6, z: 1.5 }, { x: 0, y: 0, z: 1 }, 3, 0.2)).toBeLessThan(1.6);
  });
  it('treats a ramp as solid from the side and from the high end, not as a sheet', () => {
    expect(sweepCamera(world, { x: -1.5, y: 0.4, z: 3.8 }, { x: -1, y: 0, z: 0 }, 3, 0.2)).toBeLessThan(0.75);
    expect(sweepCamera(world, { x: -3, y: 0.4, z: 4.6 }, { x: 0, y: 0, z: -1 }, 3, 0.2)).toBeLessThan(0.45);
    expect(sweepCamera(world, { x: -3, y: 1.5, z: 4.5 }, { x: 0, y: 0, z: -1 }, 3, 0.2)).toBeCloseTo(3);
  });
});

function worst(w: CollisionWorld, tries: number): { gap: number; checked: number; where: string } {
  let seed = 11, gap = Infinity, checked = 0, where = '';
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const cam = new PerspectiveCamera(), b = w.bounds;
  for (let i = 0; i < tries; i++) {
    const role = i % 2 ? 'cat' as const : 'human' as const, body = BODY[role];
    const x = b.minX + rnd() * (b.maxX - b.minX), z = b.minZ + rnd() * (b.maxZ - b.minZ);
    if (!isFree(w, x, 0, z, body.radius, body.height)) continue;
    checked++;
    const rig = new ThirdPersonCamera(cam, w), yaw = rnd() * 6.3, pitch = -0.5 + rnd() * 1.7;
    for (let f = 0; f < 6; f++) rig.update(1 / 60, { x, y: 0, z, role, crouch: rnd() < 0.3, sprinting: false, aim: i % 3 === 0, focus: false }, yaw + f * 0.4, pitch);
    const p = cam.position;
    const g = Math.min(p.x - b.minX, b.maxX - p.x, p.z - b.minZ, b.maxZ - p.z, p.y, b.height - p.y, ...w.colliders.map((c) => boxDistance(c, p)), ...w.ramps.map((q) => rampGap(q, p)));
    if (g < gap) { gap = g; where = JSON.stringify({ role, x, z, p, box: w.colliders.find((c) => boxDistance(c, p) <= g) }); }
  }
  return { gap, checked, where };
}

/** The near plane's corners reach about 0.095 m from the eye. */
it('never lets the near plane into geometry in the test room', () => {
  const r = worst(world, 1500);
  expect(r.checked).toBeGreaterThan(500);
  expect(r.gap, r.where).toBeGreaterThan(0.095);
});
it.each(MAP_IDS)('never lets the near plane into geometry in %s', (id) => {
  const r = worst(MAPS[id], 1200);
  expect(r.checked).toBeGreaterThan(200);
  expect(r.gap, r.where).toBeGreaterThan(0.095);
});
