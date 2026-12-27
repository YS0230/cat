import type { MusicName } from '../../contracts.ts';
import type { InstrumentName } from './instruments.ts';

export type DrumName = 'kick' | 'snare' | 'hat' | 'shaker' | 'clap' | 'wood' | 'cymbal';
export type CompStyle = 'strum' | 'arpeggio' | 'stabs' | 'pads' | 'vibes';
export type BassStyle = 'bounce' | 'tiptoe' | 'drive' | 'march';

export interface Part { on: InstrumentName; notes: string; gain: number; pan?: number; shift?: number; echo?: number }
export interface Section {
  /** Evens out arrangements: thin sections would otherwise drop away. */
  level?: number;
  /** One chord per bar. */
  chords: string;
  parts: Part[];
  comp?: { style: CompStyle; on: InstrumentName; gain: number; pan?: number; low: number };
  bass?: { style: BassStyle; gain: number };
  /** Eight or sixteen steps per bar: x = hit, o = soft, - = rest. A last-bar fill may follow '/'. */
  drums?: Partial<Record<DrumName, string>>;
}
export interface Song { bpm: number; swing: number; gain: number; sections: Record<string, Section>; order: string[] }

const LOBBY_A = `
  E5:.5 G5:.5 A5:.5 G5:.5 E5:1 r:1 | C5:.5 E5:.5 A5:.5 E5:.5 C5:1 r:1 | F5:.5 A5:.5 C6:.5 A5:.5 G5:.5 F5:.5 E5:1 | D5:1 G5:.5 F5:.5 D5:1 r:1 |
  E5:.5 G5:.5 A5:.5 G5:.5 E5:1 r:1 | A5:.5 B5:.5 C6:.5 B5:.5 A5:1 E5:1 | F5:.5 E5:.5 D5:.5 F5:.5 A5:1 G5:1 | E5:.5 D5:.5 B4:.5 D5:.5 C5:1 r:1`;
const SEARCH_A = `
  A4:.5 r:.5 C5:.5 r:.5 B4:.5 A4:.5 G#4:1 | A4:.5 r:.5 E5:.5 r:.5 D#5:.5 E5:.5 r:1 | D5:.5 r:.5 F5:.5 r:.5 E5:.5 D5:.5 C#5:1 | E5:.5 D5:.5 B4:.5 G#4:.5 E4:1 r:1 |
  A4:.5 r:.5 C5:.5 r:.5 B4:.5 A4:.5 G#4:1 | F5:.5 E5:.5 C5:.5 A4:.5 C5:1 r:1 | B4:.5 C5:.5 D5:.5 D#5:.5 E5:1 G#4:1 | A4:.5 r:3 A3:.5`;
const CHASE_A = `
  D5:.5 F5:.5 A5:.5 F5:.5 D5:.5 F5:.5 A5:1 | A5:.5 G5:.5 F5:.5 E5:.5 D5:1 r:1 | C5:.5 E5:.5 G5:.5 E5:.5 C5:.5 E5:.5 G5:1 | G5:.5 F5:.5 E5:.5 D5:.5 C5:1 r:1 |
  A#4:.5 D5:.5 F5:.5 D5:.5 A#4:.5 D5:.5 F5:1 | F5:.5 E5:.5 D5:.5 C5:.5 A#4:1 r:1 | A4:.5 C#5:.5 E5:.5 G5:.5 A5:.5 G5:.5 E5:.5 C#5:.5 | A5:.5 A5:.5 G#5:.5 A5:.5 A#5:.5 A5:.5 r:1`;
const RESULTS_A = `
  C5:.5 F5:.5 A5:1 A5:.5 G5:.5 F5:1 | D5:.5 F5:.5 A#5:1 A#5:.5 A5:.5 G5:1 | E5:.5 G5:.5 C6:1 A#5:.5 A5:.5 G5:1 | A5:1.5 G5:.5 F5:2 |
  D5:.5 F5:.5 A5:1 D6:1 C6:1 | A#5:.5 A5:.5 G5:.5 F5:.5 D5:1 F5:1 | E5:.5 G5:.5 A#5:.5 G5:.5 C6:1 E5:1 | F5:2 F5:.5 F5:.5 F5:1`;

/** Four original pieces. Sections overlap by their own release tails, so any order joins cleanly. */
export const SONGS: Record<MusicName, Song> = {
  lobby: {
    bpm: 108, swing: 0.14, gain: 0.84, order: ['A', 'A2', 'B', 'A2', 'A', 'B', 'C', 'A2'],
    sections: {
      A: { level: 1.15,
        chords: 'C Am F G C Am Dm7 C', parts: [{ on: 'marimba', notes: LOBBY_A, gain: 0.5, pan: -0.15 }],
        comp: { style: 'strum', on: 'uke', gain: 0.17, pan: 0.35, low: 60 }, bass: { style: 'bounce', gain: 0.5 },
        drums: { kick: 'x---o---', snare: '--o---o-', shaker: 'oxoxoxox' },
      },
      A2: { level: 0.85,
        chords: 'C Am F G C Am Dm7 C',
        parts: [
          { on: 'whistle', notes: LOBBY_A, gain: 0.26, pan: 0.1 }, { on: 'marimba', notes: LOBBY_A, gain: 0.26, pan: -0.3, shift: -12 },
          { on: 'glock', notes: 'r:3 G6:.5 E6:.5 | r:3 E6:.5 C6:.5 | r:4 | r:3 B5:.5 D6:.5 | r:3 G6:.5 E6:.5 | r:4 | r:4 | r:2 C6:.5 E6:.5 G6:1', gain: 0.16, pan: 0.45 },
        ],
        comp: { style: 'strum', on: 'uke', gain: 0.17, pan: 0.35, low: 60 }, bass: { style: 'bounce', gain: 0.5 },
        drums: { kick: 'x---x---', snare: '--x---x-/--x-x-xx', shaker: 'oxoxoxox', clap: '------x-' },
      },
      B: { level: 0.85,
        chords: 'F G Em Am F G C C7',
        parts: [
          { on: 'clarinet', notes: 'A5:1.5 G5:.5 F5:1 A5:1 | G5:1.5 F5:.5 D5:1 G5:1 | E5:1 G5:1 B5:1 G5:1 | C6:1.5 B5:.5 A5:2 | A5:.5 C6:.5 A5:.5 F5:.5 A5:1 r:1 | B5:.5 D6:.5 B5:.5 G5:.5 B5:1 r:1 | C6:1 G5:1 E5:1 G5:1 | C6:2 r:2', gain: 0.22, pan: -0.1, shift: -12 },
          { on: 'glock', notes: 'r:4 | r:3 D6:.5 B5:.5 | r:4 | r:2 E6:.5 C6:.5 A5:1 | r:3 F6:.5 C6:.5 | r:3 G6:.5 D6:.5 | r:4 | r:2 G6:.5 E6:.5 A#5:1', gain: 0.14, pan: 0.4 },
        ],
        comp: { style: 'arpeggio', on: 'marimba', gain: 0.15, pan: 0.3, low: 64 }, bass: { style: 'bounce', gain: 0.48 },
        drums: { kick: 'x-------', shaker: '-o-x-o-x', wood: '----x--x' },
      },
      C: { level: 1.25,
        chords: 'Am Em F C Dm7 G F G7',
        parts: [
          { on: 'pizz', notes: 'A4:.5 r:.5 C5:.5 r:.5 E5:.5 D5:.5 C5:1 | B4:.5 r:.5 E5:.5 r:.5 G5:.5 F#5:.5 E5:1 | A5:.5 r:.5 F5:.5 r:.5 C5:.5 D5:.5 F5:1 | E5:.5 r:.5 G5:.5 r:.5 C6:.5 B5:.5 G5:1 | F5:.5 F5:.5 r:.5 D5:.5 A5:.5 G5:.5 F5:1 | D5:.5 D5:.5 r:.5 B4:.5 G5:.5 F5:.5 D5:1 | A5:1 C6:1 A5:1 F5:1 | G5:.5 A5:.5 B5:.5 D6:.5 G5:1 r:1', gain: 0.42, pan: -0.1 },
          { on: 'whistle', notes: 'r:4 | r:4 | r:2 C6:1 A5:1 | G5:2 r:2 | r:4 | r:4 | F5:2 A5:2 | B5:2 D6:1 r:1', gain: 0.15, pan: 0.3 },
        ],
        comp: { style: 'pads', on: 'rhodes', gain: 0.1, pan: -0.3, low: 57 }, bass: { style: 'tiptoe', gain: 0.45 },
        drums: { kick: 'x---x---', snare: '------o-/--o-oxxx', hat: '--o---o-', wood: '-x---x--' },
      },
    },
  },
  search: {
    bpm: 92, swing: 0.16, gain: 0.84, order: ['A', 'B', 'A2', 'C', 'A', 'B', 'A2', 'B'],
    sections: {
      A: { level: 1.6,
        chords: 'Am Am Dm E7 Am F E7 Am', parts: [{ on: 'pizz', notes: SEARCH_A, gain: 0.44, pan: -0.15 }],
        comp: { style: 'vibes', on: 'rhodes', gain: 0.1, pan: 0.35, low: 57 }, bass: { style: 'tiptoe', gain: 0.55 },
        drums: { wood: 'x--o--x-', hat: 'o-o-o-o-' },
      },
      A2: { level: 0.9,
        chords: 'Am Am Dm E7 Am F E7 Am',
        parts: [
          { on: 'clarinet', notes: SEARCH_A, gain: 0.24, pan: 0.1 }, { on: 'pizz', notes: SEARCH_A, gain: 0.24, pan: -0.35, shift: 12 },
          { on: 'glock', notes: 'r:3 E6:.5 D#6:.5 | r:4 | r:3 A6:.5 G#6:.5 | r:4 | r:3 E6:.5 D#6:.5 | r:4 | r:4 | r:1 A5:.5 C6:.5 E6:.5 A6:.5 r:1', gain: 0.13, pan: 0.5 },
        ],
        comp: { style: 'vibes', on: 'rhodes', gain: 0.1, pan: 0.35, low: 57 }, bass: { style: 'tiptoe', gain: 0.55 },
        drums: { kick: 'x-------', wood: 'x--o--x-', hat: 'o-ooo-oo', snare: '----o---' },
      },
      B: { level: 0.88,
        chords: 'Dm Am Bb E7 Dm Am B7 E7',
        parts: [
          { on: 'clarinet', notes: 'r:1 D5:.5 F5:.5 A5:1 r:1 | r:1 C5:.5 E5:.5 A5:1 r:1 | A#4:.5 D5:.5 F5:1 E5:.5 D5:.5 r:1 | G#4:.5 B4:.5 D5:1 C5:.5 B4:.5 r:1 | F5:1.5 E5:.5 D5:1 r:1 | E5:1.5 D5:.5 C5:1 r:1 | D#5:.5 E5:.5 F#5:.5 A5:.5 G5:.5 F#5:.5 D#5:1 | E5:1 r:1 B4:.5 G#4:.5 E4:1', gain: 0.24, pan: -0.05, shift: -12 },
          { on: 'glock', notes: 'A5:.5 r:3.5 | E6:.5 r:3.5 | r:3 F6:.5 D6:.5 | r:3 D6:.5 B5:.5 | A5:.5 r:3.5 | E6:.5 r:3.5 | r:4 | r:2 E6:.5 D6:.5 B5:1', gain: 0.13, pan: 0.45 },
        ],
        comp: { style: 'pads', on: 'rhodes', gain: 0.1, pan: 0.2, low: 55 }, bass: { style: 'tiptoe', gain: 0.5 },
        drums: { wood: '--x---xo', shaker: 'o---o---' },
      },
      C: { level: 1.35,
        chords: 'Am Dm Am E7 F Dm E7 E7',
        parts: [
          { on: 'pizz', notes: 'A3:.5 r:.5 A3:.5 r:.5 C4:.5 B3:.5 A3:1 | D4:.5 r:.5 D4:.5 r:.5 F4:.5 E4:.5 D4:1 | E4:.5 r:.5 A4:.5 r:.5 G#4:.5 A4:.5 r:1 | B4:.5 r:.5 G#4:.5 r:.5 E4:1 r:1 | C5:.5 A4:.5 F4:.5 A4:.5 C5:1 r:1 | D5:.5 A4:.5 F4:.5 A4:.5 D5:1 r:1 | E5:.5 r:.5 F5:.5 r:.5 E5:.5 r:.5 D#5:.5 r:.5 | E5:.5 E5:.5 r:3', gain: 0.46, pan: 0.05 },
          { on: 'whistle', notes: 'r:4 | r:4 | r:4 | r:4 | A5:3 r:1 | A5:3 r:1 | G#5:2 A5:1 G#5:1 | B5:1 r:3', gain: 0.1, pan: 0.4 },
        ],
        bass: { style: 'tiptoe', gain: 0.42 }, drums: { kick: 'x---x---', hat: '-o-o-o-o', wood: '------xx' },
      },
    },
  },
  chase: {
    bpm: 164, swing: 0, gain: 0.84, order: ['A', 'B', 'A2', 'C', 'A2', 'B', 'A', 'C'],
    sections: {
      A: { level: 0.9,
        chords: 'Dm Dm C C Bb Bb A A', parts: [{ on: 'marimba', notes: CHASE_A, gain: 0.52, pan: -0.15 }],
        comp: { style: 'stabs', on: 'accordion', gain: 0.1, pan: 0.35, low: 60 }, bass: { style: 'drive', gain: 0.46 },
        drums: { kick: 'x---x---', snare: '--x---x-/--x-xxxx', hat: 'xoxoxoxo' },
      },
      A2: { level: 1.03,
        chords: 'Dm Dm C C Bb Bb A A', parts: [{ on: 'marimba', notes: CHASE_A, gain: 0.34, pan: -0.25 }, { on: 'accordion', notes: CHASE_A, gain: 0.17, pan: 0.15 }, { on: 'glock', notes: CHASE_A, gain: 0.08, pan: 0.4, shift: 12 }],
        comp: { style: 'stabs', on: 'brass', gain: 0.1, pan: -0.35, low: 57 }, bass: { style: 'drive', gain: 0.46 },
        drums: { kick: 'x-x-x-x-', snare: '--x---xo/x-xxxxxx', hat: 'xoxoxoxo', cymbal: 'x-------' },
      },
      B: { level: 1.18,
        chords: 'Gm Gm Dm Dm Gm Gm A A',
        parts: [
          { on: 'brass', notes: 'G5:1.5 A5:.5 A#5:1 D6:1 | C6:.5 A#5:.5 A5:.5 G5:.5 A5:1 r:1 | F5:1.5 G5:.5 A5:1 D6:1 | C6:.5 A5:.5 G5:.5 F5:.5 D5:1 r:1 | G5:.5 A#5:.5 D6:.5 A#5:.5 G5:.5 A#5:.5 D6:1 | D#6:.5 D6:.5 C6:.5 A#5:.5 A5:.5 G5:.5 F5:.5 D#5:.5 | E5:.5 G5:.5 A5:.5 C#6:.5 E6:1 C#6:1 | A5:.5 r:.5 A5:.5 r:.5 A5:.5 A5:.5 A5:1', gain: 0.24, shift: -12 },
          { on: 'marimba', notes: 'r:3 D6:.5 A#5:.5 | r:4 | r:3 A5:.5 F5:.5 | r:4 | r:4 | r:4 | r:4 | A5:.25 A#5:.25 A5:.25 G#5:.25 A5:.25 A#5:.25 A5:.25 G#5:.25 A5:2', gain: 0.3, pan: 0.35 },
        ],
        comp: { style: 'stabs', on: 'accordion', gain: 0.1, pan: 0.35, low: 58 }, bass: { style: 'drive', gain: 0.46 },
        drums: { kick: 'x---x-x-', snare: '--x---x-/xxxxxxxx', hat: 'xoxoxoxo', cymbal: 'x-------/--------' },
      },
      C: { level: 0.92,
        chords: 'Dm A Dm A Bb F Gm A',
        parts: [
          { on: 'pizz', notes: 'D4:.5 D4:.5 F4:.5 D4:.5 A4:.5 D4:.5 F4:.5 D4:.5 | C#4:.5 C#4:.5 E4:.5 C#4:.5 A4:.5 C#4:.5 E4:.5 C#4:.5 | D4:.5 D4:.5 F4:.5 A4:.5 D5:.5 A4:.5 F4:.5 D4:.5 | E4:.5 A4:.5 C#5:.5 E5:.5 G5:.5 E5:.5 C#5:.5 A4:.5 | A#4:.5 D5:.5 F5:.5 D5:.5 A#5:.5 F5:.5 D5:.5 A#4:.5 | A4:.5 C5:.5 F5:.5 C5:.5 A5:.5 F5:.5 C5:.5 A4:.5 | G4:.5 A#4:.5 D5:.5 G5:.5 A#5:.5 G5:.5 D5:.5 A#4:.5 | A4:.5 C#5:.5 E5:.5 A5:.5 C#6:1 A5:1', gain: 0.5, pan: -0.1 },
          { on: 'whistle', notes: 'A5:2 D6:2 | C#6:3 r:1 | A5:2 F6:2 | E6:3 r:1 | D6:2 F6:2 | C6:2 A5:2 | A#5:2 D6:2 | C#6:3 r:1', gain: 0.13, pan: 0.2 },
        ],
        bass: { style: 'drive', gain: 0.42 }, drums: { kick: 'x---x---', wood: 'x-xx-xx-', clap: '--x---x-/--x-x-xx', shaker: 'oxoxoxox' },
      },
    },
  },
  results: {
    bpm: 122, swing: 0.05, gain: 0.9, order: ['A', 'B', 'A2', 'B'],
    sections: {
      A: { level: 1.12,
        chords: 'F Bb C F Dm Bb C7 F', parts: [{ on: 'brass', notes: RESULTS_A, gain: 0.27, pan: -0.1 }, { on: 'brass', notes: RESULTS_A, gain: 0.12, pan: 0.3, shift: -12 }],
        comp: { style: 'strum', on: 'uke', gain: 0.16, pan: 0.35, low: 60 }, bass: { style: 'march', gain: 0.5 },
        drums: { kick: 'x---x---', snare: '--x---x-/--x-xxxx', hat: 'o-o-o-o-', cymbal: 'x-------/--------' },
      },
      A2: { level: 0.92,
        chords: 'F Bb C F Dm Bb C7 F', parts: [{ on: 'brass', notes: RESULTS_A, gain: 0.24, pan: -0.1 }, { on: 'whistle', notes: RESULTS_A, gain: 0.13, pan: 0.25, shift: 12 }, { on: 'glock', notes: RESULTS_A, gain: 0.11, pan: 0.45, shift: 12 }],
        comp: { style: 'stabs', on: 'accordion', gain: 0.11, pan: 0.3, low: 60 }, bass: { style: 'march', gain: 0.5 },
        drums: { kick: 'x---x-x-', snare: '--x---x-/xxxxxxxx', hat: 'xoxoxoxo', clap: '--x---x-', cymbal: 'x-------' },
      },
      B: { level: 0.8,
        chords: 'Bb C Am Dm Gm C F F',
        parts: [
          { on: 'whistle', notes: 'D5:1 F5:1 A#5:1.5 A5:.5 | G5:1 E5:1 C5:1 E5:1 | A5:1 C6:1 E5:1 A5:1 | F5:1.5 E5:.5 D5:2 | G5:.5 A#5:.5 D6:1 C6:.5 A#5:.5 G5:1 | E5:.5 G5:.5 C6:1 A#5:.5 G5:.5 E5:1 | F5:.5 A5:.5 C6:.5 F6:.5 E6:.5 C6:.5 A5:1 | F5:1 C5:.5 C5:.5 F5:1 r:1', gain: 0.27, pan: 0.05 },
          { on: 'marimba', notes: 'r:3 F5:.5 D5:.5 | r:3 G5:.5 E5:.5 | r:3 C6:.5 A5:.5 | r:3 A5:.5 F5:.5 | r:3 D5:.5 G5:.5 | r:3 G5:.5 E5:.5 | r:4 | r:3 F5:.5 A5:.5', gain: 0.32, pan: -0.35 },
        ],
        comp: { style: 'arpeggio', on: 'uke', gain: 0.16, pan: 0.35, low: 60 }, bass: { style: 'march', gain: 0.46 },
        drums: { kick: 'x---x---', shaker: 'oxoxoxox', clap: '--x---x-', snare: '--------/----xxxx' },
      },
    },
  },
};
