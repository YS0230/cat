import { HUMAN_TOOLS, CATCH, NOISE_RADIUS, PAWS } from '@shared/constants/index.ts';
import type { ServerPayloads } from '@shared/protocols/index.ts';
import { pickLockOn } from '@shared/sim/lockOn.ts';
import { wrapAngle } from '@shared/sim/movement.ts';
import type { ActionId, DetectSkillId, EntityState, InteractableDef, MapDef, Vec3 } from '@shared/types/index.ts';
import type { Rng } from '../game/random.ts';
import { Aim } from './aim.ts';
import { HumanNav } from './humanNav.ts';
import { ClientView, dist, IDLE, lineOfSight, type Brain, type Keys, type Msg, type Own, type Send } from './view.ts';

const EYES = [1.5, 2.3] as const;
/** Actions an NPC never shows. */
const GIVEAWAY: ReadonlySet<ActionId> = new Set(['transform', 'swat', 'push', 'scratch']);
/** Standing on one spot for longer than this means that something went wrong. */
const RESTLESS_MS = 12_000;

/** What the human remembers about one cat it is following with its eyes. */
interface Mind { guess: number; at: number; x: number; z: number; speed: number; action: ActionId; skin: string; cleared: boolean; fled: number; tracked: number }
type Goal =
  | { kind: 'look'; to: Vec3; until: number; crime?: boolean }
  | { kind: 'trail'; until: number }
  | { kind: 'search'; o: InteractableDef; until: number }
  | { kind: 'watch'; until: number }
  | { kind: 'chase'; id: number; until: number; force: boolean };

/** `style` random: grabs whatever is nearest, the baseline that deduction has to beat (balance simulation only). */
export interface HumanTraits { skill: number; style: 'think' | 'random' }

/**
 * The hunting human. It judges cats by what they do on its screen, like a person, and never learns from
 * outside which of them are players: its only input is the ClientView.
 */
export class HumanBot implements Brain {
  readonly view: ClientView;
  live = false;
  private readonly nav: HumanNav;
  private readonly minds = new Map<number, Mind>();
  private goal: Goal | null = null;
  private path: { x: number; z: number }[] = [];
  private pathAt = 0;
  private readonly hand: Aim;
  private look: { yaw: number; until: number } | null = null;
  private heard: { pos: Vec3; at: number; strong: boolean }[] = [];
  private areas: { pos: Vec3; radius: number; until: number }[] = [];
  /** Prints it has been sent, as they lie on the floor. */
  private prints: { x: number; y: number; z: number; at: number; read: boolean }[] = [];
  private skillAt = 0;
  private lastCatchAt = 0;
  private swingAt = 0;
  private stuck = { x: 0, z: 0, at: 0, beat: 0 };
  /** Where it last made headway. */
  private rest = { x: 0, z: 0, at: 0 };
  private glance = { off: 0, until: 0 };
  private jumpUntil = 0;
  /** Until then it only walks: the way out of a dead end. */
  private roamUntil = 0;
  private beat: number;
  private readonly patience: number;

  constructor(map: MapDef, private readonly traits: HumanTraits, private readonly rng: Rng, private readonly send: Send) {
    const s = traits.skill;
    this.view = new ClientView(map, 460 - 240 * s + rng() * 60, (m) => this.on(m));
    this.nav = HumanNav.for(map);
    this.hand = new Aim(rng, s);
    this.beat = Math.floor(rng() * 30);
    this.patience = 26_000 + 26_000 * s + rng() * 10_000;
  }

  private get map(): MapDef { return this.view.map; }
  private get yaw(): number { return this.hand.yaw; }
  private now = 0;
  private own: Own = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, grounded: true, stamina: 1, jumpHeld: false, airTime: 0 };

  /* ---------- perception ---------- */

  /** On screen and not hidden by furniture. The camera floats behind the body, so what is close is seen all around. */
  private sees(p: Vec3): boolean {
    const d = dist(p, this.own);
    if (d > 15 || !this.onScreen(p, d)) return false;
    return lineOfSight(this.map, this.own, EYES, p);
  }
  private onScreen(p: Vec3, d = dist(p, this.own)): boolean {
    const off = Math.abs(wrapAngle(Math.atan2(p.x - this.own.x, p.z - this.own.z) - this.yaw));
    return off < 0.8 + 1.2 / Math.max(1, d);
  }
  /** Seeing something happen is not the same as noticing it. */
  private notices(p: Vec3): boolean {
    const d = dist(p, this.own), off = Math.abs(wrapAngle(Math.atan2(p.x - this.own.x, p.z - this.own.z) - this.yaw));
    const focus = (this.view.self?.speedMul ?? 1) < 1 ? 1.35 : 1;
    return this.rng() < (0.25 + 0.5 * this.traits.skill) * focus * Math.max(0.25, 1 - d / 20) * (off < 0.45 ? 1 : 0.6);
  }
  private suspect(id: number, by: number): void {
    const m = this.minds.get(id);
    if (m) m.guess = Math.min(6, m.guess + by);
  }

  private on(m: Msg): void {
    const { skill } = this.traits;
    if (m.t === 'PAW_PRINTS') for (const [x, y, z, , , age] of (m.p as ServerPayloads['PAW_PRINTS']).prints) this.prints.push({ x, y, z, at: m.at - age, read: false });
    if (m.t === 'WORLD_EVENT') {
      const e = m.p as ServerPayloads['WORLD_EVENT'];
      // The highlight says where to look. Whoever stands there is suspicious, guilty or not.
      if (e.e === 'witness' && this.goal?.kind !== 'chase' && this.rng() < 0.45 + 0.5 * skill) { this.blame(e.pos); this.goal = { kind: 'look', to: e.pos, until: this.now + 5000 }; }
      if (e.e === 'noise' && e.kind !== 'meow') {
        if (dist(e.pos, this.own) < NOISE_RADIUS[e.kind] * 1.3) this.heard.push({ pos: e.pos, at: m.at, strong: e.kind !== 'rustle' });
      } else if (e.e === 'skill' && e.entityId >= 0) {
        if (this.sees(e.pos) && this.notices(e.pos)) this.suspect(e.entityId, e.skill === 'dash' ? 2.5 : 4);
      } else if (e.e === 'catch_swing' && e.result === 'npc' && e.targetId !== undefined) {
        const mind = this.minds.get(e.targetId);
        if (mind) { mind.cleared = true; mind.guess = -5; }
      }
    }
    if (m.t === 'PLAYER_TRANSFORMED') {
      const p = m.p as ServerPayloads['PLAYER_TRANSFORMED'];
      if (this.sees(p.pos) && this.notices(p.pos)) this.suspect(p.entityId, 5);
    }
    if (m.t === 'CLUE') {
      const c = m.p as ServerPayloads['CLUE'];
      if (c.kind === 'area_scan') this.areas = c.markers.map((k) => ({ pos: k.pos, radius: k.radius, until: m.at + 9000 }));
      const best = [...c.markers].sort((a, b) => b.strength - a.strength || dist(a.pos, this.own) - dist(b.pos, this.own))[0];
      if (!best || this.goal?.kind === 'chase') return;
      if (this.rng() < 0.5 + skill * 0.4) this.goal = { kind: 'look', to: best.pos, until: this.now + 7000 };
    }
  }

  /** Updates suspicion from what the cats on screen are doing. NPCs are judged by the same rules, so mistakes happen. */
  private observe(dt: number): void {
    const { ents } = this.view.frame, { skill } = this.traits, now = this.now;
    this.heard = this.heard.filter((h) => now - h.at < 5000);
    this.areas = this.areas.filter((a) => a.until > now);
    this.readPrints();
    for (const e of ents.values()) {
      if (e.kind !== 'cat' || !this.sees(e)) continue;
      let m = this.minds.get(e.id);
      if (m && now - m.at > 700) {
        // Back in sight. A person knows it again by its coat and by where it was going, not by a number.
        const lost = (now - m.at) / 1000, moved = dist(m, e);
        const known = m.skin === e.skin ? Math.exp(-lost / (4 + 14 * skill)) * (moved < 2 ? 1 : 0.75) : lost < 1.5 && moved < 1.5 ? 0.5 * skill : 0;
        if (this.rng() > known) { m.guess = this.hunch(); m.cleared = false; } else this.confuse(m, e);
        m.speed = 0; m.at = now; m.x = e.x; m.z = e.z; m.action = e.action;
      }
      if (!m) {
        m = { guess: this.hunch(), at: now, x: e.x, z: e.z, speed: 0, action: 'none', skin: e.skin, cleared: false, fled: 0, tracked: 0 };
        this.minds.set(e.id, m);
        for (const h of this.heard) if (h.strong && dist(h.pos, e) < 3) m.guess += 0.7 * (0.4 + skill * 0.6);
      }
      const v = dt > 0 ? Math.min(9, dist(e, m) / dt) : 0, before = m.speed;
      m.speed += (v - m.speed) * 0.5;
      if (GIVEAWAY.has(e.action) && m.action !== e.action && this.notices(e)) m.guess += 4;
      if (m.speed > 5.4 && this.notices(e)) m.guess += 1.2;
      if (m.speed > 3 && before <= 3) {
        // Running off from a fresh crash, or from me. NPCs do both as well, only less purposefully.
        if (this.heard.some((h) => h.strong && now - h.at < 3500 && dist(h.pos, e) < 4)) m.guess += 0.9;
        if (dist(e, this.own) < 5 && now - m.fled > 5000) { m.fled = now; m.guess += 0.45; }
      }
      for (const h of this.heard) if (h.strong && now - h.at < 1800 && dist(h.pos, e) < 1.6) m.guess += 1.1 * dt * (0.5 + skill);
      if (this.areas.some((a) => dist(a.pos, e) < a.radius)) m.guess += 0.22 * dt;
      m.guess -= m.guess * dt * 0.035;
      m.x = e.x; m.z = e.z; m.at = now; m.action = e.action; m.skin = e.skin;
    }
    this.forget();
  }

  /**
   * A fresh print under a walking cat is as good as catching it with dirty paws, but any cat may have stepped
   * into the mess. A beginner often misses it, or picks the wrong one of two cats close together.
   */
  private readPrints(): void {
    const { now, rng } = this, { skill } = this.traits;
    this.prints = this.prints.filter((p) => now - p.at < PAWS.SHOW_MS + PAWS.FADE_MS * 0.6);
    for (const p of this.prints) {
      if (p.read || !this.sees(p)) continue;
      p.read = true;
      if (now - p.at > 1500 || rng() > 0.2 + 0.6 * skill) continue;
      const near = [...this.minds.values()].filter((m) => !m.cleared && now - m.at < 900 && dist(m, p) < 1.1 + m.speed * 0.4).sort((a, b) => dist(a, p) - dist(b, p));
      const m = near[near.length > 1 && rng() > 0.6 + 0.4 * skill ? 1 : 0];
      if (!m || now - m.tracked < 5000) continue;
      m.tracked = now;
      m.guess += 0.9 + 0.7 * skill;
    }
  }
  /** Where a trail leads: its youngest print in view. */
  private freshPrint(): { x: number; y: number; z: number; at: number } | null {
    let best: { x: number; y: number; z: number; at: number } | null = null;
    for (const p of this.prints) if (p.read && (!best || p.at > best.at) && dist(p, this.own) < 11) best = p;
    return best;
  }

  /** First impression of a cat: a random guess, wilder for a beginner. */
  private hunch(): number { return (this.rng() - 0.5) * (1.2 - this.traits.skill * 0.8); }

  /** Only a few cats out of sight can be kept in mind; the least interesting ones go first. */
  private forget(): void {
    const { now, minds } = this, away = [...minds].filter(([, m]) => now - m.at > 1000);
    away.sort((a, b) => Math.abs(b[1].guess) - Math.abs(a[1].guess));
    away.forEach(([id, m], i) => { if (i >= 2 + Math.round(5 * this.traits.skill) || now - m.at > 12_000 + 24_000 * this.traits.skill) minds.delete(id); });
  }

  /** Picks up the wrong cat again after losing sight of one: same coat, or simply close by. */
  private confuse(m: Mind, e: EntityState): void {
    if (m.guess < 0.8 || this.rng() > 0.5 - 0.4 * this.traits.skill) return;
    const other = [...this.view.frame.ents.values()].filter((o) => o.kind === 'cat' && o.id !== e.id && this.minds.has(o.id) && dist(o, e) < (o.skin === e.skin ? 6 : 1.5))[0];
    const om = other && this.minds.get(other.id);
    if (om && !om.cleared) { om.guess = Math.max(om.guess, m.guess); m.guess = 0; }
  }

  /** At the scene of a crash whoever is nearest looks guilty, and often is not. */
  private blame(at: Vec3): void {
    const near = [...this.minds.entries()].filter(([, m]) => !m.cleared && this.now - m.at < 1500 && dist(m, at) < 3.5).sort((a, b) => dist(a[1], at) - dist(b[1], at));
    near.forEach(([, m], i) => { m.guess += (i === 0 ? 1.5 : 0.5) * (0.5 + this.rng() * 0.8); });
  }

  /* ---------- decisions ---------- */

  private ready(key: DetectSkillId | 'catch'): boolean { return this.view.ready(key, this.now); }

  private decide(): void {
    const { skill, style } = this.traits, { rng, now, own } = this;
    if (style === 'random') { this.decideRandom(); return; }
    let best: [number, Mind] | null = null;
    for (const [id, m] of this.minds) if (!m.cleared && now - m.at < 2500 && (!best || m.guess > best[1].guess)) best = [id, m];
    const sure = 1.7 + 0.9 * skill;
    if (best && this.goal?.kind !== 'chase' && this.ready('catch')) {
      const bored = now - this.lastCatchAt > this.patience;
      if (best[1].guess >= sure || (bored && best[1].guess > 0.75 && dist(best[1], own) < 7)) {
        this.goal = { kind: 'chase', id: best[0], until: now + 6500 + 4000 * skill, force: best[1].guess < sure };
        return;
      }
    }
    this.useSkills(best?.[1] ?? null);
    if (this.goal && now < this.goal.until) return;

    const near = (o: InteractableDef) => dist(o.pos, own);
    const noise = this.heard.findLast((h) => h.strong);
    const trail = this.freshPrint();
    if (trail && dist(trail, own) > 1.5 && rng() < 0.35 + 0.55 * skill) { this.goal = { kind: 'trail', until: now + 5000 }; return; }
    if (noise && dist(noise.pos, own) > 2 && rng() < 0.55 + 0.4 * skill) { this.goal = { kind: 'look', to: noise.pos, until: now + 5500, crime: true }; this.heard = this.heard.filter((h) => h !== noise); return; }
    if (best && best[1].guess > 0.5 && rng() < 0.7) { this.goal = { kind: 'watch', until: now + 1500 + rng() * 2500 }; return; }
    const box = this.map.interactables.filter((o) => o.kind === 'box' && near(o) < 4)[0];
    if (box && rng() < 0.22) { this.goal = { kind: 'search', o: box, until: now + 5000 }; return; }
    if (rng() < 0.3) { this.goal = { kind: 'watch', until: now + 1200 + rng() * 2500 }; return; }
    const pois = this.map.pois, p = pois[Math.floor(rng() * pois.length)];
    if (p) this.goal = { kind: 'look', to: p.pos, until: now + 7000 };
  }

  private decideRandom(): void {
    if (this.goal && this.now < this.goal.until) return;
    const cats = [...this.view.frame.ents.values()].filter((e) => e.kind === 'cat' && this.minds.has(e.id)).sort((a, b) => dist(a, this.own) - dist(b, this.own));
    const c = cats[Math.floor(this.rng() * Math.min(3, cats.length))], p = this.map.pois[Math.floor(this.rng() * this.map.pois.length)];
    if (c && this.ready('catch')) this.goal = { kind: 'chase', id: c.id, until: this.now + 6000, force: true };
    else if (p) this.goal = { kind: 'look', to: p.pos, until: this.now + 3000 };
  }

  private useSkills(best: Mind | null): void {
    const { rng, now } = this, { skill } = this.traits;
    if (!HUMAN_TOOLS || now < this.skillAt || this.goal?.kind === 'chase') return;
    this.skillAt = now + 7000 + rng() * 9000 * (1.5 - skill);
    const mess = [...this.view.objects.values()].includes('disturbed');
    const wants: [DetectSkillId, number][] = [
      ['area_scan', 1.3], ['sound_trace', this.heard.length ? 1.4 : 0.5], ['inspect_objects', mess ? 0.6 : 1], ['food_check', 0.8], ['focus', best && best.guess > 0.4 ? 1.5 : 0.4],
    ];
    const list = wants.filter(([k]) => this.ready(k)).map(([k, w]) => [k, w * rng()] as const).sort((a, b) => b[1] - a[1]);
    if (list[0]) this.send('USE_SKILL', { skill: list[0][0] });
  }

  /* ---------- keys ---------- */

  tick(now: number, own: Own): Keys {
    this.now = now; this.own = own;
    this.view.advance(now);
    if (++this.beat % 3 === 0) this.observe(0.1);
    if (this.view.self?.locked) { this.rest = { x: own.x, z: own.z, at: now }; return this.stand(); }
    this.stayMobile();
    if (this.beat % 5 === 0 && now >= this.roamUntil) this.decide();
    const { goal } = this;
    if (!goal) return this.stand();
    if (now >= goal.until) {
      if (goal.kind === 'chase') { const m = this.minds.get(goal.id); if (m) m.guess *= 0.45; this.lastCatchAt = Math.max(this.lastCatchAt, now - this.patience * 0.7); }
      this.goal = null;
      return this.stand();
    }
    switch (goal.kind) {
      case 'watch': return this.watch();
      case 'look': {
        if (goal.crime && dist(goal.to, own) < 4.5 && this.sees(goal.to)) { goal.crime = false; this.blame(goal.to); }
        if (dist(goal.to, own) < 1.6) { this.goal = { kind: 'watch', until: now + 900 + this.rng() * 1800 }; return this.stand(); }
        return this.walk(goal.to, this.heard.length > 0 || this.areas.length > 0);
      }
      case 'trail': {
        const p = this.freshPrint();
        if (!p || dist(p, own) < 1.3) { this.goal = { kind: 'watch', until: now + 900 + this.rng() * 900 }; return this.stand(); }
        return this.walk(p, true);
      }
      case 'search': {
        if (dist(goal.o.pos, own) < goal.o.radius + 0.3) { this.send('INTERACT_OBJECT', { objectId: goal.o.id }); this.goal = { kind: 'watch', until: now + 900 }; return this.stand(); }
        return this.walk(goal.o.pos, false);
      }
      case 'chase': return this.chase(goal);
    }
  }

  private stand(): Keys { return { ...IDLE, yaw: this.hand.rest() }; }

  /** Whatever the reason for standing around too long, the way out is to go somewhere else. */
  private stayMobile(): void {
    const { own, now, rng } = this;
    if (!this.rest.at || dist(own, this.rest) > 0.5) { this.rest = { x: own.x, z: own.z, at: now }; return; }
    if (now - this.rest.at < RESTLESS_MS) return;
    this.rest.at = now; this.roamUntil = now + 2500;
    const { pois } = this.map, p = pois[Math.floor(rng() * pois.length)];
    if (p) this.goal = { kind: 'look', to: p.pos, until: now + 7000 };
    this.path = []; this.jumpUntil = now + 100;
  }

  /** Stands and pans across the cats around. */
  private watch(): Keys {
    if (!this.look || this.now >= this.look.until) {
      const list = [...this.minds.values()].filter((m) => this.now - m.at < 6000).sort((a, b) => b.guess - a.guess), m = list[Math.floor(this.rng() * Math.min(3, list.length))];
      this.look = { yaw: m && this.rng() < 0.6 ? Math.atan2(m.x - this.own.x, m.z - this.own.z) : this.yaw + (this.rng() - 0.5) * 4, until: this.now + 700 + this.rng() * 1100 };
    }
    return { ...IDLE, yaw: this.hand.turn(this.look.yaw, 0.15) };
  }

  private walk(to: { x: number; z: number }, sprint: boolean): Keys {
    const { now, own } = this;
    if (now >= this.pathAt || !this.path.length) { this.path = this.nav.path(own, to); this.pathAt = now + 700; }
    // Counting starts with the walk: standing still before it is not being stuck.
    if (this.beat - this.stuck.beat > 2 || dist(own, this.stuck) > 0.3) this.stuck = { x: own.x, z: own.z, at: now, beat: this.beat };
    this.stuck.beat = this.beat;
    const aim = this.nav.aim(this.path, own), chasing = this.goal?.kind === 'chase';
    if (!aim) { if (!chasing) this.goal = null; return this.stand(); }
    let dir = Math.atan2(aim.x - own.x, aim.z - own.z);
    const blocked = now - this.stuck.at;
    if (blocked > 700) {
      // Sidestep, first with a hop, then with a new plan.
      dir += this.stuck.at % 2 < 1 ? 1.6 : -1.6;
      if (blocked < 800) this.jumpUntil = now + 100;
      if (blocked > 1300) { this.stuck.at = now; this.path = []; if (!chasing) this.goal = null; }
    } else if (!chasing && this.rng() < 0.0006) this.jumpUntil = now + 100;
    if (now >= this.glance.until) this.glance = { off: this.rng() < 0.45 ? 0 : (this.rng() - 0.5) * 1.8, until: now + 700 + this.rng() * 1700 };
    if (!chasing) this.hand.turn(dir + (this.goal?.kind === 'look' ? this.glance.off : this.glance.off * 0.4), sprint ? 0.6 : 0.3);
    return { mx: Math.sin(dir), mz: Math.cos(dir), yaw: this.yaw, sprint: sprint && own.stamina > 0.08, jump: now < this.jumpUntil, crouch: false };
  }

  private chase(goal: Extract<Goal, { kind: 'chase' }>): Keys {
    const { now, own, rng } = this, { skill } = this.traits, e = this.view.frame.ents.get(goal.id), m = this.minds.get(goal.id);
    if (!m || m.cleared || (e?.action === 'caught')) { this.goal = null; return this.stand(); }
    // Lost: run to where it was last seen, then give up.
    if (now - m.at > 1700 && dist(m, own) < 1.2) { goal.until = now; return { ...IDLE, yaw: this.yaw }; }
    const d = dist(m, own), bearing = Math.atan2(m.x - own.x, m.z - own.z);
    this.hand.turn(bearing, 1);
    const lock = pickLockOn(this.view.frame.ents.values(), own, this.yaw + (rng() - 0.5) * 0.3 * (1.2 - skill), goal.id);
    if (lock?.inRange && d < CATCH.RANGE * (1.1 - 0.15 * skill) && this.ready('catch')) {
      // The marker names the coat it is locked on; a hasty player swings anyway.
      const right = lock.id === goal.id;
      if (this.swingAt === 0) this.swingAt = now + 60 + rng() * 220 * (1.3 - skill);
      if (now >= this.swingAt && (right || rng() < 0.03 * (1 - skill))) {
        this.swingAt = 0; this.lastCatchAt = now; this.goal = null;
        m.guess *= 0.8;
        this.send('CATCH_ATTEMPT', { targetId: lock.id, yaw: lock.yaw });
        return { ...IDLE, yaw: this.yaw };
      }
    } else this.swingAt = 0;
    // Walking up to a cat that has not noticed anything is less alarming than charging at it.
    const calm = m.speed < 1 && d < 4 && skill > 0.35;
    if (d < 0.7) return { ...IDLE, yaw: this.yaw };
    return this.walk(m, !calm);
  }
}
