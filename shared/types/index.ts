/** Types shared by client and server. This file is the contract between every subsystem. */

export interface Vec3 { x: number; y: number; z: number }

export type Role = 'human' | 'cat';
export type RoomPhase = 'WAITING' | 'COUNTDOWN' | 'PREPARATION' | 'PLAYING' | 'RESULTS' | 'CLOSED';

export const MAP_IDS = ['living_room', 'cat_cafe', 'pet_store'] as const;
export type MapId = (typeof MAP_IDS)[number];

export const CAT_SKIN_IDS = [
  'orange', 'white', 'black', 'calico', 'tabby', 'ragdoll',
  'british', 'tuxedo', 'siamese', 'persian', 'cow', 'gray',
] as const;
export type CatSkinId = (typeof CAT_SKIN_IDS)[number];

/**
 * Server-driven action. 'none' = plain locomotion: the client derives idle/walk/run/jump/fall/land
 * from interpolated motion, identically for NPC and player cats, so neither is distinguishable.
 * The order is the wire encoding: append only.
 */
export const ACTION_IDS = [
  'none', 'sit', 'sleep', 'eat', 'groom', 'meow', 'scratch', 'sneak', 'hide', 'transform',
  'caught', 'respawn', 'victory', 'defeat', 'play', 'startled', 'swat', 'push', 'slip', 'smug',
  // human
  'catch', 'miss', 'inspect', 'surprised', 'celebrate', 'aim', 'stunned',
] as const;
export type ActionId = (typeof ACTION_IDS)[number];

export const SKILL_IDS = [
  'steal_food', 'break_vase', 'topple_trash', 'scratch_sofa', 'climb_table', 'open_cabinet',
  'poke_item', 'meow', 'fake_sleep', 'dash', 'hide_box', 'act_npc',
] as const;
export type SkillId = (typeof SKILL_IDS)[number];

export const DETECT_SKILL_IDS = ['sound_trace', 'inspect_objects', 'focus', 'food_check', 'area_scan'] as const;
export type DetectSkillId = (typeof DETECT_SKILL_IDS)[number];

/** Poses a cat player can hold to mimic NPCs. */
export const MIMIC_ACTIONS = ['none', 'sit', 'sleep', 'groom', 'eat', 'play'] as const;
export type MimicAction = (typeof MIMIC_ACTIONS)[number];

export type NpcState =
  | 'IDLE' | 'WALK' | 'SLEEP' | 'EAT' | 'GROOM' | 'PLAY' | 'EXPLORE' | 'REACT' | 'FLEE' | 'FOLLOW';

/* ---------- world / maps ---------- */

/** Y-rotated box. (x,y,z) is the centre, (hx,hy,hz) the half extents. */
export interface BoxCollider {
  x: number; y: number; z: number;
  hx: number; hy: number; hz: number;
  rotY: number;
  propId?: string;
  /** Too thin or low to block the camera boom. */
  noCamera?: boolean;
}

/** Sloped walkable surface: height goes y0 -> y1 along local +Z of a Y-rotated footprint. */
export interface RampCollider {
  x: number; z: number; hx: number; hz: number; rotY: number; y0: number; y1: number;
}

/** A visual prop. `kind` selects the client-side builder and the shared collider recipe. */
export interface PropPlacement {
  id: string;
  kind: string;
  pos: Vec3;
  rotY: number;
  scale?: number;
  variant?: string;
}

export type InteractableKind =
  | 'food' | 'vase' | 'trash' | 'sofa' | 'table' | 'cabinet' | 'item' | 'box'
  | 'tv' | 'cup' | 'coffee_machine' | 'dessert' | 'shelf' | 'feed_bag' | 'auto_toy' | 'toy_bin';

export interface InteractableDef {
  id: string;
  kind: InteractableKind;
  /** Mischief skill that applies to it (E uses it automatically). */
  skill: SkillId;
  /** Prop that is animated/broken when this is used. */
  propId: string;
  /** Point used for the range check. */
  pos: Vec3;
  radius: number;
  label: string;
}

/** intact -> disturbed (by a cat) -> intact again after a delay. */
export type ObjectState = 'intact' | 'disturbed';
/** What sticks to the paws after a messy prank. The order is the wire encoding. */
export const PAW_DIRTS = ['wet', 'dirty'] as const;
export type PawDirt = (typeof PAW_DIRTS)[number];

export type PoiKind = 'sleep' | 'food' | 'play' | 'groom' | 'look' | 'perch';
/** Place an NPC goes to do something. Players can be seen copying it there. */
export interface PointOfInterest { kind: PoiKind; pos: Vec3; yaw: number }

export interface MapDef {
  id: MapId;
  name: { zh: string; en: string };
  description: string;
  /** Playable rectangle; walls sit on its edge. */
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number; height: number };
  props: PropPlacement[];
  colliders: BoxCollider[];
  ramps: RampCollider[];
  interactables: InteractableDef[];
  pois: PointOfInterest[];
  catSpawns: Vec3[];
  humanSpawn: Vec3;
  npcCount: number;
}

/* ---------- simulation ---------- */

export interface MoveInput {
  /** Client input sequence number, acknowledged in snapshots. */
  seq: number;
  /** Desired world-space direction, length <= 1. */
  mx: number; mz: number;
  /** Camera yaw in radians: aiming direction for the human. */
  yaw: number;
  sprint: boolean; jump: boolean; crouch: boolean;
}

export interface MoveState {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  /** Facing. 0 looks along +Z; increases toward +X (atan2(x, z)). */
  yaw: number;
  grounded: boolean;
  /** 0..1 */
  stamina: number;
  /** Jump must be released before the next jump. */
  jumpHeld: boolean;
  /** Seconds since last grounded (coyote time). */
  airTime: number;
}

/* ---------- room / players ---------- */

export const BOT_DIFFICULTIES = ['easy', 'normal', 'hard'] as const;
/** Changes how well computer players react and judge, never the rules. */
export type BotDifficulty = (typeof BOT_DIFFICULTIES)[number];
export const ROLE_WISHES = ['random', 'cat', 'human'] as const;
/** What a player asks to be in the next match. The server decides, see Room.drawHuman. */
export type RoleWish = (typeof ROLE_WISHES)[number];

export interface PlayerInfo {
  id: string;
  name: string;
  skin: CatSkinId;
  ready: boolean;
  connected: boolean;
  isHost: boolean;
  /** A computer player. Always false while a match runs: nobody may look for it on the floor. */
  isBot: boolean;
  /** Always 'random' for computers, and for everybody else while a match runs. */
  wish: RoleWish;
  role: Role | null;
  score: number;
}

export interface RoomInfo {
  code: string;
  isPublic: boolean;
  phase: RoomPhase;
  /** Server time in ms at which the phase ends; 0 = open-ended. */
  phaseEndsAt: number;
  map: MapId;
  players: PlayerInfo[];
  botDifficulty: BotDifficulty;
  /** Set while PLAYING stands still because the human's connection dropped. `phaseEndsAt` is 0 meanwhile. */
  pause?: RoomPause;
}

export interface RoomPause {
  /** 'away': waiting for the human. 'back': the human is there again and play is about to go on. */
  state: 'away' | 'back';
  /** Server time in ms at which the wait is given up, or play goes on. */
  until: number;
  /** Playing time left, in ms. */
  leftMs: number;
}

/** What a client renders. Nothing here may tell the human whether a cat is a player. */
export interface EntityState {
  /** Opaque id; re-issued on every respawn. */
  id: number;
  kind: Role;
  skin: CatSkinId;
  x: number; y: number; z: number; yaw: number;
  action: ActionId;
  grounded: boolean; crouch: boolean; hidden: boolean; invulnerable: boolean;
}

export interface TaskInfo {
  id: string;
  text: string;
  progress: number;
  goal: number;
  reward: number;
  done: boolean;
}

/** Both sides as the results will count them: `human` includes `factor`. */
export interface TeamScores { cat: number; human: number; factor: number }

export interface SelfState {
  entityId: number;
  /** Last MoveInput.seq simulated. */
  ack: number;
  move: MoveState;
  /** Whether the server currently ignores movement (caught, stunned, transforming, hidden...). */
  locked: boolean;
  speedMul: number;
  /** Server time (ms) at which each ability is ready again. Missing = ready. */
  cooldowns: Partial<Record<SkillId | DetectSkillId | 'transform' | 'catch', number>>;
  score: number;
  teams: TeamScores;
  catches: number;
  /** Always null for the human, who only has to catch cats. */
  task: TaskInfo | null;
  /** Own paws leave prints until then (server time). Missing = clean. */
  pawsDirtyUntil?: number;
}

export type NoiseKind = 'meow' | 'crash' | 'thud' | 'scratch' | 'rustle' | 'machine';

/** One-shot things to show and hear. Never contains a player id. */
export type WorldEvent =
  | { e: 'noise'; kind: NoiseKind; pos: Vec3; entityId?: number }
  | { e: 'skill'; skill: SkillId; entityId: number; pos: Vec3; objectId?: string; ok: boolean }
  | { e: 'catch_swing'; entityId: number; targetId?: number; result: 'hit' | 'npc' | 'miss'; pos: Vec3 }
  | { e: 'chase_taunt'; pos: Vec3 }
  /** To the human only: a prank happened in view. The place, not the cat. */
  | { e: 'witness'; pos: Vec3 };

export interface Clue {
  kind: DetectSkillId;
  /** Direction or area marker, already blurred by the server. */
  markers: { pos: Vec3; radius: number; strength: number; objectId?: string }[];
  expiresAt: number;
}

export interface PlayerResult {
  id: string; name: string; role: Role; skin: CatSkinId;
  score: number; mischief: number; escapes: number; deceptions: number;
  timesCaught: number; catches: number;
}

export interface GameResults {
  winner: Role | 'draw';
  catTeamScore: number;
  humanTeamScore: number;
  mvpId: string;
  players: PlayerResult[];
}
