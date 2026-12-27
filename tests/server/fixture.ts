import { TICK_DT } from '@shared/constants/index.ts';
import type { ClientMessage, ServerMessageType, ServerPayloads, PackedEntity } from '@shared/protocols/index.ts';
import { createMoveState } from '@shared/sim/movement.ts';
import type { InteractableDef, InteractableKind, MapDef, MoveInput, SelfState, SkillId } from '@shared/types/index.ts';
import { Match, type MatchOptions, type MatchOutput } from '../../server/src/game/match.ts';
import type { CreateNpcController } from '../../server/src/game/npcController.ts';
import type { Player } from '../../server/src/game/player.ts';

const thing = (id: string, kind: InteractableKind, skill: SkillId, x: number, z: number): InteractableDef =>
  ({ id, kind, skill, propId: id, pos: { x, y: 0, z }, radius: 0.8, label: id });

/** 20 x 16 m room: a full-height wall, a low table and one of everything. */
export const fixtureMap = (over: Partial<MapDef> = {}): MapDef => ({
  id: 'living_room', name: { zh: '測試', en: 'Test' }, description: '',
  bounds: { minX: -10, maxX: 10, minZ: -8, maxZ: 8, height: 3 },
  props: [], ramps: [],
  colliders: [
    { x: 0, y: 1.5, z: -3, hx: 3, hy: 1.5, hz: 0.1, rotY: 0 },
    { x: 5, y: 0.35, z: 3, hx: 1, hy: 0.35, hz: 0.6, rotY: 0.4 },
  ],
  interactables: [
    thing('food1', 'food', 'steal_food', -8, -6), thing('food2', 'dessert', 'steal_food', -5, -6), thing('vase1', 'vase', 'break_vase', 8, -6),
    thing('trash1', 'trash', 'topple_trash', 8, 6), thing('sofa1', 'sofa', 'scratch_sofa', -8, 6), thing('table1', 'table', 'climb_table', -8, 0),
    thing('cab1', 'cabinet', 'open_cabinet', 8, 0), thing('item1', 'item', 'poke_item', -4, 6), thing('box1', 'box', 'hide_box', 0, 6), thing('box2', 'box', 'hide_box', -9, 3),
  ],
  pois: [{ kind: 'sleep', pos: { x: -6, y: 0, z: 2 }, yaw: 0 }, { kind: 'food', pos: { x: 6, y: 0, z: -5 }, yaw: 0 }],
  catSpawns: [{ x: -8, y: 0, z: -4 }, { x: 8, y: 0, z: -4 }, { x: -8, y: 0, z: 4 }, { x: 8, y: 0, z: 4 }, { x: -3, y: 0, z: -6 }, { x: 3, y: 0, z: -6 }],
  humanSpawn: { x: 0, y: 0, z: 2 }, npcCount: 8, ...over,
});

/** Repeatable randomness (mulberry32) so that a failing match can be replayed. */
export const seededRng = (seed: number) => (): number => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
};

/** NPCs that stand still, for rule tests. */
export const statues: CreateNpcController = (world, bodies) => ({
  getEntities: () => bodies,
  tick: () => { for (const b of bodies) world.step(b, { mx: 0, mz: 0, sprint: false, jump: false, crouch: false }); },
  onNoise: () => {}, onTeleported: () => {}, adopt: (b) => { bodies.push(b); }, release: () => {},
  drive: (b) => world.step(b, { mx: 1, mz: 0, sprint: false, jump: false, crouch: false }),
});

export interface Sent { to: string; t: ServerMessageType | 'GAME_STATE'; p: unknown; at: number }
type Request = Parameters<Match['handle']>[1];

export class Harness {
  readonly sent: Sent[] = [];
  readonly match: Match;
  now = 1_000_000;
  private readonly seqs = new Map<string, number>();

  constructor(cats = 2, over: Partial<MatchOptions> = {}) {
    const out: MatchOutput = {
      send: (to, t, p) => { this.sent.push({ to, t, p: structuredClone(p), at: this.now }); },
      snapshot: (to, n, ents, self) => { this.sent.push({ to, t: 'GAME_STATE', p: { n, now: this.now, ents: JSON.parse(ents) as unknown, self: structuredClone(self) }, at: this.now }); },
    };
    const players = ['human', ...Array.from({ length: cats }, (_, i) => `cat${i}`)]
      .map((id) => ({ id, name: `name-${id}`, skin: 'orange' as const, connected: true }));
    this.match = new Match({ map: fixtureMap(), players, out, now: this.now, playingMs: 60_000, humanId: 'human', createNpcs: statues, humanTools: true, ...over });
  }

  play(): this { this.match.setPhase('PLAYING'); return this; }
  player(id: string): Player { const p = this.match.players.get(id); if (!p) throw new Error(id); return p; }
  get human(): Player { return this.player('human'); }
  put(id: string, x: number, z: number, y = 0): Player { const p = this.player(id); p.move = createMoveState(x, y, z, 0); return p; }
  /** Statues out of the way of the test. */
  parkNpcs(x = -9.5, z = -7.5): void { for (const b of this.match.npcs.getEntities()) b.move = createMoveState(x, 0, z); }

  tick(n = 1, each?: () => void): void {
    for (let i = 0; i < n; i++) { each?.(); this.now += TICK_DT * 1000; this.match.tick(this.now); }
  }
  ms(ms: number, each?: () => void): void { this.tick(Math.ceil(ms / (TICK_DT * 1000)), each); }

  req<T extends Request['t']>(id: string, t: T, p: Extract<ClientMessage, { t: T }>['p']): void {
    this.match.handle(id, { t, room: '', pid: '', seq: 0, p } as unknown as Request);
  }
  move(id: string, o: Partial<MoveInput>, count = 1): void {
    const inputs = Array.from({ length: count }, () => {
      const seq = (this.seqs.get(id) ?? 0) + 1;
      this.seqs.set(id, seq);
      return { seq, mx: 0, mz: 0, yaw: 0, sprint: false, jump: false, crouch: false, ...o };
    });
    this.req(id, 'PLAYER_INPUT', { inputs });
  }

  of<T extends ServerMessageType>(to: string, t: T): ServerPayloads[T][] {
    return this.sent.filter((s) => s.to === to && s.t === t).map((s) => s.p as ServerPayloads[T]);
  }
  last<T extends ServerMessageType>(to: string, t: T): ServerPayloads[T] | undefined { return this.of(to, t).at(-1); }
  ents(to: string): PackedEntity[] { return this.last(to, 'GAME_STATE')?.ents ?? []; }
  self(to: string): SelfState { const s = this.last(to, 'GAME_STATE')?.self; if (!s) throw new Error('no snapshot'); return s; }
  clear(): void { this.sent.length = 0; }
}
