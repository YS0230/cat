// Production build into its own directory, so test runs neither touch dist/ nor change while they run.
//   npm run e2e:build        E2E_BUILD overrides the directory (default /tmp/cat-act-normal-e2e)
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, symlinkSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
export const BUILD = process.env.E2E_BUILD ?? '/tmp/cat-act-normal-e2e';

export function build() {
  mkdirSync(BUILD, { recursive: true });
  const bin = (name, args) => execFileSync(`${ROOT}node_modules/.bin/${name}`, args, { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
  bin('vite', ['build', '--outDir', `${BUILD}/dist/client`, '--emptyOutDir', '--logLevel', 'error']);
  bin('tsup', ['server/src/index.ts', '--format', 'esm', '--platform', 'node', '--target', 'node22', '--out-dir', `${BUILD}/dist/server`, '--silent']);
  // The bundle resolves express and ws from here.
  rmSync(`${BUILD}/node_modules`, { force: true });
  symlinkSync(`${ROOT}node_modules`, `${BUILD}/node_modules`);
}

export function ensureBuild() { if (!existsSync(`${BUILD}/dist/server/index.js`)) build(); }

if (process.argv[1] === fileURLToPath(import.meta.url)) { build(); console.log(`built into ${BUILD}`); }
