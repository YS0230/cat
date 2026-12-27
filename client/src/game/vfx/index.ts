import { Group, type Object3D, type Scene } from 'three';
import type { MapDef } from '@shared/types/index.ts';
import type { Quality, VfxName, VfxSystem } from '../contracts.ts';
import { clearOfProps, DebrisSystem, supportHeight } from '../physics/index.ts';
import * as act from './actionEffects.ts';
import { createAtlas } from './atlas.ts';
import * as hero from './heroEffects.ts';
import * as obj from './objectEffects.ts';
import { MAX_PARTICLES, ParticlePool } from './particlePool.ts';
import { Stage, type Recipe } from './stage.ts';

const RECIPES: Record<VfxName, Recipe> = {
  transform: hero.transform, transform_charge: hero.transformCharge, respawn: hero.respawn, caught: hero.caught, confetti: hero.confetti,
  surprise: act.surprise, stars: act.stars, smoke_puff: act.smokePuff, run_dust: act.runDust, land_dust: act.landDust, dash_trail: act.dashTrail,
  music_notes: act.musicNotes, zzz: act.zzz, sparkle: act.sparkle, miss_swipe: act.missSwipe, clue_ping: act.cluePing,
  vase_shards: obj.vaseShards, feathers: obj.feathers, food_crumbs: obj.foodCrumbs, toy_burst: obj.toyBurst, trash_burst: obj.trashBurst,
  scratch: obj.scratch, coffee_splash: obj.coffeeSplash,
};
export const VFX_NAMES = Object.keys(RECIPES) as VfxName[];

const TUNING: Record<Quality, { cap: number; density: number }> = {
  low: { cap: 350, density: 0.45 }, medium: { cap: 900, density: 0.75 }, high: { cap: MAX_PARTICLES, density: 1 },
};

/** Particles are one draw call and debris another, whatever is playing. */
export class Vfx implements VfxSystem {
  readonly root = new Group();
  private readonly atlas = createAtlas();
  private readonly pool = new ParticlePool(this.atlas);
  private readonly debris = new DebrisSystem((mesh) => this.root.add(mesh));
  private readonly stage = new Stage(this.pool, this.debris);
  private map: MapDef | null = null;
  private quality: Quality | null = null;

  constructor(scene: Scene) {
    this.root.name = 'vfx';
    this.root.add(this.pool.mesh);
    scene.add(this.root);
    this.setQuality('medium');
  }

  get stats(): { particles: number; debris: number; physics: boolean } {
    return { particles: this.pool.active, debris: this.debris.active, physics: this.debris.ready };
  }

  setMap(def: MapDef | null): void { this.map = def; this.debris.setMap(def); this.pool.prewarm(); }

  play(name: VfxName, pos: { x: number; y: number; z: number }, opts?: { color?: number; scale?: number; yaw?: number }): void {
    const s = this.stage, at = clearOfProps(this.map, pos);
    s.x = at.x; s.y = at.y; s.z = at.z;
    s.floor = supportHeight(this.map, at);
    s.scale = opts?.scale ?? 1; s.yaw = opts?.yaw ?? null; s.color = opts?.color ?? null;
    RECIPES[name](s);
  }

  update(dt: number, _camera: Object3D): void { this.pool.update(dt); this.debris.update(dt); }

  setQuality(q: Quality): void {
    if (q === this.quality) return;
    this.quality = q;
    this.pool.setCap(TUNING[q].cap);
    this.stage.density = TUNING[q].density;
    this.debris.setQuality(q);
  }

  dispose(): void {
    this.debris.dispose();
    this.pool.dispose();
    this.atlas.dispose();
    this.root.removeFromParent();
  }
}

export function createVfx(scene: Scene): VfxSystem { return new Vfx(scene); }
