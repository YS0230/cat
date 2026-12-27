/** Rolling frame times and CPU cost of our own frame, in ms. */
export class FrameStats {
  private readonly frames: number[] = [];
  private readonly work: number[] = [];

  add(frameMs: number, workMs: number): void {
    this.frames.push(frameMs); this.work.push(workMs);
    if (this.frames.length > 600) { this.frames.shift(); this.work.shift(); }
  }
  reset(): void { this.frames.length = this.work.length = 0; }

  summary(): { frames: number; avg: number; p95: number; max: number; workAvg: number; workP95: number } {
    const stat = (v: number[]) => {
      const s = [...v].sort((a, b) => a - b);
      return { avg: v.reduce((a, b) => a + b, 0) / Math.max(1, v.length), p95: s[Math.floor(s.length * 0.95)] ?? 0, max: s[s.length - 1] ?? 0 };
    };
    const f = stat(this.frames), w = stat(this.work);
    return { frames: this.frames.length, avg: f.avg, p95: f.p95, max: f.max, workAvg: w.avg, workP95: w.p95 };
  }
}
