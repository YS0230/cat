import { useEffect, useRef, useState } from 'react';
import type { GameResults } from '@shared/types/index.ts';
import { characterFactory } from '../../game/characters/index.ts';
import { useGame } from '../../store/gameStore.ts';
import { MenuStage, type MenuShot } from './menuStage.ts';
import { watchStage } from './ownCanvas.ts';
import { PodiumStage } from './podiumStage.ts';

export type Shot = MenuShot | { kind: 'podium'; results: GameResults };

let menu: MenuStage | null = null;
/** Turns the cat of the collection or reveal scene. */
export const rotatePreview = (by: number): void => menu?.rotate(by);

const names = (r: GameResults) => new Map(r.players.map((p) => [p.id, p.name]));

/** Keeps exactly one UI scene alive while `shot` is set, and frees it afterwards. */
export function StageLayer({ shot }: { shot: Shot | null }) {
  const [ready, setReady] = useState(false), [podium, setPodium] = useState<PodiumStage | null>(null);
  const tags = useRef(new Map<string, HTMLElement>());
  const kind = shot === null ? 'none' : shot.kind === 'podium' ? 'podium' : 'menu';
  const results = shot?.kind === 'podium' ? shot.results : null;

  useEffect(() => watchStage(), []);
  useEffect(() => {
    let live = true;
    characterFactory.preload().then(() => { if (live) setReady(true); }, (e: unknown) => console.warn('[ui] characters unavailable', e));
    return () => { live = false; };
  }, []);

  useEffect(() => {
    if (!ready || kind === 'none') return;
    const stage = kind === 'menu' ? new MenuStage() : results ? new PodiumStage(results) : null;
    if (!stage) return;
    if (stage instanceof MenuStage) menu = stage;
    else {
      stage.onLabel = (id, x, y) => { const el = tags.current.get(id); if (el) { el.style.left = `${x}%`; el.style.top = `${y}%`; } };
      setPodium(stage);
    }
    useGame.getState().set({ uiStage: stage });
    return () => {
      if (useGame.getState().uiStage === stage) useGame.getState().set({ uiStage: null });
      if (menu === stage) menu = null;
      setPodium(null);
      stage.dispose();
    };
  }, [ready, kind, results]);

  // Compared by value: the lobby rebuilds its description on every room update.
  const key = JSON.stringify(shot);
  useEffect(() => { if (shot && shot.kind !== 'podium') menu?.show(shot); }, [ready, kind, key]);

  if (!podium || !results) return null;
  const byId = names(results);
  return (
    <div className="podium-tags" aria-hidden="true">
      {podium.labels.map((l) => (
        <span key={l.id} className={`podium-tag ${l.rank}`} ref={(el) => { if (el) tags.current.set(l.id, el); else tags.current.delete(l.id); }}>{byId.get(l.id)}</span>
      ))}
    </div>
  );
}
