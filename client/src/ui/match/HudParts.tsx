import { useEffect, useRef } from 'react';
import { FINAL_RUSH } from '@shared/constants/index.ts';
import type { Role, RoomInfo, RoomPause, RoomPhase } from '@shared/types/index.ts';
import { useGame } from '../../store/gameStore.ts';
import { Icon } from '../components/Icon.tsx';
import { Key } from '../components/controls.tsx';
import { mmss, serverNow, setText, useTicker } from '../hooks.ts';
import { reducedMotion } from '../motion.ts';

const PHASE_TEXT: Partial<Record<RoomPhase, string>> = { COUNTDOWN: '即將開始', PREPARATION: '準備時間', PLAYING: '剩餘時間' };

export function Timer({ phase, endsAt }: { phase: RoomPhase; endsAt: number }) {
  const box = useRef<HTMLDivElement>(null), num = useRef<HTMLElement>(null), label = useRef<HTMLSpanElement>(null);
  useTicker(() => {
    const left = endsAt - serverNow();
    setText(num, mmss(left));
    setText(label, phase === 'PLAYING' && left <= FINAL_RUSH.MS ? `最後衝刺，分數 ×${FINAL_RUSH.FACTOR}` : PHASE_TEXT[phase] ?? '');
    box.current?.classList.toggle('urgent', phase === 'PLAYING' && left < 30_000);
  });
  return <div ref={box} className={`timer ${phase.toLowerCase()}`} role="timer" data-testid="timer"><span ref={label} /><strong ref={num} /></div>;
}

/** Replaces the clock while everybody waits for the human's connection. */
export function PausedTimer({ pause }: { pause: RoomPause }) {
  return <div className="timer playing" role="timer" data-testid="timer"><span>暫停中</span><strong>{mmss(pause.leftMs)}</strong></div>;
}
export function PauseNotice({ pause, role }: { pause: RoomPause; role: Role }) {
  const sec = useRef<HTMLElement>(null), back = pause.state === 'back';
  useTicker(() => setText(sec, String(Math.max(0, Math.ceil((pause.until - serverNow()) / 1000)))));
  const title = role === 'human' ? '歡迎回來，大家都在等你' : back ? '人類回來了，準備繼續' : '人類斷線了，遊戲暫停';
  return (
    <div className="guide" role="status" data-testid="paused">
      <b>{title}</b>
      <p>{!back && <span>時間、冷卻和分數都停住了</span>}<span>{back ? '' : '最多再等'}<b ref={sec} />{back ? '秒後繼續' : '秒'}</span></p>
    </div>
  );
}

/** Both sides' running totals, counted like the results. */
export function TeamScore({ role }: { role: Role }) {
  const cat = useGame((s) => s.self?.teams.cat ?? 0), human = useGame((s) => s.self?.teams.human ?? 0), factor = useGame((s) => s.self?.teams.factor ?? 1);
  return (
    <div className="teams" data-testid="teams" aria-label={`貓咪 ${cat} 分，人類 ${human} 分`}>
      <span className={`cat ${role === 'cat' ? 'mine' : ''}`}>貓咪<b data-testid="team-cat">{cat}</b></span>
      <span className={`human ${role === 'human' ? 'mine' : ''}`}><b data-testid="team-human">{human}</b>人類{factor !== 1 && <small>×{factor}</small>}</span>
    </div>
  );
}

/** Every cat player's points. Names only: the lobby portrait is not the look on the field. */
export function CatScores({ room, selfId }: { room: RoomInfo; selfId: string }) {
  const cats = room.players.filter((p) => p.role === 'cat').sort((a, b) => b.score - a.score);
  if (room.phase !== 'PLAYING') return null;
  return <ol className="cat-scores" aria-label="貓咪分數" data-testid="cat-scores">{cats.map((p) => <li key={p.id} className={p.id === selfId ? 'mine' : ''}><span>{p.name}</span><b>{p.score}</b></li>)}</ol>;
}

/** Counts up to the new score and floats what was gained. */
export function Score({ label }: { label: string }) {
  const score = useGame((s) => s.self?.score ?? 0), gains = useGame((s) => s.toasts).filter((t) => t.tone === 'score');
  const num = useRef<HTMLElement>(null), shown = useRef(score);
  useEffect(() => {
    const from = shown.current, el = num.current, start = performance.now();
    if (!el) return;
    if (from === score || reducedMotion()) { shown.current = score; el.textContent = String(score); return; }
    el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.22)' }, { transform: 'scale(1)' }], { duration: 380, easing: 'ease-out' });
    let raf = 0;
    const step = (now: number): void => {
      const k = Math.min(1, (now - start) / 550);
      shown.current = Math.round(from + (score - from) * (1 - (1 - k) ** 3));
      el.textContent = String(shown.current);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [score]);
  return (
    <div className="score" data-testid="score">
      <span>{label}</span><strong ref={num}>{shown.current}</strong>
      <div className="gains" aria-live="polite">{gains.map((g) => <p key={g.id} className={g.text.startsWith('-') ? 'minus' : ''}>{g.text}</p>)}</div>
    </div>
  );
}

export function Task() {
  const task = useGame((s) => s.self?.task ?? null), guide = useGame((s) => s.guide);
  if (!task) return null;
  return (
    <div className={`task ${task.done ? 'done' : ''}`} data-testid="task">
      <p><b>{task.done ? '任務完成' : '任務'}</b>{task.text}<em>+{task.reward}</em></p>
      <div className="task-row">
        <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={task.goal} aria-valuenow={task.progress} aria-label={task.text}><i style={{ transform: `scaleX(${Math.min(1, task.progress / task.goal)})` }} /></div>
        <span className="task-count">{Math.floor(task.progress)} / {task.goal}</span>
      </div>
      {guide && <p className={`task-guide ${guide.near ? 'near' : ''}`} data-testid="task-guide"><Icon name={guide.metres === null ? 'paw' : 'goal'} />{guide.text}{!guide.near && guide.metres !== null && <span>{guide.metres} 公尺</span>}</p>}
    </div>
  );
}

export function Stamina() {
  const v = useGame((s) => Math.round((s.self?.move.stamina ?? 1) * 20) / 20);
  return (
    <div className={`stamina ${v < 0.2 ? 'low' : ''}`}>
      <Key>Shift</Key>
      <div className="bar" role="progressbar" aria-label="體力" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)}><i style={{ transform: `scaleX(${v})` }} /></div>
    </div>
  );
}

export function Prompt({ verb, note = '' }: { verb: string; note?: string }) {
  const prompt = useGame((s) => s.prompt), menu = useGame((s) => s.menu), act = useGame((s) => s.act);
  if (!prompt || menu !== 'none') return null;
  return <div className="prompt" data-testid="prompt"><Key>{act?.do === 'object' && act.id === prompt.objectId ? 'Q' : 'E'}</Key><span>{verb}<b>{prompt.label}</b>{note && <em>{note}</em>}</span></div>;
}

export function CornerHints() {
  const rtt = useGame((s) => Math.round(s.rtt / 5) * 5);
  return (
    <div className="corner">
      <span><Key>Tab</Key>計分板</span><span><Key>Esc</Key>選單</span>
      <span className={`ping ${rtt > 180 ? 'bad' : ''}`}><Icon name="plug" />{rtt || '<5'} ms</span>
    </div>
  );
}
