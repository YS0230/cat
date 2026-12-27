import { HUMAN_TOOLS, BODY, FINAL_RUSH, NET, RESPAWN, TICK_DT, TRANSFORM } from '@shared/constants/index.ts';
import type { ClientMessage, ErrorCode, PackedEntity, ServerMessageType, ServerPayloads } from '@shared/protocols/index.ts';
import { createMoveState, stepMovement } from '@shared/sim/movement.ts';
import { CAT_SKIN_IDS, DETECT_SKILL_IDS, type CatSkinId, type DetectSkillId, type GameResults, type MapDef, type MoveInput, type NoiseKind, type RoomPhase, type SkillId, type Vec3 } from '@shared/types/index.ts';
import { requestCatch, resolveSwing, type Swing } from './catching.ts';
import { humanInteract, useDetect, type ActiveClue } from './detect.ts';
import { newEncounter, tickEncounters, type Encounter } from './encounters.ts';
import type { Body, CreateNpcController, NoiseInfo, NpcController, NpcWorld, Seen } from './npcController.ts';
import { createCatNpcs } from './npc/index.ts';
import { createObjects, enterBox, leaveBox, tellHuman, tickObjects, type WorldObject } from './objects.ts';
import { PawPrints } from './pawPrints.ts';
import { Player } from './player.ts';
import { EntityIds, pick, secureRng, shuffled, type Rng } from './random.ts';
import { awardSurvival, buildResults, tickPeace, tickShownScores } from './scoring.ts';
import { ACT_NPC_MS, calmDown, exitBox, setMimic, useSkill } from './skills.ts';
import { entitiesForCats, entitiesForHuman, selfState } from './snapshot.ts';
import { findCatSpawn } from './spawns.ts';
import { startleNear, tickStartles, type Startle } from './startle.ts';
import { tickTasks } from './tasks.ts';
import { otherSkin, requestTransform, tickTransform } from './transform.ts';
import { humanCanSeePoint, pickDecoys } from './visibility.ts';

export type MatchPhase = Exclude<RoomPhase, 'WAITING' | 'CLOSED'>;

/** How the match talks to players. */
export interface MatchOutput {
  send<T extends ServerMessageType>(playerId: string, t: T, p: ServerPayloads[T]): void;
  /** `entsJson` is shared by several recipients, so it is serialised once. `ents` is the same list for receivers without a socket. */
  snapshot(playerId: string, n: number, entsJson: string, self: ServerPayloads['GAME_STATE']['self'], ents: readonly PackedEntity[]): void;
}

export interface MatchOptions {
  map: MapDef;
  players: { id: string; name: string; skin: CatSkinId; connected: boolean }[];
  out: MatchOutput;
  now: number;
  playingMs: number;
  rng?: Rng;
  /** Solo practice and tests; normally random. */
  humanId?: string;
  createNpcs?: CreateNpcController;
  /** Detect skills for the human; HUMAN_TOOLS unless a test asks for them. */
  humanTools?: boolean;
}

export type GameRequest = Extract<ClientMessage, { t: 'PLAYER_INPUT' | 'USE_SKILL' | 'TRANSFORM' | 'CATCH_ATTEMPT' | 'INTERACT_OBJECT' }>;

const NEUTRAL: MoveInput = { seq: 0, mx: 0, mz: 0, yaw: 0, sprint: false, jump: false, crouch: false };
const SNAPSHOT_EVERY = Math.round(NET.TICK_HZ / NET.SNAPSHOT_HZ);
/** Ticks without input before the server keeps physics going by itself (nobody may hang in the air). */
const STARVE_TICKS = 10;
const ACT_NPC_GRACE_MS = 500;
const RESPAWN_DECOYS = 2;
const isDetect = (s: string): s is DetectSkillId => (DETECT_SKILL_IDS as readonly string[]).includes(s);

/** One running game: owns all bodies and rules. Has no timers; everything happens in tick(). */
export class Match {
  readonly map: MapDef;
  readonly rng: Rng;
  readonly npcs: NpcController;
  readonly players = new Map<string, Player>();
  readonly objects: Map<string, WorldObject>;
  readonly startles = new Map<Body, Startle>();
  readonly paws = new PawPrints(this);
  /** The cats' scores as the human last saw them. */
  readonly shown = { beat: -1, scores: new Map<string, number>() };
  human: Player | null = null;
  phase: MatchPhase = 'COUNTDOWN';
  /** Match clock: server time minus all pauses, so a pause leaves every timer in here untouched. */
  now: number;
  /** Nothing moves, scores or runs out while the human is away. */
  paused = false;
  /** Total length of all pauses: add it to a match time to get server time. */
  pausedMs = 0;
  tickCount = 0;
  swing: Swing | null = null;
  clues: ActiveClue[] = [];
  recentNoises: { kind: NoiseKind; pos: Vec3; at: number }[] = [];
  results: GameResults | null = null;

  private readonly out: MatchOutput;
  private readonly ids: EntityIds;
  private readonly playingMs: number;
  private readonly encounters = new Map<Player, Encounter>();
  private playStart = 0;
  /** Last mischief, or last time the human was paid for a quiet home. */
  quietSince = 0;
  private pendingNoises: NoiseInfo[] = [];
  private seen: Seen[] = [];
  /** Share of ticks on which moving players had no input yet; NPC motion copies it. */
  private stallRate = 0;
  private readonly owedSteps = new Set<Body>();
  /** Chance per tick that a moving body made by a computer waits for the next tick. */
  get jitter(): number { return Math.min(0.3, this.stallRate); }

  private readonly humanTools: boolean;

  constructor(o: MatchOptions) {
    this.humanTools = o.humanTools ?? HUMAN_TOOLS;
    this.map = o.map; this.out = o.out; this.now = o.now; this.playingMs = o.playingMs;
    this.rng = o.rng ?? secureRng;
    this.ids = new EntityIds(this.rng);
    this.objects = createObjects(o.map.interactables);

    const online = o.players.filter((p) => p.connected);
    const humanId = o.humanId ?? pick(this.rng, online.length ? online : o.players).id;
    const skins = shuffled(this.rng, CAT_SKIN_IDS);
    const npcBodies: Body[] = Array.from({ length: o.map.npcCount }, (_, i) => ({
      id: this.ids.next(), skin: skins[i % skins.length] ?? 'orange', move: createMoveState(0, 0, 0), action: 'none', crouch: false, hidden: false, invulnUntil: 0,
    }));
    for (const p of shuffled(this.rng, o.players)) {
      const role = p.id === humanId ? 'human' : 'cat';
      // Not the lobby skin: the future human saw everyone pick it. Cats choose a look in PREPARATION.
      const skin = role === 'human' || !npcBodies.length ? pick(this.rng, CAT_SKIN_IDS) : pick(this.rng, npcBodies).skin;
      const player = new Player(p.id, p.name, p.skin, role, this.ids.next(), skin);
      player.connected = p.connected;
      player.nextTaskAt = 0;
      this.players.set(p.id, player);
      if (role === 'human') this.human = player;
    }
    this.human?.place(o.map.humanSpawn, 0);
    const taken: Vec3[] = [];
    for (const b of shuffled(this.rng, [...npcBodies, ...this.cats()])) {
      const pos = findCatSpawn(this, taken);
      taken.push(pos);
      b.move = createMoveState(pos.x, pos.y, pos.z, this.rng() * Math.PI * 2);
    }
    this.npcs = (o.createNpcs ?? createCatNpcs)(this.npcWorld(), npcBodies, o.now);
  }

  /* ---------- lookups ---------- */

  /** Everyone still taking part. */
  active(): Player[] { return [...this.players.values()].filter((p) => !p.gone); }
  cats(): Player[] { return this.active().filter((p) => p.role === 'cat'); }
  *catBodies(): Generator<Body> { yield* this.npcs.getEntities(); yield* this.cats(); }
  playerOf(b: Body): Player | undefined { return b instanceof Player ? b : undefined; }
  countObjects(skill: SkillId): number { let n = 0; for (const o of this.objects.values()) if (o.def.skill === skill) n++; return n; }
  encounter(p: Player): Encounter {
    let e = this.encounters.get(p);
    if (!e) { e = newEncounter(); this.encounters.set(p, e); }
    return e;
  }

  isLocked(p: Player): boolean {
    if (this.paused) return true;
    if (this.phase === 'COUNTDOWN' || this.phase === 'RESULTS') return true;
    if (p.role === 'human' && this.phase !== 'PLAYING') return true;
    return p.caught || p.hidden || p.transform !== null || p.lockUntil > this.now || p.driveUntil > this.now;
  }

  /** The last minute of a normal match, and the same share of a shortened one. */
  get finalRush(): boolean { return this.phase === 'PLAYING' && this.now - this.playStart >= this.playingMs - Math.min(FINAL_RUSH.MS, this.playingMs / 6); }

  /** The hunt cannot go on without a human or without cats. */
  get unplayable(): boolean { return !this.human || this.human.gone || this.cats().length === 0; }

  /* ---------- output ---------- */

  to<T extends ServerMessageType>(p: Player, t: T, payload: ServerPayloads[T]): void {
    if (p.connected && !p.gone) this.out.send(p.playerId, t, payload);
  }
  toCats<T extends ServerMessageType>(t: T, payload: ServerPayloads[T]): void { for (const c of this.cats()) this.to(c, t, payload); }
  /** Before PLAYING the human must not even learn that something happened. */
  toHuman<T extends ServerMessageType>(t: T, payload: ServerPayloads[T]): void {
    if (this.human && (this.phase === 'PLAYING' || this.phase === 'RESULTS')) this.to(this.human, t, payload);
  }
  toAll<T extends ServerMessageType>(t: T, payload: ServerPayloads[T]): void { this.toCats(t, payload); this.toHuman(t, payload); }
  deny(p: Player, code: ErrorCode, message: string): void { this.to(p, 'ERROR', { code, message }); }

  private allies(): Record<string, number> { return Object.fromEntries(this.cats().map((c) => [c.playerId, c.id])); }

  /** At the start, and again after a reconnect. */
  sendStart(p: Player): void {
    const objects = Object.fromEntries([...this.objects.values()].map((o) => [o.def.id, p.role === 'human' ? o.humanState : o.state]));
    this.to(p, 'GAME_STARTED', { role: p.role, map: this.map.id, entityId: p.id, objects, ...(p.role === 'cat' ? { allies: this.allies() } : {}) });
    if (p.task) this.to(p, 'TASK_UPDATED', { task: p.task });
    this.paws.resend(p);
    if (this.results) this.to(p, 'GAME_ENDED', { results: this.results });
  }

  /** `sourceId` is set for meows only, by players and NPCs alike. */
  noise(n: NoiseInfo, reply = false): void {
    if (!reply) this.pendingNoises.push(n);
    if (n.kind === 'crash') startleNear(this, n.pos);
    this.recentNoises.push({ kind: n.kind, pos: { ...n.pos }, at: this.now });
    if (this.recentNoises.length > 40) this.recentNoises.shift();
    const event = { e: 'noise', kind: n.kind, pos: { ...n.pos }, ...(n.sourceId === undefined ? {} : { entityId: n.sourceId }) } as const;
    this.toCats('WORLD_EVENT', event);
    if (n.sourceId !== undefined || humanCanSeePoint(this, n.pos)) return this.toHuman('WORLD_EVENT', event);
    // Heard but not seen: the exact spot would point at the cat standing there.
    const a = this.rng() * Math.PI * 2, r = 0.6 + this.rng() * 1.4;
    this.toHuman('WORLD_EVENT', { ...event, pos: { x: n.pos.x + Math.sin(a) * r, y: n.pos.y, z: n.pos.z + Math.cos(a) * r } });
  }

  /* ---------- requests ---------- */

  handle(playerId: string, msg: GameRequest): void {
    const p = this.players.get(playerId);
    if (!p || p.gone) return;
    const { now } = this;
    if (this.paused && msg.t !== 'PLAYER_INPUT') return this.deny(p, 'NOT_ALLOWED', '遊戲暫停中，等人類回來');
    switch (msg.t) {
      case 'PLAYER_INPUT': return p.inputs.push(msg.p.inputs);
      case 'TRANSFORM': return requestTransform(this, p, now);
      case 'CATCH_ATTEMPT': return requestCatch(this, p, msg.p.targetId, msg.p.yaw, now);
      case 'USE_SKILL': {
        const { skill, objectId } = msg.p;
        if (isDetect(skill) && !this.humanTools) return this.deny(p, 'NOT_ALLOWED', '沒有這個技能');
        if (isDetect(skill)) return p.role === 'human' ? useDetect(this, p, skill, now) : this.deny(p, 'NOT_ALLOWED', '這是人類的技能');
        return p.role === 'cat' ? useSkill(this, p, skill, objectId, now) : this.deny(p, 'NOT_ALLOWED', '這是貓咪的技能');
      }
      case 'INTERACT_OBJECT': {
        if (p.role === 'human') return humanInteract(this, p, msg.p.objectId, now);
        // Inside a box E always means "out", whatever object the client believes to be nearest.
        if (p.hidden) return exitBox(this, p, now);
        const o = this.objects.get(msg.p.objectId);
        return o ? useSkill(this, p, o.def.skill, o.def.id, now) : this.deny(p, 'NOT_ALLOWED', '沒有這個物品');
      }
    }
  }

  mimic(playerId: string, action: Parameters<typeof setMimic>[2]): void {
    const p = this.players.get(playerId);
    if (p && !p.gone && !this.paused) setMimic(this, p, action, this.now);
  }

  /* ---------- membership ---------- */

  setConnected(playerId: string, connected: boolean): void {
    const p = this.players.get(playerId);
    if (!p || p.gone) return;
    p.connected = connected;
    p.inputs.reset();
    if (connected) {
      // Hand control back, unless the act_npc skill still steers.
      if (p.driveUntil <= this.now) this.npcs.release(p);
      if (!p.caught && !p.hidden && !p.transform && !p.pose) p.act('none', 0);
      return;
    }
    // From here on an NPC brain moves the cat, so it does not freeze at the moment the player drops.
    if (!p.caught && !p.transform) { exitBox(this, p, this.now); p.stopMimic(); }
  }

  /** Gone for good. The cat stays as an ordinary NPC: vanishing would reveal which one it was. */
  removePlayer(playerId: string): void {
    const p = this.players.get(playerId);
    if (!p || p.gone) return;
    if (p.role === 'cat' && !p.caught && this.phase !== 'RESULTS') {
      exitBox(this, p, this.now);
      this.npcs.release(p);
      const body: Body = { id: p.id, skin: p.skin, move: { ...p.move }, action: 'none', crouch: false, hidden: false, invulnUntil: p.invulnUntil };
      const startle = this.startles.get(p);
      if (startle) { this.startles.delete(p); this.startles.set(body, startle); }
      this.paws.move(p, body);
      this.npcs.adopt(body);
    }
    p.connected = false;
    p.gone = true;
  }

  /* ---------- phases ---------- */

  setPhase(phase: MatchPhase): void {
    this.phase = phase;
    if (phase !== 'PLAYING') return;
    this.playStart = this.quietSince = this.now;
    this.recentNoises = [];
    for (const p of this.active()) {
      p.lifeSince = this.now;
      p.cooldowns.clear();
      // A look chosen in the last second of PREPARATION completes unseen.
      if (p.transform) { p.skin = p.transform.skin; p.transform = null; p.act('none', 0); }
    }
  }

  finish(fullTime: boolean): GameResults {
    if (this.results) return this.results;
    if (fullTime) awardSurvival(this, this.now, this.playingMs);
    this.phase = 'RESULTS';
    this.paused = false;
    this.swing = null;
    for (const o of this.objects.values()) tellHuman(this, o);
    this.results = buildResults([...this.players.values()], this.map.id);
    const { winner } = this.results;
    for (const p of this.active()) {
      if (p.hidden) leaveBox(this, p);
      p.stopMimic();
      p.transform = null; p.caughtUntil = 0; p.lockUntil = 0; p.speedMul = 1;
      p.act(winner === 'draw' || winner === p.role ? 'victory' : 'defeat', Infinity);
    }
    for (const p of this.active()) this.to(p, 'GAME_ENDED', { results: this.results });
    return this.results;
  }

  /* ---------- simulation ---------- */

  /** `serverNow` in ms. */
  tick(serverNow: number): void {
    this.tickCount++;
    if (this.paused) {
      this.pausedMs = serverNow - this.now;
      for (const p of this.active()) p.inputs.drain();
      if (this.tickCount % SNAPSHOT_EVERY === 0) this.sendSnapshots();
      return;
    }
    const now = serverNow - this.pausedMs;
    this.now = now;
    this.seen = this.perceive();
    for (const p of this.active()) this.tickPlayer(p, now);
    this.npcs.tick(now);
    const noises = this.pendingNoises;
    this.pendingNoises = [];
    for (const n of noises) this.npcs.onNoise(n, now);

    if (this.phase === 'PLAYING') {
      resolveSwing(this, now);
      tickEncounters(this, now, TICK_DT * 1000);
      tickTasks(this, now);
      tickPeace(this);
      tickShownScores(this);
      this.paws.tick();
    }
    tickObjects(this, now);
    tickStartles(this);
    if (this.tickCount % SNAPSHOT_EVERY === 0) this.sendSnapshots();
  }

  private tickPlayer(p: Player, now: number): void {
    if (p.caught) {
      p.inputs.drain();
      if (now >= p.caughtUntil) this.respawn(p, now); else this.stepBody(p, NEUTRAL);
      return;
    }
    // 0 = set by the NPC brain that is steering.
    if (p.actionUntil > 0 && now >= p.actionUntil) p.act('none', 0);
    if (p.speedUntil && now >= p.speedUntil) { p.speedMul = 1; p.speedUntil = 0; }
    tickTransform(this, p, now);
    if (p.hidden && now >= p.boxUntil) exitBox(this, p, now);
    if (p.driveUntil && now >= p.driveUntil) { p.stopMimic(); this.npcs.release(p); p.act('none', 0); }

    const steered = p.role === 'cat' && this.phase !== 'COUNTDOWN' && this.phase !== 'RESULTS' && !p.transform && !p.hidden && p.lockUntil <= now;
    if (steered && (p.driveUntil > now || !p.connected)) {
      const input = p.inputs.drain();
      const started = p.driveUntil - now < ACT_NPC_MS - ACT_NPC_GRACE_MS;
      if (p.connected && input && started && (Math.hypot(input.mx, input.mz) > 0.1 || input.jump)) {
        p.stopMimic(); this.npcs.release(p); p.act('none', 0);
      } else return this.npcs.drive(p, now);
    }
    if (this.isLocked(p)) {
      const last = p.inputs.drain();
      if (last) p.aimYaw = last.yaw;
      if (!p.hidden) this.stepBody(p, NEUTRAL);
      return;
    }

    const wasMoving = Math.hypot(p.move.vx, p.move.vz) > 0.5;
    const inputs = p.inputs.take();
    if (p.role === 'cat' && wasMoving && p.inputs.starved <= 3) this.stallRate += ((inputs.length ? 0 : 1) - this.stallRate) * 0.01;
    for (const input of inputs) {
      p.aimYaw = input.yaw;
      if (Math.hypot(input.mx, input.mz) > 0.1 || input.jump) { if (p.pose) p.stopMimic(); }
      this.stepBody(p, input);
      if (p.role !== 'human') continue;
      const standing = p.move.grounded && Math.hypot(p.move.vx, p.move.vz) < 0.3 && Math.hypot(input.mx, input.mz) < 0.05;
      p.bodyTurn.face(p.move, p.aimYaw, standing, TICK_DT);
    }
    if (!inputs.length && p.inputs.starved > STARVE_TICKS) { p.inputs.spend(); this.stepBody(p, NEUTRAL); }
  }

  private stepBody(b: Body, input: MoveInput): void {
    const p = this.playerOf(b);
    b.crouch = input.crouch;
    stepMovement(b.move, input, BODY[p?.role ?? 'cat'], this.map, TICK_DT, p?.speedMul ?? 1);
  }

  /**
   * Players' cats stall and catch up with network jitter. Perfectly even NPC motion would tell them
   * apart in the raw data, so AI-driven bodies skip and repay steps at the same rate.
   */
  private stepAi(b: Body, input: MoveInput): void {
    if (b.hidden) return;
    if (this.owedSteps.delete(b)) this.stepBody(b, input);
    else if (this.rng() < this.jitter && Math.hypot(b.move.vx, b.move.vz) > 0.5) { this.owedSteps.add(b); return; }
    this.stepBody(b, input);
  }

  private respawn(p: Player, now: number): void {
    const taken = [...this.catBodies()].filter((b) => b !== p).map((b) => b.move);
    const relocate = (b: Body) => {
      const pos = findCatSpawn(this, taken);
      taken.push(createMoveState(pos.x, pos.y, pos.z));
      b.id = this.ids.next();
      b.skin = otherSkin(this, b.skin);
      b.move = createMoveState(pos.x, pos.y, pos.z, this.rng() * Math.PI * 2);
      b.invulnUntil = now + RESPAWN.INVULN_MS;
      this.startles.delete(b);
      this.paws.clean(b);
    };
    // NPCs change place, look and id together with the player, so a fresh id proves nothing.
    const decoys = pickDecoys(this, RESPAWN_DECOYS);
    relocate(p);
    for (const b of decoys) { relocate(b); this.owedSteps.delete(b); this.npcs.onTeleported(b); }

    p.caughtUntil = 0;
    p.lifeSince = now;
    p.lastPrankAt = -Infinity;
    calmDown(p, now + RESPAWN.CALM_MS);
    p.act('respawn', now + 700);
    p.cooldowns.set('transform', Math.min(p.cooldowns.get('transform') ?? 0, now + TRANSFORM.COOLDOWN_MS / 4));
    this.to(p, 'PLAYER_MOVED', { pos: p.pos, yaw: p.move.yaw, reason: 'respawn' });
    this.toCats('PLAYER_RESPAWNED', { entityId: p.id, pos: p.pos, skin: p.skin, allies: this.allies() });
    this.toHuman('PLAYER_RESPAWNED', {});
  }

  private perceive(): Seen[] {
    const list: Seen[] = [];
    const add = (b: Body, kind: 'human' | 'cat') => {
      if (!b.hidden) list.push({ id: b.id, kind, x: b.move.x, y: b.move.y, z: b.move.z, yaw: b.move.yaw, speed: Math.hypot(b.move.vx, b.move.vz), action: b.action });
    };
    for (const b of this.catBodies()) add(b, 'cat');
    if (this.human && !this.human.gone) add(this.human, 'human');
    return list.sort((a, b) => a.id - b.id);
  }

  private npcWorld(): NpcWorld {
    return {
      map: this.map, rng: this.rng,
      others: () => this.seen,
      objectState: (id) => this.objects.get(id)?.state ?? 'intact',
      step: (body, input) => this.stepAi(body, { ...input, seq: 0, yaw: 0 }),
      meow: (body, reply) => this.noise({ kind: 'meow', pos: { x: body.move.x, y: body.move.y, z: body.move.z }, sourceId: body.id }, reply),
      enterBox: (body, id) => { const o = this.objects.get(id); return !!o && !this.playerOf(body) && enterBox(this, body, o); },
      leaveBox: (body) => leaveBox(this, body),
    };
  }

  private sendSnapshots(): void {
    const n = this.tickCount;
    let forCats: { json: string; list: PackedEntity[] } | null = null;
    const pack = (list: PackedEntity[]) => ({ list, json: JSON.stringify(list) });
    for (const p of this.active()) {
      if (!p.connected) continue;
      const ents = p.role === 'human' ? pack(entitiesForHuman(this)) : (forCats ??= pack(entitiesForCats(this)));
      this.out.snapshot(p.playerId, n, ents.json, selfState(this, p), ents.list);
    }
  }
}
