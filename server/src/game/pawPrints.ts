import { PAWS } from '@shared/constants/index.ts';
import type { PackedPrint } from '@shared/protocols/index.ts';
import { PAW_DIRTS, type PawDirt, type Vec3 } from '@shared/types/index.ts';
import { dist2d } from './geometry.ts';
import type { Match } from './match.ts';
import type { Body } from './npcController.ts';
import type { Player } from './player.ts';
import { humanCanSeePoint } from './visibility.ts';

/** Prints lie on the floor and on low decks. On furniture the visible surface is not where the feet are. */
const MAX_Y = 0.35;
const MAX_PRINTS = 400;
const LIFE_MS = PAWS.SHOW_MS + PAWS.FADE_MS;
const r2 = (v: number): number => Math.round(v * 100) / 100;

interface Print { x: number; y: number; z: number; yaw: number; dirt: PawDirt; at: number; toCats: boolean; toHuman: boolean }

/**
 * Dirty paws. One rule for every cat, player or NPC: whoever stands in a fresh mess leaves prints for a
 * while, the culprit simply because it is standing there. So a trail is a clue and never a proof.
 */
export class PawPrints {
  private messes: (Vec3 & { dirt: PawDirt; at: number; until: number })[] = [];
  /** When a cat last got clean. A mess older than that no longer sticks to it, or it would step right back into its own. */
  private readonly cleaned = new WeakMap<Body, number>();
  /** `x`, `z`: place of the last print. */
  private readonly paws = new Map<Body, { dirt: PawDirt; until: number; x: number; z: number }>();
  private prints: Print[] = [];

  constructor(private readonly m: Match) {}

  spill(at: Vec3, dirt: PawDirt): void { this.messes.push({ ...at, dirt, at: this.m.now, until: this.m.now + PAWS.FRESH_MS }); }

  /** 0 = clean. */
  dirtyUntil(b: Body): number { const until = this.paws.get(b)?.until ?? 0; return until > this.m.now ? until : 0; }
  clean(b: Body): void { this.paws.delete(b); this.cleaned.set(b, this.m.now); }
  /** The price of a finished task: a trail that only a new look, or a new life, ends. */
  soil(b: Body): void { this.paws.set(b, { dirt: 'dirty', until: this.m.now + PAWS.TASK_DIRTY_MS, x: b.move.x, z: b.move.z }); }
  /** A player's cat lives on as an NPC. */
  move(from: Body, to: Body): void { const p = this.paws.get(from); if (p) { this.paws.delete(from); this.paws.set(to, p); } }

  tick(): void {
    const { m } = this, { now } = m;
    this.messes = this.messes.filter((s) => s.until > now);
    if (this.messes.length || this.paws.size) for (const b of m.catBodies()) this.walk(b);
    // Everything is sent in batches, and in an order that says nothing about its makers.
    if (m.tickCount % 2 === 0) this.send();
  }

  private walk(b: Body): void {
    const { now } = this.m, { x, y, z, grounded } = b.move;
    if (b.hidden || !grounded || b.action === 'caught') return;
    const washed = this.cleaned.get(b) ?? -Infinity, mess = this.messes.find((s) => s.at > washed && dist2d(s, b.move) <= PAWS.MESS_RADIUS && Math.abs(s.y - y) < 0.5);
    let p = this.paws.get(b);
    if (mess) {
      if (p) { p.dirt = mess.dirt; p.until = Math.max(p.until, now + PAWS.DIRTY_MS); } else this.paws.set(b, (p = { dirt: mess.dirt, until: now + PAWS.DIRTY_MS, x, z }));
    }
    if (!p) return;
    if (p.until <= now) { this.paws.delete(b); return; }
    if (dist2d(p, b.move) < PAWS.STEP) return;
    if (y < MAX_Y) this.prints.push({ x: r2(x), y: r2(y), z: r2(z), yaw: r2(Math.atan2(x - p.x, z - p.z)), dirt: p.dirt, at: now, toCats: false, toHuman: false });
    p.x = x; p.z = z;
  }

  private send(): void {
    const { m } = this, { now } = m;
    if (!this.prints.length) return;
    this.prints = this.prints.filter((p) => now - p.at < LIFE_MS).slice(-MAX_PRINTS);
    const cats = this.prints.filter((p) => !p.toCats);
    for (const p of cats) p.toCats = true;
    if (cats.length) m.toCats('PAW_PRINTS', { prints: this.pack(cats) });
    // Prints nobody has seen yet would tell a modified client where a dirty cat is walking.
    if (m.tickCount % 4 !== 0) return;
    const seen = this.prints.filter((p) => !p.toHuman && humanCanSeePoint(m, p));
    for (const p of seen) p.toHuman = true;
    if (seen.length) m.toHuman('PAW_PRINTS', { prints: this.pack(seen) });
  }

  /** After a reconnect. The human gets everything again that is in view. */
  resend(p: Player): void {
    if (p.role === 'human') for (const k of this.prints) k.toHuman = false;
    else if (this.prints.length) this.m.to(p, 'PAW_PRINTS', { prints: this.pack(this.prints) });
  }

  private pack(list: readonly Print[]): PackedPrint[] {
    return list.map((p): PackedPrint => [p.x, p.y, p.z, p.yaw, PAW_DIRTS.indexOf(p.dirt), Math.round(this.m.now - p.at)]).sort((a, b) => a[0] - b[0] || a[2] - b[2]);
  }
}
