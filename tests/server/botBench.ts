/**
 * Server cost of computer players: `npx tsx tests/server/botBench.ts [rooms=8] [seconds=20]`.
 * Every room holds one connected person and eight computers; the bundle or source runs in its own process.
 * A tick has 33 ms.
 */
import { spawn } from 'node:child_process';
import { TestClient } from './client.ts';
import { MAP_IDS } from '@shared/types/index.ts';

const PORT = Number(process.env.BENCH_PORT ?? 10207), entry = process.env.BENCH_ENTRY;
const rooms = Number(process.argv[2] ?? 8), seconds = Number(process.argv[3] ?? 20);
interface Health { tickAvgMs: number; tickMaxMs: number; uptime: number; players: number; bots: number }
const health = async (): Promise<Health> => (await (await fetch(`http://127.0.0.1:${PORT}/health`)).json()) as Health;
const server = spawn(process.execPath, entry ? [entry] : ['--import', 'tsx', 'server/src/index.ts'], {
  env: { ...process.env, PORT: String(PORT), PHASE_COUNTDOWN_SECONDS: '1', PHASE_PREPARATION_SECONDS: '3', PHASE_PLAYING_SECONDS: String(seconds + 30) }, stdio: ['ignore', 'pipe', 'inherit'],
});
const exited = new Promise<number | null>((r) => server.on('exit', r));
await new Promise<void>((r) => server.stdout.once('data', () => r()));
try {
  const people: TestClient[] = [];
  for (let i = 0; i < rooms; i++) {
    const c = await TestClient.open(PORT);
    c.send('CREATE_ROOM', { name: `P${i}`, skin: 'orange', isPublic: false, map: MAP_IDS[i % MAP_IDS.length] ?? 'living_room', solo: { role: i % 2 ? 'cat' : 'human', players: 9, difficulty: 'hard' } });
    let a = 0;
    c.run(() => { a += (Math.random() - 0.5) * 0.4; return { mx: Math.sin(a), mz: Math.cos(a) }; });
    people.push(c);
  }
  await Promise.all(people.map((c) => c.until('PLAYING', () => c.phase === 'PLAYING', 20_000)));
  const start = await health(), t0 = Date.now();
  for (const c of people) c.log.length = 0;
  await new Promise((r) => setTimeout(r, seconds * 1000));
  const s = (Date.now() - t0) / 1000, h = await health(), ticks = (n: Health) => n.uptime * 30;
  const snaps = people.map((c) => c.of('GAME_STATE').length / s);
  console.log(JSON.stringify({
    rooms, players: h.players, bots: h.bots, tickAvgMs: h.tickAvgMs, tickMaxMsAtMatchStart: start.tickMaxMs, tickMaxMs: h.tickMaxMs,
    // The average since boot includes idle seconds; this is the part under load.
    tickAvgMsPlaying: Number(((h.tickAvgMs * ticks(h) - start.tickAvgMs * ticks(start)) / (ticks(h) - ticks(start))).toFixed(2)),
    snapshotsPerSecMin: Math.min(...snaps).toFixed(1),
  }));
  for (const c of people) c.drop();
} finally {
  server.kill('SIGTERM');
  console.log('server exit code', await exited);
}
