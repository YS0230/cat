import type { MapDef, MapId } from '../types/index.ts';
import { CAT_CAFE } from './catCafe.ts';
import { LIVING_ROOM } from './livingRoom.ts';
import { PET_STORE } from './petStore.ts';

export const MAPS: Record<MapId, MapDef> = { living_room: LIVING_ROOM, cat_cafe: CAT_CAFE, pet_store: PET_STORE };
