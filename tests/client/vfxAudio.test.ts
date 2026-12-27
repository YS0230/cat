import { describe, expect, it } from 'vitest';
import { MAPS } from '@shared/maps/index.ts';
import type { MapDef } from '@shared/types/index.ts';
import { attenuation, HEARING } from '../../client/src/game/audio/index.ts';
import { softClip, loudness, normalise, peakOf } from '../../client/src/game/audio/synth/loudness.ts';
import { VoiceLimiter, type VoiceSlot } from '../../client/src/game/audio/engine/voices.ts';
import { RenderQueue } from '../../client/src/game/audio/engine/renderQueue.ts';
import { barsOf, BEATS_PER_BAR, MUSIC_RATE, sectionSamples } from '../../client/src/game/audio/music/compose.ts';
import { noteNumber, parseChord, parseMelody, voicing } from '../../client/src/game/audio/music/notation.ts';
import { SONGS } from '../../client/src/game/audio/music/songs.ts';
import { DebrisWorld, loadRapier } from '../../client/src/game/physics/debrisWorld.ts';
import { DEBRIS } from '../../client/src/game/physics/debrisShapes.ts';
import { clearOfProps, supportHeight } from '../../client/src/game/physics/placement.ts';
import { COLS, ROWS, SPRITES } from '../../client/src/game/vfx/atlas.ts';

const inside = (map: MapDef, p: { x: number; y: number; z: number }) => map.colliders.some((b) => {
  const s = Math.sin(b.rotY), c = Math.cos(b.rotY), dx = p.x - b.x, dz = p.z - b.z;
  return Math.abs(p.y - b.y) < b.hy - 0.011 && Math.abs(dx * c - dz * s) < b.hx && Math.abs(dx * s + dz * c) < b.hz;
});

describe('effect placement', () => {
  it('moves every interactable effect out of solid props, close by and inside the room', () => {
    for (const map of Object.values(MAPS)) for (const i of map.interactables) {
      const p = clearOfProps(map, i.pos);
      expect(inside(map, p), `${map.id}/${i.id}`).toBe(false);
      expect(Math.hypot(p.x - i.pos.x, p.z - i.pos.z), i.id).toBeLessThan(1.6);
      expect(p.x > map.bounds.minX && p.x < map.bounds.maxX && p.z > map.bounds.minZ && p.z < map.bounds.maxZ, i.id).toBe(true);
      expect(supportHeight(map, p)).toBeLessThanOrEqual(p.y + 0.07);
    }
  });
  it('leaves open positions alone', () => {
    const p = { x: 0.1, y: 0.3, z: 0.2 };
    expect(clearOfProps(null, p)).toBe(p);
    expect(supportHeight(null, p)).toBe(0);
  });
});

describe('debris physics', () => {
  it('keeps every shape above the floor of a real map and lets it fall asleep', async () => {
    const world = new DebrisWorld(await loadRapier(), MAPS.living_room);
    const bodies = Object.values(DEBRIS).flatMap((d, k) => [0, 1].map((n) => {
      const b = world.spawn(d.body, d.bounce);
      b.setTranslation({ x: 0.3 * (k % 5) - 0.6, y: 0.4 + n * 0.3, z: 0.3 * Math.floor(k / 5) }, true);
      b.setLinvel({ x: 2 - n * 4, y: 3, z: 1 }, true);
      return b;
    }));
    for (let i = 0; i < 60 * 6; i++) world.step(1 / 60);
    for (const b of bodies) expect(b.translation().y).toBeGreaterThan(0);
    expect(bodies.filter((b) => b.isSleeping()).length).toBeGreaterThan(bodies.length * 0.8);
    world.dispose();
  });
});

describe('sprites', () => { it('fit the atlas', () => expect(SPRITES.length).toBeLessThanOrEqual(COLS * ROWS)); });

describe('music', () => {
  it('has melodies, chords and drums that fill their sections exactly', () => {
    for (const [name, song] of Object.entries(SONGS)) {
      for (const id of song.order) expect(song.sections[id], `${name} ${id}`).toBeDefined();
      for (const [id, s] of Object.entries(song.sections)) {
        const beats = barsOf(s) * BEATS_PER_BAR;
        for (const p of s.parts) expect(parseMelody(p.notes).beats, `${name} ${id} ${p.on}`).toBeCloseTo(beats);
        for (const c of s.chords.split(' ')) expect(parseChord(c).tones.length).toBeGreaterThan(2);
        for (const d of Object.values(s.drums ?? {})) for (const bar of d.split('/')) expect([8, 16]).toContain(bar.length);
        expect(Math.abs(sectionSamples(song, s) / MUSIC_RATE - (beats * 60) / song.bpm)).toBeLessThan(1 / MUSIC_RATE);
      }
    }
  });
  it('reads notes and voices chords inside one octave', () => {
    expect(noteNumber('A4')).toBe(69);
    expect(noteNumber('Bb3')).toBe(noteNumber('A#3'));
    expect(voicing('F', 60)).toEqual([60, 65, 69]);
    expect(() => parseMelody('H4:1')).toThrow();
  });
});

describe('levels', () => {
  const tone = (amp: number, n = 44100) => Float32Array.from({ length: n }, (_, i) => amp * Math.sin((2 * Math.PI * 997 * i) / 44100));
  it('matches the BS.1770 reference tone', () => expect(loudness([tone(1)], 44100).gated).toBeCloseTo(-3.01, 1));
  it('reaches the target without passing the ceiling', () => {
    const quiet = tone(0.01), spike = new Float32Array(4410);
    spike[100] = 0.5;
    normalise([quiet], 44100, -18); normalise([spike], 44100, -10);
    expect(loudness([quiet], 44100).max).toBeCloseTo(-18, 1);
    expect(peakOf([spike])).toBeLessThanOrEqual(0.84);
  });
  it('soft clip is transparent when quiet and bounded when loud', () => {
    expect(softClip(0.5)).toBe(0.5);
    expect(Math.abs(softClip(-9))).toBeLessThanOrEqual(0.97);
  });
  it('fades with distance but stays audible across a room', () => {
    expect(attenuation(1)).toBe(1);
    expect(attenuation(8)).toBeLessThan(0.35);
    expect(attenuation(20)).toBeGreaterThan(0.08);
    expect(HEARING).toBeGreaterThan(20);
  });
});

describe('voices', () => {
  const add = (v: VoiceLimiter, name: string, priority: number, loud: number, now: number, stopped: string[] = []): boolean => {
    if (!v.admit(name, priority, loud, now)) return false;
    const slot: VoiceSlot = { name, priority, start: now, end: now + 1, loudness: loud, stop: () => stopped.push(name) };
    v.add(slot);
    return true;
  };
  it('drops machine-gun repeats and forgets finished sounds', () => {
    const v = new VoiceLimiter(4, 2, 0.05);
    expect(add(v, 'a', 1, 1, 0)).toBe(true);
    expect(add(v, 'a', 1, 1, 0.01)).toBe(false);
    v.admit('b', 1, 1, 5);
    expect(v.count).toBe(0);
  });
  it('steals from the least important and never from the more important', () => {
    const v = new VoiceLimiter(2, 5, 0), stopped: string[] = [];
    add(v, 'step', 0, 0.2, 0, stopped); add(v, 'caught', 4, 1, 0, stopped);
    expect(add(v, 'meow', 2, 1, 0.1, stopped)).toBe(true);
    expect(stopped).toEqual(['step']);
    expect(add(v, 'step2', 0, 1, 0.2, stopped)).toBe(false);
    expect(v.count).toBe(2);
  });
});

describe('render queue', () => {
  it('runs one job at a time, urgent ones first, and survives failures', async () => {
    const q = new RenderQueue(), log: string[] = [];
    let running = 0;
    const job = (id: string) => async () => { expect(++running).toBe(1); await new Promise((r) => setTimeout(r, 2)); running--; log.push(id); if (id === 'bad') throw new Error('x'); };
    await Promise.allSettled([q.add(job('first')), q.add(job('bad')), q.add(job('idle')), q.add(job('now'), true)]);
    expect(log).toEqual(['first', 'now', 'bad', 'idle']);
    log.length = 0;
    const all = [q.add(job('1')), q.add(job('2')), q.add(job('3'), false, 'k')];
    q.promote('k');
    await Promise.all(all);
    expect(log).toEqual(['1', '3', '2']);
  });
});
