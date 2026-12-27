import { useEffect, useRef, useState } from 'react';
import { useGame } from '../../store/gameStore.ts';
import { Button, Modal } from '../components/controls.tsx';

/** Covers the game while the socket is down, and explains a room that is gone afterwards. */
export function ConnectionOverlay() {
  const net = useGame((s) => s.net), inRoom = useGame((s) => s.room !== null), notice = useGame((s) => s.notice);
  const [slow, setSlow] = useState(false), everOpen = useRef(false);
  if (net === 'open') everOpen.current = true;
  const down = net !== 'open' && everOpen.current;
  useEffect(() => {
    setSlow(false);
    if (!down) return;
    // A blip shorter than this heals before anyone notices.
    const t = setTimeout(() => setSlow(true), 700);
    return () => clearTimeout(t);
  }, [down]);

  if (net === 'open' && notice === 'room_lost') {
    const close = (): void => useGame.getState().set({ notice: null });
    return <Modal title="原本的房間已經結束" onClose={close} className="narrow" testId="room-lost"><p>離線太久，或伺服器剛重新啟動，所以房間不在了。再開一間就能繼續玩。</p><Button tone="mango" onClick={close} data-testid="room-lost-ok">知道了</Button></Modal>;
  }
  if (!down || !slow || (!inRoom && net !== 'closed' && notice !== 'shutdown')) return null;
  const replaced = net === 'closed';
  return (
    <div className="scrim offline" role="alertdialog" aria-label="連線中斷" data-testid="offline">
      <div className="offline-card">
        {!replaced && <span className="yarn" aria-hidden="true" />}
        <h2>{replaced ? '遊戲已在其他視窗開啟' : notice === 'shutdown' ? '伺服器正在重新啟動' : '連線斷了，正在找線頭'}</h2>
        <p>{replaced ? '這個視窗已停止連線。想在這裡繼續玩，請重新整理。' : notice === 'shutdown' ? '通常一分鐘內就會恢復。進行中的房間會結束，請再開一間。' : '會自動重新連線，並替你保留座位 60 秒。'}</p>
        {replaced && <Button tone="mango" onClick={() => location.reload()} data-testid="reload">重新整理</Button>}
      </div>
    </div>
  );
}
