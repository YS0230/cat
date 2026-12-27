import { SCORE, TASK_RANGE } from '@shared/constants/index.ts';
import { dist2d } from './geometry.ts';
import type { Match } from './match.ts';
import type { Player } from './player.ts';
import { pick } from './random.ts';
import { award } from './scoring.ts';

interface TaskDef { kind: string; text: string; goal: number; available?: (m: Match) => boolean }

/** Only cats get tasks: the human has one thing to do, catching them. */
const CAT_TASKS: readonly TaskDef[] = [
  { kind: 'steal', text: '偷吃 2 份食物', goal: 2, available: (m) => m.countObjects('steal_food') >= 2 },
  { kind: 'break', text: '弄亂 3 件物品', goal: 3, available: (m) => m.objects.size - m.countObjects('steal_food') - m.countObjects('hide_box') >= 3 },
  { kind: 'mimic', text: '在人類附近假裝普通貓咪 8 秒', goal: 8 },
  { kind: 'meow', text: '在人類附近喵喵叫 2 次', goal: 2 },
  { kind: 'transform', text: '變身 2 次', goal: 2 },
  { kind: 'survive', text: '連續 45 秒不被抓到', goal: 45 },
];
const NEXT_TASK_MS = 4000;

const kindOf = (p: Player): string => p.task?.id.split('-')[0] ?? '';

function assign(m: Match, p: Player): void {
  const last = kindOf(p);
  const options = CAT_TASKS.filter((t) => t.kind !== last && (t.available?.(m) ?? true));
  const def = pick(m.rng, options);
  p.task = { id: `${def.kind}-${m.tickCount}`, text: def.text, goal: def.goal, progress: 0, done: false, reward: SCORE.CAT_TASK };
  p.nextTaskAt = 0;
  m.to(p, 'TASK_UPDATED', { task: p.task });
}

export function progressTask(m: Match, p: Player, kind: string, amount = 1): void {
  const task = p.task;
  if (!task || task.done || kindOf(p) !== kind || m.phase !== 'PLAYING') return;
  task.progress = Math.min(task.goal, task.progress + amount);
  if (task.progress >= task.goal) {
    task.done = true;
    p.nextTaskAt = m.now + NEXT_TASK_MS;
    award(m, p, task.reward, '完成任務');
    m.paws.soil(p);
  }
  m.to(p, 'TASK_UPDATED', { task });
}

export function resetSurviveTask(m: Match, p: Player): void {
  if (!p.task || p.task.done || kindOf(p) !== 'survive') return;
  p.task.progress = 0;
  m.to(p, 'TASK_UPDATED', { task: p.task });
}

/** Rotation, and the tasks measured in seconds. */
export function tickTasks(m: Match, now: number): void {
  for (const p of m.cats()) if (!p.task || (p.task.done && now >= p.nextTaskAt)) assign(m, p);
  if (m.tickCount % 30 !== 0) return;
  const h = m.human;
  for (const c of m.cats()) {
    if (c.caught || !c.connected) continue;
    progressTask(m, c, 'survive');
    if (h && c.mimicSince && dist2d(c.move, h.move) <= TASK_RANGE.MIMIC) progressTask(m, c, 'mimic');
  }
}
