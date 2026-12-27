import { randomInt, randomUUID } from 'node:crypto';
import { NET, ROOM } from '@shared/constants/index.ts';
import type { ClientPayload, PackedEntity, ServerMessageType, ServerPayloads } from '@shared/protocols/index.ts';
import { CAT_SKIN_IDS, type BotDifficulty, type CatSkinId, type MapId, type PlayerInfo, type RoleWish, type RoomInfo, type RoomPause, type RoomPhase } from '@shared/types/index.ts';
import { BotSeat } from '../bots/botSeat.ts';
import type { ServerConfig, TimedPhase } from '../config.ts';
import { Match, type GameRequest, type MatchOutput } from '../game/match.ts';
import type { Connection } from '../network/connection.ts';

/** Close code for a socket whose seat was taken over by a newer one. Clients must not reconnect on it. */
export const CLOSE_REPLACED = 4001;

const BOT_NAMES = ['毛毛', '花花', '球球', '豆豆', '可可', '咪咪', '肉球', '小虎', '餅乾', '咖啡'];
const pickFree = <T>(all: readonly T[], used: ReadonlySet<T>): T | undefined => {
  const free = all.filter((v) => !used.has(v)), list = free.length ? free : all;
  return list[randomInt(list.length)];
};

export interface Seat {
  id: string;
  /** Null for computer players: nobody can take over their seat. */
  token: string | null;
  /** Always null for computer players, who are present all the same: see `present`. */
  conn: Connection | null;
  /** The computer that plays this seat during a match. */
  bot: BotSeat | null;
  /** When the socket dropped; 0 = connected. */
  lostAt: number;
  info: PlayerInfo;
}

const present = (s: Seat): boolean => s.info.isBot || s.conn !== null;

/** Membership, lobby and phase changes. Game rules live in Match. */
export class Room implements MatchOutput {
  readonly seats = new Map<string, Seat>();
  phase: RoomPhase = 'WAITING';
  phaseEndsAt = 0;
  emptySince: number;
  lastActivity: number;
  match: Match | null = null;
  /** Play stands still while the human is away: nobody can score against an empty chair. */
  private pause: RoomPause | null = null;
  /** The human's total absence in this match. All of it together may last as long as one grace period. */
  private awayMs = 0;
  private lastTick = 0;
  private difficulty: BotDifficulty = 'normal';
  /**
   * Requests of a real client arrive between two ticks. A computer's would always come exactly on one,
   * which somebody recording the traffic could tell apart. Tests replace this with a direct call.
   */
  defer: (run: () => void) => void = (run) => { setTimeout(run, Math.random() * (1000 / NET.TICK_HZ)); };

  constructor(readonly code: string, readonly isPublic: boolean, public map: MapId, private readonly config: ServerConfig, now = Date.now()) {
    this.emptySince = now;
    this.lastActivity = now;
  }

  /** People, connected or within their grace period. Only they fill, keep and lead a room. */
  get people(): Seat[] { return [...this.seats.values()].filter((s) => !s.info.isBot); }
  private get bots(): Seat[] { return [...this.seats.values()].filter((s) => s.info.isBot); }
  /** Computers make room for people. */
  get joinable(): boolean { return this.phase === 'WAITING' && this.people.length < ROOM.MAX_PLAYERS; }

  /* ---------- output ---------- */

  send<T extends ServerMessageType>(playerId: string, t: T, p: ServerPayloads[T]): void {
    if (t === 'SCORE_UPDATED') this.storeScore(p as ServerPayloads['SCORE_UPDATED']);
    const seat = this.seats.get(playerId);
    seat?.conn?.send(t, p);
    seat?.bot?.receive(t, p);
  }

  snapshot(playerId: string, n: number, entsJson: string, self: ServerPayloads['GAME_STATE']['self'], ents: readonly PackedEntity[]): void {
    const seat = this.seats.get(playerId);
    if (seat?.bot) return seat.bot.snapshot(ents, self);
    seat?.conn?.sendSnapshot(`{"n":${n},"now":${Date.now()},"ents":${entsJson},"self":${JSON.stringify(self)}}`);
  }

  broadcast<T extends ServerMessageType>(t: T, p: ServerPayloads[T]): void {
    for (const s of this.seats.values()) s.conn?.send(t, p);
  }

  private storeScore(p: ServerPayloads['SCORE_UPDATED']): void {
    const seat = this.seats.get(p.playerId);
    if (seat) seat.info.score = p.score;
  }

  private isHunting(id: string): boolean {
    return this.match !== null && this.phase !== 'RESULTS' && this.match.human?.playerId === id;
  }

  /**
   * During a match the human gets no live data about cat players, and their scores only as last shown: a score that jumps or a connection
   * that drops at the right moment would identify the cat on screen.
   */
  infoFor(viewer: string): RoomInfo {
    const masked = this.isHunting(viewer), live = this.phase !== 'WAITING' && this.phase !== 'RESULTS';
    const show = (info: PlayerInfo): PlayerInfo => (live ? { ...info, isBot: false, wish: info.id === viewer ? info.wish : 'random' } : info);
    return {
      code: this.code, isPublic: this.isPublic, phase: this.phase, phaseEndsAt: this.pause ? 0 : this.phaseEndsAt, map: this.map,
      ...(this.pause ? { pause: this.pause } : {}),
      players: [...this.seats.values()].map(({ info }) => (masked && info.id !== viewer ? { ...info, score: this.match?.shown.scores.get(info.id) ?? 0, connected: true, ready: true, isHost: false, isBot: false, wish: 'random' } : show(info))),
      botDifficulty: this.difficulty,
    };
  }

  private sendState(seat: Seat, withToken = false): void {
    if (!seat.conn && !seat.bot) return;
    const state = { room: this.infoFor(seat.id), now: Date.now() };
    seat.conn?.send('ROOM_STATE', withToken && seat.token ? { ...state, you: seat.id, token: seat.token } : state);
    seat.bot?.receive('ROOM_STATE', state);
  }

  broadcastState(skipHunter = false): void {
    for (const s of this.seats.values()) if (!skipHunter || !this.isHunting(s.id)) this.sendState(s);
  }

  /* ---------- membership ---------- */

  add(conn: Connection, name: string, skin: CatSkinId): Seat {
    // The newest computer gives up its seat when the room is full.
    const spare = this.seats.size >= ROOM.MAX_PLAYERS ? this.bots.at(-1) : undefined;
    if (spare) this.seats.delete(spare.id);
    const id = randomUUID();
    const seat: Seat = {
      id, token: randomUUID(), conn, bot: null, lostAt: 0,
      info: { id, name, skin, ready: false, connected: true, isHost: false, isBot: false, wish: 'random', role: null, score: 0 },
    };
    this.seats.set(id, seat);
    this.ensureHost();
    this.touch();
    conn.room = this.code; conn.pid = id;
    this.sendState(seat, true);
    for (const s of this.seats.values()) if (s !== seat) s.conn?.send('PLAYER_JOINED', { player: seat.info });
    this.broadcastState();
    return seat;
  }

  private addBot(): void {
    const id = randomUUID(), infos = [...this.seats.values()].map((s) => s.info);
    this.seats.set(id, {
      id, token: null, conn: null, bot: null, lostAt: 0,
      info: {
        id, name: pickFree(BOT_NAMES, new Set(infos.map((i) => i.name))) ?? '毛毛', skin: pickFree(CAT_SKIN_IDS, new Set(infos.map((i) => i.skin))) ?? 'gray',
        ready: true, connected: true, isHost: false, isBot: true, wish: 'random', role: null, score: 0,
      },
    });
  }

  /** Fills the room of a single player up with computers and starts. */
  startSolo(seat: Seat, o: NonNullable<ClientPayload<'CREATE_ROOM'>['solo']>): void {
    this.difficulty = o.difficulty;
    seat.info.wish = o.role;
    while (this.seats.size < o.players) this.addBot();
    if (seat.conn) this.start(seat.conn);
  }

  /** Returns false when no seat belongs to the token. */
  resume(conn: Connection, token: string): boolean {
    const seat = [...this.seats.values()].find((s) => s.token !== null && s.token === token);
    if (!seat) return false;
    const old = seat.conn;
    if (old && old !== conn) {
      // Detach first, so that its close event cannot affect the seat.
      old.error('SESSION_EXPIRED', '你已在其他視窗加入遊戲');
      old.room = ''; old.pid = '';
      old.socket.close(CLOSE_REPLACED, 'replaced');
    }
    seat.conn = conn; seat.lostAt = 0;
    seat.info.connected = true;
    conn.room = this.code; conn.pid = seat.id;
    this.ensureHost();
    this.touch();
    this.match?.setConnected(seat.id, true);
    this.sendFull(seat);
    this.broadcastState(true);
    return true;
  }

  sendFull(seat: Seat): void {
    this.sendState(seat, true);
    const player = this.match?.players.get(seat.id);
    if (player) this.match?.sendStart(player);
  }

  /** The socket closed. The seat stays reserved for the grace period. */
  disconnect(conn: Connection, now = Date.now()): void {
    const seat = this.seats.get(conn.pid);
    if (!seat || seat.conn !== conn) return;
    seat.conn = null; seat.lostAt = now;
    seat.info.connected = false; seat.info.ready = false;
    this.match?.setConnected(seat.id, false);
    this.ensureHost();
    const notice = { id: seat.id, name: seat.info.name, reason: 'disconnected' } as const;
    for (const s of this.seats.values()) if (!this.isHunting(s.id)) s.conn?.send('PLAYER_LEFT', notice);
    this.broadcastState(true);
  }

  remove(id: string, reason: 'left' | 'timeout', now = Date.now()): void {
    const seat = this.seats.get(id);
    if (!seat) return;
    this.seats.delete(id);
    this.match?.removePlayer(id);
    this.ensureHost();
    // Computers alone don't keep a room.
    if (!this.people.length) { this.dismissBots(); this.seats.clear(); }
    if (this.seats.size === 0) { this.emptySince = now; this.match = null; }
    this.broadcast('PLAYER_LEFT', { id, name: seat.info.name, reason });
    this.broadcastState();
  }

  private ensureHost(): void {
    const seats = this.people;
    const current = seats.find((s) => s.info.isHost);
    if (current?.info.connected) return;
    const next = seats.find((s) => s.info.connected);
    if (!next) return;
    if (current) current.info.isHost = false;
    next.info.isHost = true;
    next.info.ready = false;
  }

  private touch(): void { this.lastActivity = Date.now(); }

  /* ---------- requests ---------- */

  handleGame(id: string, msg: GameRequest): void { this.match?.handle(id, msg); }

  setReady(id: string, p: ClientPayload<'READY'>): void {
    const seat = this.seats.get(id);
    if (!seat || this.phase !== 'WAITING') return;
    this.touch();
    seat.info.ready = p.ready;
    this.broadcastState();
  }

  action(id: string, p: ClientPayload<'PLAYER_ACTION'>): void {
    const seat = this.seats.get(id);
    if (!seat?.conn) return;
    const { conn } = seat;
    if (p.kind === 'mimic') return this.match?.mimic(id, p.action);
    this.touch();
    if (p.kind === 'set_skin') {
      if (this.phase !== 'WAITING') return conn.error('NOT_ALLOWED', '遊戲中請使用變身');
      seat.info.skin = p.skin;
      return this.broadcastState();
    }
    if (p.kind === 'set_role') {
      if (this.phase !== 'WAITING') return conn.error('GAME_IN_PROGRESS', '遊戲進行中');
      seat.info.wish = p.role;
      return this.broadcastState();
    }
    if (!seat.info.isHost) return conn.error('NOT_HOST', '只有房主可以這麼做');
    if (p.kind === 'play_again') {
      if (this.phase !== 'RESULTS') return conn.error('NOT_ALLOWED', '遊戲還沒結束');
      return this.toLobby();
    }
    if (this.phase !== 'WAITING') return conn.error('GAME_IN_PROGRESS', '遊戲進行中');
    switch (p.kind) {
      case 'start': return this.start(conn);
      case 'set_map': this.map = p.map; break;
      case 'set_difficulty': this.difficulty = p.difficulty; break;
      case 'add_bot':
        if (this.seats.size >= ROOM.MAX_PLAYERS) return conn.error('ROOM_FULL', '房間已滿');
        this.addBot();
        break;
      case 'remove_bot':
        if (!this.seats.get(p.id)?.info.isBot) return conn.error('NOT_ALLOWED', '找不到這位電腦玩家');
        this.seats.delete(p.id);
        break;
    }
    this.broadcastState();
  }

  private start(conn: Connection, now = Date.now()): void {
    const online = [...this.seats.values()].filter(present);
    if (online.length < ROOM.MIN_PLAYERS) return conn.error('NOT_ENOUGH_PLAYERS', `至少需要 ${ROOM.MIN_PLAYERS} 位玩家才能開始，也可以加入電腦`);
    // Someone who just dropped may still come back into the running match, so they don't block it.
    if (online.some((s) => !s.info.isHost && !s.info.ready)) return conn.error('NOT_READY', '還有玩家沒準備好');
    const humanId = this.drawHuman(online);
    this.match = new Match({
      map: this.config.maps[this.map], out: this, now, playingMs: this.config.phaseMs.PLAYING,
      players: [...this.seats.values()].map((s) => ({ id: s.id, name: s.info.name, skin: s.info.skin, connected: present(s) })),
      humanId,
    });
    for (const s of this.bots) s.bot = this.seatBot(s, this.match);
    for (const s of this.seats.values()) { s.info.role = this.match.players.get(s.id)?.role ?? null; s.info.score = 0; }
    this.awayMs = 0;
    this.enter('COUNTDOWN', now);
    for (const p of this.match.players.values()) this.match.sendStart(p);
  }

  /**
   * There is exactly one human. Drawn among those who asked for it, else among those who left it open (computers do),
   * else, when everybody wants to be a cat, among all.
   */
  private drawHuman(online: readonly Seat[]): string {
    const want = (wish: RoleWish) => online.filter((s) => s.info.wish === wish);
    const pool = [want('human'), want('random'), online].find((l) => l.length) ?? online;
    return pool[randomInt(pool.length)]!.id;
  }

  /** Connects a computer to the match in the way a socket would. */
  private seatBot(seat: Seat, match: Match): BotSeat {
    return new BotSeat({
      name: `${this.code}/${seat.info.name}`, maps: this.config.maps, difficulty: this.difficulty,
      request: (msg) => match.handle(seat.id, msg),
      mimic: (action) => match.mimic(seat.id, action),
      resync: () => { this.sendState(seat); const p = match.players.get(seat.id); if (p) match.sendStart(p); },
      // An NPC brain takes over, as for a player whose connection dropped. Nobody can replace the human.
      abandon: () => { if (seat.info.role === 'cat') match.setConnected(seat.id, false); },
      jitter: () => (seat.info.role === 'cat' ? match.jitter : 0),
      defer: (run) => this.defer(run),
    });
  }

  private dismissBots(): void { for (const s of this.seats.values()) { s.bot?.stop(); s.bot = null; } }

  /* ---------- phases ---------- */

  private enter(phase: TimedPhase, now: number): void {
    this.phase = phase;
    this.phaseEndsAt = now + this.config.phaseMs[phase];
    this.pause = null;
    this.match?.setPhase(phase);
    this.broadcastState();
  }

  private finish(now: number, fullTime: boolean): void {
    const results = this.match?.finish(fullTime);
    for (const r of results?.players ?? []) { const s = this.seats.get(r.id); if (s) s.info.score = r.score; }
    this.enter('RESULTS', now);
  }

  toLobby(): void {
    this.phase = 'WAITING';
    this.phaseEndsAt = 0;
    this.pause = null;
    this.match = null;
    this.dismissBots();
    this.touch();
    for (const s of this.seats.values()) Object.assign(s.info, { role: null, ready: s.info.isBot, score: 0 });
    this.broadcastState();
  }

  /** Stops and restarts play as the human drops out and returns. */
  private updatePause(match: Match, now: number, elapsed: number): void {
    const { human } = match, { reconnectGraceMs } = this.config;
    if (this.phase !== 'PLAYING' || !human || human.gone) return;
    // A reloaded page is connected long before it can play; its first input shows that it is ready.
    const absent = !human.connected || (this.pause?.state === 'away' && human.inputs.ack < 0);
    if (absent) {
      if (this.pause?.state !== 'away') {
        this.pause = { state: 'away', until: now + reconnectGraceMs - this.awayMs, leftMs: this.pause?.leftMs ?? this.phaseEndsAt - now };
        match.paused = true;
        this.broadcastState();
      } else this.awayMs += elapsed;
      if (this.awayMs >= reconnectGraceMs) this.remove(human.playerId, 'timeout', now);
    } else if (this.pause?.state === 'away') {
      this.pause = { ...this.pause, state: 'back', until: now + NET.RESUME_MS };
      this.broadcastState();
    } else if (this.pause && now >= this.pause.until) {
      this.phaseEndsAt = now + this.pause.leftMs;
      this.pause = null;
      match.paused = false;
      this.broadcastState();
    }
  }

  tick(now: number): void {
    const elapsed = this.lastTick ? now - this.lastTick : 0;
    this.lastTick = now;
    for (const s of this.seats.values()) if (s.lostAt && now - s.lostAt >= this.config.reconnectGraceMs) this.remove(s.id, 'timeout', now);
    const { match } = this;
    if (!match) return;
    this.updatePause(match, now, elapsed);
    if (this.match !== match) return;
    for (const s of this.seats.values()) s.bot?.tick(now);
    match.tick(now);
    if (this.phase !== 'RESULTS' && match.unplayable) return this.finish(now, false);
    if (this.pause || now < this.phaseEndsAt) return;
    if (this.phase === 'COUNTDOWN') this.enter(this.config.phaseMs.PREPARATION > 0 ? 'PREPARATION' : 'PLAYING', now);
    else if (this.phase === 'PREPARATION') this.enter('PLAYING', now);
    else if (this.phase === 'PLAYING') this.finish(now, true);
    else if (this.phase === 'RESULTS') this.toLobby();
  }

  /** Ends the room for everyone still in it. */
  close(message: string): void {
    this.phase = 'CLOSED';
    this.phaseEndsAt = 0;
    this.match = null;
    this.dismissBots();
    this.broadcastState();
    for (const s of this.seats.values()) {
      if (!s.conn) continue;
      s.conn.error('SESSION_EXPIRED', message);
      s.conn.room = ''; s.conn.pid = '';
    }
    this.seats.clear();
  }
}
