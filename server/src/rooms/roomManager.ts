import { randomInt } from 'node:crypto';
import { NET, ROOM } from '@shared/constants/index.ts';
import type { MapId } from '@shared/types/index.ts';
import type { ServerConfig } from '../config.ts';
import { Room } from './room.ts';

// No 0/O/1/I: codes are read aloud.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const TICK_MS = 1000 / NET.TICK_HZ;
/** After a longer pause, time is skipped rather than simulated in a burst. */
const MAX_STEPS = 5;
const MAX_FAILURES = 3;

export interface TickStats { ticks: number; totalMs: number; maxMs: number; late: number }

/** Owns all rooms and the single clock that drives them. */
export class RoomManager {
  readonly rooms = new Map<string, Room>();
  readonly stats: TickStats = { ticks: 0, totalMs: 0, maxMs: 0, late: 0 };
  private readonly failures = new Map<Room, number>();
  private timer: NodeJS.Timeout | null = null;
  private nextAt = 0;
  private sweepAt = 0;

  constructor(private readonly config: ServerConfig) {}

  start(): void {
    if (this.timer) return;
    this.nextAt = Date.now() + TICK_MS;
    // Polls faster than the tick rate because timers fire late, never early.
    this.timer = setInterval(() => this.advance(Date.now()), TICK_MS / 4);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private advance(now: number): void {
    // Covers long pauses and a system clock that was set back.
    if (now - this.nextAt > MAX_STEPS * TICK_MS || this.nextAt - now > 1000) { this.nextAt = now; this.stats.late++; }
    while (this.nextAt <= now) {
      this.tick(this.nextAt);
      this.nextAt += TICK_MS;
    }
  }

  tick(now: number): void {
    const t0 = performance.now();
    for (const room of this.rooms.values()) {
      try { room.tick(now); }
      catch (err) { this.fail(room, err); }
    }
    if (now >= this.sweepAt) { this.sweepAt = now + 5000; this.sweep(now); }
    const ms = performance.now() - t0;
    this.stats.ticks++;
    this.stats.totalMs += ms;
    this.stats.maxMs = Math.max(this.stats.maxMs, ms);
  }

  /** A broken match sends its own players back to the lobby and never touches other rooms. */
  private fail(room: Room, err: unknown): void {
    const count = (this.failures.get(room) ?? 0) + 1;
    this.failures.set(room, count);
    console.error(`[room ${room.code}] tick failed (${count})`, err);
    try {
      if (count >= MAX_FAILURES) { this.discard(room, '房間發生錯誤，已關閉'); return; }
      room.toLobby();
      room.broadcast('ERROR', { code: 'NOT_ALLOWED', message: '遊戲發生錯誤，已回到房間' });
    } catch (e) {
      console.error(`[room ${room.code}] dropped`, e);
      this.rooms.delete(room.code);
      this.failures.delete(room);
    }
  }

  private discard(room: Room, message: string): void {
    this.rooms.delete(room.code);
    this.failures.delete(room);
    room.close(message);
  }

  /** Null when the server is full. */
  create(isPublic: boolean, map: MapId): Room | null {
    if (this.rooms.size >= this.config.maxRooms) return null;
    let code: string;
    do {
      code = Array.from({ length: ROOM.CODE_LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
    } while (this.rooms.has(code));
    const room = new Room(code, isPublic, map, this.config);
    this.rooms.set(code, room);
    return room;
  }

  get(code: string): Room | undefined { return this.rooms.get(code.trim().toUpperCase()); }

  findPublic(): Room | undefined {
    return [...this.rooms.values()].filter((r) => r.isPublic && r.joinable && [...r.seats.values()].some((s) => s.conn))
      .sort((a, b) => b.people.length - a.people.length)[0];
  }

  sweep(now = Date.now()): void {
    for (const room of [...this.rooms.values()]) {
      if (room.seats.size === 0 && now - room.emptySince > this.config.emptyTtlMs) this.discard(room, '');
      else if (room.phase === 'WAITING' && now - room.lastActivity > this.config.idleMs) this.discard(room, '房間閒置太久，已關閉');
    }
  }
}
