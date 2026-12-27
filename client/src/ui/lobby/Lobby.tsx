import { useState } from 'react';
import { CAT_SKINS, ROOM } from '@shared/constants/index.ts';
import { MAPS } from '@shared/maps/index.ts';
import { CAT_SKIN_IDS, type PlayerInfo, type RoomInfo } from '@shared/types/index.ts';
import { commands, useGame } from '../../store/gameStore.ts';
import { BotTag, Button, IconButton, Portrait } from '../components/controls.tsx';
import { Icon } from '../components/Icon.tsx';
import { DifficultyPicker, MapPicker, RolePicker } from '../components/panels.tsx';
import { DIFFICULTY } from '../copy.ts';
import { useUi } from '../uiStore.ts';

/** Same conditions as the server's start(), so the reason shown is the real one. */
export function startBlocker(room: RoomInfo): string | null {
  const online = room.players.filter((p) => p.connected), missing = ROOM.MIN_PLAYERS - online.length;
  if (missing > 0) return `還差 ${missing} 位，邀請朋友或加入電腦就能開始`;
  const waiting = online.filter((p) => !p.isHost && !p.ready);
  if (waiting.length === 1) return `等 ${waiting[0]?.name} 按下準備`;
  return waiting.length ? `還有 ${waiting.length} 位玩家沒準備好` : null;
}

/** How the server will pick the human, see Room.drawHuman. */
function roleNote(room: RoomInfo): string {
  const online = room.players.filter((p) => p.connected), wanting = online.filter((p) => p.wish === 'human').length;
  if (wanting > 1) return `${wanting} 位想當人類，開場隨機選出 1 位`;
  if (wanting === 1) return '人類只有 1 位，其他人都是貓';
  return online.every((p) => p.wish === 'cat') ? '大家都想當貓，開場隨機選 1 位當人類' : '沒有人指定當人類，從選隨機的玩家和電腦中選出';
}

async function copy(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* http or denied: use the old way */ }
  const t = document.createElement('textarea');
  t.value = text;
  document.body.append(t);
  t.select();
  const ok = document.execCommand('copy');
  t.remove();
  return ok;
}

function RoomCode({ code }: { code: string }) {
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);
  const run = (kind: 'code' | 'link') => async (): Promise<void> => {
    const ok = await copy(kind === 'code' ? code : `${location.origin}${location.pathname}?room=${code}`);
    if (!ok) { useGame.getState().toast('無法複製，請手動選取房間代碼', 'bad'); return; }
    setCopied(kind);
    setTimeout(() => setCopied(null), 1600);
  };
  return (
    <div className="room-code">
      <span>房間代碼</span>
      <strong data-testid="room-code">{code}</strong>
      <Button size="s" icon={copied === 'code' ? 'check' : 'copy'} onClick={run('code')} data-testid="copy-code">{copied === 'code' ? '已複製' : '複製代碼'}</Button>
      <Button size="s" tone="mango" icon={copied === 'link' ? 'check' : 'link'} onClick={run('link')} data-testid="copy-link">{copied === 'link' ? '已複製' : '邀請連結'}</Button>
    </div>
  );
}

function PlayerRow({ p, self, onRemove }: { p: PlayerInfo; self: boolean; onRemove: (() => void) | null }) {
  const state = !p.connected ? 'lost' : p.isHost ? 'host' : p.ready ? 'ready' : 'waiting';
  const text = { lost: '斷線中', host: '房主', ready: '準備好了', waiting: '還沒準備' }[state];
  return (
    <li className={`player ${state}`}>
      <Portrait who={p.skin} />
      <span className="player-name"><span>{p.name}</span>{self && <em>你</em>}{p.isBot && <BotTag />}{p.wish !== 'random' && <em className={`wish-${p.wish}`} data-testid={`wish-${p.wish}`}>{p.wish === 'human' ? '想當人類' : '想當貓'}</em>}</span>
      <span className="player-end"><span className="player-state"><Icon name={state === 'lost' ? 'plug' : state === 'host' ? 'crown' : state === 'ready' ? 'check' : 'clock'} />{text}</span>
        {onRemove && <button type="button" className="remove" aria-label={`移走 ${p.name}`} title="移走這位電腦" onClick={() => { commands.uiSound?.('ui_click'); onRemove(); }} data-testid="remove-bot"><Icon name="close" /></button>}
      </span>
      {p.isHost && <span className="sr" aria-hidden="true">👑</span>}{p.ready && <span className="sr" aria-hidden="true">✅</span>}
    </li>
  );
}

export function Lobby({ room }: { room: RoomInfo }) {
  const selfId = useGame((s) => s.selfId), ui = useUi(), [picking, setPicking] = useState(false);
  const me = room.players.find((p) => p.id === selfId), blocker = startBlocker(room), map = MAPS[room.map], host = me?.isHost === true;
  const bots = room.players.filter((p) => p.isBot).length;
  return (
    <main className="lobby">
      <header className="lobby-top">
        <Button icon="back" size="s" onClick={() => commands.leaveRoom()} data-testid="leave">離開</Button>
        <RoomCode code={room.code} />
        <span className="lobby-kind"><Icon name={room.isPublic ? 'globe' : 'lock'} />{room.isPublic ? '公開房間' : '私人房間'}</span>
        <IconButton icon="help" label="操作說明" size="s" onClick={() => ui.set({ dialog: 'help' })} data-testid="open-help" />
        <IconButton icon="gear" label="設定" size="s" onClick={() => ui.set({ dialog: 'settings' })} data-testid="open-settings" />
      </header>

      <section className="lobby-players" aria-label="玩家">
        <h2>嫌疑貓名單<small>{room.players.length} / {ROOM.MAX_PLAYERS}</small></h2>
        <ul data-testid="players">{room.players.map((p) => <PlayerRow key={p.id} p={p} self={p.id === selfId} onRemove={host && p.isBot ? () => commands.removeBot(p.id) : null} />)}</ul>
        {room.players.length < ROOM.MAX_PLAYERS && (
          <div className="add-bot">
            <p className="note">{host ? '也能把邀請連結傳給朋友' : `把邀請連結傳給朋友，最多 ${ROOM.MAX_PLAYERS} 人同樂`}</p>
            {host && <Button size="s" tone="ink" icon="plus" onClick={() => commands.addBot()} data-testid="add-bot">加入電腦</Button>}
          </div>
        )}
      </section>

      <section className="lobby-map" aria-label="地圖">
        <h2>{map.name.zh}</h2>
        <p>{map.description}</p>
        <MapPicker value={room.map} disabled={!host} onChange={(m) => commands.setMap(m)} />
        <p className="note">{host ? '你是房主，由你挑選地圖' : '由房主挑選地圖'}</p>
        <div className="lobby-bots" data-testid="role-settings">
          <div><h3>你想扮演</h3><RolePicker roles={['random', 'cat', 'human']} value={me?.wish ?? 'random'} onChange={(r) => commands.setRole(r)} /></div>
          <p className="note" data-testid="role-note">{roleNote(room)}</p>
        </div>
        {bots > 0 && (
          <div className="lobby-bots" data-testid="bot-settings">
            <div><h3>電腦難度</h3>{host ? <DifficultyPicker value={room.botDifficulty} onChange={(d) => commands.setDifficulty(d)} /> : <b>{DIFFICULTY[room.botDifficulty].name}</b>}</div>
          </div>
        )}
      </section>

      <footer className="lobby-foot">
        <div className="my-cat">
          <Button icon="paw" aria-expanded={picking} onClick={() => setPicking(!picking)} data-testid="pick-skin">{me ? CAT_SKINS[me.skin].name : '換貓咪'}</Button>
          {picking && (
            <div className="skin-strip" role="radiogroup" aria-label="貓咪外觀">
              {CAT_SKIN_IDS.map((s) => (
                <button key={s} type="button" role="radio" aria-checked={s === me?.skin} aria-label={CAT_SKINS[s].name} title={CAT_SKINS[s].name} data-testid={`skin-${s}`}
                  onClick={() => { commands.uiSound?.('ui_click'); commands.setSkin(s); ui.set({ skin: s }); }}><Portrait who={s} /></button>
              ))}
            </div>
          )}
          <p className="note">開場會隨機換一身毛，免得人類在這裡認出你</p>
        </div>
        <div className="lobby-go">
          <p className="go-reason" role="status">{host ? blocker ?? '大家都準備好了' : me?.ready ? '等房主開始遊戲' : '準備好就按下按鈕'}</p>
          {host
            ? <Button tone="mango" size="l" ears disabled={blocker !== null} onClick={() => commands.start()} data-testid="start">開始遊戲</Button>
            : <Button tone={me?.ready ? 'milk' : 'mango'} size="l" ears aria-pressed={me?.ready} onClick={() => commands.ready(!me?.ready)} data-testid="ready">{me?.ready ? '取消準備' : '準備好了'}</Button>}
        </div>
      </footer>
    </main>
  );
}
