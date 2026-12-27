import { useRef } from 'react';
import { humanScoreMultiplier } from '@shared/constants/index.ts';
import type { GameResults, MapId, PlayerResult, RoomInfo } from '@shared/types/index.ts';
import { commands, useGame } from '../../store/gameStore.ts';
import { BotTag, Button, Portrait } from '../components/controls.tsx';
import { Icon } from '../components/Icon.tsx';
import { MAP_SHORT } from '../copy.ts';
import { serverNow, setText, useTicker } from '../hooks.ts';

const TITLE = { cat: '貓咪獲勝', human: '人類獲勝', draw: '不分勝負' } as const;
const LINE = {
  cat: '整個家都亂了，沒有一隻貓承認',
  human: '演技再好，也逃不過這雙眼睛',
  draw: '貓和人類決定假裝這件事沒發生過',
} as const;

const stats = (p: PlayerResult): [string, number][] => p.role === 'human'
  ? [['抓到', p.catches]]
  : [['搗蛋', p.mischief], ['逃脫', p.escapes], ['騙過人類', p.deceptions], ['被抓', p.timesCaught]];

function Teams({ r, map }: { r: GameResults; map: MapId }) {
  const cats = r.players.filter((p) => p.role === 'cat').length, k = humanScoreMultiplier(cats, map), human = r.players.find((p) => p.role === 'human');
  const total = Math.max(1, r.catTeamScore + r.humanTeamScore);
  return (
    <div className="teams">
      <div className="team-scores">
        <p className="cat"><span>貓咪隊</span><strong data-testid="cat-team">{r.catTeamScore}</strong></p>
        <p className="human"><span>人類</span><strong data-testid="human-team">{r.humanTeamScore}</strong></p>
      </div>
      <div className="tug" aria-hidden="true"><i style={{ flexGrow: Math.max(0.04, r.catTeamScore / total) }} /><i style={{ flexGrow: Math.max(0.04, r.humanTeamScore / total) }} /></div>
      {human && k > 1 && <p className="note" data-testid="multiplier">人類 {human.score} 分 × {k}：一個人在{MAP_SHORT[map]}對付 {cats} 隻貓，貓越多、地圖越大，加權越高</p>}
    </div>
  );
}

export function Results({ results, room }: { results: GameResults | null; room: RoomInfo }) {
  const selfId = useGame((s) => s.selfId), left = useRef<HTMLSpanElement>(null), host = room.players.find((p) => p.isHost);
  const isBot = (id: string): boolean => room.players.some((p) => p.id === id && p.isBot);
  useTicker(() => setText(left, String(Math.max(0, Math.ceil((room.phaseEndsAt - serverNow()) / 1000)))));
  const mvp = results?.players.find((p) => p.id === results.mvpId);
  return (
    <main className={`results ${results?.winner ?? 'draw'}`} data-testid="results">
      <header className="results-title"><h1>{results ? TITLE[results.winner] : '這一局結束了'}</h1><p>{results ? LINE[results.winner] : '你回來時已經結算完畢'}</p></header>
      <section className="results-panel" aria-label="結算">
        {results && <>
          <Teams r={results} map={room.map} />
          {mvp && <div className="mvp" data-testid="mvp"><Portrait who={mvp.role === 'human' ? 'human' : mvp.skin} /><p><span>本局 MVP</span><b className="player-name"><span>{mvp.name}</span>{isBot(mvp.id) && <BotTag />}</b></p><strong>{mvp.score}</strong><Icon name="crown" /></div>}
          <ol className="rows">
            {results.players.map((p) => (
              <li key={p.id} className={p.id === selfId ? 'me' : ''}>
                <Portrait who={p.role === 'human' ? 'human' : p.skin} />
                <span className="player-name"><span>{p.name}</span>{p.id === selfId && <em>你</em>}{isBot(p.id) && <BotTag />}</span>
                <dl>{stats(p).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
                <b>{p.score}</b>
              </li>
            ))}
          </ol>
        </>}
        <footer>
          <p className="note" role="status">{host?.id === selfId ? '回房間再來一局' : `等房主 ${host?.name ?? ''} 按下再玩一次`}<br /><span ref={left} /> 秒後自動回到房間</p>
          <Button icon="door" onClick={() => commands.leaveRoom()} data-testid="leave">離開</Button>
          {host?.id === selfId && <Button tone="mango" size="l" ears onClick={() => commands.playAgain()} data-testid="play-again">再玩一次</Button>}
        </footer>
      </section>
    </main>
  );
}
