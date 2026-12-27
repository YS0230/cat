import { describe, expect, it } from 'vitest';
import { MAPS } from '@shared/maps/index.ts';
import type { ObjectState } from '@shared/types/index.ts';
import { smartAction } from '../../client/src/game/interactions/smartAction.ts';
import { guideFor, type GuideContext } from '../../client/src/game/interactions/taskGuide.ts';

const task = (kind: string, done = false) => ({ id: `${kind}-7`, text: '', goal: 2, progress: 0, reward: 150, done });
const ctx = (o: Partial<GuideContext> = {}): GuideContext => ({ defs: MAPS.living_room.interactables, states: new Map(), pos: { x: 0, y: 0, z: 0 }, human: { x: 8, y: 0, z: 0 }, current: null, ...o });

describe('task guide', () => {
  it.each(Object.values(MAPS))('leads to the nearest intact thing that counts, on $id', (map) => {
    for (const [kind, food] of [['steal', true], ['break', false]] as const) {
      const states = new Map<string, ObjectState>(), seen = new Set<string>();
      for (let i = 0; i < 4; i++) {
        const g = guideFor(task(kind), ctx({ defs: map.interactables, states }))!, d = map.interactables.find((x) => x.id === g.goal!.id)!;
        expect([d.skill === 'steal_food', d.kind === 'box', seen.has(d.id)]).toEqual([food, false, false]);
        expect(g.text).toContain(d.label);
        seen.add(d.id); states.set(d.id, 'disturbed');
      }
    }
  });
  it('says Q at the place and keeps its goal between two equals', () => {
    const d = MAPS.living_room.interactables.find((x) => x.skill === 'steal_food')!;
    const g = guideFor(task('steal'), ctx({ pos: { ...d.pos, y: 0 } }))!;
    expect([g.near, g.text.startsWith('按 Q')]).toEqual([true, true]);
    const [a, b] = [{ ...d, id: 'a', pos: { x: 5, y: 0, z: 0 } }, { ...d, id: 'b', pos: { x: -4, y: 0, z: 0 } }];
    expect(guideFor(task('steal'), ctx({ defs: [a, b] }))!.goal!.id).toBe('b');
    expect(guideFor(task('steal'), ctx({ defs: [a, b], current: 'a' }))!.goal!.id).toBe('a');
  });
  it('leads to the human for poses and meows, and nowhere for the rest', () => {
    expect(guideFor(task('mimic'), ctx())).toMatchObject({ goal: { id: 'human' }, near: false });
    expect(guideFor(task('mimic'), ctx({ human: { x: 4, y: 0, z: 0 } }))).toMatchObject({ goal: null, near: true });
    expect(guideFor(task('meow'), ctx())).toMatchObject({ near: true });
    for (const k of ['transform', 'survive']) expect(guideFor(task(k), ctx())).toMatchObject({ goal: null });
    expect(guideFor(task('steal', true), ctx())).toBeNull();
    expect(guideFor(task('steal'), ctx({ defs: [] }))!.goal).toBeNull();
  });
});

describe('the one action key', () => {
  const at = (kind: string, x: number, z = 0) => ({ ...MAPS.living_room.interactables.find((d) => (kind === 'box' ? d.kind === 'box' : kind === 'food' ? d.skill === 'steal_food' : d.kind !== 'box' && d.skill !== 'steal_food'))!, id: kind, pos: { x, y: 0, z }, radius: 1.5 });
  const act = (kind: string | null, defs: GuideContext['defs'], o: Partial<GuideContext> & { hidden?: boolean; done?: boolean } = {}) => {
    const t = kind ? task(kind, o.done) : null, c = ctx({ defs, ...o });
    return smartAction(t, t && guideFor(t, c), defs, { states: c.states, pos: c.pos, role: 'cat', hidden: o.hidden ?? false, preparing: false });
  };
  const all = [at('vase', 0.3), at('food', 1), at('box', 0.1)];
  it('prefers what the task needs, then whatever is in reach, never a box', () => {
    expect(act('steal', all)).toMatchObject({ do: 'object', id: 'food' });
    expect(act('break', [at('food', 0.2), at('vase', 1)])).toMatchObject({ id: 'vase' });
    expect(act('survive', all)).toMatchObject({ id: 'vase' });
    expect(act('steal', all, { done: true })).toMatchObject({ id: 'vase' });
    expect(act('steal', [at('box', 0), at('food', 9)])).toBeNull();
  });
  it('poses and meows only near the human, transforms anywhere, and climbs out of a box', () => {
    const near = { human: { x: 3, y: 0, z: 0 } };
    expect(act('mimic', all, near)).toEqual({ do: 'pose' });
    expect(act('meow', all, near)).toEqual({ do: 'meow' });
    expect(act('mimic', [])).toBeNull();
    expect(act('meow', all, { human: { x: 20, y: 0, z: 0 } })).toMatchObject({ id: 'vase' });
    expect(act('transform', [])).toEqual({ do: 'transform' });
    expect(act('transform', [], { hidden: true })).toEqual({ do: 'leave' });
  });
  it('the guide says Q exactly where Q does the task', () => {
    for (const x of [0.5, 1.4, 1.6, 4]) {
      const defs = [at('food', x)], g = guideFor(task('steal'), ctx({ defs }))!;
      if (g.near) expect(act('steal', defs)).toMatchObject({ id: 'food' });
    }
  });
});
