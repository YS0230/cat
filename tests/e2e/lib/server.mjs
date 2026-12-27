// Runs the production bundle as Render does: NODE_ENV=production, PORT from outside, nothing else inherited.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { BUILD, ensureBuild } from './build.mjs';

const PROBE = fileURLToPath(new URL('./probe.mjs', import.meta.url));
const alive = new Set();
process.on('exit', () => { for (const c of alive) c.kill('SIGKILL'); });

/** Phase lengths in seconds. */
export const phases = (countdown, preparation, playing, results) => ({
  PHASE_COUNTDOWN_SECONDS: String(countdown), PHASE_PREPARATION_SECONDS: String(preparation), PHASE_PLAYING_SECONDS: String(playing), PHASE_RESULTS_SECONDS: String(results),
});

/** Port 0 lets the system pick, so parts can run side by side. */
export async function startServer({ env = {}, port = 0, nodeArgs = [] } = {}) {
  ensureBuild();
  const child = spawn(process.execPath, ['--expose-gc', ...nodeArgs, '--import', PROBE, 'dist/server/index.js'], {
    cwd: BUILD, stdio: ['ignore', 'pipe', 'pipe', 'ipc'], env: { PATH: process.env.PATH, NODE_ENV: 'production', PORT: String(port), ...env },
  });
  alive.add(child);
  let out = '', err = '';
  child.stderr.on('data', (d) => { err += d; });
  const exited = once(child, 'exit').then(([code, signal]) => { alive.delete(child); return { code, signal }; });
  const listening = await new Promise((resolve, reject) => {
    child.stdout.on('data', (d) => { out += d; const m = /listening on \S+:(\d+)/.exec(out); if (m) resolve(Number(m[1])); });
    exited.then(() => reject(new Error(`server exited: ${err}`)));
  });
  const ask = async (what) => { const reply = once(child, 'message'); child.send(what); return (await reply)[0]; };
  return {
    port: listening, url: `http://127.0.0.1:${listening}`, child, exited,
    get stderr() { return err; },
    health: async () => (await fetch(`http://127.0.0.1:${listening}/health`)).json(),
    sample: () => ask('sample'), gc: () => ask('gc'),
    async stop() { if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM'); return exited; },
  };
}
