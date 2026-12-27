import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { CAT_SKINS } from '@shared/constants/index.ts';
import { CAT_SKIN_IDS } from '@shared/types/index.ts';
import { commands } from '../../store/gameStore.ts';
import { Button, Portrait } from '../components/controls.tsx';
import { CAT_FILE } from '../copy.ts';
import { useKeys } from '../hooks.ts';
import { rotatePreview } from '../stage/StageLayer.tsx';
import type { PreviewMove } from '../stage/menuStage.ts';
import { useUi } from '../uiStore.ts';

const MOVES: readonly [PreviewMove, string][] = [
  ['none', '待機'], ['walk', '走路'], ['run', '奔跑'], ['sit', '坐下'], ['groom', '舔毛'], ['eat', '吃東西'], ['sleep', '睡覺'], ['play', '玩耍'], ['startled', '受驚'], ['victory', '慶祝'],
];

/** Drag or arrow keys turn the model behind it. */
export function TurnArea({ label }: { label: string }) {
  const last = useRef<number | null>(null);
  const move = (e: PointerEvent): void => { if (last.current === null) return; rotatePreview((e.clientX - last.current) * 0.012); last.current = e.clientX; };
  const keys = (e: KeyboardEvent): void => {
    const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (d) { e.preventDefault(); e.stopPropagation(); rotatePreview(d * 0.35); }
  };
  return (
    <div className="turn-area" role="group" tabIndex={0} aria-label={label} data-testid="turn-area" onKeyDown={keys}
      onPointerDown={(e) => { last.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={move}
      onPointerUp={() => { last.current = null; }} onPointerCancel={() => { last.current = null; }}><span>拖曳旋轉</span></div>
  );
}

export function Collection() {
  const { skin, set, dialog, preview: { skin: shown, move } } = useUi();
  const info = CAT_SKINS[shown], file = CAT_FILE[shown], no = CAT_SKIN_IDS.indexOf(shown) + 1;
  const back = (): void => set({ view: 'home' });
  useKeys((e) => { if (e.key === 'Escape') back(); }, dialog === null);
  return (
    <main className="collection">
      <Button icon="back" size="s" className="collection-back" onClick={back} data-testid="collection-back">返回</Button>
      <TurnArea label={`${info.name}的立體模型，按左右方向鍵旋轉`} />
      <div className="moves" role="group" aria-label="動作">
        {MOVES.map(([m, label]) => <button key={m} type="button" aria-pressed={m === move} data-testid={`move-${m}`} onClick={() => { commands.uiSound?.('ui_click'); set({ preview: { skin: shown, move: m } }); }}>{label}</button>)}
      </div>
      <section className="file">
        <header><h1>角色收藏</h1><p>十二名嫌疑貓，全部開放選用</p></header>
        <div className="file-grid" role="radiogroup" aria-label="貓咪">
          {CAT_SKIN_IDS.map((s) => (
            <button key={s} type="button" role="radio" aria-checked={s === shown} aria-label={CAT_SKINS[s].name} title={CAT_SKINS[s].name} data-testid={`cat-${s}`}
              onClick={() => { commands.uiSound?.('ui_click'); set({ preview: { skin: s, move: 'none' } }); }}>
              <Portrait who={s} />
            </button>
          ))}
        </div>
        <article className="file-card" aria-live="polite">
          <h2>{info.name}<small>{String(no).padStart(2, '0')} 號</small></h2>
          <p className="file-note">{file.note}</p>
          <dl><div><dt>個性</dt><dd>{info.personality}</dd></div><div><dt>習慣</dt><dd>{file.habit}</dd></div></dl>
          <div className="file-actions">
            {commands.previewMeow && <Button icon="meow" onClick={() => commands.previewMeow?.(shown)} data-testid="preview-meow">叫一聲</Button>}
            <Button tone="mango" ears disabled={shown === skin} onClick={() => set({ skin: shown })} data-testid="choose-cat">{shown === skin ? '目前選用' : '選這隻'}</Button>
          </div>
        </article>
      </section>
    </main>
  );
}
