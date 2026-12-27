import type { MapId, NoiseKind } from '@shared/types/index.ts';
import { CAT_SKIN_IDS } from '@shared/types/index.ts';
import type { Vector3 } from 'three';
import type { AudioSystem, MusicName, SfxName } from '../contracts.ts';
import { createMixer, type Mixer } from './engine/mixer.ts';
import { AmbiencePlayer, MusicPlayer, SectionCache } from './engine/musicPlayer.ts';
import { RenderQueue } from './engine/renderQueue.ts';
import { SoundBank } from './engine/soundBank.ts';
import { VoiceLimiter, type VoiceSlot } from './engine/voices.ts';

type Point = { x: number; y: number; z: number };

/** Inverse-distance: full level within REF metres, about -11 dB at 8 m and -19 dB across a 20 m room. */
export const REF = 2.5, ROLLOFF = 1.2, HEARING = 28;
export const attenuation = (d: number): number => REF / (REF + ROLLOFF * Math.max(0, d - REF));

/** Higher survives when voices run out. */
const PRIORITY: Partial<Record<SfxName, number>> = {
  paw_step: 0, human_step: 1, sleep: 0, purr: 0, ui_hover: 0, rustle: 1, land: 1, jump: 1,
  caught: 4, transform: 4, victory: 5, defeat: 5, go: 5, countdown: 5, catch_ok: 4, catch_miss: 3, clue: 4, mischief_ok: 3, glass: 3,
};
/** Music dips for these: [level, seconds held]. */
const DUCK: Partial<Record<SfxName, readonly [number, number]>> = {
  caught: [0.35, 0.9], transform: [0.55, 0.5], catch_ok: [0.5, 0.5], glass: [0.65, 0.3], go: [0.4, 0.6], victory: [0.15, 2.3], defeat: [0.15, 1.9], surprised: [0.65, 0.3], clue: [0.6, 0.5],
};
/** Musical or interface sounds keep their exact pitch. */
const TUNED: ReadonlySet<SfxName> = new Set(['caught', 'transform', 'mischief_ok', 'catch_ok', 'clue', 'victory', 'defeat', 'ui_click', 'ui_error', 'countdown', 'go']);

export class GameAudio implements AudioSystem {
  private ctx: AudioContext | null = null;
  private mixer: Mixer | null = null;
  private songs: MusicPlayer | null = null;
  private rooms: AmbiencePlayer | null = null;
  private readonly queue = new RenderQueue();
  private readonly bank = new SoundBank(this.queue);
  private readonly sections = new SectionCache(this.queue);
  private readonly voices = new VoiceLimiter(26, 5, 0.035);
  private wantedMusic: MusicName | null = null;
  private wantedRoom: MapId | null = null;
  private volumes = { master: 1, music: 1, sfx: 1 };
  private readonly ear = { x: 0, y: 1, z: 0 };
  private retry: AbortController | null = null;

  constructor() {
    // Rendering needs no user gesture, so the set is usually ready before the first click.
    this.bank.warm();
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) void this.ctx.suspend(); else this.resume();
    });
  }

  get stats(): { voices: number; state: string; music: MusicName | null } {
    return { voices: this.voices.count, state: this.ctx?.state ?? 'locked', music: this.songs?.playing ?? null };
  }

  unlock(): void {
    if (!this.ctx) {
      const ctx = new AudioContext({ latencyHint: 'interactive' });
      this.ctx = ctx;
      this.mixer = createMixer(ctx);
      this.songs = new MusicPlayer(ctx, this.mixer.duck, this.sections);
      this.rooms = new AmbiencePlayer(ctx, this.mixer.ambience, this.queue);
      this.applyVolumes(0);
      this.songs.play(this.wantedMusic);
      this.rooms.play(this.wantedRoom);
    }
    this.resume();
  }

  /** Some browsers reject the first gesture type (touch pointerdown), so keep listening until sound runs. */
  private resume(): void {
    const { ctx } = this;
    if (!ctx || ctx.state === 'running') return;
    ctx.resume().catch(() => {});
    if (this.retry) return;
    const stop = new AbortController();
    this.retry = stop;
    const again = () => { if (ctx.state === 'running') { stop.abort(); this.retry = null; } else ctx.resume().catch(() => {}); };
    ctx.addEventListener('statechange', again, { signal: stop.signal });
    for (const type of ['pointerup', 'touchend', 'keydown', 'click'] as const) addEventListener(type, again, { signal: stop.signal });
  }

  play(name: SfxName, pos?: Point, volume = 1): void {
    const { ctx, mixer, ear } = this;
    if (!ctx || !mixer || ctx.state !== 'running' || volume <= 0) return;
    const distance = pos ? Math.hypot(pos.x - ear.x, pos.y - ear.y, pos.z - ear.z) : 0;
    if (distance > HEARING) return;
    const buffer = this.bank.get(name);
    if (!buffer) return;
    const now = ctx.currentTime, heard = volume * (pos ? attenuation(distance) : 1);
    if (!this.voices.admit(name, PRIORITY[name] ?? 2, heard, now)) return;

    const src = ctx.createBufferSource(), gain = ctx.createGain(), rate = TUNED.has(name) ? 1 : 0.95 + Math.random() * 0.1;
    src.buffer = buffer; src.playbackRate.value = rate;
    gain.gain.value = volume * (TUNED.has(name) ? 1 : 0.9 + Math.random() * 0.2);
    src.connect(gain);
    let panner: PannerNode | null = null;
    if (pos) {
      panner = new PannerNode(ctx, { panningModel: 'equalpower', distanceModel: 'inverse', refDistance: REF, rolloffFactor: ROLLOFF, positionX: pos.x, positionY: pos.y, positionZ: pos.z });
      gain.connect(panner).connect(mixer.world);
    } else gain.connect(mixer.ui);
    const slot: VoiceSlot = {
      name, priority: PRIORITY[name] ?? 2, start: now, end: now + buffer.duration / rate + 0.1, loudness: heard,
      stop: () => { gain.gain.setTargetAtTime(0, ctx.currentTime, 0.008); src.stop(ctx.currentTime + 0.05); },
    };
    src.onended = () => { this.voices.remove(slot); src.disconnect(); gain.disconnect(); panner?.disconnect(); };
    src.start();
    this.voices.add(slot);
    const dip = DUCK[name];
    if (dip && distance < 14) this.duck(dip[0], dip[1]);
  }

  private duck(level: number, hold: number): void {
    if (!this.ctx || !this.mixer) return;
    const g = this.mixer.duck.gain, now = this.ctx.currentTime;
    g.cancelScheduledValues(now); g.setTargetAtTime(level, now, 0.03); g.setTargetAtTime(1, now + hold, 0.35);
  }

  noise(kind: NoiseKind, pos: Point): void {
    switch (kind) {
      // The speaker is unknown here, so no particular cat is implied.
      case 'meow': return this.play(`meow_${CAT_SKIN_IDS[Math.floor(Math.random() * CAT_SKIN_IDS.length)] ?? 'tabby'}`, pos);
      case 'crash': this.play('glass', pos); return this.play('thud', pos, 0.7);
      default: return this.play(kind, pos);
    }
  }

  music(name: MusicName | null): void {
    this.wantedMusic = name;
    if (this.songs) this.songs.play(name); else if (name) this.sections.prepare(name);
  }
  ambience(map: MapId | null): void { this.wantedRoom = map; this.rooms?.play(map); }

  setListener(pos: Vector3, yaw: number): void {
    this.ear.x = pos.x; this.ear.y = pos.y; this.ear.z = pos.z;
    const l = this.ctx?.listener;
    if (!l) return;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    if (l.positionX) {
      l.positionX.value = pos.x; l.positionY.value = pos.y; l.positionZ.value = pos.z;
      l.forwardX.value = fx; l.forwardY.value = 0; l.forwardZ.value = fz;
    } else { l.setPosition(pos.x, pos.y, pos.z); l.setOrientation(fx, 0, fz, 0, 1, 0); }
  }

  setVolumes(v: { master: number; music: number; sfx: number }): void {
    this.volumes = { master: v.master, music: v.music, sfx: v.sfx };
    this.applyVolumes(0.04);
  }

  private applyVolumes(smooth: number): void {
    const { ctx, mixer, volumes: v } = this;
    if (!ctx || !mixer) return;
    for (const [node, value] of [[mixer.master, v.master], [mixer.music, v.music], [mixer.sfx, v.sfx]] as const) {
      // Curved, because loudness is not linear in amplitude and sliders should feel even.
      const target = Math.min(1, Math.max(0, value)) ** 1.5;
      if (smooth > 0) node.gain.setTargetAtTime(target, ctx.currentTime, smooth); else node.gain.value = target;
    }
  }
}

export function createAudio(): AudioSystem { return new GameAudio(); }
