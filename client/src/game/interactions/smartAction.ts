import type { InteractableDef, SkillId, TaskInfo } from '@shared/types/index.ts';
import type { Guide } from './taskGuide.ts';
import { nearestInteractable, type InteractContext } from './targeting.ts';

/** What the one action key (Q) does for a cat right now. */
export type SmartAction =
  | { do: 'object'; id: string; skill: SkillId }
  | { do: 'leave' | 'pose' | 'meow' | 'transform' };

const taskKind = (task: TaskInfo | null): string => (task && !task.done ? task.id.split('-')[0] ?? '' : '');
/** Whether an object counts for a task. The same rule leads the arrow and picks the target of Q. */
export const countsFor = (kind: string, d: InteractableDef): boolean =>
  kind === 'steal' ? d.skill === 'steal_food' : kind === 'break' && d.skill !== 'steal_food' && d.kind !== 'box';

/**
 * The task comes first, then any prank in reach. Boxes stay on E: hiding by accident would cost the cat its turn.
 * Null = nothing to do here.
 */
export function smartAction(task: TaskInfo | null, guide: Guide | null, defs: readonly InteractableDef[], c: InteractContext): SmartAction | null {
  if (c.hidden) return { do: 'leave' };
  const kind = taskKind(task);
  if (kind === 'transform') return { do: 'transform' };
  if (guide?.near && kind === 'mimic') return { do: 'pose' };
  if (guide?.near && kind === 'meow') return { do: 'meow' };
  const d = nearestInteractable(defs.filter((x) => countsFor(kind, x)), c) ?? nearestInteractable(defs.filter((x) => x.kind !== 'box'), c);
  return d && { do: 'object', id: d.id, skill: d.skill };
}
export const sameAction = (a: SmartAction | null, b: SmartAction | null): boolean =>
  a?.do === b?.do && (a?.do !== 'object' || b?.do !== 'object' || a.id === b.id);
