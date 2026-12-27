import { CATCH, RESPAWN, SCORE } from '@shared/constants/index.ts';
import { angleDiff, clearLine, dist2d } from './geometry.ts';
import type { Match } from './match.ts';
import type { Body } from './npcController.ts';
import type { Player } from './player.ts';
import { award } from './scoring.ts';
import { scoreDeceive, scoreEscape } from './encounters.ts';
import { creditClueArea } from './detect.ts';
import { resetSurviveTask } from './tasks.ts';

export interface Swing { at: number; yaw: number; targetId: number | undefined }

/** Reaching from standing height or crouched: furniture blocks an arm only when it blocks both. */
const REACH_FROM = [1.2, 0.5] as const;

export function requestCatch(m: Match, h: Player, targetId: number | undefined, yaw: number, now: number): void {
  if (h.role !== 'human') return m.deny(h, 'NOT_ALLOWED', '只有人類可以抓貓');
  if (m.phase !== 'PLAYING') return m.deny(h, 'NOT_ALLOWED', '還不能抓貓');
  if (m.swing || h.lockUntil > now) return m.deny(h, 'NOT_ALLOWED', '現在無法行動');
  const wait = h.onCooldown('catch', now);
  if (wait) return m.deny(h, 'ON_COOLDOWN', `還要 ${(wait / 1000).toFixed(1)} 秒才能再抓`);
  h.cooldowns.set('catch', now + CATCH.COOLDOWN_MS);
  h.move.yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
  h.act('catch', now + CATCH.WINDUP_MS);
  m.swing = { at: now + CATCH.WINDUP_MS, yaw, targetId };
}

export function canReach(m: Match, h: Body, b: Body, yaw: number, extra = 0): boolean {
  if (b.hidden || b.action === 'caught') return false;
  const d = dist2d(h.move, b.move);
  if (d > CATCH.RANGE + extra || Math.abs(b.move.y - h.move.y) > CATCH.MAX_DY) return false;
  // Right at the feet the direction is meaningless.
  if (d > 0.35 && angleDiff(Math.atan2(b.move.x - h.move.x, b.move.z - h.move.z), yaw) > CATCH.HALF_ANGLE) return false;
  const to = { x: b.move.x, y: b.move.y + 0.3, z: b.move.z };
  return REACH_FROM.some((y) => clearLine(m.map.colliders, { x: h.move.x, y: h.move.y + y, z: h.move.z }, to));
}

/** Runs when the wind-up ends, so a cat can still jump away. */
export function resolveSwing(m: Match, now: number): void {
  const { swing, human: h } = m;
  if (!swing || !h || now < swing.at) return;
  m.swing = null;
  const reachable = [...m.catBodies()].filter((b) => canReach(m, h, b, swing.yaw) && b.invulnUntil <= now);
  const target = swing.targetId === undefined
    ? reachable.sort((a, b) => dist2d(a.move, h.move) - dist2d(b.move, h.move))[0]
    : reachable.find((b) => b.id === swing.targetId);
  const cat = target && m.playerOf(target);
  const event = { e: 'catch_swing', entityId: h.id, pos: target ? { x: target.move.x, y: target.move.y, z: target.move.z } : h.pos } as const;

  if (!target) {
    h.act('miss', now + CATCH.MISS_STUN_MS);
    h.lockUntil = now + CATCH.MISS_STUN_MS;
    h.cooldowns.set('catch', now + CATCH.MISS_COOLDOWN_MS);
    m.toAll('WORLD_EVENT', { ...event, result: 'miss' });
    const near = m.cats().filter((c) => !c.caught && !c.hidden && c.invulnUntil <= now && dist2d(c.move, h.move) < CATCH.RANGE + 1)
      .sort((a, b) => dist2d(a.move, h.move) - dist2d(b.move, h.move))[0];
    if (near) scoreEscape(m, near, '驚險閃過');
  } else if (!cat) {
    h.act('stunned', now + CATCH.NPC_STUN_MS);
    h.lockUntil = now + CATCH.NPC_STUN_MS;
    h.cooldowns.set('catch', now + CATCH.NPC_COOLDOWN_MS);
    m.toAll('WORLD_EVENT', { ...event, targetId: target.id, result: 'npc' });
    const fooler = m.cats().filter((c) => !c.caught && !c.hidden && dist2d(c.move, target.move) < 4)
      .sort((a, b) => dist2d(a.move, target.move) - dist2d(b.move, target.move))[0];
    if (fooler) scoreDeceive(m, fooler, '人類抓錯貓了');
  } else {
    m.toAll('WORLD_EVENT', { ...event, targetId: target.id, result: 'hit' });
    h.act('celebrate', now + 900);
    h.lockUntil = now + 900;
    catchCat(m, h, cat, now);
  }
}

function catchCat(m: Match, h: Player, cat: Player, now: number): void {
  cat.stopMimic();
  m.npcs.release(cat);
  cat.transform = null;
  cat.speedMul = 1; cat.speedUntil = 0;
  cat.lockUntil = 0;
  cat.caughtUntil = now + RESPAWN.CAUGHT_MS;
  cat.act('caught', Infinity);
  cat.stats.timesCaught++;
  h.stats.catches++;
  m.toAll('PLAYER_CAUGHT', { entityId: cat.id, pos: cat.pos, name: cat.name, skin: cat.skin });
  award(m, h, SCORE.CATCH, `抓到 ${cat.name}`);
  creditClueArea(m, h, cat.move, now);
  resetSurviveTask(m, cat);
}
