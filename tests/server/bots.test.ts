import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ROOM } from '@shared/constants/index.ts';
import { parseClientMessage, type ClientPayload, type PackedEntity, type ServerMessageType, type ServerPayloads } from '@shared/protocols/index.ts';
import { MAP_IDS, type SelfState } from '@shared/types/index.ts';
import { BotPlayer } from '../../server/src/bots/botPlayer.ts';
import { BotSeat } from '../../server/src/bots/botSeat.ts';
import { loadConfig, type ServerConfig } from '../../server/src/config.ts';
import { MAPS } from '@shared/maps/index.ts';
import type { GameRequest } from '../../server/src/game/match.ts';
import type { Connection } from '../../server/src/network/connection.ts';
import { RoomManager } from '../../server/src/rooms/roomManager.ts';
import type { Room, Seat } from '../../server/src/rooms/room.ts';
import { seededRng } from './fixture.ts';

/** Every chance in the server comes from here, so a run can be repeated. BOTS_SEED=<n> tries other matches. */
const chance = vi.hoisted(() => ({ next: (): number => 0 }));
vi.mock('node:crypto', async (original) => ({
  ...(await original<typeof import('node:crypto')>()),
  randomInt: (a: number, b?: number) => (b === undefined ? Math.floor(chance.next() * a) : a + Math.floor(chance.next() * (b - a))),
}));

type Solo = NonNullable<ClientPayload<'CREATE_ROOM'>['solo']>;
type Command = ClientPayload<'PLAYER_ACTION'>;

/** A client without a socket that keeps every message as the text that would go over the wire. */
class FakeConn {
  room = ''; pid = '';
  readonly log: { t: ServerMessageType; json: string }[] = [];
  readonly socket = { close: () => {} };
  send(t: ServerMessageType, p: unknown): void { this.log.push({ t, json: JSON.stringify(p) }); }
  sendSnapshot(json: string): void { this.log.push({ t: 'GAME_STATE', json }); }
  error(code: string, message: string): void { this.send('ERROR', { code, message }); }
  of<T extends ServerMessageType>(t: T): ServerPayloads[T][] { return this.log.filter((m) => m.t === t).map((m) => JSON.parse(m.json) as ServerPayloads[T]); }
  last<T extends ServerMessageType>(t: T): ServerPayloads[T] | undefined { return this.of(t).at(-1); }
}

/** A room on a clock the test turns by hand. */
class World {
  now = 1_000_000;
  readonly config: ServerConfig;
  readonly rooms: RoomManager;
  readonly room: Room;
  constructor(over: Partial<ServerConfig> = {}, map: (typeof MAP_IDS)[number] = 'living_room', isPublic = false) {
    this.config = { ...loadConfig({}), phaseMs: { COUNTDOWN: 200, PREPARATION: 2000, PLAYING: 30_000, RESULTS: 5000 }, reconnectGraceMs: 6000, emptyTtlMs: 3000, ...over };
    this.rooms = new RoomManager(this.config);
    this.room = this.rooms.create(isPublic, map)!;
    this.room.defer = (run) => run();
  }
  join(name = 'P'): { conn: FakeConn; seat: Seat } {
    const conn = new FakeConn();
    return { conn, seat: this.room.add(conn as unknown as Connection, name, 'orange') };
  }
  solo(o: Partial<Solo> = {}): { conn: FakeConn; seat: Seat } {
    const p = this.join();
    this.room.startSolo(p.seat, { role: 'random', players: 5, difficulty: 'normal', ...o });
    return p;
  }
  get bots(): Seat[] { return [...this.room.seats.values()].filter((s) => s.info.isBot); }
  ms(ms: number, each?: () => void): void { for (let i = 0; i < ms / (1000 / 30); i++) { this.now += 1000 / 30; vi.setSystemTime(this.now); each?.(); this.rooms.tick(this.now); } }
  until(phase: string, max = 60_000): void { for (let t = 0; this.room.phase !== phase; t += 100) { if (t > max) throw new Error(`still ${this.room.phase}`); this.ms(100); } }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: 1_000_000 });
  chance.next = seededRng(Number(process.env.BOTS_SEED ?? 1));
  vi.spyOn(Math, 'random').mockImplementation(() => chance.next());
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });
const act = (w: World, s: Seat, p: Command) => w.room.action(s.id, p);

describe('protocol', () => {
  const parse = (t: string, p: unknown) => parseClientMessage(JSON.stringify({ t, room: '', pid: '', seq: 0, p }));
  const create = (solo: unknown) => parse('CREATE_ROOM', { name: 'a', skin: 'orange', isPublic: false, map: 'cat_cafe', solo });
  it('accepts the new commands and refuses anything out of range', () => {
    for (const p of [{ kind: 'add_bot' }, { kind: 'remove_bot', id: 'x' }, { kind: 'set_difficulty', difficulty: 'hard' }, { kind: 'set_role', role: 'human' }]) expect(parse('PLAYER_ACTION', p)).not.toBeNull();
    for (const p of [{ kind: 'remove_bot' }, { kind: 'set_difficulty', difficulty: 'god' }, { kind: 'set_role', role: 'dog' }, { kind: 'remove_bot', id: 'x'.repeat(65) }]) expect(parse('PLAYER_ACTION', p)).toBeNull();
    expect(create(undefined)).not.toBeNull();
    expect(create({ role: 'cat', players: 9, difficulty: 'easy' })).not.toBeNull();
    for (const bad of [{ role: 'cat', players: 10, difficulty: 'easy' }, { role: 'cat', players: 2, difficulty: 'easy' }, { role: 'cat', players: 4.5, difficulty: 'easy' }, { role: 'cat', players: 5 }]) expect(create(bad)).toBeNull();
  });
});

describe('seats', () => {
  it('lets only the host add, remove and set computers, only in the lobby, up to nine seats', () => {
    const w = new World(), a = w.join('A'), b = w.join('B');
    act(w, b.seat, { kind: 'add_bot' });
    expect(b.conn.last('ERROR')?.code).toBe('NOT_HOST');
    act(w, b.seat, { kind: 'set_difficulty', difficulty: 'hard' });
    expect(a.conn.last('ROOM_STATE')?.room).toMatchObject({ botDifficulty: 'normal' });
    for (let i = 0; i < 7; i++) act(w, a.seat, { kind: 'add_bot' });
    expect(w.room.seats.size).toBe(ROOM.MAX_PLAYERS);
    act(w, a.seat, { kind: 'add_bot' });
    expect(a.conn.last('ERROR')?.code).toBe('ROOM_FULL');
    const { players } = b.conn.last('ROOM_STATE')!.room, bots = players.filter((p) => p.isBot);
    expect(bots).toHaveLength(7);
    expect(bots.every((p) => p.ready && p.connected && !p.isHost)).toBe(true);
    expect(new Set(players.map((p) => p.name)).size).toBe(9);

    act(w, a.seat, { kind: 'remove_bot', id: b.seat.id });
    expect(a.conn.last('ERROR')?.code).toBe('NOT_ALLOWED');
    act(w, a.seat, { kind: 'remove_bot', id: bots[0]!.id });
    act(w, a.seat, { kind: 'set_difficulty', difficulty: 'easy' });
    expect(b.conn.last('ROOM_STATE')?.room).toMatchObject({ botDifficulty: 'easy' });
    expect(w.bots.map((s) => s.id)).not.toContain(bots[0]!.id);

    w.room.setReady(b.seat.id, { ready: true });
    act(w, a.seat, { kind: 'start' });
    expect(w.room.phase).toBe('COUNTDOWN');
    act(w, a.seat, { kind: 'remove_bot', id: bots[1]!.id });
    act(w, a.seat, { kind: 'add_bot' });
    expect(a.conn.last('ERROR')?.code).toBe('GAME_IN_PROGRESS');
    expect(w.room.seats.size).toBe(8);
  });
  it('needs three seats and waits for people, never for computers', () => {
    const w = new World(), a = w.join('A');
    act(w, a.seat, { kind: 'add_bot' });
    act(w, a.seat, { kind: 'start' });
    expect(a.conn.last('ERROR')?.code).toBe('NOT_ENOUGH_PLAYERS');
    const b = w.join('B');
    act(w, a.seat, { kind: 'start' });
    expect(a.conn.last('ERROR')?.code).toBe('NOT_READY');
    w.room.setReady(b.seat.id, { ready: true });
    act(w, a.seat, { kind: 'start' });
    expect(w.room.phase).toBe('COUNTDOWN');
  });
  it('gives the seat of a computer to a person when the room is full', () => {
    const w = new World({}, 'living_room', true), a = w.join('A');
    for (let i = 0; i < 8; i++) act(w, a.seat, { kind: 'add_bot' });
    expect(w.room.joinable).toBe(true);
    for (let i = 0; i < 8; i++) { expect(w.rooms.findPublic()).toBe(w.room); w.join(`J${i}`); }
    expect([w.room.seats.size, w.bots.length, w.room.joinable]).toEqual([9, 0, false]);
  });
  it('never makes a computer host, and gives it no token to take its seat over with', () => {
    const w = new World(), a = w.join('A');
    act(w, a.seat, { kind: 'add_bot' });
    const b = w.join('B'), thief = new FakeConn();
    for (const token of ['', 'null', 'undefined', w.bots[0]!.id]) expect(w.room.resume(thief as unknown as Connection, token)).toBe(false);
    w.room.disconnect(a.conn as unknown as Connection, w.now);
    expect(b.seat.info.isHost).toBe(true);
    w.room.disconnect(b.conn as unknown as Connection, w.now);
    expect(w.bots.some((s) => s.info.isHost)).toBe(false);
  });
  it.each(['WAITING', 'PLAYING', 'RESULTS'])('closes when the last person is gone during %s', (phase) => {
    const w = new World(), a = phase === 'WAITING' ? w.join() : w.solo({ role: 'cat' });
    if (phase === 'WAITING') act(w, a.seat, { kind: 'add_bot' }); else w.until(phase);
    w.room.remove(a.seat.id, 'left', w.now);
    expect(w.room.seats.size).toBe(0);
    w.ms(9000);
    expect(w.rooms.rooms.size).toBe(0);
  });
  it('keeps the seat during the grace period, then closes, though computers are still playing', () => {
    const w = new World(), a = w.solo({ role: 'cat' });
    w.until('PLAYING');
    w.room.disconnect(a.conn as unknown as Connection, w.now);
    w.ms(5000);
    expect([w.room.phase, w.room.seats.size]).toEqual(['PLAYING', 5]);
    expect([...w.room.seats.values()].filter((s) => s.info.isHost).map((s) => s.id)).toEqual([a.seat.id]);
    w.ms(2000);
    expect(w.room.seats.size).toBe(0);
    w.ms(9000);
    expect(w.rooms.rooms.size).toBe(0);
  });
});

describe('roles', () => {
  it.each(['human', 'cat'] as const)('a lone player always gets the wanted role: %s', (role) => {
    for (let i = 0; i < 12; i++) {
      const w = new World(), a = w.solo({ role, players: 3 + (i % 7) });
      expect(w.room.seats.size).toBe(3 + (i % 7));
      expect(a.conn.last('GAME_STARTED')?.role).toBe(role);
      expect([...w.room.seats.values()].filter((s) => s.info.role === 'human')).toHaveLength(1);
    }
  });
  /** Who becomes the human over many starts, with one computer in the room. */
  const drawn = (wishes: Record<string, 'human' | 'cat' | 'random'>, bots = 1): string[] => {
    const humans = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const w = new World(), people = Object.entries(wishes).map(([name, role]) => ({ ...w.join(name), role }));
      for (let n = 0; n < bots; n++) act(w, people[0]!.seat, { kind: 'add_bot' });
      for (const p of people) { act(w, p.seat, { kind: 'set_role', role: p.role }); w.room.setReady(p.seat.id, { ready: true }); }
      act(w, people[0]!.seat, { kind: 'start' });
      const chosen = [...w.room.seats.values()].filter((s) => s.info.role === 'human');
      expect(chosen).toHaveLength(1);
      humans.add(chosen[0]!.info.isBot ? 'bot' : chosen[0]!.info.name);
    }
    return [...humans].sort();
  };
  it('goes to whoever asked for it, by lot when several did', () => {
    expect(drawn({ A: 'random', B: 'human', C: 'cat' })).toEqual(['B']);
    expect(drawn({ A: 'human', B: 'human', C: 'random' })).toEqual(['A', 'B']);
  });
  it('spares those who want to be a cat, unless everybody does', () => {
    expect(drawn({ A: 'random', B: 'cat', C: 'cat' })).toEqual(['A', 'bot']);
    expect(drawn({ A: 'cat', B: 'cat' })).toEqual(['bot']);
    expect(drawn({ A: 'cat', B: 'cat', C: 'cat' }, 0)).toEqual(['A', 'B', 'C']);
  });
  it('shows wishes in the lobby, hides them during the match and keeps them for the next', () => {
    const w = new World(), a = w.join('A'), b = w.join('B');
    act(w, a.seat, { kind: 'add_bot' });
    act(w, b.seat, { kind: 'set_role', role: 'human' });
    act(w, a.seat, { kind: 'set_role', role: 'cat' });
    const seen = (s: typeof a) => s.conn.last('ROOM_STATE')!.room.players.map((p) => p.wish).join();
    expect([seen(a), seen(b)]).toEqual(['cat,human,random', 'cat,human,random']);
    w.room.setReady(b.seat.id, { ready: true });
    act(w, a.seat, { kind: 'start' });
    expect([seen(a), seen(b)].map((s) => s.split(',').filter((x) => x !== 'random').length)).toEqual([1, 1]);
    act(w, b.seat, { kind: 'set_role', role: 'cat' });
    expect(b.conn.last('ERROR')?.code).toBe('GAME_IN_PROGRESS');
    w.room.toLobby();
    expect(seen(a)).toBe('cat,human,random');
  });
  it('is drawn among everybody when nobody chooses', () => {
    const roles = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const w = new World(), a = w.join('A');
      act(w, a.seat, { kind: 'add_bot' });
      const b = w.join('B');
      w.room.setReady(b.seat.id, { ready: true });
      act(w, a.seat, { kind: 'start' });
      const human = [...w.room.seats.values()].find((s) => s.info.role === 'human');
      roles.add(human?.info.isBot ? 'bot' : human?.info.name ?? '');
    }
    expect([...roles].sort()).toEqual(['A', 'B', 'bot']);
  });
});

describe('whole matches', () => {
  it.each(MAP_IDS)('computers on both sides play %s to the results and again', (map) => {
    const quiet = vi.spyOn(console, 'error');
    const w = new World({ phaseMs: { COUNTDOWN: 200, PREPARATION: 5000, PLAYING: 150_000, RESULTS: 5000 } }, map), a = w.solo({ role: 'cat', players: 6 });
    w.until('RESULTS', 200_000);
    const { results } = a.conn.last('GAME_ENDED')!, human = results.players.find((p) => p.role === 'human')!;
    const bots = new Set(w.bots.map((s) => s.id));
    expect(results.players).toHaveLength(6);
    expect(human.score).toBeGreaterThan(0);
    expect(results.players.filter((p) => p.role === 'cat' && bots.has(p.id) && p.mischief > 0).length).toBeGreaterThanOrEqual(3);
    // Labelled again now that the match is over.
    expect(a.conn.last('ROOM_STATE')?.room.players.filter((p) => p.isBot)).toHaveLength(5);
    act(w, a.seat, { kind: 'play_again' });
    expect(a.conn.last('ROOM_STATE')?.room.players.filter((p) => p.isBot && p.ready)).toHaveLength(5);
    act(w, a.seat, { kind: 'start' });
    w.until('PLAYING');
    expect(a.conn.of('GAME_STARTED').map((s) => s.role)).toEqual(['cat', 'cat']);
    expect(quiet).not.toHaveBeenCalled();
  }, 60_000);
});

describe('pause', () => {
  it('freezes computers while the human is away, and they go on afterwards', () => {
    const quiet = vi.spyOn(console, 'error');
    const w = new World({ phaseMs: { COUNTDOWN: 200, PREPARATION: 2000, PLAYING: 90_000, RESULTS: 5000 }, reconnectGraceMs: 40_000 }), a = w.solo({ role: 'human' });
    w.until('PLAYING'); w.ms(10_000);
    const match = w.room.match!;
    w.room.disconnect(a.conn as unknown as Connection, w.now);
    w.ms(200);
    const at = () => JSON.stringify(match.cats().map((c) => [c.move, c.action, c.score])), before = at();
    const requests = vi.spyOn(match, 'handle');
    w.ms(25_000);
    expect(match.paused).toBe(true);
    expect(at()).toBe(before);
    expect(requests).not.toHaveBeenCalled();

    const back = new FakeConn();
    expect(w.room.resume(back as unknown as Connection, a.seat.token!)).toBe(true);
    let seq = 0;
    const input = () => match.handle(a.seat.id, { t: 'PLAYER_INPUT', room: '', pid: '', seq: 0, p: { inputs: [{ seq: seq++, mx: 0, mz: 0, yaw: 0, sprint: false, jump: false, crouch: false }] } });
    w.ms(2500, input);
    expect(at()).toBe(before);
    w.ms(1000, input);
    expect(match.paused).toBe(false);
    // A cat may rest for half a minute, so each one gets time to set off again.
    const was = JSON.parse(before) as [{ x: number; z: number }][], moved = new Set<number>();
    for (let i = 0; i < 90 && moved.size < 3; i++) {
      w.ms(500, input);
      match.cats().forEach((c, n) => { if (Math.hypot(c.move.x - was[n]![0].x, c.move.z - was[n]![0].z) > 0.3) moved.add(n); });
    }
    expect(moved.size).toBeGreaterThanOrEqual(3);
    expect(quiet).not.toHaveBeenCalled();
  }, 30_000);
});

describe('secrets', () => {
  /** Everything one seat receives, up to the results. */
  function record(role: 'cat' | 'human') {
    const w = new World({ phaseMs: { COUNTDOWN: 200, PREPARATION: 2000, PLAYING: 60_000, RESULTS: 5000 } });
    const a = w.solo({ role, players: 7 });
    w.until('RESULTS', 80_000);
    return { w, a };
  }
  it('sends a real human nothing that ties a cat to a seat, or marks a computer, before the results', () => {
    const { w, a } = record('human');
    const end = a.conn.log.findIndex((m) => m.t === 'GAME_ENDED'), sent = a.conn.log.slice(0, end);
    expect(sent.length).toBeGreaterThan(900);
    const cats = [...w.room.seats.keys()].filter((id) => id !== a.seat.id);
    for (const { t, json } of sent) {
      expect(json).not.toContain('allies');
      if (t === 'SCORE_UPDATED' && !json.includes(a.seat.id)) { expect(JSON.parse(json)).toMatchObject({ delta: 0, reason: '' }); continue; }
      if (t !== 'ROOM_STATE' && t !== 'PLAYER_JOINED') expect(cats.some((id) => json.includes(id))).toBe(false);
      if (t === 'ROOM_STATE') { const { room } = JSON.parse(json) as ServerPayloads['ROOM_STATE']; if (room.phase !== 'WAITING') expect(room.players.some((p) => p.isBot)).toBe(false); }
      if (t === 'GAME_STATE') for (const e of (JSON.parse(json) as { ents: PackedEntity[] }).ents) expect(e).toHaveLength(9);
    }
  }, 30_000);

  type Event = { k: 'msg'; t: ServerMessageType; json: string } | { k: 'snap'; ents: string; self: string } | { k: 'tick'; now: number };
  /** Lets a match run with a seeded computer human whose every input and output is written down. */
  function watchHuman(): { events: Event[]; out: string[] } {
    const events: Event[] = [], out: string[] = [];
    const w = new World({ phaseMs: { COUNTDOWN: 200, PREPARATION: 2000, PLAYING: 60_000, RESULTS: 5000 } });
    w.solo({ role: 'cat', players: 7 });
    const seat = w.bots.find((s) => s.info.role === 'human')!, link = (seat.bot as unknown as { link: { request(m: GameRequest): void } }).link;
    const player = new BotPlayer({ maps: MAPS, human: { skill: 0.5, style: 'think' }, cat: { skill: 0.5, style: 'play' }, rng: seededRng(11), send: (t, p) => { out.push(JSON.stringify([t, p])); link.request({ t, room: '', pid: '', seq: 0, p } as unknown as GameRequest); } });
    const spy = {
      receive: (t: ServerMessageType, p: never) => { events.push({ k: 'msg', t, json: JSON.stringify(p) }); player.receive(t, p); },
      snapshot: (ents: readonly PackedEntity[], self: SelfState) => { events.push({ k: 'snap', ents: JSON.stringify(ents), self: JSON.stringify(self) }); player.snapshot(ents, self); },
      tick: (now: number) => { events.push({ k: 'tick', now }); player.tick(now); }, stop: () => {},
    };
    seat.bot = spy as unknown as BotSeat;
    w.room.sendFull(seat);
    w.until('RESULTS', 80_000);
    return { events, out };
  }
  it('a computer human decides from its own messages alone: replayed without a match, it does exactly the same', () => {
    const { events, out } = watchHuman();
    expect(out.filter((l) => l.includes('CATCH_ATTEMPT')).length).toBeGreaterThan(0);
    const replay: string[] = [];
    const twin = new BotPlayer({ maps: MAPS, human: { skill: 0.5, style: 'think' }, cat: { skill: 0.5, style: 'play' }, rng: seededRng(11), send: (t, p) => { replay.push(JSON.stringify([t, p])); } });
    for (const e of events) {
      if (e.k === 'tick') twin.tick(e.now);
      else if (e.k === 'snap') twin.snapshot(JSON.parse(e.ents) as PackedEntity[], JSON.parse(e.self) as SelfState);
      else twin.receive(e.t, JSON.parse(e.json) as never);
    }
    expect(replay).toEqual(out);
    // ... and those messages name no cat player's entity.
    const until = events.findIndex((e) => e.k === 'msg' && e.t === 'GAME_ENDED');
    for (const e of events.slice(0, until)) if (e.k === 'msg') {
      expect(e.json).not.toContain('allies');
      if (e.t === 'ROOM_STATE') expect(e.json).not.toContain('"isBot":true');
    }
  }, 30_000);
  it('the brains cannot reach the room or the match', () => {
    const dir = new URL('../../server/src/bots/', import.meta.url);
    for (const f of readdirSync(dir)) {
      const imports = [...readFileSync(new URL(f, dir), 'utf8').matchAll(/^import (type )?.*? from '(.+)';$/gm)].filter((m) => !m[1]).map((m) => m[2]!);
      expect(imports.filter((i) => /game\/(match|player|snapshot|objects|visibility)|rooms\/|client\/|tests\//.test(i)), f).toEqual([]);
    }
  });
  it('moving computers copy the input jitter of real players', () => {
    const sent: number[] = [];
    let jitter = 0.25;
    const seat = new BotSeat({ name: 't', maps: MAPS, difficulty: 'normal', request: (m) => { if (m.t === 'PLAYER_INPUT') sent.push(m.p.inputs.length); }, mimic: () => {}, resync: () => {}, abandon: () => {}, jitter: () => jitter, defer: (r) => r() });
    const input = (seat as unknown as { input(i: unknown[]): void }).input.bind(seat), walk = { seq: 0, mx: 1, mz: 0, yaw: 0, sprint: false, jump: false, crouch: false };
    for (let i = 0; i < 4000; i++) input([walk]);
    const total = sent.reduce((a, b) => a + b, 0), late = sent.filter((n) => n === 2).length;
    expect(total).toBeGreaterThanOrEqual(3999);
    expect(late / 4000).toBeGreaterThan(0.15);
    jitter = 0; sent.length = 0;
    for (let i = 0; i < 100; i++) input([walk]);
    expect(sent.slice(1).every((n) => n === 1)).toBe(true);
  });
});

describe('broken computers', () => {
  it.each(['cat', 'human'] as const)('a failing %s neither stops the match nor blocks its seat', (role) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const w = new World(), a = w.solo({ role: role === 'cat' ? 'human' : 'cat' });
    w.until('PLAYING');
    const seat = w.bots.find((s) => s.info.role === role)!, inner = seat.bot as unknown as { create(): BotPlayer; player: BotPlayer };
    const boom = () => { throw new Error('boom'); };
    inner.player.tick = boom;
    w.ms(500);
    expect(log).toHaveBeenCalledTimes(1);
    const again = vi.spyOn(w.room.match!, 'handle');
    w.ms(500);
    expect(again.mock.calls.filter(([id]) => id === seat.id).length, 'plays on with a fresh mind').toBeGreaterThan(5);

    const make = inner.create.bind(inner);
    inner.create = () => { const p = make(); p.tick = boom; return p; };
    inner.player.tick = boom;
    w.ms(1000);
    expect(log).toHaveBeenCalledTimes(3);
    const body = w.room.match!.players.get(seat.id)!, from = { ...body.move };
    w.ms(9000);
    expect(log).toHaveBeenCalledTimes(3);
    if (role === 'cat') expect(Math.hypot(body.move.x - from.x, body.move.z - from.z) + (body.action === 'none' ? 0 : 1)).toBeGreaterThan(0);
    expect(w.room.phase).toBe('PLAYING');
    w.until('RESULTS');
    expect(a.conn.last('GAME_ENDED')?.results.players).toHaveLength(5);
    act(w, a.seat, { kind: 'play_again' });
    act(w, a.seat, { kind: 'start' });
    w.until('PLAYING');
    expect(w.room.phase).toBe('PLAYING');
  }, 30_000);
});

describe('surroundings', () => {
  it('computers know from the start what is already broken', () => {
    const player = new BotPlayer({ maps: MAPS, human: { skill: 0.5, style: 'think' }, cat: { skill: 0.5, style: 'play' }, rng: seededRng(1), send: () => {} });
    player.receive('GAME_STARTED', { role: 'cat', map: 'living_room', entityId: 1, objects: { cookies: 'disturbed' }, allies: { a: 1 } });
    const { view } = (player as unknown as { brain: { view: { objects: Map<string, string> } } }).brain;
    expect(view.objects.get('cookies')).toBe('disturbed');
  });
  it('poses fit the place and cats spread out', () => {
    // How often cats eat varies widely from match to match (0-54 samples in 40 runs), so several are added up.
    let eating = 0, atFood = 0, crowded = 0, samples = 0;
    const food = [...MAPS.living_room.pois.filter((p) => p.kind === 'food').map((p) => p.pos), ...MAPS.living_room.interactables.filter((o) => o.skill === 'steal_food').map((o) => o.pos)];
    for (let round = 0; round < 6; round++) {
      vi.setSystemTime(1_000_000);
      const w = new World({ phaseMs: { COUNTDOWN: 200, PREPARATION: 60_000, PLAYING: 1000, RESULTS: 1000 } }), a = w.solo({ role: 'cat', players: 9, difficulty: 'hard' });
      w.until('PREPARATION'); w.ms(8000);
      for (let i = 0; i < 45; i++) {
        w.ms(1000);
        const cats = w.room.match!.cats().filter((c) => c.playerId !== a.seat.id && !c.hidden);
        for (const c of cats) {
          samples++;
          if (cats.some((o) => o !== c && Math.hypot(o.move.x - c.move.x, o.move.z - c.move.z) < 0.5)) crowded++;
          if (c.pose !== 'mimic' || c.action !== 'eat') continue;
          eating++;
          if (food.some((f) => Math.hypot(f.x - c.move.x, f.z - c.move.z) < 1.5)) atFood++;
        }
      }
    }
    expect(eating).toBeGreaterThan(5);
    expect(atFood / eating).toBeGreaterThan(0.95);
    expect(crowded / samples).toBeLessThan(0.12);
  }, 30_000);
});

it('goes from the countdown straight into the hunt by default', () => {
  const { phaseMs } = loadConfig({});
  const w = new World({ phaseMs: { ...phaseMs, PLAYING: 4000 } }), a = w.solo({ role: 'human' }), phases: string[] = [];
  w.ms(phaseMs.COUNTDOWN + 3000, () => { if (phases.at(-1) !== w.room.phase) phases.push(w.room.phase); });
  expect(phases).toEqual(['COUNTDOWN', 'PLAYING']);
  expect((JSON.parse(a.conn.log.filter((m) => m.t === 'GAME_STATE').at(-1)!.json) as { ents: unknown[] }).ents.length).toBeGreaterThan(10);
});
