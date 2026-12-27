/**
 * Balance simulation: `npx tsx tests/balance/run.ts [preset=equal] [matches per cell=20] [seed=1] [cell filter]`.
 * `SAVE=file` appends the matches to a file and `run.ts show file` reports a file, for samples collected in several batches.
 * Plays complete matches with bots in parallel processes and prints win rates and score sources.
 */
import { fork } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { humanScoreMultiplier } from '@shared/constants/index.ts';
import { MAP_IDS } from '@shared/types/index.ts';
import type { CatTraits } from '../../server/src/bots/catBot.ts';
import { BOT_SKILL } from '../../server/src/bots/difficulty.ts';
import type { HumanTraits } from '../../server/src/bots/humanBot.ts';
import { play, type Played, type Setup } from './play.ts';

const COUNTS = [2, 3, 5, 8];
/** The three levels of the computer players in the game. */
const SKILL = { low: BOT_SKILL.easy, mid: BOT_SKILL.normal, high: BOT_SKILL.hard } as const;
type Row = Played & { cell: string };
type Job = { cell: string; setup: Setup };

const cat = (skill: number, style: CatTraits['style'] = 'play'): CatTraits => ({ skill, style });
const thinker = (skill: number): HumanTraits => ({ skill, style: 'think' });

function jobs(preset: string, n: number, seed0: number): Job[] {
  const out: Job[] = [];
  let seed = seed0 * 100_003;
  const add = (cell: string, cats: CatTraits[], human: HumanTraits, i: number) => out.push({ cell, setup: { map: MAP_IDS[i % 3] ?? 'living_room', cats, human, seed: seed++ } });
  for (const c of COUNTS) for (let i = 0; i < n; i++) {
    const all = (t: CatTraits) => Array.from({ length: c }, () => t);
    if (preset === 'equal') for (const [name, s] of Object.entries(SKILL)) add(`${name} ${c}`, all(cat(s.cat)), thinker(s.human), i);
    else if (preset === 'mid') add(`mid ${c}`, all(cat(SKILL.mid.cat)), thinker(SKILL.mid.human), i);
    else if (preset === 'mix') {
      // Everybody draws a skill, as strangers in a public room would.
      const draw = (k: number) => [SKILL.low, SKILL.mid, SKILL.high][(seed * 7 + k * 5 + i) % 3] ?? SKILL.mid;
      add(`mix ${c}`, Array.from({ length: c }, (_, k) => cat(draw(k + 1).cat)), thinker(draw(0).human), i);
    } else if (preset === 'styles') {
      add(`random human ${c}`, all(cat(0.5)), { skill: 0.5, style: 'random' }, i);
      // One odd cat among normal ones: its own score tells whether the style pays.
      add(`one hider ${c}`, [cat(0.5, 'hide'), ...all(cat(0.5)).slice(1)], thinker(0.5), i);
      add(`one spammer ${c}`, [cat(0.5, 'prank'), ...all(cat(0.5)).slice(1)], thinker(0.5), i);
      add(`normal ${c}`, all(cat(0.5)), thinker(0.5), i);
      add(`all hide ${c}`, all(cat(0.5, 'hide')), thinker(0.5), i);
      add(`all spam ${c}`, all(cat(0.5, 'prank')), thinker(0.5), i);
    } else if (preset === 'gap') {
      add(`human better ${c}`, all(cat(SKILL.low.cat)), thinker(SKILL.high.human), i);
      add(`cats better ${c}`, all(cat(SKILL.high.cat)), thinker(SKILL.low.human), i);
    } else throw new Error(`unknown preset ${preset}`);
  }
  const only = process.argv[5];
  return only ? out.filter((j) => new RegExp(only).test(j.cell)) : out;
}

const mean = (l: number[]): number => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0);
const pct = (v: number): string => `${Math.round(v * 100)}%`;
const share = (list: Record<string, number>[]): string => {
  const sum: Record<string, number> = {};
  for (const s of list) for (const [k, v] of Object.entries(s)) sum[k] = (sum[k] ?? 0) + v;
  const all = Object.values(sum).reduce((a, b) => a + b, 0) || 1;
  return Object.entries(sum).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${pct(v / all)}`).join(' ');
};

export function report(rows: Row[]): void {
  const cells = [...new Set(rows.map((r) => r.cell))].sort();
  console.table(Object.fromEntries(cells.map((cell) => {
    const l = rows.filter((r) => r.cell === cell), n = l[0]?.setup.cats.length ?? 1, k = mean(l.map((r) => humanScoreMultiplier(n, r.setup.map)));
    const cats = l.flatMap((r) => r.results.players.filter((p) => p.role === 'cat'));
    const ratio = l.map((r) => r.results.catTeamScore / Math.max(1, r.sources.human ? Object.values(r.sources.human).reduce((a, b) => a + b, 0) : 1)).sort((a, b) => a - b);
    const flips = l.filter((r) => r.results.winner !== 'draw' && (r.at5.human * humanScoreMultiplier(n, r.setup.map) > r.at5.cat) !== (r.results.winner === 'human'));
    const first = l.map((r) => r.results.players.find((p) => p.id === 'cat0')?.score ?? 0), rest = l.flatMap((r) => r.results.players.filter((p) => p.role === 'cat' && p.id !== 'cat0').map((p) => p.score));
    return [cell, {
      n: l.length, 'human wins': pct(mean(l.map((r) => (r.results.winner === 'human' ? 1 : r.results.winner === 'draw' ? 0.5 : 0)))),
      // Multipliers for which the human would have won 40 % / 50 % / 60 % of exactly these matches.
      'k for 40/50/60%': [0.4, 0.5, 0.6].map((q) => (ratio[Math.floor(ratio.length * q)] ?? 0).toFixed(2)).join(' '), 'k now': k.toFixed(2),
      human: Math.round(mean(l.map((r) => r.results.humanTeamScore / k))), 'per cat': Math.round(mean(cats.map((p) => p.score))),
      cat0: Math.round(mean(first)), others: Math.round(mean(rest)),
      'caught/cat': mean(cats.map((p) => p.timesCaught)).toFixed(2), catches: mean(l.map((r) => r.swings.hit)).toFixed(1), wrong: mean(l.map((r) => r.swings.npc)).toFixed(1), miss: mean(l.map((r) => r.swings.miss)).toFixed(1),
      'last min flips': pct(flips.length / l.length),
    }];
  })));
}

function details(rows: Row[]): void {
  console.log('by map, human wins:', MAP_IDS.map((m) => { const l = rows.filter((r) => r.setup.map === m); return `${m} ${pct(mean(l.map((r) => (r.results.winner === 'human' ? 1 : 0))))}`; }).join('  '));
  console.log('by map, per match:', MAP_IDS.map((m) => {
    const l = rows.filter((r) => r.setup.map === m), human = (k: string) => Math.round(mean(l.map((r) => r.sources.human[k] ?? 0)));
    return `${m} human ${Math.round(mean(l.map((r) => r.results.humanTeamScore)))} (catch ${human('catch')}) cats ${Math.round(mean(l.map((r) => r.results.catTeamScore)))} wrong ${mean(l.map((r) => r.swings.npc)).toFixed(1)}`;
  }).join('  |  '));
  for (const c of COUNTS) {
    const l = rows.filter((r) => r.setup.cats.length === c);
    if (!l.length) continue;
    console.log(`${c} cats  human points: ${share(l.map((r) => r.sources.human))}\n        cat points:   ${share(l.map((r) => r.sources.cat))}`);
  }
  const uses: Record<string, number> = {};
  for (const r of rows) for (const [k, v] of Object.entries(r.uses)) uses[k] = (uses[k] ?? 0) + v;
  const players = rows.reduce((n, r) => n + r.setup.cats.length, 0);
  const human = new Set(['sound_trace', 'inspect_objects', 'focus', 'food_check', 'area_scan', 'catch']);
  console.log('uses per player and match:', Object.entries(uses).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / (human.has(k) ? rows.length : players)).toFixed(1)}`).join('  '));
  const stuck = rows.filter((r) => r.still > 60);
  console.log(`longest human standstill ${Math.max(...rows.map((r) => r.still)).toFixed(0)} s; over 60 s in ${stuck.length} of ${rows.length} matches${stuck.length ? ` (seeds ${stuck.slice(0, 5).map((r) => r.setup.seed).join(' ')}): the bot is stuck, do not trust these rows` : ''}`);
  const perMin = (role: 'human' | 'cat') => [0, 1, 2, 3, 4, 5].map((i) => Math.round(mean(rows.map((r) => (r.perMinute[role][i] ?? 0) / (role === 'cat' ? r.setup.cats.length : 1))))).join(' ');
  console.log(`points per minute  human: ${perMin('human')}  per cat: ${perMin('cat')}`);
}

/** Applies the current multiplier to stored matches. */
function rescore(r: Row): Row {
  const human = Math.round((r.results.players.find((p) => p.role === 'human')?.score ?? 0) * humanScoreMultiplier(r.setup.cats.length, r.setup.map)), cat = r.results.catTeamScore;
  return { ...r, results: { ...r.results, humanTeamScore: human, winner: human === cat ? 'draw' : human > cat ? 'human' : 'cat' } };
}

const self = fileURLToPath(import.meta.url);
if (process.argv[2] === '--worker') {
  process.on('message', (j: Job) => process.send?.({ cell: j.cell, ...play(j.setup) } satisfies Row));
} else if (process.argv[2] === 'show') {
  const rows = readFileSync(process.argv[3] ?? '', 'utf8').trim().split('\n').map((l) => rescore(JSON.parse(l) as Row));
  report(rows);
  details(rows);
} else if (process.argv[1] === self) {
  const list = jobs(process.argv[2] ?? 'equal', Number(process.argv[3] ?? 20), Number(process.argv[4] ?? 1));
  const t0 = Date.now(), rows: Row[] = [], workers = Number(process.env.WORKERS ?? 6);
  // Big rooms take longest, so they start first.
  const queue = [...list].sort((a, b) => b.setup.cats.length - a.setup.cats.length);
  await Promise.all(Array.from({ length: Math.min(workers, queue.length) }, () => new Promise<void>((done, fail) => {
    const w = fork(self, ['--worker']);
    const next = () => { const j = queue.shift(); if (j) w.send(j); else { w.disconnect(); done(); } };
    w.on('message', (r) => { rows.push(r as Row); next(); });
    w.on('error', fail); w.on('exit', (code) => { if (code) fail(new Error(`worker exit ${code}`)); });
    next();
  })));
  if (process.env.SAVE) appendFileSync(process.env.SAVE, rows.map((r) => `${JSON.stringify(r)}\n`).join(''));
  report(rows);
  details(rows);
  console.log(`${rows.length} matches in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
