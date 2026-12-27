import { useGame } from '../../store/gameStore.ts';
import { Icon } from '../components/Icon.tsx';

const ICON = { info: 'paw', good: 'check', bad: 'close', score: 'crown' } as const;

/** Points are shown next to the score during a match, so they are left out here. */
export function Toasts() {
  const toasts = useGame((s) => s.toasts).filter((t) => t.tone !== 'score').slice(-3), playing = useGame((s) => s.role !== null && s.results === null);
  return (
    <div className={`toasts ${playing ? 'in-game' : ''}`} role="status" aria-live="polite" data-testid="toasts">
      {toasts.map((t) => <p key={t.id} className={`toast ${t.tone}`}><Icon name={ICON[t.tone]} />{t.text}</p>)}
    </div>
  );
}
