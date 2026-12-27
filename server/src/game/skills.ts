import { MESSY, SKILLS, WITNESSED_FACTOR, TASK_RANGE } from '@shared/constants/index.ts';
import type { ActionId, MimicAction, SkillId } from '@shared/types/index.ts';
import { dist2d } from './geometry.ts';
import type { Match } from './match.ts';
import { enterBox, inReach, leaveBox, noiseOf, payout, setObjectState, tellHuman, type WorldObject } from './objects.ts';
import type { Player } from './player.ts';
import { award } from './scoring.ts';
import { progressTask } from './tasks.ts';
import { humanCanSee, onHumanScreen } from './visibility.ts';

const DASH = { MUL: 1.55, MS: 1300 } as const;
export const ACT_NPC_MS = 6000;
const MAX_HIDE_MS = 20_000;
/** Harmless skills that help to blend in before the hunt starts. */
const PREP_SKILLS: readonly SkillId[] = ['meow', 'fake_sleep', 'act_npc', 'hide_box'];

const PRANKS: Partial<Record<SkillId, { action: ActionId; ms: number; gone: string }>> = {
  steal_food: { action: 'eat', ms: 1200, gone: '這裡已經被吃光了' },
  break_vase: { action: 'swat', ms: 500, gone: '已經打破了' },
  topple_trash: { action: 'push', ms: 700, gone: '已經被推倒了' },
  scratch_sofa: { action: 'scratch', ms: 1000, gone: '這裡已經抓破了' },
  climb_table: { action: 'play', ms: 700, gone: '桌上已經一團亂了' },
  open_cabinet: { action: 'swat', ms: 600, gone: '已經被動過了' },
  poke_item: { action: 'swat', ms: 600, gone: '已經掉下去了' },
};

export function useSkill(m: Match, p: Player, skill: SkillId, objectId: string | undefined, now: number): void {
  const def = SKILLS[skill];
  if (m.phase !== 'PLAYING' && !(m.phase === 'PREPARATION' && PREP_SKILLS.includes(skill))) return m.deny(p, 'NOT_ALLOWED', '遊戲開始後才能使用');
  if (p.caught) return m.deny(p, 'NOT_ALLOWED', '被抓住了，無法行動');
  if (skill === 'hide_box' && p.hidden) return exitBox(m, p, now);
  if (p.hidden) return m.deny(p, 'NOT_ALLOWED', '先離開紙箱才能行動');
  if (p.transform || p.lockUntil > now) return m.deny(p, 'NOT_ALLOWED', '現在無法行動');
  const wait = p.onCooldown(skill, now);
  if (wait) return m.deny(p, 'ON_COOLDOWN', `「${def.name}」還要 ${Math.ceil(wait / 1000)} 秒`);

  if (def.targets.length) {
    const o = resolveTarget(m, p, skill, objectId);
    if (!o) return;
    if (skill === 'hide_box') return hide(m, p, o, now);
    return prank(m, p, skill, o, now);
  }

  p.cooldowns.set(skill, now + def.cooldownMs);
  p.stopMimic();
  switch (skill) {
    case 'meow':
      p.act('meow', now + 700);
      m.noise({ kind: 'meow', pos: p.pos, sourceId: p.id });
      if (m.human && dist2d(p.move, m.human.move) <= TASK_RANGE.MEOW) progressTask(m, p, 'meow');
      return;
    case 'fake_sleep':
      p.act('sleep', Infinity);
      p.pose = 'fake_sleep'; p.mimicSince = now;
      return;
    case 'dash': {
      p.speedMul = DASH.MUL; p.speedUntil = now + DASH.MS;
      const event = { e: 'skill', skill, entityId: p.id, pos: p.pos, ok: true } as const;
      m.toCats('WORLD_EVENT', event);
      if (humanCanSee(m, p)) m.toHuman('WORLD_EVENT', event);
      return;
    }
    case 'act_npc':
      p.act('none', 0);
      p.driveUntil = now + ACT_NPC_MS; p.mimicSince = now;
      return;
    default: return;
  }
}

/** Finds the requested or nearest usable object and explains a failure. */
function resolveTarget(m: Match, p: Player, skill: SkillId, objectId: string | undefined): WorldObject | null {
  const def = SKILLS[skill];
  const fits = (o: WorldObject) => o.def.skill === skill || def.targets.includes(o.def.kind);
  if (objectId !== undefined) {
    const o = m.objects.get(objectId);
    if (!o || !fits(o)) { m.deny(p, 'NOT_ALLOWED', `這裡不能「${def.name}」`); return null; }
    if (!inReach(p, o)) { m.deny(p, 'OUT_OF_RANGE', '太遠了，再靠近一點'); return null; }
    return o;
  }
  const near = [...m.objects.values()].filter((o) => fits(o) && inReach(p, o))
    .sort((a, b) => Number(a.state !== 'intact') - Number(b.state !== 'intact') || dist2d(a.def.pos, p.move) - dist2d(b.def.pos, p.move));
  if (!near[0]) m.deny(p, 'OUT_OF_RANGE', `附近沒有可以「${def.name}」的東西`);
  return near[0] ?? null;
}

function prank(m: Match, p: Player, skill: SkillId, o: WorldObject, now: number): void {
  const def = SKILLS[skill], fx = PRANKS[skill];
  if (!fx) return;
  if (o.state !== 'intact') return m.deny(p, 'NOT_ALLOWED', fx.gone);
  p.cooldowns.set(skill, now + def.cooldownMs);
  p.stopMimic();
  p.move.yaw = Math.atan2(o.def.pos.x - p.move.x, o.def.pos.z - p.move.z);
  p.act(fx.action, now + fx.ms);
  p.lockUntil = now + fx.ms;
  p.stats.mischief++;
  p.lastPrankAt = m.quietSince = now;
  setObjectState(m, o, 'disturbed', now);
  // The mess lands at the paws, so the culprit gets dirty by the same rule as any passer-by.
  const dirt = MESSY[o.def.kind];
  if (dirt) m.paws.spill(p.pos, dirt);

  const event = { e: 'skill', skill, entityId: p.id, pos: { ...o.def.pos }, objectId: o.def.id, ok: true } as const;
  const inSight = humanCanSee(m, p), witnessed = onHumanScreen(m, p.move);
  m.toCats('WORLD_EVENT', event);
  if (inSight) { tellHuman(m, o); m.toHuman('WORLD_EVENT', event); }
  // Close by counts as witnessed even behind a wall, but a wall must not start to glow.
  if (inSight && witnessed) m.toHuman('WORLD_EVENT', { e: 'witness', pos: { ...o.def.pos } });
  m.noise({ kind: noiseOf(o, skill), pos: o.def.pos });

  const points = Math.round(payout(o, p, def.score, now) * (witnessed ? WITNESSED_FACTOR : 1));
  award(m, p, points, !points ? '剛剛弄過了，這次沒有分數' : witnessed ? `${def.name}（被人類看見，減半）` : def.name);
  progressTask(m, p, skill === 'steal_food' ? 'steal' : 'break');
}

function hide(m: Match, p: Player, o: WorldObject, now: number): void {
  if (o.occupant) return m.deny(p, 'NOT_ALLOWED', '紙箱裡已經有貓了');
  p.stopMimic();
  if (!enterBox(m, p, o)) return m.deny(p, 'OUT_OF_RANGE', '太遠了，再靠近一點');
  p.act('hide', Infinity);
  p.boxId = o.def.id;
  p.boxUntil = now + MAX_HIDE_MS;
}

export function exitBox(m: Match, p: Player, now: number): void {
  if (!p.hidden) return;
  leaveBox(m, p);
  p.boxId = null;
  p.act('none', 0);
  // Counted from leaving, so hiding cannot be chained.
  p.cooldowns.set('hide_box', now + SKILLS.hide_box.cooldownMs);
}

/** A cat that was just caught has to lie low first. */
export function calmDown(p: Player, until: number): void {
  for (const skill of Object.keys(PRANKS) as SkillId[]) p.cooldowns.set(skill, Math.max(p.cooldowns.get(skill) ?? 0, until));
}

export function setMimic(m: Match, p: Player, action: MimicAction, now: number): void {
  if (p.role !== 'cat') return m.deny(p, 'NOT_ALLOWED', '只有貓咪可以模仿');
  if (m.phase !== 'PREPARATION' && m.phase !== 'PLAYING') return;
  if (p.caught || p.hidden || p.transform || p.lockUntil > now) return m.deny(p, 'NOT_ALLOWED', '現在無法行動');
  // Asking again for the held pose (its display may be covered by a startle) must not restart it.
  if (action !== 'none' && p.pose === 'mimic' && p.action === action) return;
  p.stopMimic();
  if (action === 'none') return;
  p.pose = 'mimic';
  p.mimicSince = now;
  p.act(action, Infinity);
}
