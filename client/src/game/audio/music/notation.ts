export interface NoteEvent { beat: number; beats: number; note: number }

const STEP: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** "A#4" -> 70 */
export function noteNumber(name: string): number {
  const m = /^([A-G])([#b]?)(\d)$/.exec(name);
  if (!m) throw new Error(`Bad note: ${name}`);
  return (Number(m[3]) + 1) * 12 + (STEP[m[1] ?? 'C'] ?? 0) + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}

/** "C5:1 r:.5 E5:.5" -> timed notes. Bar lines are ignored but make bars countable by eye. */
export function parseMelody(text: string): { notes: NoteEvent[]; beats: number } {
  const notes: NoteEvent[] = [];
  let beat = 0;
  for (const token of text.split(/[\s|]+/)) {
    if (!token) continue;
    const [name = '', length = '1'] = token.split(':'), beats = Number(length);
    if (!(beats > 0)) throw new Error(`Bad length: ${token}`);
    if (name !== 'r') notes.push({ beat, beats, note: noteNumber(name) });
    beat += beats;
  }
  return { notes, beats: beat };
}

const QUALITY: Record<string, readonly number[]> = { '': [0, 4, 7], m: [0, 3, 7], '7': [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], dim: [0, 3, 6, 9] };

/** Root pitch class and intervals of a chord symbol such as "Dm7". */
export function parseChord(symbol: string): { root: number; tones: readonly number[] } {
  const m = /^([A-G][#b]?)(.*)$/.exec(symbol), tones = QUALITY[m?.[2] ?? '?'];
  if (!m || !tones) throw new Error(`Bad chord: ${symbol}`);
  return { root: noteNumber(`${m[1]}0`) % 12, tones };
}

/** Chord tones packed into the octave that starts at `low`, for smooth voice leading. */
export function voicing(symbol: string, low: number): number[] {
  const { root, tones } = parseChord(symbol);
  return tones.map((t) => low + ((((root + t - low) % 12) + 12) % 12)).sort((a, b) => a - b);
}
