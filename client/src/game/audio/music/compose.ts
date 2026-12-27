import type { MusicName } from '../../contracts.ts';
import { Kit } from '../synth/kit.ts';
import { hash, seeded } from '../synth/random.ts';
import { DRUMS, INSTRUMENTS } from './instruments.ts';
import { parseChord, parseMelody, voicing } from './notation.ts';
import { SONGS, type Section, type Song } from './songs.ts';

export const MUSIC_RATE = 32000;
export const BEATS_PER_BAR = 4;
/** Room for the last notes to ring out over the next section. */
export const TAIL = 1.4;

export const barsOf = (s: Section): number => s.chords.trim().split(/\s+/).length;

/** Whole samples, so consecutive sections meet without rounding drift. */
export function sectionSamples(song: Song, s: Section): number {
  return Math.round((barsOf(s) * BEATS_PER_BAR * 60 * MUSIC_RATE) / song.bpm);
}

/** Off-beat eighths arrive late by the swing amount. */
const swung = (beat: number, swing: number): number => (Math.abs((beat % 1) - 0.5) < 0.01 ? beat + swing : beat);

function impulse(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const b = ctx.createBuffer(2, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c), rnd = seeded(5 + c);
    let lp = 0;
    for (let i = 0; i < d.length; i++) { const u = i / d.length; lp += (rnd() * 2 - 1 - lp) * (0.75 - u * 0.5); d[i] = lp * (1 - u) ** 3 * Math.min(1, i / 200); }
  }
  return b;
}

function scoreSection(k: Kit, song: Song, s: Section, mix: AudioNode, room: AudioNode): void {
  const beat = 60 / song.bpm, at = (b: number) => Math.max(0, swung(b, song.swing) * beat + k.range(0, 0.004));
  const channel = (gain: number, pan = 0, wet = 0.2): AudioNode => { const p = k.pan(pan, mix); p.connect(k.gain(wet, room)); return k.gain(gain, p); };
  const chords = s.chords.trim().split(/\s+/);

  for (const p of s.parts) {
    const out = channel(p.gain * 2, p.pan, p.echo ?? 0.25);
    for (const n of parseMelody(p.notes).notes) INSTRUMENTS[p.on](k, at(n.beat), n.note + (p.shift ?? 0), n.beats * beat, 0.42 + (n.beat % 1 === 0 ? 0.08 : 0), out);
  }
  if (s.comp) {
    const { style, on, low } = s.comp, out = channel(s.comp.gain * 2, s.comp.pan, 0.25), play = INSTRUMENTS[on];
    chords.forEach((c, bar) => {
      const v = voicing(c, low), b0 = bar * BEATS_PER_BAR;
      const chord = (b: number, beats: number, g: number, spread = 0) => v.forEach((n, i) => play(k, at(b0 + b) + i * spread, n, beats * beat, g, out));
      if (style === 'strum') { chord(1, 0.5, 0.5, 0.011); chord(2.5, 0.4, 0.3, 0.008); chord(3, 0.5, 0.5, 0.011); }
      else if (style === 'stabs') { for (const b of [0.5, 1.5, 2.5, 3.5]) chord(b, 0.35, 0.45); }
      else if (style === 'pads') chord(0, 3.6, 0.45, 0.03);
      else if (style === 'vibes') { chord(0, 1, 0.45, 0.02); chord(2.5, 1, 0.32, 0.02); }
      else for (let i = 0; i < 8; i++) play(k, at(b0 + i / 2), v[[0, 1, 2, 1, v.length - 1, 1, 2, 1][i] ?? 0] ?? low, beat / 2, 0.45, out);
    });
  }
  if (s.bass) {
    const out = channel(s.bass.gain * 1.7, 0, 0.05), { style } = s.bass;
    chords.forEach((c, bar) => {
      const { root, tones } = parseChord(c), r = 36 + ((root + 8) % 12) - 8, low = r < 33 ? r + 12 : r, fifth = low + (tones[2] ?? 7), third = low + (tones[1] ?? 4);
      const next = parseChord(chords[(bar + 1) % chords.length] ?? c).root, lead = low + ((((next - 1 - low) % 12) + 12) % 12);
      const line: [number, number, number][] = style === 'bounce' ? [[0, low, 0.8], [1.5, low, 0.3], [2, fifth, 0.8], [3.5, lead > fifth ? lead - 12 : lead, 0.4]]
        : style === 'tiptoe' ? [[0, low, 0.35], [1, third, 0.3], [2, fifth, 0.35], [3, lead > low + 9 ? lead - 12 : lead, 0.3]]
          : style === 'march' ? [[0, low, 0.6], [1, fifth, 0.5], [2, low, 0.6], [3, fifth, 0.5], [3.5, third, 0.4]]
            : [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i / 2, i % 4 === 2 ? low + 12 : i === 7 ? fifth : low, 0.42]);
      for (const [b, n, len] of line) INSTRUMENTS.bass(k, at(bar * BEATS_PER_BAR + b), n, len * beat, 0.5, out);
    });
  }
  for (const [name, text] of Object.entries(s.drums ?? {}) as [keyof typeof DRUMS, string][]) {
    const out = channel(0.8, name === 'hat' ? 0.25 : name === 'shaker' ? -0.3 : name === 'wood' ? 0.4 : 0, 0.08), [main = '', fill = main] = text.split('/');
    for (let bar = 0; bar < chords.length; bar++) {
      const steps = bar === chords.length - 1 ? fill : main;
      [...steps].forEach((ch, i) => { if (ch === 'x' || ch === 'o') DRUMS[name](k, at(bar * BEATS_PER_BAR + (i * BEATS_PER_BAR) / steps.length), (ch === 'x' ? 0.8 : 0.38) * k.range(0.9, 1.05), out); });
    }
  }
}

/** Renders one section with its release tail, off the main thread. */
export async function renderSection(name: MusicName, id: string): Promise<AudioBuffer> {
  const song = SONGS[name], section = song.sections[id];
  if (!section) throw new Error(`No section ${name}/${id}`);
  const ctx = new OfflineAudioContext(2, sectionSamples(song, section) + Math.round(TAIL * MUSIC_RATE), MUSIC_RATE);
  const master = ctx.createGain(), room = ctx.createConvolver(), wet = ctx.createGain();
  master.gain.value = song.gain * (section.level ?? 1); wet.gain.value = 0.5;
  room.buffer = impulse(ctx, 0.9);
  room.connect(wet).connect(master); master.connect(ctx.destination);
  scoreSection(new Kit(ctx, master, seeded(hash(name + id))), song, section, master, room);
  const buffer = await ctx.startRendering();
  fadeTail(buffer);
  return buffer;
}

/** The buffer must end in true silence or the cut would click. */
function fadeTail(b: AudioBuffer): void {
  const n = Math.round(0.25 * b.sampleRate);
  for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) { const j = d.length - 1 - i; d[j] = (d[j] ?? 0) * (i / n); } }
}
