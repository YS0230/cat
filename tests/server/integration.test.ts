import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import { BODY } from '@shared/constants/index.ts';
import { startServer, type GameServer } from '../../server/src/app.ts';
import { loadConfig, type ServerConfig } from '../../server/src/config.ts';
import { TestClient, lobby, startMatch } from './client.ts';
import { fixtureMap } from './fixture.ts';

const map = fixtureMap();
const config = (over: Partial<ServerConfig> = {}): ServerConfig => ({
  ...loadConfig({}), maps: { living_room: map, cat_cafe: { ...map, id: 'cat_cafe' }, pet_store: { ...map, id: 'pet_store' } },
  phaseMs: { COUNTDOWN: 200, PREPARATION: 400, PLAYING: 2500, RESULTS: 3000 }, reconnectGraceMs: 1200, emptyTtlMs: 300, ...over,
});
let server: GameServer;
let opened: TestClient[] = [];
const boot = async (over?: Partial<ServerConfig>) => { server = await startServer(config(over), 0, '127.0.0.1'); };
const track = <T extends TestClient[]>(c: T): T => { opened.push(...c); return c; };
const walk = () => { const a = Math.random() * 7; return { mx: Math.sin(a), mz: Math.cos(a) }; };

beforeEach(() => { opened = []; });
afterEach(async () => { for (const c of opened) c.drop(); await server.close(); });

describe('full match over WebSocket', () => {
  it.each([3, 9])('%i players from lobby to results and back', async (n) => {
    await boot();
    const clients = track(await lobby(server.port, n));
    const { human, cats } = await startMatch(clients);
    expect(cats).toHaveLength(n - 1);
    expect(human.last('GAME_STARTED')?.allies).toBeUndefined();
    expect(Object.keys(cats[0]?.last('GAME_STARTED')?.allies ?? {})).toHaveLength(n - 1);

    for (const c of clients) c.run(walk);
    await human.until('PLAYING', () => human.phase === 'PLAYING');
    // Everyone sees the same bodies at the same place.
    await new Promise((r) => setTimeout(r, 500));
    const snap = human.last('GAME_STATE');
    expect(snap?.ents.filter((e) => e[1] === 1).length).toBeGreaterThanOrEqual(n - 1);
    const same = cats[0]?.of('GAME_STATE').find((s) => s.n === snap?.n);
    expect(same?.ents.map((e) => e.slice(0, 6))).toEqual(snap?.ents.map((e) => e.slice(0, 6)));

    cats[0]?.send('TRANSFORM', {});
    human.send('CATCH_ATTEMPT', { yaw: 0 });
    await human.until('swing', () => human.of('WORLD_EVENT').some((e) => e.e === 'catch_swing'));
    await Promise.all(clients.map((c) => c.until('results', () => c.of('GAME_ENDED').length > 0)));
    const results = human.last('GAME_ENDED')?.results;
    expect(results?.players).toHaveLength(n);
    expect(clients.map((c) => c.id)).toContain(results?.mvpId);

    clients[1]?.send('PLAYER_ACTION', { kind: 'play_again' });
    await clients[1]?.until('refused', () => clients[1]?.last('ERROR')?.code === 'NOT_HOST');
    clients[0]?.send('PLAYER_ACTION', { kind: 'play_again' });
    await human.until('lobby', () => human.phase === 'WAITING');
    expect(human.last('ROOM_STATE')?.room.players.every((p) => p.role === null && p.score === 0 && !p.ready)).toBe(true);
    for (const c of clients.slice(1)) c.send('READY', { ready: true });
    await human.until('ready', () => human.last('ROOM_STATE')?.room.players.filter((p) => p.ready).length === n - 1);
    clients[0]?.send('PLAYER_ACTION', { kind: 'start' });
    await human.until('second match', () => human.of('GAME_STARTED').length === 2);
  });
});

describe('lobby', () => {
  it('enforces start conditions, capacity and host rights', async () => {
    await boot();
    const [host, second] = track(await lobby(server.port, 2)) as [TestClient, TestClient];
    host.send('PLAYER_ACTION', { kind: 'start' });
    await host.until('too few', () => host.last('ERROR')?.code === 'NOT_ENOUGH_PLAYERS');
    const third = await TestClient.open(server.port); track([third]);
    third.send('JOIN_ROOM', { code: host.code.toLowerCase(), name: 'x', skin: 'cow' });
    await third.until('in', () => third.id !== '');
    host.send('PLAYER_ACTION', { kind: 'start' });
    await host.until('not ready', () => host.last('ERROR')?.code === 'NOT_READY');
    second.send('PLAYER_ACTION', { kind: 'set_map', map: 'pet_store' });
    await second.until('not host', () => second.last('ERROR')?.code === 'NOT_HOST');
    host.send('PLAYER_ACTION', { kind: 'set_map', map: 'cat_cafe' });
    host.send('PLAYER_ACTION', { kind: 'set_skin', skin: 'persian' });
    await second.until('lobby change', () => second.last('ROOM_STATE')?.room.map === 'cat_cafe' && second.last('ROOM_STATE')?.room.players[0]?.skin === 'persian');
    host.send('LEAVE_ROOM', {});
    await second.until('new host', () => second.last('ROOM_STATE')?.room.players.find((p) => p.id === second.id)?.isHost === true);

    for (let i = 0; i < 7; i++) { const c = await TestClient.open(server.port); track([c]); c.send('JOIN_ROOM', { code: second.code, name: 'y', skin: 'cow' }); await c.until('in', () => c.id !== ''); }
    const tenth = await TestClient.open(server.port); track([tenth]);
    tenth.send('JOIN_ROOM', { code: second.code, name: 'z', skin: 'cow' });
    await tenth.until('full', () => tenth.last('ERROR')?.code === 'ROOM_FULL');
    tenth.send('JOIN_ROOM', { code: 'NOPE2', name: 'z', skin: 'cow' });
    await tenth.until('unknown', () => tenth.last('ERROR')?.code === 'ROOM_NOT_FOUND');
  });
  it('quick match fills public rooms, and empty rooms disappear', async () => {
    await boot();
    const quick = async () => { const c = await TestClient.open(server.port); track([c]); c.send('JOIN_ROOM', { code: '', name: 'q', skin: 'cow', quick: true }); await c.until('in', () => c.id !== ''); return c; };
    const a = await quick(), b = await quick();
    expect(b.code).toBe(a.code);
    expect(server.rooms.rooms.size).toBe(1);
    a.send('LEAVE_ROOM', {}); b.send('LEAVE_ROOM', {});
    await a.until('left', () => server.rooms.rooms.get(a.code)?.seats.size === 0);
    server.rooms.sweep(Date.now() + 1000);
    expect(server.rooms.rooms.size).toBe(0);
  });
});

describe('reconnect', () => {
  it('resumes the same seat, role and score, without duplicates', async () => {
    await boot({ phaseMs: { COUNTDOWN: 100, PREPARATION: 100, PLAYING: 6000, RESULTS: 1000 }, reconnectGraceMs: 4000 });
    const clients = track(await lobby(server.port, 3));
    const { human, cats } = await startMatch(clients);
    const cat = cats[0] as TestClient, other = cats[1] as TestClient;
    await cat.until('PLAYING', () => cat.phase === 'PLAYING');
    const seat = server.rooms.get(cat.code)?.match?.players.get(cat.id);
    if (!seat) throw new Error('no seat');
    seat.score = 230;
    const before = human.log.length;
    cat.drop();
    await other.until('told', () => other.of('PLAYER_LEFT').some((p) => p.id === cat.id && p.reason === 'disconnected'));

    const back = await TestClient.open(server.port); track([back]);
    back.send('JOIN_ROOM', { code: cat.code, name: 'other name', skin: 'cow', token: cat.token });
    await back.until('resumed', () => back.of('GAME_STATE').length > 2);
    expect(back.id).toBe(cat.id);
    expect(back.last('GAME_STARTED')).toMatchObject({ role: 'cat', entityId: seat.id });
    expect(back.last('GAME_STATE')?.self.score).toBe(230);
    expect(back.last('ROOM_STATE')?.room.players).toHaveLength(3);
    // The hunter must not notice any of this.
    const heard = human.log.slice(before);
    expect(heard.filter((m) => m.t === 'PLAYER_LEFT' || m.t === 'PLAYER_JOINED' || (m.t === 'ROOM_STATE' && m.p.room.players.some((p) => !p.connected)))).toEqual([]);

    // A second window takes over.
    const again = await TestClient.open(server.port); track([again]);
    again.send('JOIN_ROOM', { code: cat.code, name: 'n', skin: 'cow', token: cat.token });
    await back.until('replaced', () => back.closeCode === 4001);
    await again.until('resumed', () => again.of('GAME_STATE').length > 2);
    expect(server.rooms.get(cat.code)?.seats.size).toBe(3);
    expect(seat.connected).toBe(true);
    again.run(() => ({ mx: 1 }));
    await again.until('controls work', () => (again.last('GAME_STATE')?.self.ack ?? 0) > 5);

    const thief = await TestClient.open(server.port); track([thief]);
    thief.send('JOIN_ROOM', { code: cat.code, name: 'n', skin: 'cow', token: 'guess' });
    await thief.until('expired', () => thief.last('ERROR')?.code === 'SESSION_EXPIRED');
  });
  it('gives the seat up after the grace period', async () => {
    await boot({ reconnectGraceMs: 300 });
    const clients = track(await lobby(server.port, 3));
    clients[0]?.drop();
    const [, b] = clients as [TestClient, TestClient];
    await b.until('timeout', () => b.of('PLAYER_LEFT').some((p) => p.reason === 'timeout'));
    expect(b.last('ROOM_STATE')?.room.players).toHaveLength(2);
    expect(b.last('ROOM_STATE')?.room.players.some((p) => p.isHost && p.connected)).toBe(true);
  });
});

describe('leaving mid-game', () => {
  it('goes on without one cat, and ends when no cats remain', async () => {
    await boot({ phaseMs: { COUNTDOWN: 50, PREPARATION: 50, PLAYING: 20_000, RESULTS: 5000 } });
    const { human, cats } = await startMatch(track(await lobby(server.port, 3)));
    await human.until('PLAYING', () => human.phase === 'PLAYING');
    cats[0]?.send('LEAVE_ROOM', {});
    await human.until('left', () => human.of('PLAYER_LEFT').length === 1);
    await new Promise((r) => setTimeout(r, 200));
    expect(human.phase).toBe('PLAYING');
    cats[1]?.send('LEAVE_ROOM', {});
    await human.until('ended', () => human.phase === 'RESULTS');
    expect(human.last('GAME_ENDED')?.results.players).toHaveLength(3);
  });
  it('ends when the human is gone for good', async () => {
    await boot({ phaseMs: { COUNTDOWN: 50, PREPARATION: 50, PLAYING: 20_000, RESULTS: 5000 }, reconnectGraceMs: 300 });
    const { human, cats } = await startMatch(track(await lobby(server.port, 3)));
    const cat = cats[0] as TestClient;
    await cat.until('PLAYING', () => cat.phase === 'PLAYING');
    human.drop();
    await cat.until('ended', () => cat.phase === 'RESULTS');
    expect(cat.of('GAME_ENDED')).toHaveLength(1);
  });
});

describe('human drops out', () => {
  const long = { phaseMs: { COUNTDOWN: 50, PREPARATION: 50, PLAYING: 20_000, RESULTS: 5000 } };
  it('pauses clock and scoring, says so, and goes on after the return', async () => {
    await boot({ ...long, reconnectGraceMs: 8000 });
    const { human, cats } = await startMatch(track(await lobby(server.port, 3)));
    const cat = cats[0] as TestClient, room = server.rooms.get(cat.code);
    await cat.until('PLAYING', () => cat.phase === 'PLAYING');
    human.drop();
    await cat.until('paused', () => cat.last('ROOM_STATE')?.room.pause?.state === 'away');
    const { pause, phaseEndsAt } = cat.last('ROOM_STATE')!.room;
    expect(phaseEndsAt).toBe(0);
    expect(pause!.leftMs).toBeGreaterThan(15_000);
    cat.send('USE_SKILL', { skill: 'meow' });
    await cat.until('refused', () => cat.last('ERROR')?.message.includes('暫停') === true);
    await new Promise((r) => setTimeout(r, 1000));
    const back = await TestClient.open(server.port); track([back]);
    back.send('JOIN_ROOM', { code: human.code, name: 'h', skin: 'cow', token: human.token });
    await back.until('resumed', () => back.of('GAME_STATE').length > 2);
    // Connected but still loading the map: the others keep waiting.
    await new Promise((r) => setTimeout(r, 200));
    expect(cat.last('ROOM_STATE')?.room.pause?.state).toBe('away');
    back.run(() => ({}));
    await cat.until('countdown', () => cat.last('ROOM_STATE')?.room.pause?.state === 'back');
    expect(back.last('ROOM_STATE')?.room.pause?.state).toBe('back');
    await cat.until('playing again', () => cat.last('ROOM_STATE')?.room.pause === undefined);
    const left = (cat.last('ROOM_STATE')?.room.phaseEndsAt ?? 0) - Date.now();
    expect(Math.abs(left - pause!.leftMs)).toBeLessThan(150);
    expect(room?.match?.paused).toBe(false);
    await back.until('in control', () => back.last('GAME_STATE')?.self.locked === false);
  });
  it('counts all absences together against one grace period', async () => {
    await boot({ ...long, reconnectGraceMs: 900 });
    const { human, cats } = await startMatch(track(await lobby(server.port, 3)));
    const cat = cats[0] as TestClient;
    await cat.until('PLAYING', () => cat.phase === 'PLAYING');
    const rejoin = async () => {
      const b = await TestClient.open(server.port); track([b]);
      b.send('JOIN_ROOM', { code: human.code, name: 'h', skin: 'cow', token: human.token });
      await b.until('in', () => b.id !== '');
      return b;
    };
    human.drop();
    await cat.until('paused', () => cat.last('ROOM_STATE')?.room.pause !== undefined);
    await new Promise((r) => setTimeout(r, 600));
    const b = await rejoin();
    b.run(() => ({}));
    await cat.until('back', () => cat.last('ROOM_STATE')?.room.pause?.state === 'back');
    b.drop();
    const t0 = Date.now();
    await cat.until('given up', () => cat.phase === 'RESULTS');
    expect(Date.now() - t0).toBeLessThan(600);
  });
});

describe('robustness', () => {
  it('isolates rooms, even when one of them crashes', async () => {
    await boot({ phaseMs: { COUNTDOWN: 50, PREPARATION: 50, PLAYING: 20_000, RESULTS: 5000 } });
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    const a = await startMatch(track(await lobby(server.port, 3))), b = await startMatch(track(await lobby(server.port, 3)));
    await a.human.until('PLAYING', () => a.human.phase === 'PLAYING' && b.human.phase === 'PLAYING');
    const idsA = new Set([a.human, ...a.cats].map((c) => c.id));
    for (const c of [b.human, ...b.cats]) for (const m of c.log) {
      expect(m.room === '' || m.room === b.human.code).toBe(true);
      if (m.t === 'ROOM_STATE') expect(m.p.room.players.some((p) => idsA.has(p.id))).toBe(false);
    }
    const broken = server.rooms.get(a.human.code)?.match;
    if (!broken) throw new Error('no match');
    broken.tick = () => { throw new Error('boom'); };
    await a.human.until('back in lobby', () => a.human.phase === 'WAITING');
    const n = b.human.of('GAME_STATE').length;
    await b.human.until('still running', () => b.human.of('GAME_STATE').length > n + 5);
    quiet.mockRestore();
  });
  it('shrugs off cheating clients', async () => {
    await boot({ phaseMs: { COUNTDOWN: 50, PREPARATION: 50, PLAYING: 20_000, RESULTS: 5000 } });
    const { human, cats } = await startMatch(track(await lobby(server.port, 3)));
    const cat = cats[0] as TestClient, honest = cats[1] as TestClient;
    await cat.until('PLAYING', () => cat.phase === 'PLAYING');

    // Speed: 8 inputs per packet, and teleport fields that the schema strips.
    cat.run(() => ({ mx: 1, sprint: true, x: 99, speedMul: 9 }) as object, 8);
    const from = cat.last('GAME_STATE');
    const t0 = Date.now();
    await new Promise((r) => setTimeout(r, 1000));
    const to = cat.last('GAME_STATE');
    cat.stop();
    const moved = Math.hypot((to?.self.move.x ?? 0) - (from?.self.move.x ?? 0), (to?.self.move.z ?? 0) - (from?.self.move.z ?? 0));
    expect(moved).toBeLessThan(BODY.cat.sprint * ((Date.now() - t0) / 1000 + 0.3));

    // Acting as someone else: ids in the envelope are ignored.
    cat.ws.send(JSON.stringify({ t: 'CATCH_ATTEMPT', room: human.code, pid: human.id, seq: 1e6, p: { yaw: 0 } }));
    await cat.until('refused', () => cat.of('ERROR').some((e) => e.message === '只有人類可以抓貓'));
    // Replay of an old sequence number.
    const errors = cat.of('ERROR').length;
    cat.ws.send(JSON.stringify({ t: 'CATCH_ATTEMPT', room: '', pid: '', seq: 5, p: { yaw: 0 } }));
    await new Promise((r) => setTimeout(r, 100));
    expect(cat.of('ERROR').length).toBe(errors);

    // Garbage, floods and oversized messages end the connection but not the game.
    honest.ws.send('{"t":');
    await honest.until('bad message', () => honest.last('ERROR')?.code === 'BAD_MESSAGE');
    for (let i = 0; i < 2000; i++) cat.ws.send('garbage');
    await cat.until('kicked', () => cat.closeCode !== 0);
    honest.ws.send('x'.repeat(5000));
    await honest.until('kicked', () => honest.closeCode !== 0);
    const n = human.of('GAME_STATE').length;
    await human.until('running', () => human.of('GAME_STATE').length > n + 5);
  });
  it('skips snapshots for a slow client', async () => {
    await boot({ phaseMs: { COUNTDOWN: 50, PREPARATION: 50, PLAYING: 20_000, RESULTS: 5000 } });
    const { cats } = await startMatch(track(await lobby(server.port, 3)));
    const cat = cats[0] as TestClient;
    const conn = server.rooms.get(cat.code)?.seats.get(cat.id)?.conn;
    if (!conn) throw new Error('no conn');
    Object.defineProperty(conn.socket, 'bufferedAmount', { configurable: true, get: () => 100_000 });
    const n = cat.of('GAME_STATE').length;
    await cat.until('dropping', () => conn.droppedSnapshots > 5);
    expect(cat.of('GAME_STATE').length).toBeLessThanOrEqual(n + 2);
  });
  it('shuts down cleanly and tells the players', async () => {
    await boot();
    const [host] = track(await lobby(server.port, 3)) as [TestClient];
    await server.close();
    await host.until('closed', () => host.closeCode === 1012);
    expect(host.last('ERROR')?.code).toBe('SERVER_SHUTDOWN');
    expect(new WebSocket(`ws://127.0.0.1:${server.port}/ws`).on('error', () => {})).toBeDefined();
  });
});
