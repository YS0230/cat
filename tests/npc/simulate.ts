import { BODY, TICK_DT } from '@shared/constants/index.ts';
import { MAPS } from '@shared/maps/index.ts';
import { createMoveState, isFree, wrapAngle } from '@shared/sim/movement.ts';
import type { MapDef, MapId, NpcState } from '@shared/types/index.ts';
import { Match } from '../../server/src/game/match.ts';
import { CatController } from '../../server/src/game/npc/controller.ts';
import type { Body } from '../../server/src/game/npcController.ts';
import type { Rng } from '../../server/src/game/random.ts';

export function seeded(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** A real match whose NPC controller stays reachable. Players `cat*` are disconnected, so drive() steers them. */
export function catMatch(map: MapDef, seed: number, players = 5): { match: Match; cats: CatController } {
  let cats: CatController | null = null;
  const match = new Match({
    map, now: 1_000_000, playingMs: 360_000, humanId: 'human', rng: seeded(seed), out: { send: () => {}, snapshot: () => {} },
    players: Array.from({ length: players }, (_, i) => ({ id: i ? `cat${i}` : 'human', name: '', skin: 'orange', connected: i === 0 })),
    createNpcs: (world, bodies, now) => (cats = new CatController(world, bodies, now)),
  });
  if (!cats) throw new Error('no controller');
  return { match, cats };
}

/** What an observer can measure about a group of cats. */
export class MotionStats {
  ticks = 0;
  private readonly speed = [0, 0, 0, 0];
  private readonly turn = [0, 0, 0, 0, 0];
  private moving = 0;
  private stops = 0; private sprints = 0; private jumps = 0; private crouches = 0; private meows = 0; private straight = 0; private runs = 0;
  readonly actions = new Map<string, number>();
  private readonly last = new Map<Body, { v: number; yaw: number; sprint: boolean; vy: number; crouch: boolean; action: string; since: number; yawAt: number; still: number }>();

  add(b: Body): void {
    const s = b.move, v = Math.hypot(s.vx, s.vz);
    this.ticks++;
    this.speed[v < 0.1 ? 0 : v < 1.2 ? 1 : v < 2.2 ? 2 : 3]!++;
    const label = b.hidden ? 'hidden' : b.action;
    this.actions.set(label, (this.actions.get(label) ?? 0) + 1);
    let l = this.last.get(b);
    if (!l) { l = { v, yaw: s.yaw, sprint: false, vy: s.vy, crouch: false, action: b.action, since: 0, yawAt: s.yaw, still: 0 }; this.last.set(b, l); }
    if (v > 0.5) {
      this.moving++;
      const rate = Math.abs(wrapAngle(s.yaw - l.yaw)) / TICK_DT;
      this.turn[rate < 0.05 ? 0 : rate < 0.5 ? 1 : rate < 1.5 ? 2 : rate < 4 ? 3 : 4]!++;
      if (++l.since % 60 === 0) { this.runs++; if (Math.abs(wrapAngle(s.yaw - l.yawAt)) < 0.02) this.straight++; l.yawAt = s.yaw; }
      l.still = 0;
    } else { l.since = 0; l.yawAt = s.yaw; if (++l.still === 5) this.stops++; }
    if (v > 2.6 && !l.sprint) { this.sprints++; l.sprint = true; } else if (v < 2) l.sprint = false;
    if (s.vy > 4 && l.vy <= 4) this.jumps++;
    if (b.crouch && !l.crouch) this.crouches++;
    if (b.action === 'meow' && l.action !== 'meow') this.meows++;
    l.v = v; l.yaw = s.yaw; l.vy = s.vy; l.crouch = b.crouch; l.action = b.action;
  }

  summary() {
    const pct = (list: number[]) => { const n = list.reduce((a, b) => a + b, 0) || 1; return list.map((x) => Math.round((x / n) * 1000) / 10); };
    const perMin = (n: number) => Math.round((n / (this.ticks * TICK_DT / 60)) * 100) / 100;
    return {
      speedPct: pct(this.speed), turnPct: pct(this.turn), stops: perMin(this.stops), sprints: perMin(this.sprints), jumps: perMin(this.jumps),
      crouches: perMin(this.crouches), meows: perMin(this.meows), straight2sPct: Math.round((this.straight / (this.runs || 1)) * 1000) / 10,
      actionsPct: Object.fromEntries([...this.actions].map(([k, v]) => [k, Math.round((v / this.ticks) * 1000) / 10])),
    };
  }
}

export interface SimResult {
  statePct: Record<NpcState, number>;
  outside: string[]; inside: string[]; /** Inside furniture for several ticks in a row. */ lodged: string[]; stuck: string[];
  /** Share of cat-seconds spent closer than 0.3 m to another cat. */
  overlapPct: number;
  npc: MotionStats; guests: MotionStats;
  /** Share of cats within 6 m that changed behaviour within 2 s of a crash, and how many did so in the same tick at most. */
  crashReactPct: number; crashSameTickMax: number; baselinePct: number;
  linkFails: number; stuckEvents: number; wriggles: number; visited: number;
}

const STATES: readonly NpcState[] = ['IDLE', 'WALK', 'SLEEP', 'EAT', 'GROOM', 'PLAY', 'EXPLORE', 'REACT', 'FLEE', 'FOLLOW'];
const HUMAN_INPUT = { yaw: 0, jump: false, crouch: false };

export function simulate(id: MapId, seed: number, minutes: number, npcs = 16): SimResult {
  const map: MapDef = { ...MAPS[id], npcCount: npcs };
  const { match, cats } = catMatch(map, seed);
  const rng = seeded(seed + 99);
  match.setPhase('PLAYING');
  const { human } = match;
  if (!human) throw new Error('no human');

  const states = new Map<NpcState, number>(STATES.map((s) => [s, 0]));
  const r: SimResult = {
    statePct: {} as SimResult['statePct'], outside: [], inside: [], lodged: [], stuck: [], overlapPct: 0, npc: new MotionStats(), guests: new MotionStats(),
    crashReactPct: 0, crashSameTickMax: 0, baselinePct: 0, linkFails: 0, stuckEvents: 0, wriggles: 0, visited: 0,
  };
  const anchors = new Map<Body, { x: number; y: number; z: number; ticks: number }>();
  const lodged = new Map<Body, number>();
  const cells = new Set<string>();
  let overlap = 0, total = 0, now = 1_000_000, heading = 0, sprint = false, seq = 0;
  let probe: { crash: boolean; until: number; group: Map<Body, NpcState>; reacted: Set<Body> } | null = null;
  const hits = { crash: [0, 0], none: [0, 0] };
  const { radius, height, stepHeight } = BODY.cat, b = map.bounds;

  for (let t = 1; t <= minutes * 60 * 30; t++) {
    now += TICK_DT * 1000;
    // A human that strolls about, changes direction at walls and sometimes runs.
    if (t % 45 === 0 || Math.hypot(human.move.vx, human.move.vz) < 0.5) heading += (rng() - 0.5) * 3;
    if (t % 200 === 0) sprint = rng() < 0.3;
    match.handle('human', { t: 'PLAYER_INPUT', room: '', pid: '', seq: 0, p: { inputs: [{ ...HUMAN_INPUT, seq: ++seq, mx: Math.sin(heading), mz: Math.cos(heading), sprint }] } } as Parameters<Match['handle']>[1]);
    match.tick(now);

    // Every 10 s either a crash or, for comparison, nothing.
    if (t % 300 === 0) {
      const crash = t % 600 === 0, pos = { x: b.minX + 3 + rng() * (b.maxX - b.minX - 6), y: 0, z: b.minZ + 3 + rng() * (b.maxZ - b.minZ - 6) };
      const group = new Map(match.npcs.getEntities().filter((c) => !c.hidden && Math.hypot(c.move.x - pos.x, c.move.z - pos.z) < 6).map((c) => [c, cats.stateOf(c)]));
      if (crash) match.noise({ kind: 'crash', pos });
      probe = { crash, until: t + 60, group, reacted: new Set() };
    }
    if (probe) {
      let same = 0;
      for (const [c] of probe.group) if (!probe.reacted.has(c) && ['REACT', 'FLEE'].includes(cats.stateOf(c)) && probe.group.get(c) !== cats.stateOf(c)) { probe.reacted.add(c); same++; }
      if (probe.crash) r.crashSameTickMax = Math.max(r.crashSameTickMax, same);
      if (t >= probe.until) { const h = probe.crash ? hits.crash : hits.none; h[0]! += probe.reacted.size; h[1]! += probe.group.size; probe = null; }
    }

    const all = [...match.catBodies()], npcSet = new Set(match.npcs.getEntities());
    for (const c of all) {
      const s = c.move, own = npcSet.has(c);
      (own ? r.npc : r.guests).add(c);
      if (own) states.set(cats.stateOf(c), states.get(cats.stateOf(c))! + 1);
      if (c.hidden) { anchors.delete(c); continue; }
      const where = `${id}/${seed} t=${t} (${s.x.toFixed(2)}, ${s.y.toFixed(2)}, ${s.z.toFixed(2)})`;
      if (s.x < b.minX + radius - 0.01 || s.x > b.maxX - radius + 0.01 || s.z < b.minZ + radius - 0.01 || s.z > b.maxZ - radius + 0.01 || s.y < -0.01 || s.y > b.height) r.outside.push(where);
      if (!isFree(map, s.x, s.y + stepHeight, s.z, radius - 0.03, height - stepHeight)) {
        r.inside.push(where);
        const n = (lodged.get(c) ?? 0) + 1;
        lodged.set(c, n);
        if (n === 3) r.lodged.push(where);
      } else lodged.delete(c);
      cells.add(`${Math.round(s.x)},${Math.round(s.z)}`);

      const brain = cats.inspect(c), a = anchors.get(c);
      const trying = brain && (brain.mover.travel === 'moving' || brain.mover.travel === 'waiting') && now >= brain.mover.pausedUntil;
      if (!trying || !a || Math.hypot(s.x - a.x, s.z - a.z) > 0.4 || Math.abs(s.y - a.y) > 0.3) anchors.set(c, { x: s.x, y: s.y, z: s.z, ticks: 0 });
      else if (++a.ticks === 90) r.stuck.push(where);
    }
    for (let i = 0; i < all.length; i++) {
      const p = all[i]!;
      if (p.hidden) continue;
      total++;
      if (all.some((q, j) => j !== i && !q.hidden && Math.abs(q.move.y - p.move.y) < 0.4 && Math.hypot(q.move.x - p.move.x, q.move.z - p.move.z) < 0.3)) overlap++;
    }
  }
  const n = [...states.values()].reduce((x, y) => x + y, 0);
  for (const [k, v] of states) r.statePct[k] = Math.round((v / n) * 1000) / 10;
  r.overlapPct = (overlap / total) * 100;
  r.crashReactPct = (hits.crash[0]! / (hits.crash[1]! || 1)) * 100;
  r.baselinePct = (hits.none[0]! / (hits.none[1]! || 1)) * 100;
  for (const c of match.catBodies()) { const m = cats.inspect(c)?.mover.stats; if (m) { r.linkFails += m.linkFails; r.stuckEvents += m.stuck; r.wriggles += m.wriggles; } }
  r.visited = cells.size;
  return r;
}

export const placeAt = (b: Body, x: number, y: number, z: number): void => { b.move = createMoveState(x, y, z); };
