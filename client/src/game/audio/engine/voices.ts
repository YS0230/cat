export interface VoiceSlot { name: string; priority: number; start: number; end: number; loudness: number; stop: () => void }

/** Decides which sounds may play. Pure bookkeeping: the caller owns the nodes. */
export class VoiceLimiter {
  private readonly slots: VoiceSlot[] = [];
  private readonly last = new Map<string, number>();

  constructor(private readonly total: number, private readonly perName: number, private readonly minGap: number) {}

  get count(): number { return this.slots.length; }

  /** Admits a sound, silencing a less important one if the pool is full. */
  admit(name: string, priority: number, loudness: number, now: number): boolean {
    this.sweep(now);
    if (now - (this.last.get(name) ?? -Infinity) < this.minGap) return false;
    let same = 0, oldest: VoiceSlot | null = null, weakest: VoiceSlot | null = null;
    for (const s of this.slots) {
      if (s.name === name) { same++; if (!oldest || s.start < oldest.start) oldest = s; }
      if (!weakest || s.priority < weakest.priority || (s.priority === weakest.priority && s.loudness < weakest.loudness)) weakest = s;
    }
    if (same >= this.perName && oldest) this.release(oldest);
    else if (this.slots.length >= this.total && weakest) {
      if (weakest.priority > priority || (weakest.priority === priority && weakest.loudness > loudness)) return false;
      this.release(weakest);
    }
    this.last.set(name, now);
    return true;
  }

  add(slot: VoiceSlot): void { this.slots.push(slot); }
  remove(slot: VoiceSlot): void { const i = this.slots.indexOf(slot); if (i >= 0) this.slots.splice(i, 1); }
  private release(slot: VoiceSlot): void { this.remove(slot); slot.stop(); }
  private sweep(now: number): void { for (let i = this.slots.length - 1; i >= 0; i--) if ((this.slots[i]?.end ?? 0) < now) this.slots.splice(i, 1); }
}
