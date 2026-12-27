import { TASK_RANGE } from '@shared/constants/index.ts';
import { countsFor } from './smartAction.ts';
import type { InteractableDef, ObjectState, TaskInfo, Vec3 } from '@shared/types/index.ts';

export interface Guide {
  /** Where to go; null when the task needs no place. */
  goal: { id: string; pos: Vec3 } | null;
  /** What to do next. */
  text: string;
  near: boolean;
}
export interface GuideContext {
  defs: readonly InteractableDef[]; states: ReadonlyMap<string, ObjectState>;
  pos: Vec3; human: Vec3 | null;
  /** Goal shown until now: kept while it is still good, so the arrow doesn't flip between two equals. */
  current: string | null;
}

const flat = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.z - b.z);
/** Another place must be this much nearer to take over. */
const SWITCH = 2.5;

function nearest(c: GuideContext, wanted: (d: InteractableDef) => boolean): InteractableDef | null {
  let best: InteractableDef | null = null, top = Infinity;
  for (const d of c.defs) {
    if (!wanted(d) || (c.states.get(d.id) ?? 'intact') !== 'intact') continue;
    const r = flat(d.pos, c.pos) - (d.id === c.current ? SWITCH : 0);
    if (r < top) { top = r; best = d; }
  }
  return best;
}

/** Leads a cat through its task: which place, and what to do there. */
export function guideFor(task: TaskInfo, c: GuideContext): Guide | null {
  if (task.done) return null;
  const kind = task.id.split('-')[0] ?? '';
  const place = (d: InteractableDef | null, verb: string): Guide => {
    if (!d) return { goal: null, text: '等東西恢復原狀再動手', near: false };
    const near = flat(d.pos, c.pos) <= d.radius && Math.abs(d.pos.y - c.pos.y) <= 1.5;
    return { goal: { id: d.id, pos: d.pos }, near, text: near ? `按 Q ${verb}${d.label}` : `跟著箭頭，去${verb}${d.label}` };
  };
  const human = (range: number, act: string): Guide => {
    if (!c.human) return { goal: null, text: '等人類回來', near: false };
    const near = flat(c.human, c.pos) <= range - 0.5;
    return { goal: near ? null : { id: 'human', pos: c.human }, near, text: near ? act : '跟著箭頭，靠近人類' };
  };
  switch (kind) {
    case 'steal': return place(nearest(c, (d) => countsFor(kind, d)), '偷吃');
    case 'break': return place(nearest(c, (d) => countsFor(kind, d)), '弄亂');
    case 'mimic': return human(TASK_RANGE.MIMIC, '按 Q 擺姿勢，不要動');
    case 'meow': return human(TASK_RANGE.MEOW, '按 Q 喵喵叫');
    case 'transform': return { goal: null, near: true, text: '在這裡按 Q 變身就可以' };
    case 'survive': return { goal: null, near: true, text: '不用去別的地方，躲開人類' };
    default: return null;
  }
}
