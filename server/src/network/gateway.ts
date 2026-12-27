import type { IncomingMessage, Server } from 'node:http';
import { WebSocketServer } from 'ws';
import { NET } from '@shared/constants/index.ts';
import { parseClientMessage, type ClientMessage } from '@shared/protocols/index.ts';
import { MAP_IDS } from '@shared/types/index.ts';
import type { ServerConfig } from '../config.ts';
import type { RoomManager } from '../rooms/roomManager.ts';
import { Connection } from './connection.ts';
import { ACTIONS_PER_SEC, RateLimiter, Strikes } from './rateLimiter.ts';

/** Joining and creating, so room codes cannot be guessed by brute force. */
const JOINS_PER_SEC = 2;
/** Ignored messages (floods, garbage) tolerated per connection before it is closed. */
const MAX_STRIKES = 400;
const STRIKES_DECAY_PER_SEC = 2;
/**
 * A frozen link delivers its inputs all at once. What exceeds the rate is dropped without a strike as long as an
 * honest client could have produced it: 30 a second, for up to 20 s until the heartbeat gives the link up.
 */
const LATE_PER_SEC = 40, LATE_BURST = 600;
/** Clients write the type first, so the stream can be told apart before anything is parsed. */
const STREAM = /^\{"t":"(?:PLAYER_INPUT|PING)"/;
const BAD_MESSAGE_STRIKES = 10;

function originAllowed(req: IncomingMessage, config: ServerConfig): boolean {
  const origin = req.headers.origin;
  if (!origin || !config.production) return true;
  try { if (new URL(origin).host === req.headers.host) return true; } catch { return false; }
  return config.allowedOrigins.includes(origin);
}

export function attachGateway(server: Server, rooms: RoomManager, config: ServerConfig): WebSocketServer {
  const live = new Set<Connection>();
  const wss = new WebSocketServer({
    server, path: '/ws', maxPayload: NET.MAX_MSG_BYTES, perMessageDeflate: false,
    verifyClient: ({ req }: { req: IncomingMessage }) => live.size < config.maxConnections && originAllowed(req, config),
  });

  wss.on('connection', (socket) => {
    const conn = new Connection(socket);
    live.add(conn);
    const all = new RateLimiter(NET.MAX_MSGS_PER_SEC);
    const actions = new RateLimiter(ACTIONS_PER_SEC);
    const joins = new RateLimiter(JOINS_PER_SEC, 6);
    const late = new RateLimiter(LATE_PER_SEC, LATE_BURST);
    const strikes = new Strikes(MAX_STRIKES, STRIKES_DECAY_PER_SEC);
    let warnedAt = 0;
    const strike = (n: number) => { if (!strikes.add(n)) socket.close(1008, 'too many invalid messages'); };
    const limited = () => {
      strike(1);
      const now = Date.now();
      // One warning per second, or the reply would amplify the flood.
      if (now - warnedAt > 1000) { warnedAt = now; conn.error('RATE_LIMITED', '操作太頻繁，請稍候'); }
    };

    /** Movement and pings over the rate: stale after a freeze, a flood beyond that. */
    const excess = () => { if (!late.allow()) limited(); };

    socket.on('pong', () => { conn.alive = true; });
    socket.on('error', () => socket.terminate());
    socket.on('message', (data, isBinary) => {
      if (socket.readyState !== socket.OPEN) return;
      const text = isBinary ? '' : data.toString(), stream = STREAM.test(text);
      if (stream && !all.allow()) return excess();
      const msg = isBinary ? null : parseClientMessage(text);
      if (!msg) { strike(BAD_MESSAGE_STRIKES); return conn.error('BAD_MESSAGE', '訊息格式錯誤'); }
      if (!conn.acceptSeq(msg.seq)) return strike(1);
      if (msg.t === 'PLAYER_INPUT' || msg.t === 'PING') { if (!stream && !all.allow()) return excess(); }
      // Counted apart from movement, so a press after a freeze is not lost among the late inputs.
      else if (!actions.allow()) return limited();
      if ((msg.t === 'JOIN_ROOM' || msg.t === 'CREATE_ROOM') && !joins.allow()) return limited();
      try { route(conn, msg, rooms); }
      catch (err) { console.error('[ws] handler failed', msg.t, err); }
    });
    socket.on('close', () => {
      live.delete(conn);
      try { rooms.get(conn.room)?.disconnect(conn); }
      catch (err) { console.error('[ws] disconnect failed', err); }
    });
  });

  const heartbeat = setInterval(() => {
    for (const conn of live) {
      if (!conn.alive) { conn.socket.terminate(); continue; }
      conn.alive = false;
      conn.socket.ping();
    }
  }, NET.HEARTBEAT_MS);
  wss.on('close', () => clearInterval(heartbeat));
  return wss;
}

function route(conn: Connection, msg: ClientMessage, rooms: RoomManager): void {
  switch (msg.t) {
    case 'PING': return conn.send('PONG', { c: msg.p.c, now: Date.now() });
    case 'CREATE_ROOM': {
      if (conn.room) return conn.error('NOT_ALLOWED', '你已經在房間中');
      const room = rooms.create(msg.p.isPublic && !msg.p.solo, msg.p.map);
      if (!room) return conn.error('ROOM_FULL', '伺服器目前客滿，請稍後再試');
      const seat = room.add(conn, msg.p.name, msg.p.skin);
      if (msg.p.solo) room.startSolo(seat, msg.p.solo);
      return;
    }
    case 'JOIN_ROOM': return join(conn, msg.p, rooms);
    case 'LEAVE_ROOM':
      rooms.get(conn.room)?.remove(conn.pid, 'left');
      conn.room = ''; conn.pid = '';
      return;
    default:
  }
  const room = rooms.get(conn.room);
  if (!room) return conn.error('NOT_ALLOWED', '你不在房間中');
  switch (msg.t) {
    case 'READY': return room.setReady(conn.pid, msg.p);
    case 'PLAYER_ACTION': return room.action(conn.pid, msg.p);
    case 'REQUEST_STATE': {
      const seat = room.seats.get(conn.pid);
      if (seat) room.sendFull(seat);
      return;
    }
    default: return room.handleGame(conn.pid, msg);
  }
}

function join(conn: Connection, p: Extract<ClientMessage, { t: 'JOIN_ROOM' }>['p'], rooms: RoomManager): void {
  if (conn.room) return conn.error('NOT_ALLOWED', '你已經在房間中');
  if (p.token) {
    if (!rooms.get(p.code)?.resume(conn, p.token)) conn.error('SESSION_EXPIRED', '連線已過期，請重新加入房間');
    return;
  }
  const room = p.quick ? (rooms.findPublic() ?? rooms.create(true, MAP_IDS[Math.floor(Math.random() * MAP_IDS.length)] ?? 'living_room')) : rooms.get(p.code);
  if (!room) return p.quick ? conn.error('ROOM_FULL', '伺服器目前客滿，請稍後再試') : conn.error('ROOM_NOT_FOUND', '找不到這個房間');
  if (room.phase !== 'WAITING') return conn.error('GAME_IN_PROGRESS', '這個房間正在遊戲中');
  if (!room.joinable) return conn.error('ROOM_FULL', '房間已滿');
  room.add(conn, p.name, p.skin);
}
