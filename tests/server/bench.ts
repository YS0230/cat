/**
 * Load measurement: `npx tsx tests/server/bench.ts [rooms=8] [seconds=15]`.
 * Runs the real entry point in its own process on port 10204, with full rooms of nine walking players.
 */
import { spawn } from 'node:child_process';
import { TestClient, lobby, startMatch } from './client.ts';

const PORT = Number(process.env.BENCH_PORT ?? 10204);
const rooms = Number(process.argv[2] ?? 8), seconds = Number(process.argv[3] ?? 15);
interface Health { tickAvgMs: number; tickMaxMs: number; uptime: number; players: number }
const health = async (): Promise<Health> => (await (await fetch(`http://127.0.0.1:${PORT}/health`)).json()) as Health;
const cpu = (pid: number): Promise<number> => new Promise((res) => {
  const ps = spawn('ps', ['-o', 'time=', '-p', String(pid)]);
  let out = '';
  ps.stdout.on('data', (d: Buffer) => { out += d.toString(); });
  ps.on('close', () => { const p = out.trim().split(':').map(Number); res(p.reduce((a, b) => a * 60 + b, 0)); });
});

const server = spawn(process.execPath, ['--import', 'tsx', 'server/src/index.ts'], {
  env: { ...process.env, PORT: String(PORT), PHASE_COUNTDOWN_SECONDS: '1', PHASE_PREPARATION_SECONDS: '1' }, stdio: ['ignore', 'pipe', 'inherit'],
});
const exited = new Promise<number | null>((r) => server.on('exit', r));
await new Promise<void>((r) => server.stdout.once('data', () => r()));
try {
  const matches: { human: TestClient; cats: TestClient[] }[] = [];
  for (let i = 0; i < rooms; i++) matches.push(await startMatch(await lobby(PORT, 9)));
  const all = matches.flatMap((m) => [m.human, ...m.cats]);
  for (const c of all) {
    let a = Math.random() * 7;
    c.run(() => { a += (Math.random() - 0.5) * 0.4; return { mx: Math.sin(a), mz: Math.cos(a), sprint: Math.random() < 0.3 }; });
  }
  await Promise.all(all.map((c) => c.until('PLAYING', () => c.phase === 'PLAYING')));
  for (const c of all) { c.bytes = 0; c.log.length = 0; }
  const cpu0 = await cpu(server.pid ?? 0), t0 = Date.now();
  await new Promise((r) => setTimeout(r, seconds * 1000));
  const s = (Date.now() - t0) / 1000, cpu1 = await cpu(server.pid ?? 0), h = await health();
  const avg = (list: TestClient[]) => (list.reduce((n, c) => n + c.bytes, 0) / list.length / s / 1024).toFixed(1);
  const snaps = all.map((c) => c.of('GAME_STATE').length / s);
  console.log(JSON.stringify({
    rooms, players: h.players, entities: all[0]?.last('GAME_STATE')?.ents.length,
    tickAvgMs: h.tickAvgMs, tickMaxMs: h.tickMaxMs, serverCpuPercent: Math.round(((cpu1 - cpu0) / s) * 100),
    kbPerSecHuman: avg(matches.map((m) => m.human)), kbPerSecCat: avg(matches.flatMap((m) => m.cats)),
    snapshotsPerSecMin: Math.min(...snaps).toFixed(1), snapshotsPerSecMax: Math.max(...snaps).toFixed(1),
  }));
  for (const c of all) c.drop();
} finally {
  server.kill('SIGTERM');
  console.log('server exit code', await exited);
}
