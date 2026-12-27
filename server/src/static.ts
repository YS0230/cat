import { readdirSync } from 'node:fs';
import path from 'node:path';
import express, { type Express } from 'express';

const ENCODINGS = [['br', '.br'], ['gzip', '.gz']] as const;

/** Serves the built client, preferring the .br/.gz files made at build time. */
export function serveClient(app: Express, dir: string): void {
  const files = new Set(readdirSync(dir, { recursive: true, encoding: 'utf8' }).map((f) => `/${f.split(path.sep).join('/')}`));
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    const file = req.path === '/' ? '/index.html' : req.path;
    const options = ENCODINGS.filter(([, ext]) => files.has(file + ext));
    if (!options.length) return next();
    res.vary('Accept-Encoding');
    // Asked one by one, because browsers list gzip first although brotli is smaller.
    const hit = options.find(([name]) => req.acceptsEncodings(name));
    if (hit) {
      res.type(path.extname(file));
      res.setHeader('Content-Encoding', hit[0]);
      req.url = file + hit[1];
    }
    next();
  });
  app.use(express.static(dir, {
    setHeaders(res, file) {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      // Names under /assets contain a content hash. Everything else is revalidated, so a deploy never mixes versions.
      const hashed = path.relative(dir, file).startsWith(`assets${path.sep}`);
      res.setHeader('Cache-Control', hashed ? 'public, max-age=31536000, immutable' : 'no-cache');
    },
  }));
}
