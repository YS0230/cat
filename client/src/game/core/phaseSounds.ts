import type { RoomPhase } from '@shared/types/index.ts';
import type { AudioSystem } from '../contracts.ts';

/** Seconds before the end of a phase that are ticked aloud. */
const TICKS: Partial<Record<RoomPhase, number>> = { COUNTDOWN: 5, PREPARATION: 3, PLAYING: 10 };

/** Countdown ticks and the start signal, driven by the server's phase clock. */
export class PhaseSounds {
  private phase: RoomPhase | null = null;
  private second = Infinity;

  constructor(private readonly audio: Pick<AudioSystem, 'play'>) {}

  update(phase: RoomPhase | null, endsAt: number, serverNow: number): void {
    if (phase !== this.phase) {
      // Only for a phase that starts while we watch, not when a seat is resumed half-way.
      if (this.phase === 'COUNTDOWN' && phase === 'PREPARATION') this.audio.play('go', undefined, 0.6);
      if ((this.phase === 'PREPARATION' || this.phase === 'COUNTDOWN') && phase === 'PLAYING') this.audio.play('go');
      this.phase = phase;
      this.second = Infinity;
    }
    const last = phase ? TICKS[phase] : undefined;
    if (!last || endsAt <= 0) return;
    const left = Math.ceil((endsAt - serverNow) / 1000);
    if (left === this.second) return;
    this.second = left;
    if (left >= 1 && left <= last) this.audio.play('countdown', undefined, phase === 'PLAYING' ? 0.6 : 1);
  }
}
