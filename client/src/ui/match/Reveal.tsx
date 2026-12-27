import { useRef } from 'react';
import type { Role, RoomInfo } from '@shared/types/index.ts';
import { MAPS } from '@shared/maps/index.ts';
import { useGame } from '../../store/gameStore.ts';
import { TIPS } from '../copy.ts';
import { serverNow, setText, useTicker } from '../hooks.ts';

const TEXT: Record<Role, { title: string; line: string; rules: readonly string[] }> = {
  cat: { title: '貓咪', line: '裝作什麼都不知道', rules: ['混進貓群，學他們走路、坐下、舔毛', '趁人類沒看見搗蛋，小心留下腳印', '被抓到會重生，分數不會不見'] },
  human: { title: '人類', line: '這屋子裡有人在演戲', rules: ['專心抓貓：看行為，跟著腳印走', '靠近可疑的貓，按 Q 抓捕', '抓錯會被纏住，看準再出手'] },
};

/** Shown over the stage scene while the match loads behind it. */
export function Reveal({ role, room }: { role: Role; room: RoomInfo }) {
  const t = TEXT[role], num = useRef<HTMLSpanElement>(null), progress = useGame((s) => (s.loading.active ? s.loading.progress : 1));
  useTicker(() => setText(num, String(Math.max(1, Math.ceil((room.phaseEndsAt - serverNow()) / 1000)))));
  return (
    <main className={`reveal ${role}`} data-testid="reveal">
      <div className="reveal-card">
        <p>這一局，你是</p>
        <h1>{t.title}</h1>
        <p className="reveal-line">{t.line}</p>
        <ul>{t.rules.map((r) => <li key={r}>{r}</li>)}</ul>
        <p className="reveal-map">{MAPS[room.map].name.zh}<span ref={num} className="reveal-count" /></p>
        <div className="bar" aria-hidden="true"><i style={{ transform: `scaleX(${progress})` }} /></div>
      </div>
    </main>
  );
}

/** The last beats of the countdown, over the game itself. */
export function BigCount({ endsAt }: { endsAt: number }) {
  const el = useRef<HTMLDivElement>(null);
  useTicker(() => setText(el, String(Math.max(1, Math.ceil((endsAt - serverNow()) / 1000)))));
  return <div ref={el} className="big-count" aria-hidden="true" />;
}

export function Loading() {
  const { progress, text } = useGame((s) => s.loading), tip = useRef(TIPS[Math.floor(Math.random() * TIPS.length)]);
  return (
    <main className="loading" data-testid="loading">
      <div className="yarn" aria-hidden="true" />
      <h1>{text || '貓咪們正在就定位…'}</h1>
      <div className="bar" role="progressbar" aria-label="載入進度" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}><i style={{ transform: `scaleX(${Math.max(0.04, progress)})` }} /></div>
      <p>{tip.current}</p>
    </main>
  );
}
