import { afterEach, describe, expect, it } from 'vitest';
import { BODY } from '@shared/constants/index.ts';
import { startServer, type GameServer } from '../../server/src/app.ts';
import { loadConfig } from '../../server/src/config.ts';
import { RateLimiter, Strikes } from '../../server/src/network/rateLimiter.ts';
import { TestClient, lobby, startMatch } from './client.ts';
import { fixtureMap } from './fixture.ts';

const map = fixtureMap(), wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
let server: GameServer, opened: TestClient[] = [];
const boot = async () => {
  server = await startServer({
    ...loadConfig({}), maps: { living_room: map, cat_cafe: { ...map, id: 'cat_cafe' }, pet_store: { ...map, id: 'pet_store' } },
    phaseMs: { COUNTDOWN: 50, PREPARATION: 50, PLAYING: 30_000, RESULTS: 3000 },
  }, 0, '127.0.0.1');
};
const playing = async (): Promise<TestClient> => {
  await boot();
  opened = await lobby(server.port, 3);
  const { cats } = await startMatch(opened), cat = cats[0]!;
  await cat.until('PLAYING', () => cat.phase === 'PLAYING');
  return cat;
};
let seq = 1;
/** What a link that froze for `n` ticks delivers when it thaws. */
const thaw = (c: TestClient, n: number, mx = 0) => { for (let i = 0; i < n; i++) c.send('PLAYER_INPUT', { inputs: [{ seq: seq++, mx, mz: 0, yaw: 0, sprint: true, jump: false, crouch: false }] }); };
afterEach(async () => { for (const c of opened) c.drop(); opened = []; await server?.close(); });

describe('strikes', () => {
  it('wear off, and add up when they come fast', () => {
    const t = performance.now() + 1000, slow = new Strikes(10, 2), fast = new Strikes(10, 2);
    for (let i = 0; i < 100; i++) expect(slow.add(5, t + i * 3000)).toBe(true);
    expect([0, 1, 2].map((i) => fast.add(5, t + i * 100))).toEqual([true, true, false]);
  });
  it('an honest client that keeps freezing never uses up its allowance for late inputs', () => {
    const t0 = performance.now() + 1000, all = new RateLimiter(80), late = new RateLimiter(40, 600);
    let t = t0;
    for (const s of [2, 4, 6, 19, 5, 19, 5, 5, 10, 19, 19, 3]) {
      t += s * 1000;
      for (let i = 0; i < s * 30; i++) if (!all.allow(t)) expect(late.allow(t)).toBe(true);
      t += 1000;
    }
  });
});

describe('a freezing link', () => {
  it('delivers its inputs at once without a warning, a disconnect or extra distance', async () => {
    const cat = await playing();
    const from = cat.last('GAME_STATE')!.self.move, t0 = Date.now();
    // 19 s of inputs, just before the heartbeat would end the connection.
    for (let i = 0; i < 3; i++) { thaw(cat, 190, 1); await wait(250); }
    const to = cat.last('GAME_STATE')!.self.move, seconds = (Date.now() - t0) / 1000;
    expect(cat.closeCode).toBe(0);
    expect(cat.of('ERROR')).toEqual([]);
    const moved = Math.hypot(to.x - from.x, to.z - from.z);
    expect(moved).toBeGreaterThan(0.2);
    expect(moved).toBeLessThan(BODY.cat.sprint * (seconds + 0.3));
  });
  it('still gets the key press that came with the late inputs through', async () => {
    const cat = await playing();
    thaw(cat, 150);
    cat.send('USE_SKILL', { skill: 'dash' });
    await cat.until('dash', () => (cat.last('GAME_STATE')?.self.cooldowns.dash ?? 0) > 0);
    expect(cat.of('ERROR')).toEqual([]);
  });
});

describe('abuse', () => {
  it('a flood of inputs is disconnected', async () => {
    const cat = await playing();
    for (let i = 0; i < 100 && !cat.closeCode; i++) { thaw(cat, 40, 1); await wait(20); }
    await cat.until('closed', () => cat.closeCode === 1008);
    expect(cat.last('ERROR')?.code).toBe('RATE_LIMITED');
  });
  it.each([['garbage', '{"t":'], ['malformed inputs', '{"t":"PLAYER_INPUT","room":"","pid":"","seq":1,"p":{}}'], ['binary', Buffer.from([0, 255])]])('a stream of %s is disconnected', async (_n, junk) => {
    await boot();
    const c = await TestClient.open(server.port); opened = [c];
    for (let i = 0; i < 60; i++) c.ws.send(junk);
    await c.until('closed', () => c.closeCode === 1008);
  });
  it('requests over the limit count, however the message is written', async () => {
    await boot();
    const c = await TestClient.open(server.port); opened = [c];
    for (let i = 0; i < 1500; i++) c.ws.send(`{"seq":${i},"room":"","pid":"","t":"${i % 2 ? 'PING' : 'READY'}","p":${i % 2 ? '{"c":1}' : '{"ready":true}'}}`);
    await c.until('closed', () => c.closeCode === 1008);
  });
});
