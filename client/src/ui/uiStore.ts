import { create } from 'zustand';
import type { PreviewMove } from './stage/menuStage.ts';
import { BOT_DIFFICULTIES, CAT_SKIN_IDS, MAP_IDS, ROLE_WISHES, type BotDifficulty, type CatSkinId, type MapId, type RoleWish } from '@shared/types/index.ts';
import { ROOM } from '@shared/constants/index.ts';

export type HomeView = 'home' | 'collection';
export type Dialog = 'help' | 'settings' | 'solo' | null;
export interface SoloSetup { role: RoleWish; players: number; difficulty: BotDifficulty }

interface Profile { name: string; skin: CatSkinId; map: MapId; isPublic: boolean; solo: SoloSetup }
interface UiState extends Profile {
  view: HomeView;
  dialog: Dialog;
  /** From ?room=CODE. */
  invite: string;
  /** What the collection shows. */
  preview: { skin: CatSkinId; move: PreviewMove };
  scoreboard: boolean;
  set: (p: Partial<UiState>) => void;
}

const KEY = 'cat-act-normal.profile';
const NICKNAMES = ['罐罐', '麻糬', '布丁', '豆花', '湯圓', '芝麻', '年糕', '地瓜', '小魚乾', '花捲', '奶茶', '栗子'];
const pick = <T,>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)] as T;

function load(): Profile {
  const fresh: Profile = { name: pick(NICKNAMES), skin: pick(CAT_SKIN_IDS), map: 'living_room', isPublic: false, solo: { role: 'cat', players: 5, difficulty: 'normal' } };
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Profile>;
    return {
      name: typeof p.name === 'string' && p.name.trim() ? p.name.slice(0, ROOM.NAME_MAX) : fresh.name,
      skin: CAT_SKIN_IDS.find((s) => s === p.skin) ?? fresh.skin,
      map: MAP_IDS.find((m) => m === p.map) ?? fresh.map,
      isPublic: p.isPublic === true,
      solo: {
        role: ROLE_WISHES.find((r) => r === p.solo?.role) ?? fresh.solo.role,
        players: [3, 4, 5, 6, 7, 8, 9].find((n) => n === p.solo?.players) ?? fresh.solo.players,
        difficulty: BOT_DIFFICULTIES.find((d) => d === p.solo?.difficulty) ?? fresh.solo.difficulty,
      },
    };
  } catch { return fresh; }
}

export const cleanCode = (s: string): string => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, ROOM.CODE_LENGTH);

const profile = load();
export const useUi = create<UiState>((set, get) => ({
  ...profile, preview: { skin: profile.skin, move: 'none' },
  view: 'home', dialog: null, scoreboard: false,
  invite: cleanCode(new URLSearchParams(location.search).get('room') ?? ''),
  set: (p) => {
    set(p);
    const { name, skin, map, isPublic, solo } = get();
    try { localStorage.setItem(KEY, JSON.stringify({ name, skin, map, isPublic, solo })); } catch { /* private mode */ }
  },
}));
