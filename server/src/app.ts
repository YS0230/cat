import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import express from 'express';
import type { ServerConfig } from './config.ts';
import { attachGateway } from './network/gateway.ts';
import { RoomManager } from './rooms/roomManager.ts';
import { serveClient } from './static.ts';

export interface GameServer { port: number; rooms: RoomManager; close(): Promise<void> }

/** HTTP, WebSocket and the game clock in one process. */
export async function startServer(config: ServerConfig, port: number, host = '0.0.0.0'): Promise<GameServer> {
  const rooms = new RoomManager(config);
  const app = express();
  app.disable('x-powered-by');

  app.get('/health', (_req, res) => {
    const { ticks, totalMs, maxMs } = rooms.stats;
    let players = 0, bots = 0;
    for (const r of rooms.rooms.values()) { const n = r.people.length; players += n; bots += r.seats.size - n; }
    res.json({
      status: 'ok', uptime: Math.round(process.uptime()), rooms: rooms.rooms.size, players, bots,
      tickAvgMs: Number((totalMs / Math.max(1, ticks)).toFixed(3)), tickMaxMs: Number(maxMs.toFixed(1)),
    });
  });
  app.get('/api/rooms', (_req, res) => {
    res.json([...rooms.rooms.values()].filter((r) => r.isPublic && r.joinable && r.people.length > 0)
      .map((r) => ({ code: r.code, map: r.map, players: r.people.length })));
  });

  const clientDir = path.resolve(process.cwd(), 'dist/client');
  if (existsSync(clientDir)) serveClient(app, clientDir);

  const server = createServer(app);
  const wss = attachGateway(server, rooms, config);
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    // ws re-emits server errors; without a listener that would throw.
    wss.on('error', reject);
    server.listen(port, host, resolve);
  });
  rooms.start();

  let closing: Promise<void> | null = null;
  const close = (): Promise<void> => (closing ??= new Promise((resolve) => {
    rooms.stop();
    for (const room of rooms.rooms.values()) room.broadcast('ERROR', { code: 'SERVER_SHUTDOWN', message: '伺服器正在更新，請稍候重新連線' });
    for (const s of wss.clients) s.close(1012, 'restart');
    wss.close();
    const force = setTimeout(() => { for (const s of wss.clients) s.terminate(); server.closeAllConnections(); }, 1500);
    server.close(() => { clearTimeout(force); resolve(); });
  }));
  return { port: (server.address() as AddressInfo).port, rooms, close };
}
