import { WebSocket } from 'ws';
import type { ClientMessageType, ClientPayload, ServerMessage, ServerMessageType, ServerPayloads } from '@shared/protocols/index.ts';
import type { MoveInput } from '@shared/types/index.ts';

/** A real WebSocket player. */
export class TestClient {
  readonly log: ServerMessage[] = [];
  id = ''; token = ''; code = '';
  bytes = 0;
  closeCode = 0;
  private seq = 0;
  private inputSeq = 0;
  private loop: NodeJS.Timeout | null = null;
  private constructor(readonly ws: WebSocket) {
    ws.on('message', (d) => {
      const text = d.toString();
      this.bytes += text.length;
      const m = JSON.parse(text) as ServerMessage;
      this.log.push(m);
      if (m.t === 'ROOM_STATE' && m.p.you && m.p.token) { this.id = m.p.you; this.token = m.p.token; this.code = m.p.room.code; }
    });
    ws.on('close', (c) => { this.closeCode = c; this.stop(); });
    ws.on('error', () => {});
  }
  static async open(port: number): Promise<TestClient> {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    const c = new TestClient(ws);
    await new Promise<void>((res, rej) => { ws.once('open', () => res()); ws.once('error', rej); });
    return c;
  }
  send<T extends ClientMessageType>(t: T, p: ClientPayload<T>): void {
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ t, room: this.code, pid: this.id, seq: this.seq++, p }));
  }
  of<T extends ServerMessageType>(t: T): ServerPayloads[T][] { return this.log.filter((m) => m.t === t).map((m) => m.p as ServerPayloads[T]); }
  last<T extends ServerMessageType>(t: T): ServerPayloads[T] | undefined { return this.of(t).at(-1); }
  get phase(): string { return this.last('ROOM_STATE')?.room.phase ?? ''; }
  get role(): string { return this.last('GAME_STARTED')?.role ?? ''; }

  async until(what: string, ok: () => boolean, ms = 8000): Promise<void> {
    const end = Date.now() + ms;
    while (!ok()) {
      if (Date.now() > end) throw new Error(`timeout: ${what} (phase ${this.phase}, last error ${JSON.stringify(this.last('ERROR'))})`);
      await new Promise((r) => setTimeout(r, 10));
    }
  }
  /** Sends one input per tick. */
  run(make: () => Partial<MoveInput>, perTick = 1): void {
    this.stop();
    this.loop = setInterval(() => {
      this.send('PLAYER_INPUT', { inputs: Array.from({ length: perTick }, () => ({ seq: ++this.inputSeq, mx: 0, mz: 0, yaw: 0, sprint: false, jump: false, crouch: false, ...make() })) });
    }, 1000 / 30);
  }
  stop(): void { if (this.loop) clearInterval(this.loop); this.loop = null; }
  drop(): void { this.stop(); this.ws.terminate(); }
}

/** Creates a room and readies everyone. The first client is the host. */
export async function lobby(port: number, n: number, isPublic = false): Promise<TestClient[]> {
  const host = await TestClient.open(port);
  host.send('CREATE_ROOM', { name: 'P0', skin: 'orange', isPublic, map: 'living_room' });
  await host.until('room', () => host.code !== '');
  const rest = await Promise.all(Array.from({ length: n - 1 }, async (_, i) => {
    const c = await TestClient.open(port);
    c.send('JOIN_ROOM', { code: host.code, name: `P${i + 1}`, skin: 'gray' });
    await c.until('joined', () => c.id !== '');
    c.send('READY', { ready: true });
    return c;
  }));
  await host.until('all ready', () => (host.last('ROOM_STATE')?.room.players.filter((p) => p.ready).length ?? 0) === n - 1);
  return [host, ...rest];
}
export async function startMatch(clients: TestClient[]): Promise<{ human: TestClient; cats: TestClient[] }> {
  clients[0]?.send('PLAYER_ACTION', { kind: 'start' });
  await Promise.all(clients.map((c) => c.until('started', () => c.role !== '')));
  const human = clients.find((c) => c.role === 'human');
  if (!human) throw new Error('no human');
  return { human, cats: clients.filter((c) => c !== human) };
}
