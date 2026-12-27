import { describe, expect, it } from 'vitest';
import { HUMAN_TOOLS, MESSY, PAWS, TEAM_SCORE_BEAT_MS, TRANSFORM, humanScoreMultiplier } from '@shared/constants/index.ts';
import type { PackedPrint } from '@shared/protocols/index.ts';
import { DETECT_SKILL_IDS } from '@shared/types/index.ts';
import { createMoveState } from '@shared/sim/movement.ts';
import { award } from '../../server/src/game/scoring.ts';
import { progressTask } from '../../server/src/game/tasks.ts';
import { Harness } from './fixture.ts';

const npc = (h: Harness, i = 0) => h.match.npcs.getEntities()[i]!;
const prints = (h: Harness, to: string): PackedPrint[] => h.of(to, 'PAW_PRINTS').flatMap((p) => p.prints);
/** Steals food1 at (-8, -6) and walks east, seen by nobody unless the human is put there. */
function thief(): Harness {
  const h = new Harness(2, { playingMs: 600_000 }).play();
  h.parkNpcs(9, 7);
  h.put('human', 9, 0); h.human.aimYaw = 0; h.put('cat1', 9, 5);
  h.put('cat0', -8, -6);
  h.req('cat0', 'INTERACT_OBJECT', { objectId: 'food1' });
  h.ms(1300);
  return h;
}
const walk = (h: Harness, ms: number, id = 'cat0', dir = { mx: 1, mz: 0 }) => h.ms(ms, () => h.move(id, dir));

describe('paw prints', () => {
  it('follow a cat after a messy prank for about six seconds', () => {
    const h = thief();
    walk(h, 4000);
    const list = prints(h, 'cat1');
    expect(list.length).toBeGreaterThan(12);
    expect(list.map((p) => p[0])).toEqual([...list.map((p) => p[0])].sort((a, b) => a - b));
    for (const [, y, z, yaw, dirt] of list) { expect([y, z, dirt]).toEqual([0, -6, 1]); expect(yaw).toBeCloseTo(Math.PI / 2, 1); }
    expect(h.self('cat0').pawsDirtyUntil).toBeGreaterThan(h.now);
    expect(h.self('cat1').pawsDirtyUntil).toBeUndefined();
    h.ms(PAWS.DIRTY_MS);
    expect(h.self('cat0').pawsDirtyUntil).toBeUndefined();
    const n = prints(h, 'cat1').length;
    walk(h, 1500, 'cat0', { mx: 0, mz: 1 });
    expect(prints(h, 'cat1')).toHaveLength(n);
  });
  it('are wet or dirty by the kind of mess, and absent after a clean job', () => {
    expect([MESSY.vase, MESSY.cup, MESSY.food, MESSY.trash, MESSY.shelf, MESSY.sofa]).toEqual(['wet', 'wet', 'dirty', 'dirty', 'dirty', undefined]);
    const after = (id: string, x: number, z: number) => {
      const h = new Harness().play();
      h.parkNpcs(0, 0); h.put('human', 0, 2); h.put('cat1', 0, 1); h.put('cat0', x, z);
      h.req('cat0', 'INTERACT_OBJECT', { objectId: id });
      h.ms(1300); walk(h, 1500, 'cat0', { mx: 0, mz: z > 0 ? -1 : 1 });
      return prints(h, 'cat0').map((p) => p[4]);
    };
    expect(new Set(after('vase1', 8, -6))).toEqual(new Set([0]));
    expect(new Set(after('trash1', 8, 6))).toEqual(new Set([1]));
    expect(after('sofa1', -8, 6)).toEqual([]);
  });
  it('any cat that walks through the fresh mess leaves them too, NPC or player, but not once it has dried', () => {
    const h = thief();
    const mess = { x: -8, z: -6 }, b = npc(h);
    b.move = createMoveState(mess.x, 0, mess.z);
    h.tick(2);
    expect(h.match.paws.dirtyUntil(b)).toBeGreaterThan(0);
    // The statue is pushed along by hand.
    const before = prints(h, 'cat1').length;
    h.tick(60, () => { b.move.z += 0.05; });
    expect(prints(h, 'cat1').length - before).toBeGreaterThanOrEqual(6);
    h.put('cat1', mess.x, mess.z); h.tick(2);
    expect(h.match.paws.dirtyUntil(h.player('cat1'))).toBeGreaterThan(0);
    h.ms(PAWS.FRESH_MS);
    const late = npc(h, 1);
    late.move = createMoveState(mess.x, 0, mess.z);
    h.tick(3);
    expect(h.match.paws.dirtyUntil(late)).toBe(0);
  });
  it('end with a new look, a new life, and pass on to the NPC that replaces a player', () => {
    const h = thief();
    npc(h).skin = 'cow'; h.player('cat0').skin = 'white';
    h.req('cat0', 'TRANSFORM', {});
    // Out of the mess while it changes, or it would step right back into it.
    h.player('cat0').move.x = -5;
    h.ms(TRANSFORM.DURATION_MS + 60);
    expect(h.match.paws.dirtyUntil(h.player('cat0'))).toBe(0);
    expect(h.self('cat0').pawsDirtyUntil).toBeUndefined();

    const g = thief(), c = g.player('cat0');
    c.move.x = -6; c.caughtUntil = g.now + 50;
    g.ms(200);
    expect(g.match.paws.dirtyUntil(c)).toBe(0);

    const k = thief();
    k.player('cat0').move.x = -6;
    const { id } = k.player('cat0');
    k.match.removePlayer('cat0');
    expect(k.match.paws.dirtyUntil(k.match.npcs.getEntities().find((b) => b.id === id)!)).toBeGreaterThan(0);
  });
  it('follow a cat that finished a task until it changes its look', () => {
    const h = new Harness(2, { playingMs: 600_000 }).play(), c = h.player('cat0');
    h.parkNpcs(9, 7); npc(h).skin = 'cow';
    h.put('human', 9, 0); h.human.aimYaw = 0; h.put('cat1', 9, 5); h.put('cat0', -8, -6);
    const finish = (kind: string) => { c.task = { id: `${kind}-0`, text: '', progress: 1, goal: 2, reward: 150, done: false }; progressTask(h.match, c, kind); };
    finish('meow');
    h.ms(PAWS.DIRTY_MS * 3);
    walk(h, 1500);
    expect(prints(h, 'cat1').length).toBeGreaterThan(4);
    // A mess on the way must not shorten it, and its own fresh mess must not stick after the change.
    h.match.paws.spill(c.pos, 'wet'); h.tick(2);
    expect(h.match.paws.dirtyUntil(c)).toBeGreaterThan(h.now + PAWS.DIRTY_MS * 10);
    h.req('cat0', 'TRANSFORM', {}); h.ms(TRANSFORM.DURATION_MS + 60);
    expect(h.self('cat0').pawsDirtyUntil).toBeUndefined();
    const n = prints(h, 'cat1').length;
    walk(h, 1500, 'cat0', { mx: 0, mz: 1 });
    expect(prints(h, 'cat1')).toHaveLength(n);

    c.cooldowns.delete('transform');
    c.task = { id: 'transform-0', text: '', progress: 1, goal: 2, reward: 150, done: false };
    h.req('cat0', 'TRANSFORM', {}); h.ms(TRANSFORM.DURATION_MS + 60);
    expect(c.task.done).toBe(true);
    expect(h.match.paws.dirtyUntil(c)).toBe(0);
  });
  it('reach the human only once the place can be seen, with their age, and again after a reconnect', () => {
    const h = thief();
    // The wall at z = -3 hides the thief's way.
    h.put('human', -1, 1); h.put('cat0', -2, -6);
    h.match.paws.spill({ x: -2, y: 0, z: -6 }, 'dirty');
    h.tick(2); h.clear();
    walk(h, 1500);
    expect(prints(h, 'cat1').length).toBeGreaterThan(4);
    expect(prints(h, 'human')).toEqual([]);
    h.put('human', -1, -7);
    h.ms(400);
    const got = prints(h, 'human');
    expect(got.length).toBeGreaterThan(4);
    expect(Math.max(...got.map((p) => p[5]))).toBeGreaterThan(1200);
    const n = got.length;
    h.ms(400);
    expect(prints(h, 'human')).toHaveLength(n);
    h.clear();
    h.match.sendStart(h.human); h.match.sendStart(h.player('cat1'));
    h.ms(300);
    expect(prints(h, 'human').length).toBeGreaterThanOrEqual(n);
    expect(prints(h, 'cat1').length).toBeGreaterThanOrEqual(n);
  });
  it('do not exist before the hunt', () => {
    const h = new Harness();
    h.match.setPhase('PREPARATION');
    h.match.paws.spill(h.put('cat0', 0, 0).pos, 'wet');
    walk(h, 1000);
    expect(prints(h, 'cat0')).toEqual([]);
  });
});

describe('witness hint', () => {
  const steal = (human: { x: number; z: number; yaw: number }) => {
    const h = new Harness().play();
    h.parkNpcs(9, 7); h.put('cat1', 9, 5);
    const c = h.put('cat0', -8.3, -5.7);
    h.put('human', human.x, human.z); h.human.aimYaw = human.yaw;
    h.req('cat0', 'INTERACT_OBJECT', { objectId: 'food1' });
    h.ms(500);
    return { h, c, hints: h.of('human', 'WORLD_EVENT').filter((e) => e.e === 'witness') };
  };
  it('shows the place and nothing else', () => {
    const { h, hints } = steal({ x: -8, z: 0, yaw: Math.PI });
    expect(hints).toEqual([{ e: 'witness', pos: { x: -8, y: 0, z: -6 } }]);
    for (const c of ['cat0', 'cat1']) expect(h.of(c, 'WORLD_EVENT').some((e) => e.e === 'witness')).toBe(false);
  });
  it('stays silent when the human looks away, or a wall is between', () => {
    expect(steal({ x: -8, z: 0, yaw: 0 }).hints).toEqual([]);
    const h = new Harness().play();
    h.parkNpcs(9, 7); h.put('cat1', 9, 5);
    const pos = { x: 0, y: 0, z: -3.6 };
    h.match.objects.get('food1')!.def.pos.x = pos.x; h.match.objects.get('food1')!.def.pos.z = pos.z;
    h.put('cat0', 0, -3.6); h.put('human', 0, -1.5); h.human.aimYaw = Math.PI;
    h.req('cat0', 'INTERACT_OBJECT', { objectId: 'food1' });
    expect(h.player('cat0').stats.mischief).toBe(1);
    expect(h.of('human', 'WORLD_EVENT').filter((e) => e.e !== 'noise')).toEqual([]);
  });
});

describe('team scores', () => {
  it('match the results, and reach the human only on a slow beat', () => {
    const h = new Harness(3).play();
    h.parkNpcs();
    h.now = Math.ceil(h.now / TEAM_SCORE_BEAT_MS) * TEAM_SCORE_BEAT_MS; h.tick(4);
    award(h.match, h.player('cat0'), 80, ''); award(h.match, h.player('cat1'), 100, ''); award(h.match, h.human, 200, '');
    h.tick(4);
    const factor = humanScoreMultiplier(3, h.match.map.id);
    expect(h.self('cat2').teams).toEqual({ cat: 180, human: Math.round(200 * factor), factor });
    expect(h.self('human').teams).toEqual({ cat: 0, human: Math.round(200 * factor), factor });
    h.ms(TEAM_SCORE_BEAT_MS);
    expect(h.self('human').teams.cat).toBe(180);
    expect(h.of('human', 'SCORE_UPDATED').filter((s) => s.playerId !== 'human').sort((a, b) => a.score - b.score)).toEqual([{ playerId: 'cat0', score: 80, delta: 0, reason: '' }, { playerId: 'cat1', score: 100, delta: 0, reason: '' }]);
    const { cat, human } = h.self('cat2').teams, r = h.match.finish(false);
    expect([r.catTeamScore, r.humanTeamScore]).toEqual([cat, human]);
  });
});

it('the human has no detect skills in a normal match', () => {
  const h = new Harness(2, { humanTools: HUMAN_TOOLS }).play();
  for (const skill of DETECT_SKILL_IDS) h.req('human', 'USE_SKILL', { skill });
  h.tick(2);
  expect(h.of('human', 'CLUE')).toEqual([]);
  expect(h.of('human', 'ERROR')).toHaveLength(DETECT_SKILL_IDS.length);
});
