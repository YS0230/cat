import type { MoveInput } from '@shared/types/index.ts';

/**
 * Half a second. A shorter queue drops inputs after an ordinary network stall, which the player sees
 * as a jump back. Its length gives no speed: steps are paid for with credit, never with queued inputs.
 */
const MAX_QUEUED = 16;
/** Unused ticks that may be made up after a network hiccup. */
const MAX_CREDIT = 5;
const MAX_PER_TICK = 3;

/**
 * Buffers inputs and hands out one per server tick on average. Credit accrues at the tick rate and is
 * capped, so a client that sends faster only fills (and overflows) its own queue.
 */
export class InputQueue {
  /** Last seq simulated or skipped. */
  ack = -1;
  /** Consecutive ticks without input. */
  starved = 0;
  private queue: MoveInput[] = [];
  private lastQueued = -1;
  private credit = 1;

  push(inputs: readonly MoveInput[]): void {
    for (const i of inputs) {
      if (i.seq <= this.lastQueued) continue;
      this.lastQueued = i.seq;
      this.queue.push(i);
    }
    if (this.queue.length > MAX_QUEUED) this.queue.splice(0, this.queue.length - MAX_QUEUED);
  }

  /** Inputs to simulate this tick. */
  take(): MoveInput[] {
    this.credit = Math.min(MAX_CREDIT, this.credit + 1);
    const out = this.queue.splice(0, Math.min(this.credit, MAX_PER_TICK));
    this.credit -= out.length;
    const last = out[out.length - 1];
    if (last) { this.ack = last.seq; this.starved = 0; } else this.starved++;
    return out;
  }

  /** A server-made step used this tick's allowance. */
  spend(): void { this.credit = Math.max(0, this.credit - 1); }

  /** While movement is locked: acknowledge everything, simulate nothing. */
  drain(): MoveInput | undefined {
    const last = this.queue[this.queue.length - 1];
    this.queue = [];
    this.credit = 1;
    this.starved = 0;
    if (last) this.ack = last.seq;
    return last;
  }

  /** A new client starts counting from zero. */
  reset(): void { this.queue = []; this.lastQueued = -1; this.ack = -1; this.starved = 0; this.credit = 1; }
}
