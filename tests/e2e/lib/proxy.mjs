// TCP proxy that behaves like a bad network. Order is kept and nothing is lost, as with TCP:
// packet loss shows up as a stall followed by a burst (head-of-line blocking).
import net from 'node:net';

export async function startProxy(target, initial = {}) {
  const link = { rtt: 0, jitter: 0, stallEvery: 0, stallMs: 0, kbps: 0, blackhole: false, ...initial }, sockets = new Set();
  let stallUntil = 0;
  const timer = setInterval(() => {
    if (link.stallEvery && Math.random() < 50 / link.stallEvery) stallUntil = Date.now() + link.stallMs * (0.5 + Math.random());
  }, 50);
  function pipe(from, to) {
    const queue = [];
    let due = 0, free = 0;
    from.on('data', (d) => {
      const now = Date.now();
      if (link.kbps) free = Math.max(free, now) + (d.length * 8) / link.kbps;
      due = Math.max(due, stallUntil, (link.kbps ? free : now) + link.rtt / 2 + Math.random() * link.jitter);
      queue.push(d);
      setTimeout(() => {
        const next = queue.shift();
        if (!to.destroyed && !link.blackhole) to.write(next);
        // A slow link pushes back, so that the server sees a growing send buffer.
        if (link.kbps && queue.length < 20 && from.isPaused()) from.resume();
      }, due - now);
      if (link.kbps && queue.length > 40) from.pause();
    });
    from.on('close', () => setTimeout(() => to.destroy(), link.rtt)); from.on('error', () => to.destroy());
  }
  const server = net.createServer((a) => {
    const b = net.connect(target, '127.0.0.1');
    for (const s of [a, b]) { s.setNoDelay(true); sockets.add(s); s.on('close', () => sockets.delete(s)); }
    pipe(a, b); pipe(b, a);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return {
    port: server.address().port, link, sockets,
    drop() { for (const s of sockets) s.destroy(); },
    close() { clearInterval(timer); this.drop(); server.close(); },
  };
}
