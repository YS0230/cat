import { useEffect, useRef, type ReactNode } from 'react';
import { Icon, type IconName } from '../components/Icon.tsx';
import { Key } from '../components/controls.tsx';
import { serverNow, setText, useTicker } from '../hooks.ts';

/** Sweep and seconds of one cooldown. Runs as one CSS animation; React only renders when `readyAt` changes. */
export function Cooldown({ readyAt = 0, total }: { readyAt?: number; total: number }) {
  const sweep = useRef<HTMLSpanElement>(null), num = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = sweep.current, left = readyAt - serverNow();
    if (!el || left <= 0) return;
    const slot = el.parentElement;
    slot?.classList.add('cooling');
    const run = el.animate([{ '--sweep': `${Math.min(1, left / total) * 360}deg` }, { '--sweep': '0deg' }] as unknown as Keyframe[], { duration: left });
    const end = setTimeout(() => {
      slot?.classList.remove('cooling');
      slot?.classList.add('fresh');
      setTimeout(() => slot?.classList.remove('fresh'), 450);
    }, left);
    return () => { run.cancel(); clearTimeout(end); slot?.classList.remove('cooling', 'fresh'); };
  }, [readyAt, total]);
  useTicker(() => {
    const left = readyAt - serverNow();
    setText(num, left <= 0 ? '' : left < 3000 ? (left / 1000).toFixed(1) : String(Math.ceil(left / 1000)));
  });
  return <><span ref={sweep} className="sweep" /><span ref={num} className="cd-num" /></>;
}

interface SlotProps { icon: IconName; hotkey: ReactNode; name: string; readyAt?: number | undefined; total?: number; active?: boolean; off?: boolean; big?: boolean; testId?: string; badge?: ReactNode }
export function SkillSlot({ icon, hotkey, name, readyAt, total = 0, active, off, big, testId, badge }: SlotProps) {
  return (
    <div className={`slot ${active ? 'active' : ''} ${off ? 'off' : ''} ${big ? 'big' : ''}`} data-testid={testId}>
      <span className="slot-face"><Icon name={icon} />{total > 0 && <Cooldown readyAt={readyAt ?? 0} total={total} />}</span>
      {badge && <span className="slot-badge">{badge}</span>}
      <span className="slot-key"><Key>{hotkey}</Key></span>
      <span className="slot-name">{name}</span>
    </div>
  );
}
