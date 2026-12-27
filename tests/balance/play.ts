import { PHASE_SECONDS, SKILLS, TICK_DT } from '@shared/constants/index.ts';
import type { ServerPayloads } from '@shared/protocols/index.ts';
import { MAPS } from '@shared/maps/index.ts';
import type { GameResults, MapId, Role, RoomPhase, SkillId, WorldEvent } from '@shared/types/index.ts';
import { BotPlayer } from '../../server/src/bots/botPlayer.ts';
import type { CatTraits } from '../../server/src/bots/catBot.ts';
import type { HumanTraits } from '../../server/src/bots/humanBot.ts';
import type { Send } from '../../server/src/bots/view.ts';
import { Match, type GameRequest } from '../../server/src/game/match.ts';
import { seededRng } from '../server/fixture.ts';

export interface Setup { map: MapId; cats: CatTraits[]; human: HumanTraits; seed: number }
export interface Played {
  setup: Setup; results: GameResults;
  /** Raw points by reason. */
  sources: Record<Role, Record<string, number>>;
  uses: Record<string, number>;
  swings: { hit: number; npc: number; miss: number };
  /** Raw human and cat points one minute before the end. */
  at5: { human: number; cat: number };
  /** Raw points per minute of play. */
  perMinute: { human: number[]; cat: number[] };
  /** Longest time in seconds the human stayed within half a metre. A long one means the bot is broken, not the balance. */
  still: number;
}

const REASONS: readonly [RegExp, string][] = [[/^抓到/, 'catch'], [/線索/, 'clue'], [/任務/, 'task'], [/甩開|閃過/, 'escape'], [/走過|抓錯/, 'deceive'], [/沒被抓到|堅持/, 'survive'], [/偷吃/, 'food'], [/平靜/, 'peace']];
const sourceOf = (reason: string): string => REASONS.find(([re]) => re.test(reason))?.[1] ?? 'break';

/** One full match without a network: the real Match, and bots that only get the messages addressed to them. */
export function play(setup: Setup): Played {
  const rng = seededRng(setup.seed), botRng = seededRng(setup.seed ^ 0x5bd1e995);
  const ids = ['human', ...setup.cats.map((_, i) => `cat${i}`)];
  const uses: Record<string, number> = {}, swings = { hit: 0, npc: 0, miss: 0 };
  const sources: Played['sources'] = { human: {}, cat: {} };
  const perMinute = { human: [0, 0, 0, 0, 0, 0], cat: [0, 0, 0, 0, 0, 0] };
  let now = 1_000_000, start = 0, still = 0;
  const rest = { x: 0, z: 0, at: 0 };
  const sender = (id: string): Send => (t, p) => {
    if (t === 'PLAYER_ACTION') { const a = p as { kind: string; action?: Parameters<Match['mimic']>[1] }; if (a.kind === 'mimic' && a.action) match.mimic(id, a.action); return; }
    match.handle(id, { t, room: '', pid: '', seq: 0, p } as unknown as GameRequest);
  };
  // Each player gets both sets of traits and learns its role from the server.
  const bots = new Map(ids.map((id, i) => [id, new BotPlayer({ maps: MAPS, human: setup.human, cat: setup.cats[Math.max(0, i - 1)] ?? { skill: 0.5, style: 'play' }, rng: botRng, send: sender(id) })]));
  const match = new Match({
    map: MAPS[setup.map], now, playingMs: PHASE_SECONDS.PLAYING * 1000, humanId: 'human', rng,
    players: ids.map((id) => ({ id, name: id, skin: 'orange', connected: true })),
    out: {
      send: (to, t, p) => {
        bots.get(to)?.receive(t, p);
        if (to !== 'cat0') return;
        if (t === 'WORLD_EVENT') { const e = p as WorldEvent; if (e.e === 'catch_swing') swings[e.result]++; if (e.e === 'skill') uses[e.skill] = (uses[e.skill] ?? 0) + 1; }
        if (t !== 'SCORE_UPDATED') return;
        const s = p as { playerId: string; delta: number; reason: string }, role = s.playerId === 'human' ? 'human' : 'cat', key = sourceOf(s.reason);
        sources[role][key] = (sources[role][key] ?? 0) + s.delta;
        const minute = Math.min(5, Math.floor((now - start) / 60_000));
        perMinute[role][minute] = (perMinute[role][minute] ?? 0) + s.delta;
      },
      snapshot: (to, _n, _json, self, ents) => bots.get(to)?.snapshot(ents, self),
    },
  });

  const enter = (phase: RoomPhase) => { for (const b of bots.values()) b.receive('ROOM_STATE', { room: { phase }, now } as ServerPayloads['ROOM_STATE']); };
  for (const p of match.players.values()) match.sendStart(p);

  const lastCd = new Map<string, number>();
  const step = () => {
    now += TICK_DT * 1000;
    for (const b of bots.values()) b.tick(now);
    match.tick(now);
    const h = match.human?.move;
    if (h && Math.hypot(h.x - rest.x, h.z - rest.z) > 0.5) Object.assign(rest, { x: h.x, z: h.z, at: now });
    still = Math.max(still, (now - rest.at) / 1000);
    // Pranks and dashes are announced; other accepted uses show up as a new cooldown.
    for (const p of match.players.values()) for (const [k, at] of p.cooldowns) { const key = `${p.playerId}${k}`; if (match.phase === 'PLAYING' && k !== 'dash' && !(k in SKILLS && SKILLS[k as SkillId].score) && at > now && at > (lastCd.get(key) ?? 0) + 1) { uses[k] = (uses[k] ?? 0) + 1; } if (at > (lastCd.get(key) ?? 0)) lastCd.set(key, at); }
  };
  rest.at = now;
  match.setPhase('PREPARATION'); enter('PREPARATION');
  for (let i = 0; i < PHASE_SECONDS.PREPARATION * 30; i++) step();
  match.setPhase('PLAYING'); enter('PLAYING');
  start = now; still = 0; rest.at = now; // the preparation, when the human may not move, does not count
  let at5 = { human: 0, cat: 0 };
  const total = PHASE_SECONDS.PLAYING * 30;
  for (let i = 0; i < total; i++) {
    step();
    if (i === total - 1800) at5 = { human: match.human?.score ?? 0, cat: match.cats().reduce((n, c) => n + c.score, 0) };
  }
  const results = match.finish(true);
  return { setup, results, sources, uses, swings, at5, perMinute, still };
}
