import { DETECT_SKILLS, NOISE_RADIUS, SCORE } from '@shared/constants/index.ts';
import type { Clue, DetectSkillId, Vec3 } from '@shared/types/index.ts';
import { dist2d } from './geometry.ts';
import type { Match } from './match.ts';
import { exitBox } from './skills.ts';
import { inReach, leaveBox, tellHuman } from './objects.ts';
import type { Body } from './npcController.ts';
import type { Player } from './player.ts';
import { shuffled } from './random.ts';
import { award } from './scoring.ts';

type Marker = Clue['markers'][number];
const SOUND_MEMORY_MS = 8000;
const FOOD_MEMORY_MS = 25_000;
const SCAN = { AREAS: 4, RADIUS: 2.6, MAX_RADIUS: 6, MAX_TRUE: 2 } as const;
/** Areas fade quickly on screen; walking there takes longer. */
const AREA_CREDIT_MS = 8000;
/** Chance that a scan considers a cat at all. Fresh mischief stands out, lying low pays. */
const DETECT_CHANCE = { busy: 0.95, normal: 0.6, fakeSleep: 0.2, hidden: 0.4 } as const;
const BUSY_MS = 15_000;

export interface ActiveClue { clue: Clue; credited: boolean }

export function useDetect(m: Match, h: Player, skill: DetectSkillId, now: number): void {
  const def = DETECT_SKILLS[skill];
  if (m.phase !== 'PLAYING') return m.deny(h, 'NOT_ALLOWED', '遊戲開始後才能使用');
  if (h.lockUntil > now || m.swing) return m.deny(h, 'NOT_ALLOWED', '現在無法行動');
  const wait = h.onCooldown(skill, now);
  if (wait) return m.deny(h, 'ON_COOLDOWN', `「${def.name}」還要 ${Math.ceil(wait / 1000)} 秒`);
  h.cooldowns.set(skill, now + def.cooldownMs);

  const clue: Clue = { kind: skill, markers: markersFor(m, h, skill, now), expiresAt: now + def.durationMs };
  if (skill === 'focus') { h.speedMul = 0.6; h.speedUntil = clue.expiresAt; h.act('aim', clue.expiresAt); }
  m.clues = m.clues.filter((c) => c.clue.expiresAt + AREA_CREDIT_MS > now);
  m.clues.push({ clue, credited: false });
  m.toHuman('CLUE', { ...clue, expiresAt: clue.expiresAt + m.pausedMs });
  if (!clue.markers.length && skill !== 'focus') m.deny(h, 'NOT_ALLOWED', '沒有發現異常');
}

function markersFor(m: Match, h: Player, skill: DetectSkillId, now: number): Marker[] {
  const disturbed = [...m.objects.values()].filter((o) => o.state === 'disturbed');
  const at = (o: (typeof disturbed)[number], strength: number): Marker => {
    tellHuman(m, o);
    return { pos: { ...o.def.pos }, radius: 0.6, strength, objectId: o.def.id };
  };
  switch (skill) {
    case 'sound_trace':
      return m.recentNoises.filter((n) => now - n.at < SOUND_MEMORY_MS && dist2d(n.pos, h.move) < NOISE_RADIUS[n.kind] * 2).slice(-3)
        .map((n) => ({ pos: blur(m, n.pos, 1.8), radius: 2.5, strength: 1 - (now - n.at) / SOUND_MEMORY_MS }));
    case 'inspect_objects':
      return disturbed.filter((o) => dist2d(o.def.pos, h.move) < 12).sort((a, b) => b.disturbedAt - a.disturbedAt).slice(0, 5).map((o) => at(o, 1));
    case 'food_check':
      return disturbed.filter((o) => o.def.skill === 'steal_food' && now - o.disturbedAt < FOOD_MEMORY_MS).slice(0, 4)
        .map((o) => at(o, 1 - (now - o.disturbedAt) / FOOD_MEMORY_MS));
    case 'area_scan': return scanAreas(m);
    // Focus is a zoom on the client; the server has nothing to add without giving cats away.
    case 'focus': return [];
  }
}

function blur(m: Match, p: { x: number; z: number }, max: number): Vec3 {
  const a = m.rng() * Math.PI * 2, r = Math.sqrt(m.rng()) * max;
  return { x: p.x + Math.sin(a) * r, y: 0, z: p.z + Math.cos(a) * r };
}

/** Always the same number of areas. Real and false ones are built the same way and hold two or more cats if possible. */
function scanAreas(m: Match): Marker[] {
  const { rng } = m;
  const all = [...m.catBodies()].filter((b) => b.action !== 'caught');
  const busy = (c: Player) => m.now - c.lastPrankAt < BUSY_MS;
  const chance = (c: Player) => DETECT_CHANCE[c.hidden ? 'hidden' : c.pose === 'fake_sleep' ? 'fakeSleep' : busy(c) ? 'busy' : 'normal'];
  const suspects = shuffled(rng, m.cats().filter((c) => !c.caught && rng() < chance(c))).sort((a, b) => Number(busy(b)) - Number(busy(a))).slice(0, SCAN.MAX_TRUE);
  const seeds: Body[] = [...suspects, ...shuffled(rng, m.npcs.getEntities()).slice(0, SCAN.AREAS - suspects.length)];
  return shuffled(rng, seeds).map((seed) => {
    const pos = blur(m, seed.move, SCAN.RADIUS * 0.85);
    const second = all.map((b) => dist2d(b.move, pos)).sort((a, b) => a - b)[1] ?? 0;
    const radius = Math.min(SCAN.MAX_RADIUS, Math.max(SCAN.RADIUS, second + 0.3));
    return { pos, radius, strength: 0.4 + rng() * 0.6 };
  });
}

/** The human looks into a box. Nothing else needs touching: broken things only show where a cat has been. */
export function humanInteract(m: Match, h: Player, objectId: string, now: number): void {
  if (m.phase !== 'PLAYING') return m.deny(h, 'NOT_ALLOWED', '遊戲開始後才能搜查');
  if (h.lockUntil > now || m.swing) return m.deny(h, 'NOT_ALLOWED', '現在無法行動');
  const o = m.objects.get(objectId);
  if (o?.def.kind !== 'box') return m.deny(h, 'NOT_ALLOWED', '這裡藏不了貓');
  if (!inReach(h, o, 0.5)) return m.deny(h, 'OUT_OF_RANGE', '太遠了，再靠近一點');
  h.move.yaw = Math.atan2(o.def.pos.x - h.move.x, o.def.pos.z - h.move.z);
  h.act('inspect', now + 800);
  h.lockUntil = now + 800;

  const { occupant } = o;
  if (!occupant) return m.deny(h, 'NOT_ALLOWED', '紙箱是空的');
  // Players and NPCs tumble out the same way.
  const p = m.playerOf(occupant);
  if (p) exitBox(m, p, now); else leaveBox(m, occupant);
}

/** A catch inside an area that a clue pointed at. */
export function creditClueArea(m: Match, h: Player, at: { x: number; z: number }, now: number): void {
  const hit = m.clues.find((c) => c.clue.expiresAt + AREA_CREDIT_MS > now && !c.credited && c.clue.markers.some((k) => !k.objectId && dist2d(k.pos, at) <= k.radius));
  if (!hit) return;
  hit.credited = true;
  award(m, h, SCORE.CLUE, '線索命中');
}
