import { NET, PHASE_SECONDS, ROOM } from '@shared/constants/index.ts';
import { MAPS } from '@shared/maps/index.ts';
import type { MapDef, MapId } from '@shared/types/index.ts';

export type TimedPhase = 'COUNTDOWN' | 'PREPARATION' | 'PLAYING' | 'RESULTS';

export interface ServerConfig {
  phaseMs: Record<TimedPhase, number>;
  reconnectGraceMs: number;
  emptyTtlMs: number;
  /** A lobby nobody touches for this long is closed. */
  idleMs: number;
  maxRooms: number;
  maxConnections: number;
  allowedOrigins: string[];
  production: boolean;
  maps: Record<MapId, MapDef>;
}

function positive(env: NodeJS.ProcessEnv, key: string, fallback: number): number {
  const raw = env[key];
  if (raw === undefined || raw.trim() === '') return fallback;
  const v = Number(raw);
  if (Number.isFinite(v) && v > 0) return v;
  console.warn(`[config] ignoring invalid ${key}=${raw}`);
  return fallback;
}

/** PHASE_<NAME>_SECONDS and the limits below may be overridden so tests run quickly. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const phase = (p: TimedPhase) => positive(env, `PHASE_${p}_SECONDS`, PHASE_SECONDS[p]) * 1000;
  return {
    phaseMs: { COUNTDOWN: phase('COUNTDOWN'), PREPARATION: phase('PREPARATION'), PLAYING: phase('PLAYING'), RESULTS: phase('RESULTS') },
    reconnectGraceMs: positive(env, 'RECONNECT_GRACE_MS', NET.RECONNECT_GRACE_MS),
    emptyTtlMs: positive(env, 'ROOM_EMPTY_TTL_MS', ROOM.EMPTY_TTL_MS),
    idleMs: positive(env, 'ROOM_IDLE_MS', 30 * 60_000),
    maxRooms: positive(env, 'MAX_ROOMS', 200),
    maxConnections: positive(env, 'MAX_CONNECTIONS', 1000),
    allowedOrigins: (env.CLIENT_ORIGIN ?? '').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean),
    production: env.NODE_ENV === 'production',
    maps: MAPS,
  };
}
