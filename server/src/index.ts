import { startServer } from './app.ts';
import { loadConfig } from './config.ts';

const server = await startServer(loadConfig(), Number(process.env.PORT ?? 10000));
console.log(`[server] listening on 0.0.0.0:${server.port}`);

function shutdown(signal: string): void {
  console.log(`[server] ${signal}: shutting down`);
  setTimeout(() => process.exit(0), 5000).unref();
  void server.close().then(() => process.exit(0));
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
