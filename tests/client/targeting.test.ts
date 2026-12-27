import { describe, expect, it } from 'vitest';
import type { EntityState, InteractableDef, ObjectState } from '@shared/types/index.ts';
import { nearestLook } from '@shared/sim/nearestLook.ts';
import { pickAimed, Suspects, SUSPECTS } from '../../client/src/game/interactions/suspects.ts';
import { nearestInteractable, pickLockOn } from '../../client/src/game/interactions/targeting.ts';

const cat = (id: number, x: number, z: number, o: Partial<EntityState> = {}): EntityState => ({ id, kind: 'cat', skin: 'gray', x, y: 0, z, yaw: 0, action: 'none', grounded: true, crouch: false, hidden: false, invulnerable: false, ...o });
const at = { x: 0, y: 0, z: 0 };

describe('pickLockOn', () => {
  it('prefers what is in front, ignores what is behind or hidden', () => {
    expect(pickLockOn([cat(1, 0, -1), cat(2, 0.2, 1.5), cat(3, 0, 1, { hidden: true })], at, 0, null)).toMatchObject({ id: 2, inRange: true });
    expect(pickLockOn([cat(1, 0, 2.5)], at, 0, null)).toMatchObject({ id: 1, inRange: false });
    expect(pickLockOn([cat(1, 0, 6)], at, 0, null)).toBeNull();
  });
  it('keeps the current target when two are nearly tied', () => {
    const pair = [cat(1, -0.3, 1.2), cat(2, 0.3, 1.25)];
    expect(pickLockOn(pair, at, 0, 2)?.id).toBe(2);
    expect(pickLockOn(pair, at, 0, null)?.id).toBe(1);
  });
});

it('nearestLook skips twins and hidden cats', () => {
  const list = [cat(2, 1, 0, { skin: 'white' }), cat(3, 0.5, 0, { skin: 'cow', hidden: true }), cat(4, 2, 0, { skin: 'black' })];
  expect(nearestLook(list, at, 'gray')).toBe('white');
  expect(nearestLook(list, at, 'white')).toBe('black');
  expect(nearestLook([cat(2, 1, 0)], at, 'gray')).toBeNull();
});

describe('suspects', () => {
  const find = (...l: EntityState[]) => (id: number) => l.find((e) => e.id === id);
  it('marks and unmarks, three at a time, each for its own while', () => {
    let r = 0;
    const s = new Suspects(() => r);
    expect(s.toggle(cat(1, 0, 0), 0)).toBe(true);
    expect(s.toggle(cat(1, 0, 0), 0)).toBe(false);
    expect([...s.ids()]).toEqual([]);
    for (const id of [1, 2, 3, 4]) { r = id / 4; s.toggle(cat(id, 0, 0), 0); }
    expect([...s.ids()]).toEqual([2, 3, 4]);
    s.update(SUSPECTS.LIFE_MS + SUSPECTS.SPREAD_MS * 0.6, find());
    expect([...s.ids()]).toEqual([3, 4]);
    s.update(SUSPECTS.LIFE_MS + SUSPECTS.SPREAD_MS, find());
    expect([...s.ids()]).toEqual([]);
  });
  it('ends with a new look or a catch, survives a box, and an ended mark keeps its slot', () => {
    const s = new Suspects(() => 0);
    for (const id of [1, 2, 3]) s.toggle(cat(id, 0, 0), id);
    s.update(10, find(cat(1, 0, 0, { skin: 'white' }), cat(2, 0, 0)));
    expect([...s.ids()]).toEqual([2, 3]);
    // The free slot must not be noticeable: the oldest entry, dead or not, makes room.
    s.toggle(cat(4, 0, 0), 20);
    expect([...s.ids()]).toEqual([2, 3, 4]);
    s.toggle(cat(5, 0, 0), 20);
    expect([...s.ids()]).toEqual([3, 4, 5]);
    s.update(30, find(cat(3, 0, 0, { action: 'caught' })));
    expect([...s.ids()]).toEqual([4, 5]);
  });
  it('aims at what is under the crosshair and in sight', () => {
    const eye = { x: 0, y: 0.28, z: 0 }, ahead = { x: 0, y: 0, z: 1 }, all = () => true;
    expect(pickAimed([cat(1, 0.2, 8), cat(2, 0, 9), cat(3, 3, 8)], eye, ahead, all)?.id).toBe(2);
    expect(pickAimed([cat(1, 0.2, 8), cat(2, 0, 9)], eye, ahead, (e) => e.id !== 2)?.id).toBe(1);
    expect(pickAimed([cat(3, 3, 8), cat(4, 0, -2), cat(5, 0, 20)], eye, ahead, all)).toBeNull();
  });
});

it('nearestInteractable depends on role, state, phase and hiding', () => {
  const def = (id: string, kind: InteractableDef['kind'], x: number): InteractableDef => ({ id, kind, skill: kind === 'box' ? 'hide_box' : 'break_vase', propId: id, pos: { x, y: 0.5, z: 0 }, radius: 1.4, label: id });
  const defs = [def('vase', 'vase', 0.5), def('box', 'box', 0.9)], states = new Map<string, ObjectState>();
  const get = (o: object) => nearestInteractable(defs, { states, pos: at, role: 'cat', hidden: false, preparing: false, ...o })?.id;
  expect(get({})).toBe('vase');
  expect(get({ hidden: true })).toBe('box');
  expect(get({ preparing: true })).toBe('box');
  expect(get({ role: 'human' })).toBe('box');
  states.set('vase', 'disturbed');
  expect(get({})).toBe('box');
  expect(get({ role: 'human' })).toBe('box');
  expect(get({ role: 'human', pos: { x: -0.9, y: 0, z: 0 } })).toBeUndefined();
});
