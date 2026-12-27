// Preloaded into the real server bundle (node --import): reports memory, CPU and event loop delay over IPC.
import { monitorEventLoopDelay } from 'node:perf_hooks';

if (process.send) {
  const loop = monitorEventLoopDelay({ resolution: 5 });
  loop.enable();
  let cpu = process.cpuUsage(), at = performance.now();
  process.on('message', (m) => {
    if (m === 'gc') { globalThis.gc?.(); setTimeout(() => { globalThis.gc?.(); process.send({ ok: true }); }, 50); return; }
    const used = process.cpuUsage(cpu), now = performance.now(), mem = process.memoryUsage(), ms = (v) => +(v / 1e6).toFixed(1);
    process.send({
      rssMB: +(mem.rss / 1048576).toFixed(1), heapMB: +(mem.heapUsed / 1048576).toFixed(1),
      cpuPercent: +(((used.user + used.system) / 1000 / (now - at)) * 100).toFixed(1),
      // The 5 ms sampling interval is part of the raw value.
      loopP50: ms(loop.percentile(50) - 5e6), loopP99: ms(loop.percentile(99) - 5e6), loopMax: ms(loop.max - 5e6),
    });
    cpu = process.cpuUsage(); at = now; loop.reset();
  });
  process.channel.unref();
}
