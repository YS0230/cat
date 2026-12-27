import { unpackEntity, type ClientMessageType, type ClientPayload, type PackedEntity, type ServerMessageType, type ServerPayloads } from '@shared/protocols/index.ts';
import type { DetectSkillId, EntityState, MapDef, MoveState, ObjectState, SelfState, SkillId, TaskInfo, Vec3 } from '@shared/types/index.ts';
import { clearLine } from '../game/geometry.ts';

/** What a bot may do: exactly the messages a client can send. */
export type Send = <T extends ClientMessageType>(t: T, p: ClientPayload<T>) => void;
export interface Msg { t: ServerMessageType; p: unknown; at: number }
export interface Frame { at: number; ents: ReadonlyMap<number, EntityState> }

/**
 * What one player's client knows. It is fed only with the messages the server sends to that player,
 * and a bot sees them no earlier than its reaction time. Nothing else about the match is reachable.
 */
export class ClientView {
  self: SelfState | null = null;
  /** The scene as it was one reaction time ago. */
  frame: Frame = { at: 0, ents: new Map() };
  readonly objects = new Map<string, ObjectState>();
  task: TaskInfo | null = null;
  /** Entities of the own team. Stays empty for the human, who is never told. */
  allies: ReadonlySet<number> = new Set();
  private pauses = 0;
  private readonly frames: Frame[] = [];
  private readonly inbox: Msg[] = [];

  constructor(readonly map: MapDef, readonly reactMs: number, private readonly onMsg: (m: Msg) => void) {}

  start(p: ServerPayloads['GAME_STARTED']): void {
    for (const [id, state] of Object.entries(p.objects)) this.objects.set(id, state);
    if (p.allies) this.allies = new Set(Object.values(p.allies));
  }

  /** `pauses`: length of all pauses so far. Server times include it, the bot's clock does not. */
  snapshot(ents: readonly PackedEntity[], self: SelfState, at: number, pauses: number): void {
    // The own body is predicted locally, so it has no reaction delay.
    this.self = self; this.task = self.task; this.pauses = pauses;
    this.frames.push({ at, ents: unpackAll(ents) });
  }

  receive(m: Msg): void { this.inbox.push(m); }

  ready(key: SkillId | DetectSkillId | 'transform' | 'catch', now: number): boolean { return (this.self?.cooldowns[key] ?? 0) - this.pauses <= now; }

  dirtyMs(now: number): number { const at = this.self?.pawsDirtyUntil; return at === undefined ? 0 : Math.max(0, at - this.pauses - now); }

  /** Lets time pass: hands over what has been noticed by now. */
  advance(now: number): void {
    while (this.frames[0] && this.frames[0].at <= now - this.reactMs) this.frame = this.frames.shift() as Frame;
    while (this.inbox[0] && this.inbox[0].at <= now - this.reactMs) {
      const m = this.inbox.shift() as Msg;
      if (m.t === 'OBJECT_UPDATED') { const p = m.p as ServerPayloads['OBJECT_UPDATED']; this.objects.set(p.id, p.state); }
      if (m.t === 'PLAYER_RESPAWNED') { const { allies } = m.p as ServerPayloads['PLAYER_RESPAWNED']; if (allies) this.allies = new Set(Object.values(allies)); }
      this.onMsg(m);
    }
  }
}

const unpacked = new WeakMap<readonly PackedEntity[], Map<number, EntityState>>();
/** All cats get the same list, so it is unpacked once. */
function unpackAll(list: readonly PackedEntity[]): Map<number, EntityState> {
  let ents = unpacked.get(list);
  if (!ents) { ents = new Map(list.map((p) => [p[0], unpackEntity(p)])); unpacked.set(list, ents); }
  return ents;
}

/** The map is public knowledge, so a client can tell what furniture hides. */
export function lineOfSight(map: MapDef, from: { x: number; y: number; z: number }, eyes: readonly number[], to: Vec3): boolean {
  return eyes.some((e) => clearLine(map.colliders, { x: from.x, y: from.y + e, z: from.z }, { x: to.x, y: to.y + 0.3, z: to.z }));
}

export interface Keys { mx: number; mz: number; yaw: number; sprint: boolean; jump: boolean; crouch: boolean }
export const IDLE: Keys = { mx: 0, mz: 0, yaw: 0, sprint: false, jump: false, crouch: false };
export type Own = Readonly<MoveState>;
export const dist = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);
/** What a role's brain offers to the player shell around it. */
export interface Brain { readonly view: ClientView; live: boolean; tick(now: number, own: Own): Keys }
