import type { MapId } from '@shared/types/index.ts';
import type { MusicName } from '../../contracts.ts';
import { MUSIC_RATE, renderSection, sectionSamples } from '../music/compose.ts';
import { SONGS } from '../music/songs.ts';
import { renderAmbience } from '../synth/ambience.ts';
import type { RenderQueue } from './renderQueue.ts';

/** Seconds of music kept queued on the audio clock, so a slow frame cannot cause a gap. */
const AHEAD = 5;
const FADE_IN: Record<MusicName, number> = { lobby: 1.2, search: 1.6, chase: 0.35, results: 0.1 };
const FADE_OUT: Record<MusicName, number> = { lobby: 1.2, search: 1, chase: 2, results: 1 };
/** What usually follows, rendered ahead so the change is immediate. */
const NEXT: Partial<Record<MusicName, MusicName>> = { lobby: 'search', search: 'chase', results: 'lobby' };
/** Songs whose rendered sections stay in memory: the match needs two. */
const KEEP_SONGS = 2;

interface Track { name: MusicName; gain: GainNode; next: number; index: number; sources: Set<AudioBufferSourceNode>; loading: boolean; dead: boolean }

/** Rendered sections, independent of the audio context so work can start before the first click. */
export class SectionCache {
  private readonly songs = new Map<MusicName, Map<string, Promise<AudioBuffer>>>();

  constructor(private readonly queue: RenderQueue) {}

  get(name: MusicName, id: string, urgent: boolean): Promise<AudioBuffer> {
    const song = this.songs.get(name) ?? new Map<string, Promise<AudioBuffer>>();
    // Re-inserting keeps the map in least-recently-used order.
    this.songs.delete(name); this.songs.set(name, song);
    for (const old of this.songs.keys()) { if (this.songs.size <= KEEP_SONGS) break; this.songs.delete(old); }
    let p = song.get(id);
    if (!p) {
      // A song dropped from the cache while still queued is not worth rendering.
      p = this.queue.add(() => (this.songs.get(name) === song ? renderSection(name, id) : Promise.reject(new Error('no longer needed'))), urgent, `${name}/${id}`);
      p.catch(() => song.delete(id));
      song.set(id, p);
    } else if (urgent) this.queue.promote(`${name}/${id}`);
    return p;
  }

  /** Just enough for a song to start at once. */
  prepareOpening(name: MusicName): void { this.get(name, SONGS[name].order[0] ?? 'A', false).catch(() => {}); }

  /** The whole song, in idle time. */
  prepare(name: MusicName): void { for (const id of Object.keys(SONGS[name].sections)) this.get(name, id, false).catch(() => {}); }
}

/** Plays sections back to back at exact sample times and cross-fades between songs. */
export class MusicPlayer {
  private track: Track | null = null;
  /** The previous song plays on until its successor is rendered, so a change never leaves a hole. */
  private outgoing: Track | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly ctx: AudioContext, private readonly out: AudioNode, private readonly sections: SectionCache) {}

  get playing(): MusicName | null { return this.track?.name ?? null; }

  play(name: MusicName | null): void {
    const old = this.track;
    if ((old?.name ?? null) === name) return;
    this.track = null;
    if (old && old.sources.size === 0) this.fadeOut(old);
    else if (old) { if (this.outgoing) this.fadeOut(this.outgoing); this.outgoing = old; }
    if (!name) {
      if (this.outgoing) this.fadeOut(this.outgoing);
      this.outgoing = null;
      this.stopTimer();
      return;
    }
    if (this.outgoing?.name === name) { this.track = this.outgoing; this.outgoing = null; }
    else {
      const gain = this.ctx.createGain();
      gain.gain.value = 0; gain.connect(this.out);
      this.track = { name, gain, next: 0, index: 0, sources: new Set(), loading: false, dead: false };
    }
    this.timer ??= setInterval(() => this.pump(), 500);
    this.pump();
  }

  private pump(): void {
    const t = this.track;
    if (!t || t.loading || t.dead || (t.next > 0 && t.next - this.ctx.currentTime > AHEAD)) return;
    const song = SONGS[t.name], id = song.order[t.index % song.order.length] ?? 'A', section = song.sections[id];
    if (!section) return;
    t.loading = true;
    this.sections.get(t.name, id, true).then((buffer) => {
      t.loading = false;
      if (t.dead) return;
      const now = this.ctx.currentTime, first = t.next === 0;
      // Late only if rendering stalled; restart the grid instead of squeezing notes together.
      const start = Math.max(t.next, now + 0.06);
      if (first) this.begin(t, start);
      const src = this.ctx.createBufferSource();
      src.buffer = buffer; src.connect(t.gain); src.start(start);
      t.sources.add(src);
      src.onended = () => { src.disconnect(); t.sources.delete(src); if (t.dead && t.sources.size === 0) t.gain.disconnect(); };
      t.next = start + sectionSamples(song, section) / MUSIC_RATE;
      t.index++;
      this.pump();
    }).catch((err: unknown) => { t.loading = false; console.warn('[audio] music section failed', err); });
  }

  private begin(t: Track, start: number): void {
    if (this.outgoing) this.fadeOut(this.outgoing);
    this.outgoing = null;
    t.gain.gain.setValueAtTime(0.0001, start);
    t.gain.gain.linearRampToValueAtTime(1, start + FADE_IN[t.name]);
    const then = NEXT[t.name];
    if (then) this.sections.prepareOpening(then);
    this.sections.prepare(t.name);
  }

  private fadeOut(t: Track): void {
    t.dead = true;
    const now = this.ctx.currentTime, d = FADE_OUT[t.name], g = t.gain.gain;
    if (t.sources.size === 0) { t.gain.disconnect(); return; }
    const value = g.value;
    g.cancelScheduledValues(now); g.setValueAtTime(value, now); g.linearRampToValueAtTime(0, now + d);
    for (const s of t.sources) s.stop(now + d + 0.05);
  }

  private stopTimer(): void { if (this.timer) clearInterval(this.timer); this.timer = null; }
}

/** One looping room tone at a time. */
export class AmbiencePlayer {
  private wanted: MapId | null = null;
  private live: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private cached: { map: MapId; buffer: Promise<AudioBuffer> } | null = null;

  constructor(private readonly ctx: AudioContext, private readonly out: AudioNode, private readonly queue: RenderQueue) {}

  play(map: MapId | null): void {
    if (map === this.wanted) return;
    this.wanted = map;
    this.fadeOut();
    if (!map) return;
    if (this.cached?.map !== map) this.cached = { map, buffer: this.queue.add(() => renderAmbience(map)) };
    this.cached.buffer.then((buffer) => {
      if (this.wanted !== map || this.live) return;
      const src = this.ctx.createBufferSource(), gain = this.ctx.createGain(), now = this.ctx.currentTime;
      src.buffer = buffer; src.loop = true;
      gain.gain.setValueAtTime(0, now); gain.gain.linearRampToValueAtTime(1, now + 2.5);
      src.connect(gain).connect(this.out); src.start(now);
      this.live = { src, gain };
    }).catch((err: unknown) => { this.cached = null; if (this.wanted === map) this.wanted = null; console.warn('[audio] ambience failed', err); });
  }

  private fadeOut(): void {
    const l = this.live, now = this.ctx.currentTime;
    if (!l) return;
    this.live = null;
    const value = l.gain.gain.value;
    l.gain.gain.cancelScheduledValues(now); l.gain.gain.setValueAtTime(value, now); l.gain.gain.linearRampToValueAtTime(0, now + 1.2);
    l.src.stop(now + 1.3);
    l.src.onended = () => { l.src.disconnect(); l.gain.disconnect(); };
  }
}
