import type { ClientMessageType, ClientPayload, ServerMessage, ServerMessageType, ServerPayloads } from '@shared/protocols/index.ts';

export type NetStatus = 'connecting' | 'open' | 'reconnecting' | 'closed';
type Handler<T extends ServerMessageType> = (p: ServerPayloads[T]) => void;

const CLOSE_REPLACED = 4001;

/** Typed WebSocket with ping, clock sync and automatic reconnect. */
export class NetClient {
  status: NetStatus = 'closed';
  rtt = 0;
  room = '';
  pid = '';
  private ws: WebSocket | null = null;
  private seq = 0;
  private attempts = 0;
  private clockOffset = 0;
  private bestRtt = Infinity;
  private pingTimer = 0;
  private retryTimer = 0;
  private wanted = false;
  private readonly handlers = new Map<string, Set<Handler<ServerMessageType>>>();
  onStatus: (s: NetStatus) => void = () => {};

  /** Estimated server clock, ms. */
  now(): number { return Date.now() + this.clockOffset; }

  on<T extends ServerMessageType>(t: T, fn: Handler<T>): () => void {
    const set = this.handlers.get(t) ?? new Set();
    this.handlers.set(t, set);
    set.add(fn as Handler<ServerMessageType>);
    return () => set.delete(fn as Handler<ServerMessageType>);
  }

  connect(): void {
    this.wanted = true;
    this.open();
  }

  close(): void {
    this.wanted = false;
    clearTimeout(this.retryTimer);
    this.ws?.close();
  }

  send<T extends ClientMessageType>(t: T, p: ClientPayload<T>): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify({ t, room: this.room, pid: this.pid, seq: this.seq++, p }));
    return true;
  }

  private setStatus(s: NetStatus): void { this.status = s; this.onStatus(s); }

  private open(): void {
    this.setStatus(this.attempts ? 'reconnecting' : 'connecting');
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    this.ws = ws;
    ws.onopen = () => {
      this.attempts = 0;
      this.bestRtt = Infinity;
      const ping = () => this.send('PING', { c: performance.now() });
      ping();
      this.pingTimer = window.setInterval(ping, 2000);
      this.setStatus('open');
    };
    ws.onmessage = (ev) => {
      const msg = JSON.parse(String(ev.data)) as ServerMessage;
      if (msg.t === 'PONG') this.sync(msg.p);
      this.handlers.get(msg.t)?.forEach((fn) => fn(msg.p));
    };
    ws.onclose = (ev) => {
      clearInterval(this.pingTimer);
      // The seat was taken over by another tab: reconnecting would steal it back forever.
      if (ev.code === CLOSE_REPLACED) this.wanted = false;
      if (!this.wanted) return this.setStatus('closed');
      this.attempts++;
      this.setStatus('reconnecting');
      this.retryTimer = window.setTimeout(() => this.open(), Math.min(8000, 400 * 2 ** (this.attempts - 1)) + Math.random() * 300);
    };
  }

  private sync(p: ServerPayloads['PONG']): void {
    this.rtt = performance.now() - p.c;
    // The lowest-latency sample gives the best clock estimate; decay so it adapts.
    this.bestRtt *= 1.05;
    if (this.rtt <= this.bestRtt) {
      this.bestRtt = this.rtt;
      this.clockOffset = p.now + this.rtt / 2 - Date.now();
    }
  }
}
