import { useMemo, useRef } from 'react';
import { CAT_SKINS, CATCH, DETECT_SKILLS, HUMAN_TOOLS } from '@shared/constants/index.ts';
import { DETECT_SKILL_IDS, type Clue, type RoomInfo } from '@shared/types/index.ts';
import { useGame } from '../../store/gameStore.ts';
import { Icon } from '../components/Icon.tsx';
import { DETECT_SHORT } from '../copy.ts';
import { serverNow, useTicker } from '../hooks.ts';
import { CatScores, Prompt, Score, Stamina } from './HudParts.tsx';
import { SkillSlot } from './SkillSlot.tsx';

function Reticle() {
  const lock = useGame((s) => s.lockTarget), catchAt = useGame((s) => s.self?.cooldowns.catch ?? 0), stunned = useGame((s) => s.own?.action === 'stunned' || s.own?.action === 'miss');
  const box = useRef<HTMLDivElement>(null);
  useTicker(() => box.current?.classList.toggle('waiting', catchAt > serverNow()));
  return (
    <div ref={box} className={`reticle ${lock ? 'locked' : ''} ${stunned ? 'stunned' : ''}`} data-testid="reticle">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle className="dot" cx="50" cy="50" r="3.500" />
        <path className="frame" d="M14 34V18L30 26M86 34V18L70 26M14 66v18h16M86 66v18H70" />
      </svg>
      <p role="status">{stunned ? '抓錯了，手忙腳亂…' : lock ? `鎖定 ${CAT_SKINS[lock.skin].name}` : ''}</p>
    </div>
  );
}

function ClueCard({ clue }: { clue: Clue }) {
  const def = DETECT_SKILLS[clue.kind], n = clue.markers.length;
  const text = clue.kind === 'focus' ? '視野拉近，仔細看動作' : n === 0 ? '沒有發現異常' : clue.kind === 'area_scan' ? `${n} 個可疑區域，不一定有鬼` : clue.kind === 'sound_trace' ? `${n} 處聲音，位置只是大概` : `${n} 處痕跡`;
  return (
    <li><Icon name={clue.kind} /><div><b>{def.name}</b><span>{text}</span></div>
      <i className="clue-life" style={{ animationDuration: `${def.durationMs}ms`, animationDelay: `${Math.min(0, clue.expiresAt - serverNow() - def.durationMs)}ms` }} /></li>
  );
}

export function HumanHud({ room }: { room: RoomInfo }) {
  const self = useGame((s) => s.self), clues = useGame((s) => s.clues), own = useGame((s) => s.own);
  const cooldowns = self?.cooldowns, active = useMemo(() => new Set(clues.map((c) => c.kind)), [clues]);
  return (
    <>
      <div className="hud-tl"><Score label="分數" /><div className="catches" data-testid="catches"><Icon name="catch" /><b>{self?.catches ?? 0}</b>抓到</div><CatScores room={room} selfId="" /></div>
      <Reticle />
      <div className="hud-bl clues">
        {clues.length > 0 && <ul data-testid="clues">{clues.slice(-3).map((c) => <ClueCard key={`${c.kind}${c.expiresAt}`} clue={c} />)}</ul>}
        <Stamina />
      </div>
      <div className="hud-bc">
        <Prompt verb="搜查" />
        <div className="slots">
          <SkillSlot icon="catch" hotkey="Q" name="抓捕" readyAt={cooldowns?.catch} total={CATCH.COOLDOWN_MS} active={own?.action === 'catch'} big testId="slot-catch" />
          {HUMAN_TOOLS && <SkillSlot icon="suspect" hotkey="R" name="標記" testId="slot-mark" />}
          {HUMAN_TOOLS && DETECT_SKILL_IDS.map((d, i) => <SkillSlot key={d} icon={d} hotkey={i + 1} name={DETECT_SHORT[d]} readyAt={cooldowns?.[d]} total={DETECT_SKILLS[d].cooldownMs} active={active.has(d)} testId={`detect-${d}`} />)}
        </div>
      </div>
    </>
  );
}
