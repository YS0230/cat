import { useEffect, useMemo, useRef, useState } from 'react';
import { SKILLS } from '@shared/constants/index.ts';
import { MAPS } from '@shared/maps/index.ts';
import { SKILL_IDS, type MapId, type RoomPhase, type SkillId } from '@shared/types/index.ts';
import { commands, useGame } from '../../store/gameStore.ts';
import { Button, Key } from '../components/controls.tsx';
import { Icon } from '../components/Icon.tsx';
import { HelpContent, SettingsForm } from '../components/panels.tsx';
import { NEEDS } from '../copy.ts';
import { useKeys } from '../hooks.ts';
import { Cooldown } from './SkillSlot.tsx';

/** Keys 1-9, 0, -, = in the order of the list. */
const SLOT_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='];
const SLOT_CODES = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal'];
/** The server refuses pranks before the hunt starts. */
const IN_PREPARATION: readonly SkillId[] = ['meow', 'fake_sleep', 'act_npc', 'hide_box'];
/** Usable anywhere first, then the ones that need an object. */
const ORDER: readonly SkillId[] = [...SKILL_IDS].sort((a, b) => Number(SKILLS[a].targets.length > 0) - Number(SKILLS[b].targets.length > 0));

function useFocusOnOpen() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.focus({ preventScroll: true }); }, []);
  return ref;
}

export function SkillMenu({ map, phase }: { map: MapId; phase: RoomPhase }) {
  const cooldowns = useGame((s) => s.self?.cooldowns), prompt = useGame((s) => s.prompt), box = useFocusOnOpen();
  const near = useMemo(() => MAPS[map].interactables.find((i) => i.id === prompt?.objectId)?.skill, [map, prompt?.objectId]);
  const early = (s: SkillId): boolean => phase !== 'PLAYING' && !IN_PREPARATION.includes(s);
  useKeys((e) => { const s = ORDER[SLOT_CODES.indexOf(e.code)]; if (s && !early(s)) commands.useSkill({ skill: s }); });
  return (
    <div ref={box} className="game-menu" role="dialog" aria-label="搗蛋技能" tabIndex={-1} data-testid="menu">
      <header><h2>想做什麼壞事？</h2><Button size="s" onClick={() => commands.resume()} data-testid="resume"><Key>R</Key>關閉</Button></header>
      <div className="skill-grid">
        {ORDER.map((s, i) => (
          <button key={s} type="button" className={`skill-card ${near === s ? 'near' : ''}`} disabled={early(s)} data-testid={`skill-${s}`} onClick={() => commands.useSkill({ skill: s })}>
            <span className="skill-icon"><Icon name={s} /><Cooldown readyAt={cooldowns?.[s] ?? 0} total={SKILLS[s].cooldownMs} /></span>
            <span className="skill-text"><b>{SKILLS[s].name}{SKILLS[s].score > 0 && <em>+{SKILLS[s].score}</em>}</b><span>{SKILLS[s].description}</span></span>
            <span className="skill-need">{early(s) ? '開始後才能用' : near === s ? '就在旁邊' : NEEDS[s] ?? '隨時可用'}</span>
            <Key>{SLOT_KEYS[i]}</Key>
          </button>
        ))}
      </div>
    </div>
  );
}

export function PauseMenu() {
  const role = useGame((s) => s.role), [page, setPage] = useState<'main' | 'settings' | 'help' | 'leave'>('main'), box = useFocusOnOpen();
  const title = { main: '休息一下', settings: '設定', help: '操作說明', leave: '要離開這一局嗎？' }[page];
  return (
    <div className="scrim pause">
      <div ref={box} className={`modal ${page === 'help' ? '' : 'narrow'}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} data-testid="menu">
        <header>{page !== 'main' && <Button icon="back" size="s" onClick={() => setPage('main')} data-testid="pause-back">返回</Button>}<h2>{title}</h2></header>
        <div className="modal-body">
          {page === 'main' && (
            <div className="pause-list">
              <p className="note">遊戲不會暫停，你的角色還站在原地。</p>
              <Button tone="mango" size="l" ears onClick={() => commands.resume()} data-testid="resume">繼續遊戲</Button>
              <Button icon="gear" onClick={() => setPage('settings')} data-testid="pause-settings">設定</Button>
              <Button icon="help" onClick={() => setPage('help')} data-testid="pause-help">操作說明</Button>
              <Button icon="door" onClick={() => setPage('leave')} data-testid="pause-leave">離開遊戲</Button>
            </div>
          )}
          {page === 'settings' && <SettingsForm />}
          {page === 'help' && <HelpContent start={role ?? 'cat'} />}
          {page === 'leave' && (
            <div className="pause-list">
              <p>{role === 'human' ? '你是這局唯一的人類，離開後這一局會直接結束。' : '離開後會失去座位和這局的分數。'}</p>
              <Button tone="bean" onClick={() => commands.leaveRoom()} data-testid="leave">離開遊戲</Button>
              <Button onClick={() => setPage('main')} data-testid="stay">留下來</Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
