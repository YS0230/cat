import type { Camera, Group } from 'three';
import type { ServerPayloads } from '@shared/protocols/index.ts';
import { unpackEntity } from '@shared/protocols/index.ts';
import type { EntityState } from '@shared/types/index.ts';
import { EntityTrack, MotionEstimator, PlaybackClock, TickTime, TrackPlayer } from '../../multiplayer/interpolation.ts';
import type { CharacterFactory, CharacterView } from '../contracts.ts';
import { characterFactory as standIns } from '../core/fallbacks/characters.ts';
import { EntityEffects, type EffectSink } from './entityEffects.ts';

/** One body on screen. The code never distinguishes players from NPCs, because the network does not. */
export interface EntityVisual {
  id: number;
  track: EntityTrack;
  player: TrackPlayer;
  shown: EntityState;
  motion: MotionEstimator;
  view: CharacterView | null;
  lod: 0 | 1 | 2;
  effects: EntityEffects;
}
export interface SelfPose { id: number; x: number; y: number; z: number; yaw: number; grounded: boolean; crouch: boolean; opacity: number }

const LOD_NEAR = 7, LOD_FAR = 14, LOD_HYSTERESIS = 0.8, POOL_PER_LOOK = 3;

export class EntityManager {
  readonly entities = new Map<number, EntityVisual>();
  readonly clock = new PlaybackClock();
  private readonly ticks = new TickTime();
  private readonly broken = new Set<string>();
  private readonly pool = new Map<string, CharacterView[]>();

  constructor(private readonly root: Group, private readonly factory: CharacterFactory, private readonly fx: EffectSink) {}

  onSnapshot(s: ServerPayloads['GAME_STATE'], serverNow: number): void {
    const at = this.ticks.at(s.n, s.now);
    this.clock.onSnapshot(serverNow - at);
    const seen = new Set<number>();
    for (const packed of s.ents) {
      const e = unpackEntity(packed);
      seen.add(e.id);
      const known = this.entities.get(e.id);
      if (known) { known.track.push(e, at); known.track.goneAt = Infinity; }
      else this.entities.set(e.id, {
        id: e.id, track: new EntityTrack(e, at), player: new TrackPlayer(), shown: e, motion: new MotionEstimator(), view: null, lod: 0, effects: new EntityEffects(),
      });
    }
    for (const v of this.entities.values()) if (!seen.has(v.id) && v.track.goneAt === Infinity) v.track.goneAt = at;
  }

  update(dt: number, serverNow: number, self: SelfPose | null, camera: Camera): void {
    const t = this.clock.advance(dt * 1000, serverNow);
    for (const v of this.entities.values()) {
      const own = v.id === self?.id ? self : null;
      if (!own && v.track.goneAt <= t) { this.remove(v); continue; }
      if (own) {
        const { skin, kind, action, hidden, invulnerable } = v.track.latest;
        v.shown = { id: v.id, kind, skin, action, hidden, invulnerable, x: own.x, y: own.y, z: own.z, yaw: own.yaw, grounded: own.grounded, crouch: own.crouch };
      } else {
        if (t < v.track.firstTime) continue;
        v.shown = v.player.update(v.track, t, dt);
      }
      this.draw(dt, v, own, camera);
    }
  }

  private draw(dt: number, v: EntityVisual, own: SelfPose | null, camera: Camera): void {
    const e = v.shown;
    if (!v.view || v.view.kind !== e.kind || (e.kind === 'cat' && v.view.skin !== e.skin)) {
      this.releaseView(v);
      v.view = this.acquire(e);
      v.view.setLod(v.lod);
      this.root.add(v.view.root);
    }
    v.motion.update(dt, e);
    const { root } = v.view;
    root.position.set(e.x, e.y, e.z);
    root.rotation.y = e.yaw;
    const dist = camera.position.distanceTo(root.position), slack = v.lod === 0 ? LOD_HYSTERESIS : v.lod === 2 ? -LOD_HYSTERESIS : 0;
    const lod = own || dist < LOD_NEAR + slack ? 0 : dist < LOD_FAR + slack ? 1 : 2;
    if (lod !== v.lod) { v.lod = lod; v.view.setLod(lod); }
    try {
      v.view.update(dt, { speed: v.motion.speed, vy: v.motion.vy, grounded: e.grounded, crouch: e.crouch, turnRate: v.motion.turnRate, action: e.action });
    } catch (err) {
      this.reportBroken(v.view.skin ?? 'human', err);
      v.view.dispose();
      v.view = null;
      return;
    }
    // setOpacity may toggle visibility itself, so `hidden` goes last.
    let alpha = own ? own.opacity : 1;
    if (e.invulnerable) alpha *= 0.62 + 0.2 * Math.sin(performance.now() / 110);
    v.view.setOpacity(alpha);
    root.visible = !e.hidden && alpha > 0.03;
    v.effects.update(dt, e, v.motion, dist, this.fx);
  }

  private acquire(e: EntityState): CharacterView {
    const key = e.kind === 'cat' ? e.skin : 'human', pooled = this.pool.get(key)?.pop();
    if (pooled) return pooled;
    const make = (f: CharacterFactory) => (e.kind === 'cat' ? f.createCat(e.skin) : f.createHuman());
    if (this.broken.has(key)) return make(standIns);
    try { return make(this.factory); } catch (err) { this.reportBroken(key, err); return make(standIns); }
  }

  /** One broken model must not stop the frame loop: report it once and use a stand-in from now on. */
  private reportBroken(key: string, err: unknown): void {
    this.broken.add(key);
    console.error(`[characters] no usable view for ${key}`, err);
  }

  private releaseView(v: EntityVisual): void {
    if (!v.view) return;
    const key = v.view.skin ?? 'human', list = this.pool.get(key) ?? [];
    this.pool.set(key, list);
    v.view.setOpacity(1);
    v.view.root.removeFromParent();
    if (list.length < POOL_PER_LOOK) list.push(v.view); else v.view.dispose();
    v.view = null;
  }

  private remove(v: EntityVisual): void { this.releaseView(v); this.entities.delete(v.id); }

  /** Drops all bodies but keeps pooled views (after a reconnect). */
  clear(): void { for (const v of [...this.entities.values()]) this.remove(v); this.clock.time = 0; }

  dispose(): void {
    this.clear();
    for (const list of this.pool.values()) for (const v of list) v.dispose();
    this.pool.clear();
  }
}
