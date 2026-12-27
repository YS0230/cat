/** Objective checks on rendered audio, since a script cannot listen. */
import { MUSIC_RATE, renderSection, sectionSamples } from '../src/game/audio/music/compose.ts';
import { SONGS } from '../src/game/audio/music/songs.ts';
import { createMixer } from '../src/game/audio/engine/mixer.ts';
import { renderSfx } from '../src/game/audio/engine/soundBank.ts';
import { renderAmbience } from '../src/game/audio/synth/ambience.ts';
import { loudness, peakOf, toDb } from '../src/game/audio/synth/loudness.ts';
import { SFX, SFX_NAMES } from '../src/game/audio/synth/sfxRecipes.ts';
import type { MusicName, SfxName } from '../src/game/contracts.ts';
import { CAT_SKIN_IDS, MAP_IDS } from '../../shared/types/index.ts';

const channels = (b: AudioBuffer): Float32Array[] => Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c));
const round = (v: number, n = 1): number => Math.round(v * 10 ** n) / 10 ** n;

export function fft(re: Float32Array, im: Float32Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j]!, re[i]!]; [im[i], im[j]] = [im[j]!, im[i]!]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len;
    for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) {
      const c = Math.cos(a * k), s = Math.sin(a * k), p = i + k, q = p + len / 2, xr = re[q]! * c - im[q]! * s, xi = re[q]! * s + im[q]! * c;
      re[q] = re[p]! - xr; im[q] = im[p]! - xi; re[p]! += xr; im[p]! += xi;
    }
  }
}
function spectrum(d: Float32Array, at: number, size: number): Float32Array {
  const re = new Float32Array(size), im = new Float32Array(size), mag = new Float32Array(size / 2);
  for (let i = 0; i < size; i++) re[i] = (d[at + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
  fft(re, im);
  for (let i = 0; i < mag.length; i++) mag[i] = Math.hypot(re[i]!, im[i]!) / size;
  return mag;
}
function centroid(d: Float32Array, rate: number): number {
  let a = 0, b = 0;
  for (let at = 0; at + 2048 <= d.length; at += 1024) spectrum(d, at, 2048).forEach((m, i) => { a += m * m * ((i * rate) / 2048); b += m * m; });
  return b > 0 ? a / b : 0;
}

export async function measureSfx() {
  const rows = [];
  for (const name of SFX_NAMES) for (let v = 0; v < SFX[name].variants; v++) {
    const started = performance.now(), b = await renderSfx(name, v), ms = performance.now() - started, ch = channels(b), l = loudness(ch, b.sampleRate), d = ch[0]!;
    let head = 0, tail = 0, dc = 0;
    for (let i = 0; i < 44; i++) { head = Math.max(head, Math.abs(d[i]!)); tail = Math.max(tail, Math.abs(d[d.length - 1 - i]!)); }
    for (const x of d) dc += x / d.length;
    rows.push({ name: `${name}#${v}`, seconds: round(b.duration, 2), peakDb: round(toDb(peakOf(ch))), lufs: round(l.max), target: SFX[name].level, centroidHz: Math.round(centroid(d, b.sampleRate)), firstMs: round(head, 3), lastMs: round(tail, 4), dc: round(dc, 4), renderMs: Math.round(ms) });
  }
  return rows;
}

/** Joins every song in its real play order and looks for steps at the seams that ordinary music does not have. */
export async function measureMusic(name: MusicName) {
  const song = SONGS[name], buffers = new Map<string, AudioBuffer>(), started = performance.now();
  for (const id of Object.keys(song.sections)) buffers.set(id, await renderSection(name, id));
  const renderMs = Math.round(performance.now() - started), order = [...song.order, song.order[0]!];
  const starts: number[] = [];
  let total = 0;
  for (const id of order) { starts.push(total); total += sectionSamples(song, song.sections[id]!); }
  const ctx = new OfflineAudioContext(2, total, MUSIC_RATE);
  order.forEach((id, i) => { const s = ctx.createBufferSource(); s.buffer = buffers.get(id)!; s.connect(ctx.destination); s.start(starts[i]! / MUSIC_RATE); });
  const out = await ctx.startRendering(), ch = channels(out), l = loudness(ch, MUSIC_RATE, 0.4), d = ch[0]!;
  const beat = (60 / song.bpm) * MUSIC_RATE;
  // Largest sample step in the 40 ms before a seam (tails only) against the same spot before every other bar line.
  const step = (at: number) => { let m = 0; for (let i = Math.max(1, at - Math.round(0.02 * MUSIC_RATE)); i < Math.min(d.length, at + 1); i++) m = Math.max(m, Math.abs(d[i]! - d[i - 1]!)); return m; };
  const rms = (at: number, n: number) => { let s = 0; for (let i = at; i < at + n; i++) s += (d[i] ?? 0) ** 2; return Math.sqrt(s / n); };
  const seams = starts.slice(1), bars: number[] = [];
  for (let b = beat * 4; b < total; b += beat * 4) if (!seams.some((s) => Math.abs(s - b) < beat)) bars.push(Math.round(b));
  let gap = 0, longest = 0;
  for (let i = 0; i < d.length; i++) { gap = Math.abs(d[i]!) < 1e-4 ? gap + 1 : 0; longest = Math.max(longest, gap); }
  return {
    name, edge: Math.max(...[...buffers.values()].flatMap((b) => channels(b).flatMap((x) => [Math.abs(x[0]!), Math.abs(x[x.length - 1]!)]))), loopSeconds: round((total - sectionSamples(song, song.sections[order[0]!]!)) / MUSIC_RATE), lufs: round(l.gated), maxLufs: round(l.max), peakDb: round(toDb(peakOf(ch))), renderMs,
    seamStep: round(Math.max(...seams.map(step)), 3), barStep: round(Math.max(...bars.map(step)), 3),
    seamRmsDb: seams.map((s) => round(toDb(rms(s, 8000) / rms(s - 8000, 8000)))), longestSilenceMs: Math.round((longest / MUSIC_RATE) * 1000),
    sectionLufs: Object.fromEntries([...buffers].map(([id, b]) => [id, round(loudness(channels(b), MUSIC_RATE, 0.4).gated)])),
    megabytes: round([...buffers.values()].reduce((s, b) => s + b.length * b.numberOfChannels * 4, 0) / 1e6),
  };
}

export async function measureAmbience() {
  const rows = [];
  for (const map of MAP_IDS) {
    const b = await renderAmbience(map), ch = channels(b), l = loudness(ch, b.sampleRate, 0.4), d = ch[0]!;
    let typical = 0;
    for (let i = 1; i < d.length; i++) typical = Math.max(typical, Math.abs(d[i]! - d[i - 1]!));
    const power = (at: number) => { let s = 0; for (let i = at; i < at + 16000; i++) s += d[i]! ** 2; return Math.sqrt(s / 16000); };
    rows.push({ map, seconds: b.duration, lufs: round(l.gated), peakDb: round(toDb(peakOf(ch))), seamStep: round(Math.abs(d[0]! - d[d.length - 1]!), 5), largestStep: round(typical, 5), seamRmsDb: round(toDb(power(0) / power(d.length - 16000))) });
  }
  return rows;
}

/** The real mixer with far more sound than a match makes. */
export async function measureMix() {
  const rate = 44100, ctx = new OfflineAudioContext(2, rate * 6, rate), mix = createMixer(ctx);
  const names: SfxName[] = ['caught', 'glass', 'transform', 'victory', 'thud', 'meow_siamese', 'meow_orange', 'go', 'catch_ok', 'toy', 'dash', 'machine'];
  const song = await renderSection('chase', 'A2'), s = ctx.createBufferSource(); s.buffer = song; s.connect(mix.duck); s.start(0);
  for (const n of names) { const b = await renderSfx(n, 0); for (const t of [2, 2.2, 3]) { const v = ctx.createBufferSource(); v.buffer = b; v.connect(mix.world); v.start(t); } }
  const quiet = new OfflineAudioContext(2, rate * 2, rate), qm = createMixer(quiet), q = quiet.createBufferSource();
  q.buffer = await renderSfx('meow_white', 0); q.connect(qm.ui); q.start(0.1);
  const a = await ctx.startRendering(), b = await quiet.startRendering(), ref = await renderSfx('meow_white', 0);
  return { overloadPeak: round(peakOf(channels(a)), 3), overloadLufs: round(loudness(channels(a), rate).max), singleInLufs: round(loudness(channels(ref), rate).max), singleOutLufs: round(loudness(channels(b), rate).max), singlePeak: round(peakOf(channels(b)), 3) };
}

export function spectrogram(d: Float32Array, rate: number, label: string, w = 400, h = 240, top = 9000, seconds = 1.4): HTMLCanvasElement {
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d') as CanvasRenderingContext2D, size = 1024, img = c.createImageData(w, h);
  canvas.width = w; canvas.height = h;
  for (let x = 0; x < w; x++) {
    const mag = spectrum(d, Math.round((x / w) * seconds * rate) - size / 2, size);
    for (let y = 0; y < h; y++) {
      const v = Math.max(0, Math.min(1, (toDb(mag[Math.floor(((1 - y / h) * top * size) / rate)] ?? 0) + 95) / 70)), o = (y * w + x) * 4;
      img.data[o] = 255 * Math.min(1, v * 1.8); img.data[o + 1] = 255 * Math.max(0, v * 1.6 - 0.5); img.data[o + 2] = 90 * Math.sin(v * Math.PI) + 255 * Math.max(0, v * 3 - 2); img.data[o + 3] = 255;
    }
  }
  c.putImageData(img, 0, 0);
  c.fillStyle = '#fff'; c.font = '12px system-ui'; c.fillText(label, 6, 14);
  for (let f = 2000; f < top; f += 2000) { c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(0, h - (f / top) * h, w, 1); c.fillStyle = '#fff'; c.fillText(`${f / 1000}k`, w - 20, h - (f / top) * h - 2); }
  return canvas;
}

export async function spectrograms(names: SfxName[] = CAT_SKIN_IDS.map((s): SfxName => `meow_${s}`), columns = 4, seconds = 1.4): Promise<string> {
  const out = document.createElement('canvas'), c = out.getContext('2d') as CanvasRenderingContext2D;
  out.width = columns * 404; out.height = Math.ceil(names.length / columns) * 244;
  for (const [i, n] of names.entries()) { const b = await renderSfx(n, 0); c.drawImage(spectrogram(b.getChannelData(0), b.sampleRate, n, 400, 240, 9000, seconds), (i % columns) * 404, Math.floor(i / columns) * 244); }
  return out.toDataURL('image/png');
}

/** Fundamental over time by autocorrelation, to confirm the voices really differ in pitch. */
export async function meowPitch() {
  const rows = [];
  for (const skin of CAT_SKIN_IDS) {
    const b = await renderSfx(`meow_${skin}`, 0), d = b.getChannelData(0), rate = b.sampleRate, track: number[] = [];
    for (let at = 0; at + 1800 < d.length; at += 1323) {
      let e = 0; for (let i = 0; i < 900; i++) e += d[at + i]! ** 2;
      if (e / 900 < 1e-4) { track.push(0); continue; }
      let best = 0, lag = 0; const r: number[] = [];
      for (let k = 32; k < 220; k++) { let s = 0, f = 0; for (let i = 0; i < 900; i++) { s += d[at + i]! * d[at + i + k]!; f += d[at + i + k]! ** 2; } r[k] = s / Math.sqrt(e * f + 1e-9); best = Math.max(best, r[k]!); }
      for (let k = 33; k < 219; k++) if (r[k]! > best * 0.9 && r[k]! >= r[k - 1]! && r[k]! >= r[k + 1]!) { lag = k; break; }
      track.push(lag ? Math.round(rate / lag) : 0);
    }
    rows.push({ skin, seconds: round(b.duration, 2), centroidHz: Math.round(centroid(d, rate)), pitch: track.join(' ') });
  }
  return rows;
}
