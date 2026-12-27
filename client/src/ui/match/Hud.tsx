import { useEffect, useState } from 'react';
import type { Role, RoomInfo } from '@shared/types/index.ts';
import { useGame } from '../../store/gameStore.ts';
import { Key } from '../components/controls.tsx';
import { useUi } from '../uiStore.ts';
import { CatHud } from './CatHud.tsx';
import { HumanHud } from './HumanHud.tsx';
import { CornerHints, PausedTimer, PauseNotice, TeamScore, Timer } from './HudParts.tsx';
import { PauseMenu, SkillMenu } from './Menus.tsx';
import { BigCount } from './Reveal.tsx';
import { Scoreboard } from './Scoreboard.tsx';

function PrepGuide({ role }: { role: Role }) {
  return role === 'cat'
    ? <div className="guide" data-testid="prep-guide"><b>開場的毛色是隨機的，人類認不出你</b><p><span><Key>F</Key>變成最近那隻貓的樣子</span><span><Key>1</Key>–<Key>5</Key>學普通貓的姿勢</span><span>走進貓群，別落單</span></p></div>
    : <div className="guide" data-testid="prep-guide"><b>貓咪正在換毛、找位置</b><p><span>四處走走，記住家裡的路</span><span><Key>右鍵</Key>拉近觀察</span><span>時間到才能抓捕</span></p></div>;
}

/** The mouse can only be captured by a click, so say so when it is free. */
function useMouseFree(on: boolean): boolean {
  const [free, setFree] = useState(document.pointerLockElement === null);
  useEffect(() => {
    const h = (): void => setFree(document.pointerLockElement === null);
    document.addEventListener('pointerlockchange', h);
    return () => document.removeEventListener('pointerlockchange', h);
  }, []);
  return on && free;
}

export function Hud({ room, role, counting }: { room: RoomInfo; role: Role; counting: boolean }) {
  const menu = useGame((s) => s.menu), selfId = useGame((s) => s.selfId), score = useGame((s) => s.self?.score ?? 0), board = useUi((s) => s.scoreboard);
  const mouseFree = useMouseFree(menu === 'none');
  useEffect(() => {
    const set = (on: boolean) => (e: KeyboardEvent | FocusEvent): void => {
      if (e instanceof KeyboardEvent) {
        // Menus need Tab for moving between buttons.
        if (e.code !== 'Tab' || (on && useGame.getState().menu !== 'none')) return;
        e.preventDefault();
      }
      if (useUi.getState().scoreboard !== on) useUi.getState().set({ scoreboard: on });
    };
    const down = set(true), up = set(false);
    addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('blur', up);
    return () => { removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', up); useUi.getState().set({ scoreboard: false }); };
  }, []);
  return (
    <div className={`hud role-${role} ${menu !== 'none' ? 'dimmed' : ''}`} data-testid="hud" data-phase={room.phase}>
      <div className="hud-tc">{room.pause ? <><PausedTimer pause={room.pause} /><TeamScore role={role} /><PauseNotice pause={room.pause} role={role} /></> : <><Timer phase={room.phase} endsAt={room.phaseEndsAt} />{room.phase === 'PLAYING' && <TeamScore role={role} />}</>}{room.phase === 'PREPARATION' && menu === 'none' && <PrepGuide role={role} />}</div>
      <CornerHints />
      {role === 'cat' ? <CatHud room={room} /> : <HumanHud room={room} />}
      {counting && <BigCount endsAt={room.phaseEndsAt} />}
      {mouseFree && !counting && !board && <p className="click-hint" data-testid="click-hint">點一下畫面，用滑鼠轉動視角</p>}
      {board && menu === 'none' && <Scoreboard room={room} role={role} selfId={selfId} score={score} />}
      {menu === 'skills' && role === 'cat' && <SkillMenu map={room.map} phase={room.phase} />}
      {menu === 'pause' && <PauseMenu />}
    </div>
  );
}
