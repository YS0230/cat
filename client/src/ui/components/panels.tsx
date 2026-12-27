import { useState } from 'react';
import { ROOM } from '@shared/constants/index.ts';
import { MAPS } from '@shared/maps/index.ts';
import { BOT_DIFFICULTIES, MAP_IDS, type BotDifficulty, type MapId, type Role, type RoleWish } from '@shared/types/index.ts';
import { commands, useGame, type Settings } from '../../store/gameStore.ts';
import type { Quality } from '../../game/contracts.ts';
import { DIFFICULTY, HELP, MAP_SHORT, ROLE_WISH } from '../copy.ts';
import { useUi } from '../uiStore.ts';
import { Button, Key, Modal, Portrait, Segmented, Slider } from './controls.tsx';

const percent = (v: number): string => `${Math.round(v * 100)}%`;
const QUALITY_NOTE: Record<Quality, string> = { low: '關閉陰影，適合較舊的電腦', medium: '畫質與流暢度平衡', high: '最高解析度與光暈效果' };

export function SettingsForm() {
  const settings = useGame((s) => s.settings);
  const change = (p: Partial<Settings>): void => useGame.getState().set({ settings: { ...settings, ...p } });
  return (
    <div className="settings">
      <h3>聲音</h3>
      <Slider label="主音量" value={settings.master} format={percent} onChange={(master) => change({ master })} testId="set-master" />
      <Slider label="音樂" value={settings.music} format={percent} onChange={(music) => change({ music })} testId="set-music" />
      <Slider label="音效" value={settings.sfx} format={percent} onChange={(sfx) => change({ sfx })} testId="set-sfx" />
      <h3>操作</h3>
      <Slider label="滑鼠靈敏度" min={0.2} max={3} step={0.1} value={settings.sensitivity} format={(v) => `${v.toFixed(1)}×`} onChange={(sensitivity) => change({ sensitivity })} testId="set-sensitivity" />
      <h3>畫質</h3>
      <Segmented label="畫質" value={settings.quality} onChange={(quality) => change({ quality })}
        options={[{ value: 'low', label: '流暢', testId: 'quality-low' }, { value: 'medium', label: '標準', testId: 'quality-medium' }, { value: 'high', label: '精緻', testId: 'quality-high' }]} />
      <p className="note">{QUALITY_NOTE[settings.quality]}</p>
    </div>
  );
}

export function HelpContent({ start = 'cat' }: { start?: Role }) {
  const [role, setRole] = useState<Role>(start), h = HELP[role];
  return (
    <div className={`help role-${role}`}>
      <Segmented label="角色" value={role} onChange={setRole} options={[{ value: 'cat', label: '扮演貓咪', testId: 'help-cat' }, { value: 'human', label: '扮演人類', testId: 'help-human' }]} />
      <div className="help-goal"><Portrait who={role === 'cat' ? 'tuxedo' : 'human'} /><p>{h.goal}</p></div>
      <div className="help-cols">
        <dl className="help-keys">{h.keys.map(([k, v]) => <div key={k}><dt><Key>{k}</Key></dt><dd>{v}</dd></div>)}</dl>
        <div>
          <dl className="help-scores">{h.scores.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>+{v}</dd></div>)}</dl>
          {'warning' in h && <p className="note">{h.warning}</p>}
        </div>
      </div>
    </div>
  );
}

export const DifficultyPicker = ({ value, onChange }: { value: BotDifficulty; onChange: (d: BotDifficulty) => void }) => (
  <Segmented label="電腦難度" value={value} onChange={onChange} options={BOT_DIFFICULTIES.map((d) => ({ value: d, label: DIFFICULTY[d].name, testId: `difficulty-${d}` }))} />
);
export const RolePicker = ({ value, onChange, roles }: { value: RoleWish; onChange: (r: RoleWish) => void; roles: readonly RoleWish[] }) => (
  <Segmented label="扮演" value={value} onChange={onChange} options={roles.map((r) => ({ value: r, label: ROLE_WISH[r], testId: `role-${r}` }))} />
);

const COUNTS = Array.from({ length: ROOM.MAX_PLAYERS - ROOM.MIN_PLAYERS + 1 }, (_, i) => String(ROOM.MIN_PLAYERS + i));
/** How many computers and how good. The role is chosen on the home screen itself. */
function SoloDialog({ onClose }: { onClose: () => void }) {
  const { solo, set, map } = useUi();
  return (
    <Modal title="單人練習" onClose={onClose} className="narrow" testId="solo-dialog">
      <div className="settings">
        <h3>電腦難度</h3>
        <DifficultyPicker value={solo.difficulty} onChange={(difficulty) => set({ solo: { ...solo, difficulty } })} />
        <p className="note">{DIFFICULTY[solo.difficulty].note}</p>
        <h3>玩家數量</h3>
        <Segmented label="玩家數量" value={String(solo.players)} onChange={(n) => set({ solo: { ...solo, players: Number(n) } })} options={COUNTS.map((n) => ({ value: n, label: n, testId: `players-${n}` }))} />
        <p className="note">你和 {solo.players - 1} 位電腦玩家，人類只有 1 位</p>
        <h3>地圖</h3>
        <MapPicker value={map} onChange={(m) => set({ map: m })} />
        <Button tone="mango" className="wide" onClick={onClose} data-testid="solo-done">好了</Button>
      </div>
    </Modal>
  );
}

export function Dialogs() {
  const { dialog, set } = useUi(), role = useGame((s) => s.role);
  const close = (): void => set({ dialog: null });
  if (dialog === 'settings') return <Modal title="設定" onClose={close} className="narrow" testId="settings"><SettingsForm /></Modal>;
  if (dialog === 'solo') return <SoloDialog onClose={close} />;
  if (dialog === 'help') return <Modal title="操作說明" onClose={close} testId="help"><HelpContent key={role} start={role ?? 'cat'} /></Modal>;
  return null;
}

/** Floor plan drawn from the real map data. */
export function MapThumb({ id }: { id: MapId }) {
  const { bounds: b, colliders } = MAPS[id], w = b.maxX - b.minX, d = b.maxZ - b.minZ;
  return (
    <svg className={`map-thumb ${id}`} viewBox={`${b.minX - 0.4} ${b.minZ - 0.4} ${w + 0.8} ${d + 0.8}`} aria-hidden="true">
      <rect className="map-floor" x={b.minX} y={b.minZ} width={w} height={d} rx="0.5" />
      {colliders.filter((c) => c.y - c.hy < 1 && c.hx * 2 < w * 0.9 && c.hz * 2 < d * 0.9 && c.hx * c.hz > 0.02).map((c, i) => (
        <rect key={i} className={c.y + c.hy > 1 ? 'map-tall' : 'map-low'} x={-c.hx} y={-c.hz} width={c.hx * 2} height={c.hz * 2} rx="0.12"
          transform={`translate(${c.x} ${c.z}) rotate(${(-c.rotY * 180) / Math.PI})`} />
      ))}
    </svg>
  );
}

export function MapPicker({ value, onChange, disabled = false }: { value: MapId; onChange: (m: MapId) => void; disabled?: boolean }) {
  return (
    <div className="map-picker" role="radiogroup" aria-label="地圖">
      {MAP_IDS.map((id) => (
        <button key={id} type="button" role="radio" aria-checked={id === value} disabled={disabled} data-testid={`map-${id}`}
          onClick={() => { commands.uiSound?.('ui_click'); onChange(id); }}>
          <MapThumb id={id} /><span>{MAP_SHORT[id]}</span>
        </button>
      ))}
    </div>
  );
}
