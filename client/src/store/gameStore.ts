import type { SmartAction } from '../game/interactions/smartAction.ts';
import { create } from 'zustand';
import type { ClientPayload } from '@shared/protocols/index.ts';
import type { BotDifficulty, CatSkinId, Clue, GameResults, MapId, MimicAction, RoleWish, RoomInfo, Role, SelfState } from '@shared/types/index.ts';
import type { PerspectiveCamera, Scene } from 'three';
import type { ActionId } from '@shared/types/index.ts';
import type { Quality } from '../game/contracts.ts';
import type { NetStatus } from '../multiplayer/netClient.ts';

export interface Settings { master: number; music: number; sfx: number; sensitivity: number; quality: Quality }
export interface Toast { id: number; text: string; tone: 'info' | 'good' | 'bad' | 'score' }

/**
 * A small 3D scene owned by the UI (menus, role reveal, podium). While one is set the game layer draws it
 * on the shared canvas instead of the lobby backdrop or the match. The UI disposes it.
 */
export interface UiStage {
  readonly scene: Scene;
  /** Poses the shared camera; called right before every render. */
  update(dt: number, camera: PerspectiveCamera): void;
}
/** Own cat or human as the server shows it to others: drives the disguise, hidden and caught HUD states. */
export interface OwnState { skin: CatSkinId; action: ActionId; hidden: boolean; crouch: boolean; invulnerable: boolean }

/** Written by the game layer, read by the UI. */
export interface GameStore {
  net: NetStatus;
  rtt: number;
  selfId: string;
  room: RoomInfo | null;
  role: Role | null;
  /** Low-rate copy of the authoritative self state (score, cooldowns, task). */
  self: SelfState | null;
  /** estimated server time minus Date.now() */
  clockOffset: number;
  results: GameResults | null;
  clues: Clue[];
  toasts: Toast[];
  /** E prompt for the interactable in reach. */
  prompt: { objectId: string; label: string } | null;
  /** Cat only: the look F would copy now. */
  copySkin: CatSkinId | null;
  /** Cat only: the next step of the task, and metres to its place. */
  guide: { text: string; near: boolean; metres: number | null } | null;
  /** Cat only: what Q does right now. */
  act: SmartAction | null;
  /** Published by the match when a field changes; null outside a match. */
  own: OwnState | null;
  /** Human only: the cat the catch is locked on to. Set when the target changes, not every frame. */
  lockTarget: { entityId: number; skin: CatSkinId } | null;
  /** Why the connection or room was lost: 'shutdown' = the server said it is restarting, 'room_lost' = the old seat is gone. */
  notice: 'shutdown' | 'room_lost' | null;
  /** Written by the UI, drawn by the game layer. */
  uiStage: UiStage | null;
  menu: 'none' | 'skills' | 'pause';
  loading: { active: boolean; progress: number; text: string };
  settings: Settings;
  set: (patch: Partial<GameStore>) => void;
  toast: (text: string, tone?: Toast['tone']) => void;
}

const SETTINGS_KEY = 'cat-act-normal.settings';
const defaults: Settings = { master: 0.8, music: 0.5, sfx: 0.9, sensitivity: 1, quality: 'medium' };
function loadSettings(): Settings {
  try { return { ...defaults, ...(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') as Partial<Settings>) }; } catch { return defaults; }
}

let toastId = 0;
export const useGame = create<GameStore>((set, get) => ({
  net: 'closed', rtt: 0, selfId: '', room: null, role: null, self: null, clockOffset: 0, results: null,
  clues: [], toasts: [], prompt: null, copySkin: null, guide: null, act: null, own: null, lockTarget: null, notice: null, uiStage: null, menu: 'none',
  loading: { active: false, progress: 0, text: '' }, settings: loadSettings(),
  set: (patch) => {
    set(patch);
    if (patch.settings) localStorage.setItem(SETTINGS_KEY, JSON.stringify(patch.settings));
  },
  toast: (text, tone = 'info') => {
    const id = ++toastId;
    set({ toasts: [...get().toasts.slice(-4), { id, text, tone }] });
    setTimeout(() => set({ toasts: get().toasts.filter((t) => t.id !== id) }), 3200);
  },
}));

/** Commands the UI may issue. The game layer fills this in at start-up. */
export interface GameCommands {
  createRoom(p: ClientPayload<'CREATE_ROOM'>): void;
  joinRoom(p: ClientPayload<'JOIN_ROOM'>): void;
  leaveRoom(): void;
  ready(ready: boolean): void;
  setSkin(skin: CatSkinId): void;
  setMap(map: MapId): void;
  addBot(): void;
  removeBot(id: string): void;
  setDifficulty(difficulty: BotDifficulty): void;
  setSoloRole(role: RoleWish): void;
  start(): void;
  playAgain(): void;
  useSkill(p: ClientPayload<'USE_SKILL'>): void;
  mimic(action: MimicAction): void;
  resume(): void;
  uiSound(name: 'ui_click' | 'ui_hover' | 'ui_error'): void;
  /** Plays a coat's own meow in the character collection. */
  previewMeow?(skin: CatSkinId): void;
  /** Set to true by a game layer that draws `uiStage`; otherwise the UI draws it on a canvas of its own. */
  drawsUiStage?: boolean;
}
export const commands = {} as GameCommands;
