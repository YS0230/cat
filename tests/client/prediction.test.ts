import { describe, expect, it } from 'vitest';
import { BODY, NET, TICK_DT } from '@shared/constants/index.ts';
import { createMoveState, stepMovement, type CollisionWorld } from '@shared/sim/movement.ts';
import type { MoveInput, MoveState } from '@shared/types/index.ts';
import { Predictor } from '../../client/src/multiplayer/prediction.ts';
import { InputQueue } from '../../server/src/game/inputQueue.ts';

const world: CollisionWorld = {
  bounds: { minX: -10, maxX: 10, minZ: -10, maxZ: 10, height: 3 },
  colliders: [{ x: 2, y: 0.4, z: 1, hx: 0.8, hy: 0.4, hz: 0.5, rotY: 0.5 }, { x: -3, y: 1, z: -2, hx: 1, hy: 1, hz: 0.3, rotY: 1 }],
  ramps: [{ x: 0, z: 5, hx: 1, hz: 1.5, rotY: 0, y0: 0, y1: 0.8 }],
};
interface Snap { ack: number; move: MoveState; speedMul: number; locked: boolean }

/** Ordered link: like TCP, a lost packet delays everything behind it. */
class Link<T> {
  private q: { at: number; m: T }[] = [];
  private last = 0;
  constructor(private readonly oneWay: number, private readonly jitter: number, private readonly loss: number, private readonly rnd: () => number) {}
  send(now: number, m: T): void {
    const at = now + this.oneWay + this.rnd() * this.jitter + (this.rnd() < this.loss ? this.oneWay * 2 + 60 : 0);
    this.last = Math.max(this.last, at);
    this.q.push({ at: this.last, m });
  }
  receive(now: number): T[] { const out: T[] = []; while (this.q[0] && this.q[0].at <= now) out.push((this.q.shift() as { m: T }).m); return out; }
}

interface Options { oneWay: number; jitter?: number; loss?: number; seconds?: number; onServer?: (t: number, s: { move: MoveState; speedMul: number }) => void }

/** Runs client frames at 60 Hz against an authoritative 30 Hz server and records what is on screen. */
function simulate(o: Options) {
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const up = new Link<MoveInput[]>(o.oneWay, o.jitter ?? 0, o.loss ?? 0, rnd), down = new Link<Snap>(o.oneWay, o.jitter ?? 0, o.loss ?? 0, rnd);
  const server = { move: createMoveState(0, 0, 0), speedMul: 1 }, queue = new InputQueue();
  const client = new Predictor(BODY.cat, world);
  const shown: { x: number; y: number; z: number }[] = [];
  let acc = 0, seq = 0, tick = 0, nextTick = 5;
  const total = (o.seconds ?? 12) * 1000;
  for (let now = 0; now < total; now += 1000 / 60) {
    for (const i of up.receive(now)) queue.push(i);
    while (nextTick <= now) {
      nextTick += 1000 / 30;
      o.onServer?.(now, server);
      const inputs = queue.take();
      for (const i of inputs) stepMovement(server.move, i, BODY.cat, world, TICK_DT, server.speedMul);
      if (tick++ % (NET.TICK_HZ / NET.SNAPSHOT_HZ) === 0) down.send(now, { ack: queue.ack, move: { ...server.move }, speedMul: server.speedMul, locked: false });
    }
    acc += 1 / 60;
    for (const s of down.receive(now)) client.reconcile(s, Math.min(1, acc / TICK_DT));
    while (acc >= TICK_DT - 1e-9) {
      acc -= TICK_DT;
      if (!client.ready) continue;
      const leg = Math.floor(now / 900), stop = now > total - 1500, a = leg * 2.1;
      const input = { seq: seq++, mx: stop ? 0 : Math.sin(a), mz: stop ? 0 : Math.cos(a), yaw: 0, sprint: leg % 2 === 0, jump: leg % 3 === 1, crouch: leg % 5 === 4 };
      client.step(input);
      up.send(now, [input]);
    }
    client.decay(1 / 60);
    if (client.ready) shown.push(client.pose(Math.max(0, acc) / TICK_DT));
  }
  let maxStep = 0;
  for (let i = 1; i < shown.length; i++) { const a = shown[i - 1]!, b = shown[i]!; maxStep = Math.max(maxStep, Math.hypot(b.x - a.x, b.z - a.z)); }
  return { client, server, maxStep, shown };
}
const FRAME_SPRINT = BODY.cat.sprint / 60;

describe('Predictor', () => {
  it.each([0, 50, 150])('needs no correction on a steady link (%i ms one way)', (oneWay) => {
    const r = simulate({ oneWay });
    expect(r.client.corrections).toBe(0);
    expect(r.maxStep).toBeLessThan(FRAME_SPRINT * 1.05);
    expect(Math.hypot(r.client.state!.x - r.server.move.x, r.client.state!.z - r.server.move.z)).toBeLessThan(0.005);
  });
  it('stays smooth and converges with jitter and packet loss', () => {
    const r = simulate({ oneWay: 50, jitter: 40, loss: 0.05, seconds: 30 });
    expect(r.maxStep).toBeLessThan(FRAME_SPRINT * 2);
    expect(Math.hypot(r.client.state!.x - r.server.move.x, r.client.state!.z - r.server.move.z)).toBeLessThan(0.01);
  });
  it('blends a server-side push and a speed change instead of jumping', () => {
    let pushed = false;
    const r = simulate({ oneWay: 50, seconds: 8, onServer: (t, s) => {
      s.speedMul = t > 5000 && t < 6000 ? 1.6 : 1;
      if (t > 3000 && !pushed) { pushed = true; s.move.x += 0.4; }
    } });
    expect(r.client.corrections).toBeGreaterThan(0);
    expect(r.maxStep).toBeLessThan(FRAME_SPRINT * 2.6);
    expect(Math.hypot(r.client.state!.x - r.server.move.x, r.client.state!.z - r.server.move.z)).toBeLessThan(0.005);
  });
  it('a body turned on the spot by both sides needs no correction, and walks on from that facing', () => {
    const c = new Predictor(BODY.human, world), still = (seq: number): MoveInput => ({ seq, mx: 0, mz: 0, yaw: 2, sprint: false, jump: false, crouch: false });
    c.reconcile({ ack: 0, move: createMoveState(0, 0, 0), speedMul: 1, locked: false });
    for (let i = 1; i < 6; i++) { c.step(still(i)); c.faceStanding(0.4 * i); }
    c.reconcile({ ack: 4, move: createMoveState(0, 0, 0, 1.5), speedMul: 1, locked: false });
    expect(c.corrections).toBe(0);
    expect(c.pose(1).yaw).toBeCloseTo(2);
    c.step({ ...still(6), mx: Math.sin(2), mz: Math.cos(2) });
    expect(c.pose(1).yaw).toBeCloseTo(2);
  });
  it('snaps on PLAYER_MOVED without smoothing', () => {
    const c = new Predictor(BODY.cat, world);
    c.reconcile({ ack: -1, move: createMoveState(0, 0, 0), speedMul: 1, locked: false });
    const fwd = (seq: number): MoveInput => ({ seq, mx: 1, mz: 0, yaw: 0, sprint: false, jump: false, crouch: false });
    c.step(fwd(0)); c.step(fwd(1));
    c.snap({ x: 6, y: 0, z: 6 }, 1);
    expect(c.pose(0.5)).toMatchObject({ x: 6, z: 6 });
    c.reconcile({ ack: 1, move: createMoveState(6.02, 0, 6, 1), speedMul: 1, locked: false });
    expect(c.offset).toEqual({ x: 0, y: 0, z: 0, yaw: 0 });
    expect(c.pose(1).x).toBeCloseTo(6.02);
  });
  it('predicts nothing while locked, follows snapshots, and resumes afterwards', () => {
    const c = new Predictor(BODY.cat, world), go = (seq: number): MoveInput => ({ seq, mx: 1, mz: 0, yaw: 0, sprint: true, jump: true, crouch: false });
    c.reconcile({ ack: 0, move: createMoveState(0, 0, 0), speedMul: 1, locked: true });
    for (let i = 1; i < 20; i++) c.step(go(i));
    expect(c.state).toMatchObject({ x: 0, y: 0 });
    expect(c.pendingCount).toBe(0);
    c.reconcile({ ack: 19, move: createMoveState(0.3, 0, 0), speedMul: 1, locked: true });
    expect(c.state!.x).toBe(0.3);
    expect(c.pose(1).x).toBeCloseTo(0);
    c.reconcile({ ack: 20, move: createMoveState(0.3, 0, 0), speedMul: 1, locked: false });
    c.step(go(21));
    expect(c.state!.x).toBeGreaterThan(0.3);
  });
});
