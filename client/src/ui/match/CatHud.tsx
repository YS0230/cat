import { CAT_SKINS, MESSY, RESPAWN, SKILLS, TRANSFORM } from '@shared/constants/index.ts';
import { MAPS } from '@shared/maps/index.ts';
import { SKILL_IDS, type RoomInfo, type SkillId } from '@shared/types/index.ts';
import { useEffect, useMemo, useState } from 'react';
import { useGame, type OwnState } from '../../store/gameStore.ts';
import { Key, Portrait } from '../components/controls.tsx';
import { Icon, type IconName } from '../components/Icon.tsx';
import { CAT_VERB, MIMICS } from '../copy.ts';
import { serverNow } from '../hooks.ts';
import { CatScores, Prompt, Score, Stamina, Task } from './HudParts.tsx';
import { Cooldown, SkillSlot } from './SkillSlot.tsx';

interface Status { tone: 'calm' | 'free' | 'hide' | 'caught' | 'safe'; text: string; hint: string; icon: IconName }
export function catStatus(own: OwnState | null): Status {
  if (!own) return { tone: 'free', text: '自由活動', hint: '混進貓群', icon: 'paw' };
  if (own.action === 'caught') return { tone: 'caught', text: '被抓到了', hint: '馬上換個地方重來', icon: 'catch' };
  if (own.hidden) return { tone: 'hide', text: '躲在紙箱裡', hint: '按 E 離開', icon: 'hide_box' };
  if (own.action === 'transform') return { tone: 'safe', text: '變身中', hint: '別動', icon: 'transform' };
  if (own.action === 'startled') return { tone: 'calm', text: '嚇一跳', hint: '普通貓也會炸毛，別動就好', icon: 'paw' };
  if (own.invulnerable) return { tone: 'safe', text: '重生保護', hint: '現在抓不到你', icon: 'shield' };
  const pose = MIMICS.find((m) => m.action === own.action);
  if (pose) return { tone: 'calm', text: '偽裝中', hint: `正在${pose.name}`, icon: pose.icon };
  if (own.crouch) return { tone: 'calm', text: '潛行中', hint: '腳步放輕了', icon: 'crouch' };
  return { tone: 'free', text: '自由活動', hint: '按 1–5 擺姿勢', icon: 'paw' };
}

function Caught() {
  // Measured from the moment it is shown, like the server's respawn delay.
  const [until] = useState(() => serverNow() + RESPAWN.CAUGHT_MS);
  return (
    <div className="caught-note" role="status" data-testid="caught">
      <strong>被抓到了！</strong>
      <span className="caught-ring"><Cooldown readyAt={until} total={RESPAWN.CAUGHT_MS} /></span>
      <p>分數還在，馬上換個地方重來</p>
    </div>
  );
}

/** Added to the status line, because only standing still, waiting or a new look hides it. */
const DIRTY_HINT = '腳掌髒了，按 F 變身就乾淨';

/** The big Q button says what it will do before it is pressed. */
function ActSlot() {
  const act = useGame((s) => s.act), cooldowns = useGame((s) => s.self?.cooldowns), action = useGame((s) => s.own?.action);
  const skill: SkillId | null = act?.do === 'object' ? act.skill : act?.do === 'meow' ? 'meow' : null;
  const [icon, name]: [IconName, string] = skill ? [skill, SKILLS[skill].name]
    : act?.do === 'pose' ? ['sit', '擺姿勢'] : act?.do === 'transform' ? ['transform', '變身'] : act?.do === 'leave' ? ['hide_box', '離開紙箱'] : ['paw', '搗蛋'];
  const timer = skill ?? (act?.do === 'transform' ? 'transform' as const : null);
  return <SkillSlot icon={icon} hotkey="Q" name={name} off={!act} active={act?.do === 'pose' && MIMICS.some((m) => m.action === action)}
    readyAt={timer ? cooldowns?.[timer] : 0} total={skill ? SKILLS[skill].cooldownMs : TRANSFORM.COOLDOWN_MS} big testId="slot-q" />;
}

export function CatHud({ room }: { room: RoomInfo }) {
  const own = useGame((s) => s.own), cooldowns = useGame((s) => s.self?.cooldowns), prompt = useGame((s) => s.prompt), menu = useGame((s) => s.menu), copySkin = useGame((s) => s.copySkin), dirty = useGame((s) => s.self?.pawsDirtyUntil !== undefined), selfId = useGame((s) => s.selfId);
  const target = useMemo(() => MAPS[room.map].interactables.find((i) => i.id === prompt?.objectId), [room.map, prompt?.objectId]);
  const skill = own?.hidden ? 'hide_box' as const : target?.skill, status = catStatus(own);
  const cats = room.players.filter((p) => p.role === 'cat').sort((a, b) => b.score - a.score), rank = cats.findIndex((p) => p.id === selfId) + 1;
  // Skills used from the R menu have no slot of their own: show the ones still cooling down.
  const [, wake] = useState(0);
  const now = serverNow(), cooling = SKILL_IDS.filter((s) => s !== skill && (cooldowns?.[s] ?? 0) > now).slice(0, 4);
  const next = Math.min(...cooling.map((s) => cooldowns?.[s] ?? Infinity));
  useEffect(() => {
    if (!Number.isFinite(next)) return;
    const t = setTimeout(() => wake((n) => n + 1), Math.max(0, next - serverNow()) + 60);
    return () => clearTimeout(t);
  }, [next]);

  return (
    <>
      <div className="hud-tl"><Score label={cats.length > 1 && rank ? `貓咪第 ${rank} 名` : '分數'} /><Task /><CatScores room={room} selfId={selfId} /></div>
      <div className={`hud-bl status ${status.tone} ${dirty ? 'dirty' : ''}`} data-testid="cat-status">
        <Portrait who={own?.skin ?? 'gray'} />
        <div><p className="status-text"><Icon name={status.icon} />{status.text}</p><p className="status-hint">{own ? CAT_SKINS[own.skin].name : '貓咪'}・{dirty && !own?.hidden && own?.action !== 'caught' ? DIRTY_HINT : status.hint}</p><Stamina /></div>
      </div>
      {own?.action === 'caught' && <Caught />}
      <div className="hud-bc">
        <Prompt verb={target ? CAT_VERB[target.skill] ?? '使用' : '使用'} note={target && MESSY[target.kind] ? '會弄髒腳掌' : ''} />
        <div className="slots">
          {cooling.length > 0 && <div className="cooling-row">{cooling.map((s) => <span key={s} className="mini-slot" title={SKILLS[s].name}><Icon name={s} /><Cooldown readyAt={cooldowns?.[s] ?? 0} total={SKILLS[s].cooldownMs} /></span>)}</div>}
          <SkillSlot icon={skill ?? 'paw'} hotkey="E" name={own?.hidden ? '離開紙箱' : skill ? SKILLS[skill].name : '搗蛋'} off={!skill} readyAt={skill && !own?.hidden ? cooldowns?.[skill] : 0} total={skill ? SKILLS[skill].cooldownMs : 1} testId="slot-e" />
          <ActSlot />
          <SkillSlot icon="transform" hotkey="F" name={copySkin ? `變${CAT_SKINS[copySkin].name}` : '變身'} off={!copySkin} active={own?.action === 'transform'} badge={copySkin && <Portrait who={copySkin} />} readyAt={cooldowns?.transform} total={TRANSFORM.COOLDOWN_MS} big testId="slot-f" />
          <SkillSlot icon="list" hotkey="R" name="技能" active={menu === 'skills'} testId="slot-r" />
          <SkillSlot icon="crouch" hotkey="C" name="潛行" active={own?.crouch === true} />
        </div>
      </div>
      <div className="hud-br mimics" data-testid="mimics">
        <p>裝普通</p>
        {MIMICS.map((m, i) => <span key={m.action} className={own?.action === m.action ? 'active' : ''}><Key>{i + 1}</Key><Icon name={m.icon} />{m.name}</span>)}
      </div>
    </>
  );
}
