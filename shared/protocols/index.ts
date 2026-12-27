import { z } from 'zod';
import { ROOM } from '../constants/index.ts';
import {
  ACTION_IDS, BOT_DIFFICULTIES, CAT_SKIN_IDS, DETECT_SKILL_IDS, MAP_IDS, MIMIC_ACTIONS, ROLE_WISHES, SKILL_IDS,
} from '../types/index.ts';
import type {
  CatSkinId, Clue, EntityState, GameResults, MapId, ObjectState, PlayerInfo, Role, RoomInfo, SelfState,
  TaskInfo, Vec3, WorldEvent,
} from '../types/index.ts';

/** Every message, both ways. `room`/`pid` are informational: the server uses the socket's identity. */
export interface Envelope<T extends string, P> { t: T; room: string; pid: string; seq: number; p: P }

/* ---------- client -> server ---------- */

const num = z.number().finite();
const name = z.string().trim().min(1).max(14);
const skin = z.enum(CAT_SKIN_IDS);
const objectId = z.string().max(64);
const difficulty = z.enum(BOT_DIFFICULTIES);

export const moveInputSchema = z.object({
  seq: z.number().int().nonnegative(),
  mx: num.min(-1).max(1), mz: num.min(-1).max(1), yaw: num.min(-1000).max(1000),
  sprint: z.boolean(), jump: z.boolean(), crouch: z.boolean(),
});

export const clientPayloads = {
  /** quick = public matchmaking (code ignored). token = resume an existing seat. */
  JOIN_ROOM: z.object({ code: z.string().max(8), name, skin, quick: z.boolean().optional(), token: z.string().max(64).optional() }),
  /** solo = practice against computers: the room is private, filled up to `players` seats and starts at once. */
  CREATE_ROOM: z.object({
    name, skin, isPublic: z.boolean(), map: z.enum(MAP_IDS),
    solo: z.object({ role: z.enum(ROLE_WISHES), players: z.number().int().min(ROOM.MIN_PLAYERS).max(ROOM.MAX_PLAYERS), difficulty }).optional(),
  }),
  LEAVE_ROOM: z.object({}),
  /** Up to a few ticks batched. */
  PLAYER_INPUT: z.object({ inputs: z.array(moveInputSchema).min(1).max(8) }),
  /** Mimic pose, or lobby/host commands. */
  PLAYER_ACTION: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('mimic'), action: z.enum(MIMIC_ACTIONS) }),
    z.object({ kind: z.literal('set_skin'), skin }),
    z.object({ kind: z.literal('set_map'), map: z.enum(MAP_IDS) }),
    z.object({ kind: z.literal('start') }),
    z.object({ kind: z.literal('play_again') }),
    z.object({ kind: z.literal('add_bot') }),
    z.object({ kind: z.literal('remove_bot'), id: z.string().max(64) }),
    z.object({ kind: z.literal('set_difficulty'), difficulty }),
    z.object({ kind: z.literal('set_role'), role: z.enum(ROLE_WISHES) }),
  ]),
  USE_SKILL: z.object({ skill: z.union([z.enum(SKILL_IDS), z.enum(DETECT_SKILL_IDS)]), objectId: objectId.optional() }),
  /** Copies the look of the nearest cat that looks different. The server finds it. */
  TRANSFORM: z.object({}),
  CATCH_ATTEMPT: z.object({ targetId: z.number().int().optional(), yaw: num }),
  INTERACT_OBJECT: z.object({ objectId }),
  READY: z.object({ ready: z.boolean() }),
  REQUEST_STATE: z.object({}),
  PING: z.object({ c: num }),
} as const;

export type ClientMessageType = keyof typeof clientPayloads;
export type ClientPayload<T extends ClientMessageType> = z.infer<(typeof clientPayloads)[T]>;
export type ClientMessage = { [T in ClientMessageType]: Envelope<T, ClientPayload<T>> }[ClientMessageType];

const envelopeSchema = z.object({
  t: z.string(), room: z.string().max(8), pid: z.string().max(64), seq: z.number().int().nonnegative(), p: z.unknown(),
});

/** Returns null for anything malformed. */
export function parseClientMessage(raw: string): ClientMessage | null {
  let json: unknown;
  try { json = JSON.parse(raw); } catch { return null; }
  const env = envelopeSchema.safeParse(json);
  if (!env.success || !Object.hasOwn(clientPayloads, env.data.t)) return null;
  const t = env.data.t as ClientMessageType;
  const p = clientPayloads[t].safeParse(env.data.p);
  return p.success ? ({ ...env.data, t, p: p.data } as ClientMessage) : null;
}

/* ---------- server -> client ---------- */

export type ErrorCode =
  | 'BAD_MESSAGE' | 'ROOM_NOT_FOUND' | 'ROOM_FULL' | 'GAME_IN_PROGRESS' | 'NOT_HOST' | 'NOT_ENOUGH_PLAYERS'
  | 'NOT_READY' | 'NOT_ALLOWED' | 'ON_COOLDOWN' | 'OUT_OF_RANGE' | 'RATE_LIMITED' | 'SESSION_EXPIRED' | 'SERVER_SHUTDOWN';

/** [id, kind(0 human,1 cat), skinIndex, x, y, z, yaw, actionIndex, flags] */
export type PackedEntity = [number, number, number, number, number, number, number, number, number];

/** [x, y, z, direction of travel, dirt (0 wet, 1 dirty), age in ms]. Never says which cat it belongs to. */
export type PackedPrint = [number, number, number, number, number, number];

export interface ServerPayloads {
  /** `you`/`token` are set when it answers JOIN_ROOM, CREATE_ROOM or REQUEST_STATE. */
  ROOM_STATE: { room: RoomInfo; now: number; you?: string; token?: string };
  PLAYER_JOINED: { player: PlayerInfo };
  PLAYER_LEFT: { id: string; name: string; reason: 'left' | 'timeout' | 'disconnected' };
  /** Sent individually. `allies` (playerId -> entityId) is only ever sent to cats. */
  GAME_STARTED: { role: Role; map: MapId; entityId: number; allies?: Record<string, number>; objects: Record<string, ObjectState> };
  /** Snapshot. */
  GAME_STATE: { n: number; now: number; ents: PackedEntity[]; self: SelfState };
  /** Server correction that must not be smoothed (respawn, anti-cheat). Only to the affected player. */
  PLAYER_MOVED: { pos: Vec3; yaw: number; reason: 'respawn' | 'correction' | 'spawn' };
  PLAYER_TRANSFORMED: { entityId: number; skin: CatSkinId; pos: Vec3 };
  PLAYER_CAUGHT: { entityId: number; pos: Vec3; name: string; skin: CatSkinId };
  /** entityId/pos/allies only to cats; the human just learns that someone is back. */
  PLAYER_RESPAWNED: { entityId?: number; pos?: Vec3; skin?: CatSkinId; allies?: Record<string, number> };
  OBJECT_UPDATED: { id: string; state: ObjectState };
  SCORE_UPDATED: { playerId: string; score: number; delta: number; reason: string };
  GAME_ENDED: { results: GameResults };
  WORLD_EVENT: WorldEvent;
  /** New prints on the floor. The human gets each one when it can be seen for the first time. */
  PAW_PRINTS: { prints: PackedPrint[] };
  CLUE: Clue;
  TASK_UPDATED: { task: TaskInfo };
  PONG: { c: number; now: number };
  ERROR: { code: ErrorCode; message: string };
}
export type ServerMessageType = keyof ServerPayloads;
export type ServerMessage = { [T in ServerMessageType]: Envelope<T, ServerPayloads[T]> }[ServerMessageType];

/* ---------- snapshot packing ---------- */

const FLAG = { grounded: 1, crouch: 2, hidden: 4, invulnerable: 8 } as const;
const r2 = (v: number) => Math.round(v * 100) / 100;

export function packEntity(e: EntityState): PackedEntity {
  const flags = (e.grounded ? FLAG.grounded : 0) | (e.crouch ? FLAG.crouch : 0)
    | (e.hidden ? FLAG.hidden : 0) | (e.invulnerable ? FLAG.invulnerable : 0);
  return [e.id, e.kind === 'cat' ? 1 : 0, CAT_SKIN_IDS.indexOf(e.skin), r2(e.x), r2(e.y), r2(e.z), r2(e.yaw), ACTION_IDS.indexOf(e.action), flags];
}

export function unpackEntity(p: PackedEntity): EntityState {
  const f = p[8];
  return {
    id: p[0], kind: p[1] === 1 ? 'cat' : 'human', skin: CAT_SKIN_IDS[p[2]] ?? 'orange',
    x: p[3], y: p[4], z: p[5], yaw: p[6], action: ACTION_IDS[p[7]] ?? 'none',
    grounded: (f & FLAG.grounded) !== 0, crouch: (f & FLAG.crouch) !== 0,
    hidden: (f & FLAG.hidden) !== 0, invulnerable: (f & FLAG.invulnerable) !== 0,
  };
}
