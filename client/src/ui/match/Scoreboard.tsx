import type { Role, RoomInfo } from '@shared/types/index.ts';
import { Portrait } from '../components/controls.tsx';

/** Held open with Tab. The hunter gets the cats' scores a little late. */
export function Scoreboard({ room, role, selfId, score }: { room: RoomInfo; role: Role; selfId: string; score: number }) {
  const rows = [...room.players].sort((a, b) => Number(a.role === 'human') - Number(b.role === 'human') || b.score - a.score);
  return (
    <section className="scoreboard" aria-label="計分板" data-testid="scoreboard">
      <h2>計分板<small>房間 {room.code}</small></h2>
      <ol>
        {rows.map((p) => (
          <li key={p.id} className={`${p.id === selfId ? 'me' : ''} ${p.connected ? '' : 'lost'}`}>
            <Portrait who={p.role === 'human' ? 'human' : p.skin} /><span className="player-name"><span>{p.name}</span>{p.id === selfId && <em>你</em>}</span>
            <span>{p.role === 'human' ? '人類' : '貓咪'}{!p.connected && '・斷線'}</span>
            <b>{p.id === selfId ? score : p.score}</b>
          </li>
        ))}
      </ol>
      <p className="note">{role === 'human' ? '貓咪的分數約 5 秒更新一次' : '頭像是大廳選的貓，不是場上的樣子'}</p>
    </section>
  );
}
