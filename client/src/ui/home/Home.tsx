import { useRef, useState } from 'react';
import { ROOM } from '@shared/constants/index.ts';
import { commands, useGame } from '../../store/gameStore.ts';
import { Button, IconButton, Portrait, Segmented } from '../components/controls.tsx';
import { Logo } from '../components/Logo.tsx';
import { MapPicker, RolePicker } from '../components/panels.tsx';
import { DIFFICULTY } from '../copy.ts';
import { cleanCode, useUi } from '../uiStore.ts';

const NET_TEXT = { open: '已連線', connecting: '連線中…', reconnecting: '重新連線中…', closed: '未連線' } as const;

export function NetBadge() {
  const net = useGame((s) => s.net);
  // The raw status is kept for tests; people read the Chinese.
  return <p className={`net ${net}`} data-testid="net" role="status"><i /><span>{NET_TEXT[net]}</span><span className="sr" aria-hidden="true">{net}</span></p>;
}

export function Home() {
  const net = useGame((s) => s.net), ui = useUi();
  const [code, setCode] = useState(ui.invite), [problem, setProblem] = useState<'name' | 'code' | null>(null), [busy, setBusy] = useState(false);
  const nameBox = useRef<HTMLInputElement>(null), codeBox = useRef<HTMLInputElement>(null);
  const offline = net !== 'open' || busy, name = ui.name.trim();

  /** Checks the name, then blocks double clicks until the server had time to answer. */
  const go = (send: () => void): void => {
    if (!name) { setProblem('name'); nameBox.current?.focus(); commands.uiSound?.('ui_error'); return; }
    setProblem(null); setBusy(true); setTimeout(() => setBusy(false), 900);
    send();
  };
  const join = (): void => {
    if (code.length < ROOM.CODE_LENGTH) { setProblem('code'); codeBox.current?.focus(); commands.uiSound?.('ui_error'); return; }
    go(() => commands.joinRoom({ code, name, skin: ui.skin }));
  };

  return (
    <main className="home">
      <div className="home-brand">
        <h1><Logo /><span className="logo-zh">喵星人的偽裝大作戰</span></h1>
      </div>
      <nav className="home-tools" aria-label="其他">
        <Button icon="help" size="s" onClick={() => ui.set({ dialog: 'help' })} data-testid="open-help">操作說明</Button>
        <IconButton icon="gear" label="設定" size="s" onClick={() => ui.set({ dialog: 'settings' })} data-testid="open-settings" />
      </nav>
      <section className="home-panel" aria-label="開始">
        <div className="who">
          <button type="button" className="who-cat" onClick={() => { commands.uiSound?.('ui_click'); ui.set({ view: 'collection', preview: { skin: ui.skin, move: 'none' } }); }} aria-label="換一隻貓" title="換一隻貓"><Portrait who={ui.skin} /></button>
          <label className="field"><span>你的名字</span>
            <input ref={nameBox} type="text" data-testid="name" value={ui.name} maxLength={ROOM.NAME_MAX} autoComplete="off" spellCheck={false}
              aria-invalid={problem === 'name'} aria-describedby="name-hint" onChange={(e) => { setProblem(null); ui.set({ name: e.target.value }); }} />
          </label>
          <p id="name-hint" className="hint" role="alert">{problem === 'name' ? '先取個名字，才知道是誰被抓到' : ''}</p>
        </div>

        {ui.invite ? (
          <div className="invite">
            <p>朋友邀請你加入房間 <b>{ui.invite}</b></p>
            <Button tone="mango" size="l" ears disabled={offline} onClick={() => go(() => commands.joinRoom({ code: ui.invite, name, skin: ui.skin }))} data-testid="join-invite">加入朋友的房間</Button>
          </div>
        ) : (
          <Button tone="mango" size="l" ears className="wide" disabled={offline} onClick={() => go(() => commands.joinRoom({ code: '', name, skin: ui.skin, quick: true }))} data-testid="quick">開始遊戲</Button>
        )}

        <div className="solo">
          <RolePicker roles={['cat', 'human']} value={ui.solo.role} onChange={(role) => ui.set({ solo: { ...ui.solo, role } })} />
          <button type="button" className="solo-setup" title="調整電腦玩家" onClick={() => { commands.uiSound?.('ui_click'); ui.set({ dialog: 'solo' }); }} data-testid="solo-setup">{ui.solo.players} 人・{DIFFICULTY[ui.solo.difficulty].name}</button>
          <Button tone="blue" disabled={offline} onClick={() => go(() => commands.createRoom({ name, skin: ui.skin, isPublic: false, map: ui.map, solo: ui.solo }))} data-testid="solo">單人練習</Button>
        </div>

        <form className="join" onSubmit={(e) => { e.preventDefault(); join(); }}>
          <label className="field"><span>房間代碼</span>
            <input ref={codeBox} type="text" data-testid="code" className="code" value={code} placeholder="ABCDE" autoComplete="off" spellCheck={false} aria-invalid={problem === 'code'}
              onChange={(e) => { setProblem(null); setCode(cleanCode(e.target.value)); }} />
          </label>
          <Button type="submit" tone="ink" disabled={offline} data-testid="join">加入房間</Button>
          <p className="hint" role="alert">{problem === 'code' ? `代碼是 ${ROOM.CODE_LENGTH} 個字，請再確認一次` : ''}</p>
        </form>

        <div className="create">
          <MapPicker value={ui.map} onChange={(map) => ui.set({ map })} />
          <div className="create-row">
            <Segmented label="誰可以加入" value={ui.isPublic ? 'public' : 'private'} onChange={(v) => ui.set({ isPublic: v === 'public' })}
              options={[{ value: 'private', label: '私人', icon: 'lock', testId: 'private' }, { value: 'public', label: '公開', icon: 'globe', testId: 'public' }]} />
            <Button tone="ink" disabled={offline} onClick={() => go(() => commands.createRoom({ name, skin: ui.skin, isPublic: ui.isPublic, map: ui.map }))} data-testid="create">建立房間</Button>
          </div>
        </div>
      </section>
      <div className="home-foot">
        <Button icon="paw" onClick={() => ui.set({ view: 'collection', preview: { skin: ui.skin, move: 'none' } })} data-testid="open-collection">角色收藏</Button>
        <NetBadge />
      </div>
    </main>
  );
}
