import type { Object3D, Vector3 } from 'three';
import type { ActionId, CatSkinId, MapDef, MapId, NoiseKind, ObjectState, Role } from '@shared/types/index.ts';

/** Interfaces between client subsystems. Each track implements its own and codes against the others. */

export interface CharacterAnimInput {
  /** Horizontal speed in m/s and vertical velocity, from interpolated motion. */
  speed: number; vy: number;
  grounded: boolean; crouch: boolean;
  /** Radians per second, for leaning into turns. */
  turnRate: number;
  action: ActionId;
}

export interface CharacterView {
  readonly root: Object3D;
  readonly kind: Role;
  readonly skin: CatSkinId | null;
  update(dt: number, input: CharacterAnimInput): void;
  /** 0 = near. Lowers mesh/animation cost with distance. */
  setLod(level: 0 | 1 | 2): void;
  setOpacity(alpha: number): void;
  dispose(): void;
}

export interface CharacterFactory {
  /** Loads and caches shared geometry. Must resolve before create*. */
  preload(): Promise<void>;
  createCat(skin: CatSkinId): CharacterView;
  createHuman(): CharacterView;
}

export type Quality = 'low' | 'medium' | 'high';

export interface MapView {
  readonly root: Object3D;
  /** animate=false when applying state on join. */
  setObjectState(objectId: string, state: ObjectState, animate: boolean): void;
  /** Outlines one interactable; null clears. */
  highlight(objectId: string | null): void;
  update(dt: number, focus: Vector3): void;
  setQuality(q: Quality): void;
  dispose(): void;
}
export type CreateMapView = (id: MapId, quality: Quality) => Promise<MapView>;

export type VfxName =
  | 'transform' | 'respawn' | 'caught' | 'surprise' | 'stars' | 'smoke_puff' | 'run_dust' | 'land_dust' | 'dash_trail'
  | 'vase_shards' | 'feathers' | 'food_crumbs' | 'toy_burst' | 'trash_burst' | 'scratch' | 'music_notes' | 'zzz'
  | 'coffee_splash' | 'sparkle' | 'miss_swipe' | 'confetti' | 'clue_ping'
  /** 0.9 s build-up while a cat holds the 'transform' action; 'transform' itself is the burst at the swap. */
  | 'transform_charge';
export interface VfxSystem {
  readonly root: Object3D;
  play(name: VfxName, pos: { x: number; y: number; z: number }, opts?: { color?: number; scale?: number; yaw?: number }): void;
  update(dt: number, camera: Object3D): void;
  setQuality(q: Quality): void;
  /** Gives effects the room's colliders: debris bounces off furniture and bursts leave solid props. Null = flat floor. */
  setMap?(def: MapDef | null): void;
  dispose(): void;
}

export type SfxName =
  | `meow_${CatSkinId}` | 'purr' | 'paw_step' | 'human_step' | 'jump' | 'land' | 'eat' | 'scratch' | 'caught' | 'transform'
  | 'mischief_ok' | 'catch_ok' | 'catch_miss' | 'clue' | 'surprised' | 'victory' | 'defeat' | 'glass' | 'thud' | 'rustle'
  | 'toy' | 'machine' | 'tv' | 'ui_click' | 'ui_hover' | 'ui_error' | 'countdown' | 'go' | 'sleep' | 'dash';
export type MusicName = 'lobby' | 'search' | 'chase' | 'results';
export interface AudioSystem {
  /** Call from a user gesture. */
  unlock(): void;
  /** With a position the sound is spatialised and attenuated. */
  play(name: SfxName, pos?: { x: number; y: number; z: number }, volume?: number): void;
  noise(kind: NoiseKind, pos: { x: number; y: number; z: number }): void;
  /** Crossfades; null stops. */
  music(name: MusicName | null): void;
  ambience(map: MapId | null): void;
  setListener(pos: Vector3, yaw: number): void;
  setVolumes(v: { master: number; music: number; sfx: number }): void;
}
