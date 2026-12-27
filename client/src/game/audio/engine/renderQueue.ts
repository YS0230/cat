/** Runs offline renders one at a time so building node graphs never lands two jobs in one frame. */
export class RenderQueue {
  private readonly jobs: { run: () => Promise<void>; urgent: boolean; key: string }[] = [];
  private busy = false;

  add<T>(work: () => Promise<T>, urgent = false, key = ''): Promise<T> {
    return new Promise((resolve, reject) => {
      const job = { urgent, key, run: () => work().then(resolve, reject) };
      this.insert(job);
      this.pump();
    });
  }

  /** Someone is now waiting for a job that was queued for idle time. */
  promote(key: string): void {
    const i = this.jobs.findIndex((j) => j.key === key && !j.urgent), [job] = i < 0 ? [] : this.jobs.splice(i, 1);
    if (job) { job.urgent = true; this.insert(job); }
  }

  private insert(job: (typeof this.jobs)[number]): void {
    const i = job.urgent ? this.jobs.findIndex((j) => !j.urgent) : -1;
    if (i < 0) this.jobs.push(job); else this.jobs.splice(i, 0, job);
  }

  private pump(): void {
    if (this.busy) return;
    const job = this.jobs.shift();
    if (!job) return;
    this.busy = true;
    const go = () => { void job.run().finally(() => { this.busy = false; this.pump(); }); };
    if (job.urgent) go();
    else if ('requestIdleCallback' in globalThis) requestIdleCallback(go, { timeout: 400 });
    else setTimeout(go, 16);
  }
}
