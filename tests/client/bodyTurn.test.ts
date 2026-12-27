import { expect, it } from 'vitest';
import { MAPS } from '@shared/maps/index.ts';
import { MAP_IDS } from '@shared/types/index.ts';
import { BodyTurn } from '../../client/src/game/camera/bodyTurn.ts';
import { sweepCamera } from '../../client/src/game/camera/cameraCollision.ts';
import { openYaw, SPAWN_PITCH } from '../../client/src/game/camera/thirdPersonCamera.ts';

const run = (b: BodyTurn, sim: number, aim: number, steered: boolean, frames = 60) => { let y = 0; for (let i = 0; i < frames; i++) y = b.update(1 / 60, sim, aim, steered); return y; };

it('ignores small looks, follows large ones, and walking wins', () => {
  const b = new BodyTurn();
  b.reset(0);
  expect(run(b, 0, 0.4, false)).toBe(0);
  expect(Math.abs(run(b, 0, 2, false) - 2)).toBeLessThan(0.07);
  expect(run(b, -1, 2, true)).toBeCloseTo(-1, 2);
  b.swing(1.5);
  expect(b.update(1 / 60, 1.5, 1.5, true)).toBeCloseTo(1.5);
});

it.each(MAP_IDS)('the human starts with room for the camera and open floor ahead in %s', (id) => {
  const map = MAPS[id], h = map.humanSpawn, yaw = openYaw(map, h, 'human', 0), p = SPAWN_PITCH.human, from = { x: h.x, y: h.y + 1.85, z: h.z };
  expect(sweepCamera(map, from, { x: -Math.sin(yaw) * Math.cos(p), y: Math.sin(p), z: -Math.cos(yaw) * Math.cos(p) }, 4.1, 0.3)).toBeGreaterThan(1.2);
  // From over the shoulder, as in play, only the ceiling may shorten the boom in the living room.
  const side = sweepCamera(map, from, { x: -Math.cos(yaw), y: 0, z: Math.sin(yaw) }, 0.6, 0.3), eye = { x: h.x - Math.cos(yaw) * side, y: from.y, z: h.z + Math.sin(yaw) * side };
  if (id === 'living_room') expect(sweepCamera(map, eye, { x: -Math.sin(yaw) * Math.cos(p), y: Math.sin(p), z: -Math.cos(yaw) * Math.cos(p) }, 4.1, 0.3)).toBeGreaterThan(3.7);
  expect(sweepCamera(map, from, { x: Math.sin(yaw), y: 0, z: Math.cos(yaw) }, 7, 0.3)).toBeGreaterThan(3.5);
});
