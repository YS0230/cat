import { MESSY, PAWS, SKILLS } from '@shared/constants/index.ts';
import type { ServerPayloads } from '@shared/protocols/index.ts';
import type { EntityState, InteractableDef, MapDef, SkillId, Vec3 } from '@shared/types/index.ts';
import { nodeAt } from '../game/npc/nav/navGrid.ts';
import { navGraphFor, nearestNode, type NavGraph } from '../game/npc/nav/navGraph.ts';
import { pathFinderFor, type PathFinder } from '../game/npc/nav/pathFinder.ts';
import { Mover } from '../game/npc/mover.ts';
import type { Body, Seen } from '../game/npcController.ts';
import type { Rng } from '../game/random.ts';
import { CatSpots, type Spot } from './catSpots.ts';
import { ClientView, dist, IDLE, lineOfSight, type Brain, type Keys, type Msg, type Own, type Send } from './view.ts';

type State = 'blend' | 'stroll' | 'prank' | 'flee' | 'approach' | 'box';

/** `style`: play uses everything; hide only sits still and prank never disguises (balance simulation only). */
export interface CatTraits { skill: number; style: 'play' | 'hide' | 'prank' }
interface Danger { d: number; seesMe: boolean; charging: boolean; known: boolean; x: number; z: number }

/** A player cat. Walks with the NPCs' path follower, which only presses keys a player has. */
export class CatBot implements Brain {
  readonly view: ClientView;
  private readonly nav: NavGraph;
  private readonly finder: PathFinder;
  private readonly mover: Mover;
  private readonly body: Body;
  private state: State = 'blend';
  private until = 0;
  private target: InteractableDef | null = null;
  private readonly paid = new Map<string, number>();
  private human: { x: number; z: number; y: number; at: number; speed: number; yaw: number } | null = null;
  /** How much the human probably suspects this body. */
  private heat = 0;
  private now = 0;
  private lastId = 0;
  private beat = 0;
  private nextMeow = 0;
  private nextTransform = 0;
  private waitSince = 0;
  private holdUntil = 0;
  private fleeAt = 0;
  private refuge: InteractableDef | null = null;
  private asked = 0;
  /** Where a stroll is going to, and so what to do there. */
  private spot: Spot | null = null;
  private readonly spots: CatSpots;

  constructor(map: MapDef, private readonly traits: CatTraits, private readonly rng: Rng, private readonly send: Send) {
    this.view = new ClientView(map, 430 - 230 * traits.skill + rng() * 60, (m) => this.on(m));
    this.nav = navGraphFor(map);
    this.spots = CatSpots.for(map, this.nav);
    this.beat = Math.floor(rng() * 24);
    this.finder = pathFinderFor(this.nav);
    this.body = { id: 0, skin: 'gray', move: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, grounded: true, stamina: 1, jumpHeld: false, airTime: 0 }, action: 'none', crouch: false, hidden: false, invulnUntil: 0 };
    this.mover = new Mover(this.nav, rng, this.body);
    this.nextMeow = rng() * 60_000;
  }

  private get own(): Own { return this.body.move; }
  private ready(k: SkillId | 'transform'): boolean { return this.view.ready(k, this.now); }

  private on(m: Msg): void {
    if (m.t !== 'WORLD_EVENT') return;
    const e = m.p as ServerPayloads['WORLD_EVENT'];
    // A swing nearby is a warning even when it hits somebody else.
    if (e.e === 'catch_swing' && dist(e.pos, this.own) < 4) this.heat += e.targetId === this.lastId ? 2 : 0.3;
  }

  /** The human is on screen most of the time; close by, footsteps give it away through walls too. */
  private perceive(): void {
    const h = [...this.view.frame.ents.values()].find((e) => e.kind === 'human');
    if (!h) return;
    if (dist(h, this.own) > 6 && !lineOfSight(this.view.map, { ...h }, [1.5, 0.9], this.own)) return;
    const old = this.human, dt = old ? this.view.frame.at - old.at : 0;
    if (old && dt <= 0) return;
    this.human = { x: h.x, y: h.y, z: h.z, at: this.view.frame.at, yaw: h.yaw, speed: old && dt < 500 ? dist(h, old) / (dt / 1000) : 0 };
  }
  private danger(at: Vec3 | Own = this.own): Danger {
    const h = this.human;
    if (!h || this.now - h.at > 6000) return { d: 9, seesMe: false, charging: false, known: false, x: 0, z: 0 };
    const d = dist(h, at), off = Math.abs(Math.atan2(Math.sin(Math.atan2(at.x - h.x, at.z - h.z) - h.yaw), Math.cos(Math.atan2(at.x - h.x, at.z - h.z) - h.yaw)));
    return { d, x: h.x, z: h.z, known: true, seesMe: off < 1.2 && d < 13 && lineOfSight(this.view.map, h, [1.5, 2.3], at), charging: h.speed > 3.2 && off < 0.5 && d < 4.8 };
  }

  /* ---------- decisions ---------- */

  private go(to: Vec3, state: State, sprint: boolean, ms: number): boolean {
    const n = nearestNode(this.nav, to, 0.4, this.nav.main);
    if (n < 0) return false;
    this.mover.go({ x: this.nav.x[n]!, y: this.nav.y[n]!, z: this.nav.z[n]! });
    this.mover.sprint = sprint; this.mover.crouch = false;
    this.state = state; this.until = this.now + ms; this.spot = null;
    return true;
  }
  private around(c: Vec3, r0: number, r1: number, level = 0.14): Vec3 | null {
    for (let i = 0; i < 12; i++) {
      const a = this.rng() * Math.PI * 2, r = r0 + this.rng() * (r1 - r0), x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r, n = nodeAt(this.nav, x, level, z, 0.2);
      if (n >= 0 && this.nav.main[n] && !this.nav.tight[n]) return { x, y: this.nav.y[n]!, z };
    }
    return null;
  }

  private blend(ms: number): void {
    const { rng } = this, { skill } = this.traits;
    this.mover.stop();
    this.state = 'blend'; this.until = this.now + ms;
    if (rng() < 0.13 && this.ready('fake_sleep')) this.send('USE_SKILL', { skill: 'fake_sleep' });
    else if (rng() < 0.16 && this.ready('act_npc')) this.send('USE_SKILL', { skill: 'act_npc' });
    else if (rng() < 0.5 + 0.5 * skill) this.send('PLAYER_ACTION', { kind: 'mimic', action: this.spots.poseAt(this.own, rng) });
  }

  /** Goes to do something ordinary at a place meant for it, away from the others. */
  private stroll(): boolean {
    const { rng } = this, spot = this.spots.pick(this.own, this.cats(), rng);
    const to = spot && (this.around(spot.pos, 0, 0.55, spot.pos.y) ?? spot.pos);
    if (!spot || !to || !this.go(to, 'stroll', rng() < 0.2 - 0.18 * this.traits.skill, 11_000)) return false;
    this.spot = spot;
    return true;
  }
  /** The other cats on screen. Which of them are team-mates is in `view.allies`. */
  private cats(): EntityState[] { return [...this.view.frame.ents.values()].filter((e) => e.kind === 'cat' && e.id !== this.lastId && !e.hidden); }
  /** A team-mate the human is after, seen from a safe distance. */
  private mateInTrouble(d: Danger): boolean {
    if (!d.known || d.d < 7 || (this.human?.speed ?? 0) < 2.4) return false;
    return this.cats().some((e) => this.view.allies.has(e.id) && dist(e, d) < 4.5);
  }

  private transform(): void {
    const { now } = this;
    if (!this.ready('transform') || now < this.nextTransform || this.view.frame.ents.size === 0) return;
    this.nextTransform = now + 3000;
    this.send('TRANSFORM', {});
    this.heat *= 0.3;
  }
  /** Time for which the own paws still leave prints. */
  private get dirtyMs(): number { return this.view.dirtyMs(this.now); }

  /**
   * After a messy prank every step can be followed. A good player sheds the trail by changing its look out of
   * sight, sits it out, or walks it into other cats; a beginner just walks on.
   */
  private coverTracks(d: Danger): boolean {
    const { rng } = this, { skill, style } = this.traits, left = this.dirtyMs;
    if (style !== 'play' || left < 800 || rng() > 0.25 + 0.7 * skill) return false;
    if (!d.seesMe && this.ready('transform') && rng() < 0.6) { this.transform(); this.until = this.now + 1100; return true; }
    // The trail of a finished task never dries, so there is no use in waiting.
    const dries = left <= PAWS.DIRTY_MS;
    if (dries && (!d.known || d.d > 5) && rng() < 0.45) { this.blend(left + 500 + rng() * 1500); return true; }
    // Towards the nearest cats that are not on the human's side of the room.
    const crowd = this.cats().filter((e) => dist(e, this.own) > 1.5 && dist(e, this.own) < 8 && (!d.known || dist(e, d) > 4)).sort((a, b) => dist(a, this.own) - dist(b, this.own))[0];
    const to = crowd && this.around({ x: crowd.x, y: 0, z: crowd.z }, 0.5, 1.3);
    return !!to && this.go(to, 'approach', false, 7000);
  }
  private get me(): EntityState | undefined { return this.view.frame.ents.get(this.lastId); }

  private pickPrank(): InteractableDef | null {
    const { rng, now } = this, { skill } = this.traits, task = this.view.task?.id.split('-')[0];
    let best: InteractableDef | null = null, top = 0;
    const mates = this.cats().filter((e) => this.view.allies.has(e.id));
    for (const o of this.view.map.interactables) {
      if (o.kind === 'box' || (this.view.objects.get(o.id) ?? 'intact') !== 'intact' || !this.ready(o.skill)) continue;
      const value = SKILLS[o.skill].score * ((this.paid.get(o.id) ?? 0) > now ? 0.1 : 1) * (task === (o.skill === 'steal_food' ? 'steal' : 'break') ? 1.7 : 1);
      const danger = this.danger({ ...o.pos });
      const risk = danger.known ? (danger.d < 4 ? 0.1 : danger.d < 7 ? 0.5 : 1) * (danger.seesMe ? 0.45 : 1) : 0.85;
      // Leave it to a team-mate who is already there, or everybody ends up at the same bowl.
      const mine = dist(o.pos, this.own), taken = mates.some((e) => dist(e, o.pos) < Math.min(2.2, mine));
      // Paws stay clean on some jobs, which matters when the human is about.
      const trail = MESSY[o.kind] ? 1 - 0.35 * skill * (danger.known && danger.d < 9 ? 1 : 0.4) : 1;
      const w = (value * trail * (taken ? 0.12 : 1) * (1 - skill + skill * risk) * (0.6 + rng() * 0.8)) / (3 + mine);
      if (w > top) { top = w; best = o; }
    }
    return best;
  }

  private startPrank(): boolean {
    const o = this.pickPrank();
    if (!o) return false;
    const beside = this.around({ ...o.pos, y: 0.1 }, 0.35, o.radius) ?? o.pos;
    if (!this.go(beside, 'prank', this.rng() < 0.45 - 0.4 * this.traits.skill, 13_000)) return false;
    this.target = o; this.waitSince = 0;
    return true;
  }

  private flee(d: Danger): void {
    const { rng, now, own } = this, { skill } = this.traits;
    this.fleeAt = now; this.heat += 0.6; this.refuge = null;
    const box = this.nearBox(1.1);
    if (box && d.d > 2.6 && !d.seesMe && rng() < 0.5) { this.send('INTERACT_OBJECT', { objectId: box.id }); this.state = 'box'; this.until = now + 5000 + rng() * 8000; return; }
    let best: Vec3 | null = null, score = -Infinity;
    for (let i = 0; i < 7; i++) {
      const p = this.around({ ...own }, 3, 8);
      if (!p) continue;
      const hidden = !lineOfSight(this.view.map, { x: d.x, y: 0, z: d.z }, [1.5], p), s = dist(p, d) - 0.4 * dist(p, own) + (hidden ? 3 * skill : 0) + rng() * 2;
      if (s > score) { score = s; best = p; }
    }
    // Out of sight a box is the best way to end a chase.
    if (!(rng() < 0.45 && this.runToBox(d, true)) && best) this.go(best, 'flee', true, 2600 + rng() * 1200);
    if (d.d < 3.4 && this.ready('dash') && rng() < 0.45 + 0.5 * skill) this.send('USE_SKILL', { skill: 'dash' });
  }
  private runToBox(d: Danger, sprint: boolean): boolean {
    this.refuge = null;
    // A trail that ends at a box gives the box away.
    if (!this.ready('hide_box') || (this.dirtyMs > 0 && this.rng() < this.traits.skill)) return false;
    const { own } = this, box = this.view.map.interactables.filter((o) => o.kind === 'box' && dist(o.pos, own) < 7 && (!d.known || dist(o.pos, d) > dist(o.pos, own)))
      .sort((a, b) => dist(a.pos, own) - dist(b.pos, own))[0];
    if (box && this.go(this.around({ ...box.pos, y: 0.1 }, 0.4, box.radius) ?? box.pos, 'flee', sprint, sprint ? 3600 : 7000)) this.refuge = box;
    return this.refuge !== null;
  }
  private nearBox(r: number): InteractableDef | null {
    if (!this.ready('hide_box')) return null;
    return this.view.map.interactables.find((o) => o.kind === 'box' && dist(o.pos, this.own) < Math.max(r, o.radius) && Math.abs(o.pos.y - this.own.y) < 1.4) ?? null;
  }

  private next(): void {
    const { rng, now } = this, { skill, style } = this.traits, d = this.danger(), task = this.view.task?.id.split('-')[0], live = this.playing;
    if (style === 'hide') { this.hideOnly(); return; }
    if (live && this.coverTracks(d)) return;
    if (live && ((this.heat > 0.8 && (!d.seesMe || d.d > 8)) || task === 'transform' || rng() < 0.06) && (!d.seesMe || rng() < 0.25 * (1.2 - skill))) { this.transform(); if (rng() < 0.8) { this.until = now + 1100; return; } }
    if (live && now > this.nextMeow && (task === 'meow' ? d.known && d.d < 9 && d.d > 3 : rng() < 0.12) && this.ready('meow')) { this.nextMeow = now + (task === 'meow' ? 4200 : 35_000); this.send('USE_SKILL', { skill: 'meow' }); this.until = now + 900; return; }
    // Somebody close is watching: act like furniture.
    if (style === 'play' && d.known && d.d < 5 && rng() < 0.35 + 0.6 * skill) { this.blend(1800 + rng() * 3500); return; }
    if (live && d.known && d.d > 6 && (task === 'mimic' || task === 'meow') && rng() < 0.5) {
      const p = this.around({ x: d.x, y: 0, z: d.z }, 3.6, 5.5);
      if (p && this.go(p, 'approach', false, 9000)) return;
    }
    const mate = live && style === 'play' && this.mateInTrouble(d);
    // Calling the human away from a friend works on real people too.
    if (mate && this.ready('meow') && rng() < 0.35 * skill) { this.nextMeow = now + 20_000; this.send('USE_SKILL', { skill: 'meow' }); this.until = now + 900; return; }
    if (live && this.heat > 0.9 && !d.seesMe && rng() < 0.3 && this.runToBox(d, false)) return;
    const box = this.nearBox(1);
    if (live && box && rng() < 0.12 + (this.heat > 0.8 ? 0.3 : 0)) { this.send('INTERACT_OBJECT', { objectId: box.id }); this.state = 'box'; this.until = now + 3000 + rng() * 9000; return; }
    const greed = style === 'prank' ? 1 : (0.5 + 0.2 * skill - (task === 'survive' ? 0.12 : 0)) * (this.heat > 1.2 ? 0.5 : 1) * (mate ? 1.4 : 1);
    if (live && rng() < greed && this.startPrank()) return;
    if (rng() < 0.3) { this.blend(3000 + rng() * 5500 * (1.3 - skill * 0.7)); return; }
    if (rng() < 0.75 && this.stroll()) return;
    const p = this.around({ ...this.own }, 1.5, 6);
    if (p) this.go(p, 'stroll', rng() < 0.3 - 0.25 * skill, 8000);
  }

  private hideOnly(): void {
    const { rng, now } = this, box = this.nearBox(1);
    if (box && rng() < 0.5) { this.send('INTERACT_OBJECT', { objectId: box.id }); this.state = 'box'; this.until = now + 19_000; return; }
    this.blend(9000 + rng() * 12_000);
  }

  private get playing(): boolean { return this.live; }
  /** The hunt is on, as the room's phase says. */
  live = false;

  tick(now: number, own: Own): Keys {
    this.now = now;
    this.body.move = own as Body['move'];
    this.view.advance(now);
    const { self } = this.view;
    if (!self) return IDLE;
    if (self.entityId !== this.lastId) { this.lastId = this.body.id = self.entityId; this.heat = 0; this.mover.stop(); this.state = 'blend'; this.until = now + 1500; }
    if (++this.beat % 6 === 0) { this.perceive(); this.heat = Math.max(0, this.heat - 0.012); this.react(); }
    if (this.state === 'box') return this.inBox(self.locked);
    // act_npc steers by itself; any key would end it.
    if (self.locked) { if (now > this.until + 6500) this.until = now; return IDLE; }
    if (this.mover.wantsPath) this.mover.plan(this.finder, now);
    if (this.state === 'prank' && this.target) this.tryPrank(this.target);
    if (this.state === 'flee' && this.refuge && dist(own, this.refuge.pos) < this.refuge.radius && !this.danger().seesMe) {
      this.send('INTERACT_OBJECT', { objectId: this.refuge.id });
      this.refuge = null; this.asked = now; this.mover.stop(); this.state = 'box'; this.until = now + 5000 + this.rng() * 9000;
      return IDLE;
    }
    const { travel } = this.mover, moving = this.state !== 'blend';
    if (now >= this.until || (moving && this.state !== 'prank' && (travel === 'arrived' || travel === 'failed'))) {
      if (this.state === 'flee') { this.mover.stop(); if (this.danger().charging) this.flee(this.danger()); else if (this.rng() < 0.4 + 0.5 * this.traits.skill) this.blend(1500 + this.rng() * 3000); else this.next(); }
      else if (this.state === 'approach' || (this.spot && travel === 'arrived')) this.blend(3500 + this.rng() * 5000 * (this.spot?.kind === 'sleep' ? 1.8 : 1));
      else { this.mover.stop(); this.state = 'blend'; this.until = now + 400; this.next(); }
    }
    if (this.state === 'blend') return IDLE;
    const k = this.mover.step(now, this.others());
    return { mx: k.mx, mz: k.mz, yaw: own.yaw, sprint: k.sprint, jump: k.jump, crouch: k.crouch };
  }

  private others(): Seen[] {
    const out: Seen[] = [];
    if (this.beat % 3) return out;
    for (const e of this.view.frame.ents.values()) if (!e.hidden && dist(e, this.own) < 2) out.push({ id: e.id, kind: e.kind, x: e.x, y: e.y, z: e.z, yaw: e.yaw, speed: 0, action: e.action });
    return out;
  }

  /** A human that runs straight at you is the moment of truth: bolt, or trust the disguise. */
  private react(): void {
    if (!this.live || this.state === 'box' || this.view.self?.locked || this.now - this.fleeAt < 900) return;
    const d = this.danger(), { skill, style } = this.traits;
    if (!d.known) return;
    const posing = this.state === 'blend', close = d.d < 2.6;
    if (d.charging && (close || !posing || this.heat > 0.8)) {
      if (style === 'hide' ? this.rng() < 0.3 : this.rng() < (posing ? 0.35 + (close ? 0.3 : 0) : 0.8)) this.flee(d);
    } else if (this.state !== 'flee' && !posing && d.d < 3 && d.seesMe && this.rng() < 0.12 + 0.2 * (1 - skill)) this.flee(d);
    else if (posing && d.d < 2.5 && this.rng() < 0.05 * (1 - skill)) this.flee(d);
  }

  private tryPrank(o: InteractableDef): void {
    const { now, own, rng } = this, { skill, style } = this.traits;
    if ((this.view.objects.get(o.id) ?? 'intact') !== 'intact') { this.target = null; this.until = now; return; }
    if (dist(own, o.pos) > o.radius + 0.15 || Math.abs(own.y - o.pos.y) > 1.5) {
      if (this.mover.travel === 'arrived' || this.mover.travel === 'failed') { this.target = null; this.until = now; }
      return;
    }
    const d = this.danger();
    const watched = style !== 'prank' && d.known && ((d.seesMe && d.d < 10) || d.d < 4);
    if (watched && now < this.holdUntil) return;
    if (watched && rng() < 0.5 + 0.45 * skill) {
      this.holdUntil = now + 1100 + rng() * 900;
      // Act innocent beside it until the coast is clear.
      this.waitSince ||= now;
      if (now - this.waitSince > 2500 + rng() * 5000 * (1.2 - skill)) { this.target = null; if (rng() < skill) this.next(); else this.blend(2500); return; }
      this.mover.stop();
      return;
    }
    if (this.beat % 8 !== 0 || !this.ready(o.skill) || now - this.asked < 400) return;
    this.asked = now;
    this.send('INTERACT_OBJECT', { objectId: o.id });
    this.paid.set(o.id, now + 46_000);
    if (d.seesMe) this.heat += 1.5; else this.heat += d.d < 8 ? 0.5 : 0.1;
    this.target = null;
    // The prints start here, and so does the thinking about them.
    if (MESSY[o.kind] && style === 'play' && rng() < 0.3 + 0.65 * skill) { this.mover.stop(); this.state = 'blend'; this.until = now + 700; return; }
    const away = this.around({ ...own }, 2.5, 5.5);
    if (away && rng() < 0.7) this.go(away, 'stroll', rng() < 0.6 - 0.45 * skill, 7000); else this.blend(2500 + rng() * 4000);
  }

  private inBox(locked: boolean): Keys {
    const inside = this.me?.hidden === true;
    if (this.now < this.until && (inside || this.now < this.until - 1500)) { if (!inside && !locked && this.now - this.asked > 1200) { this.state = 'blend'; this.until = this.now; } return IDLE; }
    if (inside) { if (this.now - this.asked > 600) { this.asked = this.now; this.send('USE_SKILL', { skill: 'hide_box' }); } } else { this.state = 'blend'; this.until = this.now + 300; }
    return IDLE;
  }
}
