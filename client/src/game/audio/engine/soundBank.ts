import type { SfxName } from '../../contracts.ts';
import { Kit } from '../synth/kit.ts';
import { normalise } from '../synth/loudness.ts';
import { hash, seeded } from '../synth/random.ts';
import { SFX, SFX_NAMES } from '../synth/sfxRecipes.ts';
import type { RenderQueue } from './renderQueue.ts';

const RATE = 44100;

export async function renderSfx(name: SfxName, variant: number): Promise<AudioBuffer> {
  const d = SFX[name], ctx = new OfflineAudioContext(1, Math.ceil(d.seconds * RATE), RATE);
  d.build(new Kit(ctx, ctx.destination, seeded(hash(name) + variant * 7919)), variant);
  const buffer = await ctx.startRendering(), data = buffer.getChannelData(0), n = Math.round(0.006 * RATE);
  for (let i = 0; i < n; i++) { const j = data.length - 1 - i; data[j] = (data[j] ?? 0) * (i / n); }
  normalise([data], RATE, d.level);
  return buffer;
}

/** Every effect rendered once in idle time; a sound asked for early jumps the queue. */
export class SoundBank {
  private readonly ready = new Map<SfxName, AudioBuffer[]>();
  private readonly pending = new Map<SfxName, Promise<void>>();

  constructor(private readonly queue: RenderQueue) {}

  /** UI first: those are the sounds a player can trigger on the first screen. */
  warm(): void {
    const first = SFX_NAMES.filter((n) => n.startsWith('ui_'));
    for (const n of [...first, ...SFX_NAMES.filter((x) => !first.includes(x))]) void this.load(n, false);
  }

  get(name: SfxName): AudioBuffer | null {
    const list = this.ready.get(name);
    if (!list?.length) { void this.load(name, true); return null; }
    return list[Math.floor(Math.random() * list.length)] ?? null;
  }

  load(name: SfxName, urgent: boolean): Promise<void> {
    let p = this.pending.get(name);
    if (p && !urgent) return p;
    if (p && this.ready.has(name)) return p;
    p = (async () => {
      for (let v = 0; v < SFX[name].variants; v++) {
        if ((this.ready.get(name)?.length ?? 0) > v) continue;
        const buffer = await this.queue.add(() => renderSfx(name, v), urgent), list = this.ready.get(name) ?? [];
        if (list.length <= v) this.ready.set(name, [...list, buffer]);
      }
    })().catch((err: unknown) => { this.pending.delete(name); console.warn(`[audio] ${name} failed to render`, err); });
    this.pending.set(name, p);
    return p;
  }
}
