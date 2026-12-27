import { useEffect, useRef, useState, type RefObject } from 'react';
import { useGame } from '../store/gameStore.ts';

export const serverNow = (): number => Date.now() + useGame.getState().clockOffset;

/** One timer for every clock on screen. Callbacks write to the DOM directly, so ticking never re-renders React. */
const tickers = new Set<() => void>();
let timer = 0;
export function useTicker(fn: () => void): void {
  const latest = useRef(fn);
  latest.current = fn;
  useEffect(() => {
    const run = (): void => latest.current();
    run();
    tickers.add(run);
    if (!timer) timer = window.setInterval(() => { for (const t of tickers) t(); }, 100);
    return () => {
      tickers.delete(run);
      if (!tickers.size) { clearInterval(timer); timer = 0; }
    };
  }, []);
}

/** Re-renders once, when `until` (server time) minus `lead` has passed. */
export function usePassed(until: number, lead = 0): boolean {
  const check = (): boolean => until > 0 && serverNow() >= until - lead;
  const [passed, setPassed] = useState(check);
  useEffect(() => {
    setPassed(check());
    if (!until) return;
    const t = setTimeout(() => setPassed(true), Math.max(0, until - lead - serverNow()));
    return () => clearTimeout(t);
  }, [until, lead]);
  return passed;
}

export function setText(ref: RefObject<HTMLElement | null>, text: string): void {
  if (ref.current && ref.current.textContent !== text) ref.current.textContent = text;
}

export const mmss = (ms: number): string => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** Window key handler that ignores typing and repeats. */
export function useKeys(fn: (e: KeyboardEvent) => void, on = true): void {
  const latest = useRef(fn);
  latest.current = fn;
  useEffect(() => {
    if (!on) return;
    const h = (e: KeyboardEvent): void => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || (e.target instanceof HTMLInputElement && e.target.type === 'text')) return;
      latest.current(e);
    };
    addEventListener('keydown', h);
    return () => removeEventListener('keydown', h);
  }, [on]);
}
