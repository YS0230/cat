import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { Bone, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { ACTION_IDS, CAT_SKIN_IDS } from '@shared/types/index.ts';
import { BODY } from '@shared/constants/index.ts';
import { CAT_ACTIONS, CAT_FALLBACK } from '../client/src/game/animation/catActions.ts';
import { type CatCtx, move, strideLength } from '../client/src/game/animation/catLocomotion.ts';
import { CAT_MOODS } from '../client/src/game/animation/catMoods.ts';
import { HUMAN_ACTIONS, HUMAN_FALLBACK } from '../client/src/game/animation/humanAnims.ts';
import { CAT_KEYS, newPose } from '../client/src/game/animation/pose.ts';
import { makeLimb, solveLimb } from '../client/src/game/animation/rigMath.ts';
import { newMemory, selectState } from '../client/src/game/animation/stateSelect.ts';
import type { CharacterAnimInput } from '../client/src/game/contracts.ts';

const DIR = 'client/public/models/characters';
const input = (o: Partial<CharacterAnimInput> = {}): CharacterAnimInput => ({ speed: 0, vy: 0, grounded: true, crouch: false, turnRate: 0, action: 'none', ...o });
const DT = 1 / 60;

describe('state selection', () => {
  it('covers every ActionId for cats and the human', () => {
    const human = new Set(['catch', 'miss', 'inspect', 'surprised', 'celebrate', 'aim', 'stunned']);
    const both = new Set(['victory', 'defeat', 'respawn']);
    for (const a of ACTION_IDS) {
      if (a === 'none' || a === 'sneak') continue; // locomotion states
      expect(selectState(newMemory(), input({ action: a }), DT)).toBe(a);
      expect(CAT_ACTIONS[a] ?? CAT_ACTIONS[CAT_FALLBACK[a] ?? 'none'], `cat ${a}`).toBeDefined();
      expect(HUMAN_ACTIONS[a] ?? HUMAN_ACTIONS[HUMAN_FALLBACK[a] ?? 'none'], `human ${a}`).toBeDefined();
      if (human.has(a)) expect(HUMAN_ACTIONS[a], `own human ${a}`).toBeDefined();
      else expect(CAT_ACTIONS[a], `own cat ${a}`).toBeDefined();
      if (both.has(a)) expect(HUMAN_ACTIONS[a]).toBeDefined();
    }
  });

  it('derives locomotion from motion only', () => {
    const run = (steps: [number, Partial<CharacterAnimInput>][]): string => {
      const m = newMemory();
      let s = '';
      for (const [sec, i] of steps) for (let k = 0; k < Math.max(1, Math.round(sec / DT)); k++) s = selectState(m, input(i), DT);
      return s;
    };
    expect(run([[0.1, {}]])).toBe('idle');
    expect(run([[0.1, { speed: 1.9 }]])).toBe('move');
    expect(run([[0.1, { speed: 0.9, crouch: true }]])).toBe('sneak');
    expect(run([[0.1, { grounded: false, vy: 5 }]])).toBe('jump');
    expect(run([[0.2, { grounded: false, vy: -4 }]])).toBe('fall');
    expect(run([[0.2, { grounded: false, vy: -4 }], [0, {}]])).toBe('land');
    expect(run([[1, { speed: 4.9 }], [0.02, {}]])).toBe('skid');
    expect(run([[1, { speed: 4.9 }], [1, {}]])).toBe('idle');
    // One airborne frame on a stair must not flash the fall pose.
    expect(run([[0.5, { speed: 1.9 }], [0, { speed: 1.9, grounded: false, vy: -0.3 }]])).toBe('move');
  });
});

describe('gait', () => {
  it('moves planted paws backwards at ground speed', () => {
    for (const speed of [1.0, BODY.cat.walk, 3, BODY.cat.sprint]) {
      const ctx: CatCtx = { t: 0, clock: 0, speed, vy: 0, phase: 0, body: { hipsY: 0.18, radius: 0.09, tailUp: 0.75 }, mood: CAT_MOODS.tabby, quirk: -1 };
      const at = (phase: number) => { const p = newPose(CAT_KEYS); move(p, { ...ctx, phase }); return p; };
      const d = 0.01, a = at(0.05), b = at(0.05 + d);
      expect(a.hLy).toBe(0);
      const footSpeed = (a.hLz - b.hLz) / ((d * strideLength(speed)) / speed);
      expect(footSpeed / speed).toBeCloseTo(1, 1);
    }
  });
});

describe('leg IK', () => {
  it('reaches targets, near and far', () => {
    const u = new Bone(), l = new Bone(), e = new Bone();
    u.position.set(0.05, 0.14, 0); l.position.set(0, -0.05, 0.004); e.position.set(0, -0.055, -0.004);
    u.add(l); l.add(e);
    const limb = makeLimb(u, l, e, new Vector3(0, 0, 1));
    for (const t of [new Vector3(0.05, 0.036, 0.06), new Vector3(0.07, 0.036, -0.05), new Vector3(0.05, 0.1, 0.02), new Vector3(0.05, 0.12, 0.004)]) {
      solveLimb(limb, t, 1.55, e.quaternion.clone());
      u.updateMatrixWorld(true);
      expect(e.getWorldPosition(new Vector3()).distanceTo(t)).toBeLessThan(0.004);
    }
  });
});

describe('assets', () => {
  let files: string[] = [];
  beforeAll(() => { files = existsSync(DIR) ? readdirSync(DIR) : []; });

  it('ships every character within the disk and triangle budgets', () => {
    let total = 0;
    for (const f of files) total += statSync(`${DIR}/${f}`).size;
    expect(total).toBeLessThan(6 * 1024 * 1024);
    for (const id of [...CAT_SKIN_IDS.map((s) => `cat_${s}`), 'human']) {
      expect(files).toContain(`${id}.webp`);
      const b = readFileSync(`${DIR}/${id}.glb`);
      const doc = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as { scenes: [{ extras: { tris: number[]; eyes: unknown[] } }]; meshes: unknown[] };
      const { tris, eyes } = doc.scenes[0].extras;
      expect(doc.meshes).toHaveLength(3);
      expect(eyes).toHaveLength(2);
      if (id !== 'human') expect(tris[0]).toBeLessThanOrEqual(8000);
      expect(tris[1]).toBeLessThan((tris[0] as number) * 0.4);
      expect(tris[2]).toBeLessThan((tris[1] as number) * 0.4);
    }
  });
});
