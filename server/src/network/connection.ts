import type { WebSocket } from 'ws';
import type { ErrorCode, ServerMessageType, ServerPayloads } from '@shared/protocols/index.ts';

/** Snapshots are skipped above the first limit; above the second the peer is considered dead. */
const SNAPSHOT_BACKLOG = 48 * 1024;
const FATAL_BACKLOG = 1024 * 1024;

/** One live socket. Identity (`room`, `pid`) is assigned by the server, never read from messages. */
export class Connection {
  room = '';
  pid = '';
  alive = true;
  droppedSnapshots = 0;
  private seq = 0;
  private lastSeq = -1;

  constructor(readonly socket: WebSocket) {}

  /** Rejects replayed or reordered messages. */
  acceptSeq(seq: number): boolean {
    if (seq <= this.lastSeq) return false;
    this.lastSeq = seq;
    return true;
  }

  send<T extends ServerMessageType>(t: T, p: ServerPayloads[T]): void { this.write(t, JSON.stringify(p)); }

  /** State that the next snapshot replaces anyway, so a slow client may miss it. */
  sendSnapshot(payloadJson: string): void {
    if (this.socket.bufferedAmount > SNAPSHOT_BACKLOG) { this.droppedSnapshots++; return; }
    this.write('GAME_STATE', payloadJson);
  }

  error(code: ErrorCode, message: string): void { this.send('ERROR', { code, message }); }

  private write(t: ServerMessageType, payloadJson: string): void {
    const { socket } = this;
    if (socket.readyState !== socket.OPEN) return;
    if (socket.bufferedAmount > FATAL_BACKLOG) { socket.terminate(); return; }
    socket.send(`{"t":"${t}","room":"${this.room}","pid":"${this.pid}","seq":${this.seq++},"p":${payloadJson}}`);
  }
}
