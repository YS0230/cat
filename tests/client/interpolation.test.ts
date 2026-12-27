import { describe, expect, it } from 'vitest';
import type { EntityState } from '@shared/types/index.ts';
import { EntityTrack, MotionEstimator, PlaybackClock, tickStretch, TrackPlayer } from '../../client/src/multiplayer/interpolation.ts';

const ent = (o: Partial<EntityState>): EntityState => ({ id: 1, kind: 'cat', skin: 'gray', x: 0, y: 0, z: 0, yaw: 0, action: 'none', grounded: true, crouch: false, hidden: false, invulnerable: false, ...o });

describe('EntityTrack', () => {
  it('interpolates position and takes the short way round in yaw', () => {
    const t = new EntityTrack(ent({ x: 0, yaw: 3 }), 0);
    t.push(ent({ x: 1, yaw: -3 }), 100);
    const s = t.sample(50);
    expect(s.x).toBeCloseTo(0.5);
    expect(Math.abs(s.yaw)).toBeCloseTo(Math.PI, 1);
  });
  it('extrapolates briefly, then holds', () => {
    const t = new EntityTrack(ent({ x: 0 }), 0);
    t.push(ent({ x: 0.2 }), 100);
    expect(t.sample(150).x).toBeCloseTo(0.3);
    expect(t.sample(400).x).toBeCloseTo(0.44);
    expect(t.sample(2000).x).toBeCloseTo(0.44);
  });
  it('does not slide through a teleport', () => {
    const t = new EntityTrack(ent({ x: 0 }), 0);
    t.push(ent({ x: 8 }), 66);
    expect(t.sample(40).x).toBe(0);
    expect(t.sample(66).x).toBe(8);
  });
  it('switches action only once its sample is reached, and ignores stale samples', () => {
    const t = new EntityTrack(ent({}), 0);
    t.push(ent({ action: 'sit' }), 100);
    t.push(ent({ action: 'eat' }), 50);
    expect(t.sample(99).action).toBe('none');
    expect(t.sample(100).action).toBe('sit');
  });
});

it('evens out a skipped and repaid server step', () => {
  const t = new EntityTrack(ent({}), 0), step = 4.9 / 15;
  // One interval with a single step, the next with three instead of two.
  for (let i = 1; i <= 12; i++) t.push(ent({ x: step * (i === 6 ? 5.5 : i) }), (i * 1000) / 15);
  const peak = (f: (ms: number) => { x: number }) => { let m = 0; for (let ms = 150; ms < 700; ms += 16) m = Math.max(m, (f(ms + 16).x - f(ms).x) / 0.016); return m; };
  expect(peak((ms) => t.sample(ms))).toBeGreaterThan(7);
  expect(peak((ms) => t.smooth(ms))).toBeLessThan(6.6);
  t.push(ent({ x: -9 }), 900);
  expect(t.smooth(900).x).toBe(-9);
});

describe('PlaybackClock', () => {
  it('plays evenly although clock estimates wobble', () => {
    const c = new PlaybackClock();
    c.advance(16, 10_000);
    let last = c.time;
    for (let i = 1; i < 300; i++) {
      if (i % 4 === 0) c.onSnapshot(50);
      const t = c.advance(16, 10_000 + i * 16 + (i % 60 < 30 ? 12 : -12));
      expect(t - last).toBeGreaterThan(13); expect(t - last).toBeLessThan(19);
      last = t;
    }
    expect(c.delay).toBeCloseTo(130, 0);
  });
  it('falls further behind on a slow link', () => {
    const c = new PlaybackClock();
    for (let i = 0; i < 100; i++) c.onSnapshot(200);
    expect(c.delay).toBeGreaterThan(260);
  });
});

it('MotionEstimator gives the same numbers for predicted and interpolated paths', () => {
  const own = new MotionEstimator(), remote = new MotionEstimator(), track = new EntityTrack(ent({}), 0);
  const speed = 1.9;
  const push = (i: number) => track.push(ent({ z: Math.round(speed * i * (1 / 15) * 100) / 100 }), (i * 1000) / 15);
  for (let f = 0; f < 90; f++) { push(Math.floor(f / 4) + 2); own.update(1 / 60, { x: 0, y: 0, z: (speed * f) / 60, yaw: 0 }); remote.update(1 / 60, track.sample((f * 1000) / 60 + 66)); }
  expect(own.speed).toBeCloseTo(speed, 2);
  expect(Math.abs(remote.speed - own.speed)).toBeLessThan(0.12);
});

it('TrackPlayer hides the correction after a gap in snapshots', () => {
  const track = new EntityTrack(ent({}), 0), player = new TrackPlayer(), xs: number[] = [];
  const at = (i: number) => ent({ x: (i <= 6 ? i : 12 - i) * 0.32 }); // runs, then turns round during the gap
  for (let i = 1; i <= 5; i++) track.push(at(i), (i * 1000) / 15);
  for (let ms = 100; ms < 1200; ms += 16) {
    if (ms > 560 && track.latest.t < 600) for (let i = 6; i <= 9; i++) track.push(at(i), (i * 1000) / 15);
    xs.push(player.update(track, ms, 0.016).x);
  }
  const steps = xs.slice(1).map((x, i) => Math.abs(x - (xs[i] as number)));
  expect(Math.max(...steps)).toBeLessThan(0.18);
  expect(xs[xs.length - 1]).toBeCloseTo(track.sample(1200).x, 2);
});

it('tickStretch only slows down when inputs pile up beyond the latency', () => {
  expect(tickStretch(5, 100)).toBe(1);
  expect(tickStretch(9, 100)).toBeGreaterThan(1);
});
