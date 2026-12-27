// Runs groups of parts and prints a summary. Protocol parts run side by side, browser parts one after the other.
//   tsx tests/e2e/run.mjs rules|network|browser|gameplay|solo|load|memory|full|all [--no-build]
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { build, ensureBuild } from './lib/build.mjs';

const GROUPS = {
  rules: { parallel: true, parts: [['match'], ['reconnect'], ['anticheat'], ['restart']] },
  network: { parts: [['network'], ['stall'], ['browser-network']] },
  browser: { parts: [['browser-match', 'living_room', '3'], ['browser-match', 'cat_cafe', '9'], ['browser-match', 'pet_store', '9'], ['loading'], ['engines', 'webkit']] },
  gameplay: { parts: [['gameplay-client', '100', 'living_room'], ['gameplay-robustness', '100', 'cat_cafe']] },
  solo: { parts: [['solo']] },
  load: { parts: [['load', '10', '30'], ['load', '10', '30', 'computers'], ['load', '20', '30', 'solo']] },
  memory: { parts: [['churn'], ['client-memory']] },
  // Real phase lengths; the parts run side by side because they mostly wait.
  full: { parallel: true, minutes: 12, parts: [['solo-full', 'cat'], ['solo-full', 'human']] },
};
const args = process.argv.slice(2), wanted = args.filter((a) => !a.startsWith('--')), groups = wanted.includes('all') ? Object.keys(GROUPS) : wanted;
if (!groups.length || groups.some((g) => !GROUPS[g])) { console.error(`usage: run.mjs ${Object.keys(GROUPS).join('|')}|all [--no-build]`); process.exit(2); }
if (args.includes('--no-build')) ensureBuild(); else build();

const dir = fileURLToPath(new URL('.', import.meta.url)), tsx = fileURLToPath(new URL('../../node_modules/.bin/tsx', import.meta.url)), summary = [];
const run = ([name, ...rest], minutes = 6) => new Promise((resolve) => {
  const t = Date.now(), child = spawn(tsx, [`${dir}${name}.mjs`, ...rest]);
  let out = '';
  for (const s of [child.stdout, child.stderr]) s.on('data', (d) => { out += d; });
  const timer = setTimeout(() => { out += `\ntimed out after ${minutes} minutes`; child.kill(); }, minutes * 60_000);
  child.on('exit', (code) => {
    clearTimeout(timer);
    const part = [name, ...rest].join(' ');
    console.log(`\n=== ${part}\n${out.trim()}`);
    summary.push({ part, result: code === 0 ? 'ok' : 'FAILED', seconds: Math.round((Date.now() - t) / 1000) });
    resolve();
  });
});
for (const g of groups) {
  const { parallel, parts, minutes } = GROUPS[g];
  if (parallel) await Promise.all(parts.map((p) => run(p, minutes))); else for (const p of parts) await run(p, minutes);
}
console.table(summary);
process.exit(summary.some((s) => s.result !== 'ok') ? 1 : 0);
