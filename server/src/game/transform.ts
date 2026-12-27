import { TRANSFORM } from '@shared/constants/index.ts';
import { nearestLook } from '@shared/sim/nearestLook.ts';
import { CAT_SKIN_IDS, type CatSkinId } from '@shared/types/index.ts';
import type { Match } from './match.ts';
import type { Body } from './npcController.ts';
import type { Player } from './player.ts';
import { pick } from './random.ts';
import { progressTask } from './tasks.ts';
import { humanCanSee, onHumanScreen, pickDecoys } from './visibility.ts';

/** Choosing a first look is part of PREPARATION, so it is nearly free there. */
const PREP_COOLDOWN_MS = 1500;
const DECOYS = 2;
/** Below this many looks among the NPCs, one of them puts on a rare one. */
const VARIETY = 9;

/** No range limit: with every cat far away, the nearest one is still the best cover. */
function lookFor(m: Match, b: Body): CatSkinId | null {
  const cats = [...m.catBodies()].filter((c) => c !== b).map((c) => ({ skin: c.skin, hidden: c.hidden, x: c.move.x, y: c.move.y, z: c.move.z }));
  return nearestLook(cats, b.move, b.skin);
}

export function requestTransform(m: Match, p: Player, now: number): void {
  if (p.role !== 'cat') return m.deny(p, 'NOT_ALLOWED', '只有貓咪可以變身');
  if (m.phase !== 'PREPARATION' && m.phase !== 'PLAYING') return m.deny(p, 'NOT_ALLOWED', '現在還不能變身');
  if (p.caught) return m.deny(p, 'NOT_ALLOWED', '被抓住了，不能變身');
  if (p.hidden) return m.deny(p, 'NOT_ALLOWED', '躲藏中不能變身');
  if (p.transform) return m.deny(p, 'NOT_ALLOWED', '正在變身中');
  if (p.lockUntil > now) return m.deny(p, 'NOT_ALLOWED', '現在無法行動');
  const wait = p.onCooldown('transform', now);
  if (wait) return m.deny(p, 'ON_COOLDOWN', `變身還要 ${Math.ceil(wait / 1000)} 秒`);

  const skin = lookFor(m, p);
  if (!skin) return m.deny(p, 'NOT_ALLOWED', '沒有不一樣的貓可以模仿');

  p.stopMimic();
  p.transform = { skin, doneAt: now + TRANSFORM.DURATION_MS };
  p.act('transform', p.transform.doneAt);
  p.cooldowns.set('transform', now + (m.phase === 'PREPARATION' ? PREP_COOLDOWN_MS : TRANSFORM.COOLDOWN_MS));
}

export function tickTransform(m: Match, p: Player, now: number): void {
  if (!p.transform || now < p.transform.doneAt) return;
  p.skin = p.transform.skin;
  p.transform = null;
  p.act('none', 0);
  const payload = { entityId: p.id, skin: p.skin, pos: p.pos };
  m.toCats('PLAYER_TRANSFORMED', payload);
  progressTask(m, p, 'transform');
  // Last, so that a task finished by changing leaves no trail either.
  m.paws.clean(p);
  if (m.phase !== 'PLAYING') return;
  if (humanCanSee(m, p)) return m.toHuman('PLAYER_TRANSFORMED', payload);
  // Unseen: a lone skin change in the snapshot would expose the player, so NPCs change too.
  // They follow the same rule as the player, or the one that matches its neighbour would be the player.
  const decoys = pickDecoys(m, DECOYS), looks = decoys.map((b) => lookFor(m, b) ?? otherSkin(m, b.skin));
  decoys.forEach((b, i) => { b.skin = looks[i]!; m.paws.clean(b); });
  restoreVariety(m, decoys);
}

/** Copying makes looks die out, so now and then an unseen NPC brings one back. */
function restoreVariety(m: Match, busy: readonly Body[]): void {
  const npcs = m.npcs.getEntities(), worn = (s: CatSkinId) => npcs.filter((b) => b.skin === s).length;
  if (new Set(npcs.map((b) => b.skin)).size >= Math.min(VARIETY, npcs.length)) return;
  const twin = npcs.filter((b) => !b.hidden && !busy.includes(b) && worn(b.skin) > 1 && !onHumanScreen(m, b.move)).sort((a, b) => worn(b.skin) - worn(a.skin))[0];
  if (twin) twin.skin = pick(m.rng, CAT_SKIN_IDS.filter((s) => !worn(s)));
}

export function otherSkin(m: Match, not: CatSkinId): CatSkinId {
  return pick(m.rng, CAT_SKIN_IDS.filter((s) => s !== not));
}
