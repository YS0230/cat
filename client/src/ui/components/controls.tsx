import { useEffect, useId, useRef, type ButtonHTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';
import type { CatSkinId, Role } from '@shared/types/index.ts';
import { commands } from '../../store/gameStore.ts';
import { Icon, type IconName } from './Icon.tsx';

const click = (): void => commands.uiSound?.('ui_click');
const hover = (): void => commands.uiSound?.('ui_hover');

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: 'mango' | 'blue' | 'milk' | 'ink' | 'bean';
  size?: 's' | 'm' | 'l';
  icon?: IconName;
  /** Ears that perk up on hover: one per screen, on its main action. */
  ears?: boolean;
  'data-testid'?: string;
}
export function Button({ tone = 'milk', size = 'm', icon, ears, className = '', children, onClick, ...rest }: ButtonProps) {
  return (
    <button type="button" {...rest} className={`btn ${tone} ${size} ${ears ? 'eared' : ''} ${className}`} onPointerEnter={hover} onClick={(e) => { click(); onClick?.(e); }}>
      <span className="btn-face">{icon && <Icon name={icon} />}{children && <span>{children}</span>}</span>
    </button>
  );
}

export function IconButton({ icon, label, ...rest }: { icon: IconName; label: string } & Omit<ButtonProps, 'children' | 'icon'>) {
  return <Button {...rest} icon={icon} className="square" aria-label={label} title={label} />;
}

interface Option<T extends string> { value: T; label: string; icon?: IconName; testId?: string }
export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly Option<T>[]; onChange: (v: T) => void }) {
  const move = (e: KeyboardEvent<HTMLDivElement>): void => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const next = options[(options.findIndex((o) => o.value === value) + d + options.length) % options.length];
    if (!next) return;
    onChange(next.value);
    e.currentTarget.querySelector<HTMLElement>(`[data-value="${next.value}"]`)?.focus();
  };
  return (
    <div className="segmented" role="radiogroup" aria-label={label} onKeyDown={move}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} tabIndex={o.value === value ? 0 : -1} data-value={o.value} data-testid={o.testId}
          onPointerEnter={hover} onClick={() => { click(); onChange(o.value); }}>
          {o.icon && <Icon name={o.icon} />}{o.label}
        </button>
      ))}
    </div>
  );
}

export function Slider({ label, value, min = 0, max = 1, step = 0.05, format, onChange, testId }: {
  label: string; value: number; min?: number; max?: number; step?: number; format: (v: number) => string; onChange: (v: number) => void; testId?: string;
}) {
  const id = useId(), fill = `${((value - min) / (max - min)) * 100}%`;
  return (
    <div className="slider">
      <label htmlFor={id}>{label}</label>
      <input id={id} type="range" min={min} max={max} step={step} value={value} data-testid={testId} aria-valuetext={format(value)}
        style={{ ['--fill' as string]: fill }} onChange={(e) => onChange(Number(e.target.value))} onPointerUp={click} />
      <output htmlFor={id}>{format(value)}</output>
    </div>
  );
}

const portraits = import.meta.glob<string>('../assets/portraits/*.webp', { eager: true, query: '?url', import: 'default' });
export const portraitUrl = (who: CatSkinId | 'human'): string => portraits[`../assets/portraits/${who}.webp`] ?? '';
export const Portrait = ({ who, className = '' }: { who: CatSkinId | 'human'; className?: string }) => (
  <span className={`portrait ${className}`} data-role={(who === 'human' ? 'human' : 'cat') satisfies Role}><img src={portraitUrl(who)} alt="" draggable={false} /></span>
);

/** Marks computer players in the lobby and in the results. */
export const BotTag = () => <em className="bot">電腦</em>;

export const Key = ({ children }: { children: ReactNode }) => <kbd className="key">{children}</kbd>;

/** Modal that keeps focus inside and gives it back when closed. */
export function Modal({ title, onClose, children, className = '', testId }: { title: string; onClose: () => void; children: ReactNode; className?: string; testId?: string }) {
  const box = useRef<HTMLDivElement>(null), id = useId();
  useEffect(() => {
    const before = document.activeElement;
    box.current?.focus();
    return () => { if (before instanceof HTMLElement) before.focus(); };
  }, []);
  const keys = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); onClose(); return; }
    if (e.key !== 'Tab') return;
    const all = [...(box.current?.querySelectorAll<HTMLElement>('button:not(:disabled):not([tabindex="-1"]), input, [tabindex="0"]') ?? [])];
    const first = all[0], last = all.at(-1);
    if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) { e.preventDefault(); last?.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
  };
  return (
    <div className="scrim" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box} className={`modal ${className}`} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1} onKeyDown={keys} data-testid={testId}>
        <header><h2 id={id}>{title}</h2><IconButton icon="close" label="關閉" size="s" onClick={onClose} data-testid="close-dialog" /></header>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}
